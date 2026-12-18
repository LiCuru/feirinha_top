import { prisma } from '../../prismaClient';
import { fetchUserProfiles, fetchGrupoRefs } from '../marketplace/marketplaceUtils';

/**
 * Vendas entregues sem a nota fiscal exigida, por vendedor (D142, 2026-12-14).
 *
 * Para a moderação decidir com o número na mão antes de avisar ou suspender
 * uma conta. Conta só o que a plataforma consegue PROVAR: pedido entregue
 * (ou postado) em que o servidor avisou "a lei exige nota nesta venda" e
 * gravou o evento `entregue_sem_nota` (D51), e que continua sem chave nem
 * arquivo de nota. Não diz nada sobre imposto pago ou não: isso só o Fisco
 * sabe.
 *
 * Só nome, @ e contagem: nenhum dado pessoal além do que já é público.
 */
export class VendasSemNotaService {
    static async porVendedor() {
        const pedidos = await prisma.compra.findMany({
            where: {
                status: 'entregue',
                nota_fiscal_chave: null,
                nota_fiscal_imagem_id: null,
                eventos: { some: { acao: 'entregue_sem_nota' } },
            },
            select: {
                usuario_vendedor_id: true, grupo_vendedor_id: true,
                eventos: { where: { acao: 'entregue_sem_nota' }, orderBy: { criado_em: 'desc' }, take: 1, select: { criado_em: true } },
            },
        });
        type Linha = { tipo: 'usuario' | 'grupo'; id: string; quantidade: number; ultima_em: Date | null };
        const mapa = new Map<string, Linha>();
        for (const p of pedidos) {
            // Venda de grupo conta para o grupo (é ele o emitente), não para quem anunciou.
            const tipo = p.grupo_vendedor_id ? 'grupo' as const : 'usuario' as const;
            const id = p.grupo_vendedor_id ?? p.usuario_vendedor_id;
            if (!id) continue;
            const em = p.eventos[0]?.criado_em ?? null;
            const l = mapa.get(`${tipo}:${id}`) ?? { tipo, id, quantidade: 0, ultima_em: null };
            l.quantidade += 1;
            if (em && (!l.ultima_em || em > l.ultima_em)) l.ultima_em = em;
            mapa.set(`${tipo}:${id}`, l);
        }
        const linhas = [...mapa.values()].sort((a, b) => b.quantidade - a.quantidade || (b.ultima_em?.getTime() ?? 0) - (a.ultima_em?.getTime() ?? 0));
        const [perfis, grupos] = await Promise.all([
            fetchUserProfiles(linhas.filter((l) => l.tipo === 'usuario').map((l) => l.id)),
            fetchGrupoRefs(linhas.filter((l) => l.tipo === 'grupo').map((l) => l.id)),
        ]);
        return linhas.map((l) => ({
            tipo: l.tipo,
            usuario: l.tipo === 'usuario' ? perfis.get(l.id) ?? { id: l.id, nome: null } : null,
            grupo: l.tipo === 'grupo' ? grupos.get(l.id) ?? { id: l.id, nome: null } : null,
            quantidade: l.quantidade,
            ultima_em: l.ultima_em,
        }));
    }
}
