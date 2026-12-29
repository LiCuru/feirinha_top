import { prisma } from '../../prismaClient';
import { fetchUserProfiles, fetchGrupoRefs } from '../marketplace/marketplaceUtils';
import { avisarModeracao } from '../security/avisoModeracaoService';

/**
 * Entregas sem a nota fiscal exigida (D142, 2026-12-14; D178, 2026-12-27).
 *
 * Alimenta a aba "Notas fiscais" da Moderação e o aviso à moderação. Só entra
 * o que a plataforma consegue PROVAR: pedido entregue em que o servidor avisou
 * "a lei exige nota nesta venda" e gravou o evento `entregue_sem_nota` (D51),
 * e que PRAZO_DIAS depois continua sem chave nem arquivo de nota. Não diz nada
 * sobre imposto pago ou não: isso só o Fisco sabe.
 *
 * O prazo é a tolerância da Feirinha antes de a moderação agir, NÃO um prazo
 * da lei para emitir a nota. Nenhum texto da tela pode dizer o contrário.
 *
 * Só nome, @ e contagem: nenhum dado pessoal além do que já é público.
 */
const PRAZO_DIAS = 7;
const DIA_MS = 24 * 60 * 60 * 1000;
/** Marca, no histórico do pedido, que a moderação já foi avisada (um aviso só por entrega). */
const ACAO_AVISADA = 'aviso_nota_atrasada';

/** Pedido entregue sem a nota exigida, há PRAZO_DIAS ou mais, ainda sem nota. */
function atrasados(agora: Date) {
    return {
        status: 'entregue',
        nota_fiscal_chave: null,
        nota_fiscal_imagem_id: null,
        eventos: { some: { acao: 'entregue_sem_nota', criado_em: { lte: new Date(agora.getTime() - PRAZO_DIAS * DIA_MS) } } },
    };
}

export class VendasSemNotaService {
    static readonly PRAZO_DIAS = PRAZO_DIAS;

    static async porVendedor(agora: Date = new Date()) {
        const pedidos = await prisma.compra.findMany({
            where: atrasados(agora),
            select: {
                usuario_vendedor_id: true, grupo_vendedor_id: true,
                eventos: { where: { acao: 'entregue_sem_nota' }, orderBy: { criado_em: 'asc' }, take: 1, select: { criado_em: true } },
            },
        });
        type Linha = { tipo: 'usuario' | 'grupo'; id: string; quantidade: number; mais_antiga_em: Date | null };
        const mapa = new Map<string, Linha>();
        for (const p of pedidos) {
            // Venda de grupo conta para o grupo (é ele o emitente), não para quem anunciou.
            const tipo = p.grupo_vendedor_id ? 'grupo' as const : 'usuario' as const;
            const id = p.grupo_vendedor_id ?? p.usuario_vendedor_id;
            if (!id) continue;
            const em = p.eventos[0]?.criado_em ?? null;
            const l = mapa.get(`${tipo}:${id}`) ?? { tipo, id, quantidade: 0, mais_antiga_em: null };
            l.quantidade += 1;
            if (em && (!l.mais_antiga_em || em < l.mais_antiga_em)) l.mais_antiga_em = em;
            mapa.set(`${tipo}:${id}`, l);
        }
        // Quem espera há mais tempo vem primeiro.
        const linhas = [...mapa.values()].sort((a, b) => (a.mais_antiga_em?.getTime() ?? 0) - (b.mais_antiga_em?.getTime() ?? 0));
        const pessoas = linhas.filter((l) => l.tipo === 'usuario').map((l) => l.id);
        const gruposIds = linhas.filter((l) => l.tipo === 'grupo').map((l) => l.id);
        // A autorização em vigor, para a tela oferecer "Revogar autorização".
        const [perfis, grupos, autPessoas, autGrupos] = await Promise.all([
            fetchUserProfiles(pessoas),
            fetchGrupoRefs(gruposIds),
            prisma.usuarioVendedorAutorizacao.findMany({ where: { usuario_id: { in: pessoas }, status: 'aprovada' }, orderBy: { submitted_at: 'asc' }, select: { id: true, usuario_id: true } }),
            prisma.grupoVendedorAutorizacao.findMany({ where: { grupo_id: { in: gruposIds }, status: 'aprovada' }, orderBy: { submitted_at: 'asc' }, select: { id: true, grupo_id: true } }),
        ]);
        const autorizacao = new Map<string, string>([
            ...autPessoas.map((a) => [`usuario:${a.usuario_id}`, a.id] as [string, string]),
            ...autGrupos.map((a) => [`grupo:${a.grupo_id}`, a.id] as [string, string]),
        ]);
        return linhas.map((l) => ({
            tipo: l.tipo,
            usuario: l.tipo === 'usuario' ? perfis.get(l.id) ?? { id: l.id, nome: null } : null,
            grupo: l.tipo === 'grupo' ? grupos.get(l.id) ?? { id: l.id, nome: null } : null,
            quantidade: l.quantidade,
            mais_antiga_em: l.mais_antiga_em,
            autorizacao_id: autorizacao.get(`${l.tipo}:${l.id}`) ?? null,
        }));
    }

    /**
     * Rotina diária: as entregas que completaram o prazo e de que a moderação
     * ainda não soube. Um aviso só, com o total do dia (sino, celular e
     * e-mail), sem nome nem valor: ele aparece na tela bloqueada. Devolve
     * quantas entregas entraram no aviso.
     */
    static async avisarAtrasadas(agora: Date = new Date()): Promise<number> {
        const novas = await prisma.compra.findMany({
            where: { ...atrasados(agora), NOT: { eventos: { some: { acao: ACAO_AVISADA } } } },
            select: { id: true },
        });
        if (novas.length === 0) return 0;
        const n = novas.length;
        await avisarModeracao({
            tipo: 'moderacao_nota_atrasada',
            titulo: 'Nota fiscal não cadastrada',
            corpo: n === 1
                ? 'Uma entrega completou 7 dias sem a nota fiscal exigida. Veja em Notas fiscais.'
                : `${n} entregas completaram 7 dias sem a nota fiscal exigida. Veja em Notas fiscais.`,
            createdBy: null,
        });
        await prisma.compraStatusEvento.createMany({
            data: novas.map((c) => ({ compra_id: c.id, de_status: 'entregue', para_status: 'entregue', acao: ACAO_AVISADA, ator_id: null, nota: `${PRAZO_DIAS} dias sem a nota exigida` })),
        });
        return n;
    }
}
