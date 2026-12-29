import { prisma } from '../../prismaClient';
import { NotFoundError } from '../../middleware/errorHandler';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';
import type { PublicUserProfile } from '../user/userProfileSelect';

/**
 * D81 (2026-11-01): trilha de moderação e a LINHA DO TEMPO por alvo.
 *
 * Por que existe: a lei não pede que a plataforma inspecione, pede que ela
 * aja quando avisada e saiba dizer o que fez, quando e por quê. Até aqui
 * isso existia espalhado — a denúncia guardava a decisão, o anúncio tinha
 * eventos próprios, a autorização tinha a sua trilha, a suspensão ficava no
 * admin_action_log, e a identidade SOBRESCREVIA (um reenvio apagava a
 * rejeição anterior). Aqui:
 *  - `registrar`: uma linha append-only por decisão (ou por envio de
 *    documento), ligada à conta e ao anúncio atingidos;
 *  - `linhaDoTempo`: tudo que aconteceu com um anúncio ou uma conta, numa
 *    lista só, da mais recente para a mais antiga — junta esta tabela com
 *    produto_evento, denuncia, os eventos de autorização e a suspensão.
 */
export type AlvoTipo = 'produto' | 'usuario' | 'identidade' | 'denuncia' | 'grupo' | 'grupo_documento';

export interface RegistroEvento {
    alvoTipo: AlvoTipo;
    alvoId: string;
    acao: string;
    motivo?: string | null;
    denunciaId?: string | null;
    usuarioId?: string | null;
    produtoId?: string | null;
    por?: string | null;
}

export interface ItemLinhaDoTempo {
    id: string;
    em: Date;
    origem: 'moderacao' | 'anuncio' | 'denuncia' | 'autorizacao' | 'suspensao';
    acao: string;
    rotulo: string;
    motivo: string | null;
    por: PublicUserProfile | null;
    denuncia_id: string | null;
    produto_id: string | null;
}

const ROTULOS: Record<string, string> = {
    // moderacao_evento
    denuncia_procedente: 'Denúncia julgada procedente',
    denuncia_improcedente: 'Denúncia julgada improcedente',
    produto_removido: 'Anúncio retirado pela moderação',
    vendedor_avisado: 'Vendedora avisada pela moderação',
    etiquetas_alteradas: 'Etiquetas corrigidas pela moderação',
    usuario_avisado: 'Conta avisada pela moderação',
    usuario_suspenso: 'Conta suspensa pela moderação',
    venda_revogada: 'Autorização de venda revogada por uma denúncia',
    conta_bloqueada: 'Denúncia encerrada: conta bloqueada',
    identidade_enviada: 'Documento de identidade enviado',
    identidade_aprovada: 'Identidade aprovada',
    identidade_rejeitada: 'Identidade rejeitada',
    documento_consultado: 'Documento consultado pela moderação',
    dados_consultados: 'Dados pessoais consultados pela moderação',
    // produto_evento
    aprovado: 'Anúncio aprovado pelo grupo',
    reprovado: 'Anúncio reprovado pelo grupo',
    ativado: 'Anúncio ativado',
    desativado: 'Anúncio desativado',
    retirado_moderacao: 'Anúncio retirado pela moderação',
    devolvido_moderacao: 'Anúncio devolvido pela moderação',
    titulo_alterado: 'Título alterado',
    descricao_alterada: 'Descrição alterada',
    destacado: 'Anúncio destacado',
    destaque_removido: 'Destaque removido',
    producao_vinculada: 'Produção vinculada',
    producao_desvinculada: 'Produção desvinculada',
    responsavel_alterado: '"De quem é" alterado',
    responsavel_definido: '"De quem é" definido',
    responsavel_herdado: '"De quem é" herdado da produção',
    // denúncia
    denuncia_recebida: 'Denúncia recebida',
    // autorizações
    solicitada: 'Autorização solicitada',
    aprovada: 'Autorização aprovada',
    rejeitada: 'Autorização rejeitada',
    revogada: 'Autorização revogada',
    reativada: 'Autorização reativada',
    // suspensão (admin_action_log)
    suspender_usuario: 'Conta suspensa pela moderação',
    reativar_usuario: 'Conta reativada pela moderação',
    // Segurança → Bloqueio de conta (D178)
    lock_account: 'Conta bloqueada na Segurança',
};

export class ModeracaoEventoService {
    static rotulo(acao: string): string {
        return ROTULOS[acao] ?? acao.replace(/_/g, ' ');
    }

    /** Nunca lança: a trilha não pode derrubar a decisão que a gerou. */
    static async registrar(e: RegistroEvento): Promise<void> {
        try {
            await prisma.moderacaoEvento.create({
                data: {
                    alvo_tipo: e.alvoTipo, alvo_id: e.alvoId, acao: e.acao,
                    motivo: e.motivo?.trim() || null,
                    denuncia_id: e.denunciaId ?? null,
                    usuario_id: e.usuarioId ?? null,
                    produto_id: e.produtoId ?? null,
                    registrado_por: e.por ?? null,
                },
            });
        } catch (err) {
            console.error('[ModeracaoEvento] falha ao registrar', e.acao, err);
        }
    }

    /**
     * Igual a `registrar`, mas LANÇA se a gravação falhar. Para quando o
     * registro é condição do que vem depois (D138: sem o registro da
     * consulta, o documento não é entregue).
     */
    static async registrarOuFalhar(e: RegistroEvento): Promise<void> {
        await prisma.moderacaoEvento.create({
            data: {
                alvo_tipo: e.alvoTipo, alvo_id: e.alvoId, acao: e.acao,
                motivo: e.motivo?.trim() || null,
                denuncia_id: e.denunciaId ?? null,
                usuario_id: e.usuarioId ?? null,
                produto_id: e.produtoId ?? null,
                registrado_por: e.por ?? null,
            },
        });
    }

    static async linhaDoTempo(tipo: 'produto' | 'usuario', id: string): Promise<ItemLinhaDoTempo[]> {
        return tipo === 'produto' ? this.doProduto(id) : this.doUsuario(id);
    }

    private static async doProduto(produtoId: string): Promise<ItemLinhaDoTempo[]> {
        const p = await prisma.produtoVenda.findUnique({ where: { id: produtoId }, select: { id: true } });
        if (!p) throw new NotFoundError('Produto');
        const [eventos, deAnuncio, denuncias] = await Promise.all([
            prisma.moderacaoEvento.findMany({ where: { produto_id: produtoId }, orderBy: { registrado_em: 'desc' } }),
            prisma.produtoEvento.findMany({ where: { produto_id: produtoId }, orderBy: { created_at: 'desc' } }),
            prisma.denuncia.findMany({ where: { produto_id: produtoId }, orderBy: { created_at: 'desc' }, select: { id: true, motivo: true, detalhe: true, created_at: true, denunciante_id: true } }),
        ]);
        const itens: Omit<ItemLinhaDoTempo, 'por'>[] & { porId?: string | null }[] = [];
        const brutos: Array<Omit<ItemLinhaDoTempo, 'por'> & { porId: string | null }> = [
            ...eventos.map((e) => ({ id: e.id, em: e.registrado_em, origem: 'moderacao' as const, acao: e.acao, rotulo: this.rotulo(e.acao), motivo: e.motivo, porId: e.registrado_por, denuncia_id: e.denuncia_id, produto_id: e.produto_id })),
            ...deAnuncio.map((e) => ({ id: e.id, em: e.created_at, origem: 'anuncio' as const, acao: e.tipo, rotulo: this.rotulo(e.tipo), motivo: e.detalhe, porId: e.created_by, denuncia_id: null, produto_id: produtoId })),
            // A denúncia em si: quem denunciou NÃO aparece (protege quem avisa); o motivo, sim.
            ...denuncias.map((d) => ({ id: `den-${d.id}`, em: d.created_at, origem: 'denuncia' as const, acao: 'denuncia_recebida', rotulo: this.rotulo('denuncia_recebida'), motivo: [d.motivo, d.detalhe].filter(Boolean).join(' — ') || null, porId: null, denuncia_id: d.id, produto_id: produtoId })),
        ];
        void itens;
        return this.resolver(brutos);
    }

    private static async doUsuario(usuarioId: string): Promise<ItemLinhaDoTempo[]> {
        const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { id: true } });
        if (!u) throw new NotFoundError('Usuário');
        const [eventos, denuncias, suspensoes, autVend, autSem] = await Promise.all([
            prisma.moderacaoEvento.findMany({ where: { usuario_id: usuarioId }, orderBy: { registrado_em: 'desc' } }),
            prisma.denuncia.findMany({
                where: { OR: [{ usuario_id: usuarioId }, { produto: { usuario_vendedor_id: usuarioId } }] },
                orderBy: { created_at: 'desc' },
                select: { id: true, motivo: true, detalhe: true, created_at: true, produto_id: true },
            }),
            prisma.adminActionLog.findMany({
                where: { target_type: 'usuario', target_id: usuarioId, action: { in: ['suspender_usuario', 'reativar_usuario', 'lock_account'] } },
                orderBy: { created_at: 'desc' },
                select: { id: true, action: true, reason: true, admin_id: true, created_at: true },
            }),
            prisma.usuarioVendedorAutorizacaoEvento.findMany({ where: { autorizacao: { usuario_id: usuarioId } }, orderBy: { created_at: 'desc' } }),
            prisma.usuarioSementesAutorizacaoEvento.findMany({ where: { autorizacao: { usuario_id: usuarioId } }, orderBy: { created_at: 'desc' } }),
        ]);
        const brutos: Array<Omit<ItemLinhaDoTempo, 'por'> & { porId: string | null }> = [
            ...eventos.map((e) => ({ id: e.id, em: e.registrado_em, origem: 'moderacao' as const, acao: e.acao, rotulo: this.rotulo(e.acao), motivo: e.motivo, porId: e.registrado_por, denuncia_id: e.denuncia_id, produto_id: e.produto_id })),
            ...denuncias.map((d) => ({ id: `den-${d.id}`, em: d.created_at, origem: 'denuncia' as const, acao: 'denuncia_recebida', rotulo: this.rotulo('denuncia_recebida') + (d.produto_id ? ' (anúncio)' : ''), motivo: [d.motivo, d.detalhe].filter(Boolean).join(' — ') || null, porId: null, denuncia_id: d.id, produto_id: d.produto_id })),
            ...suspensoes.map((s) => ({ id: `adm-${s.id}`, em: s.created_at, origem: 'suspensao' as const, acao: s.action, rotulo: this.rotulo(s.action), motivo: s.reason, porId: s.admin_id, denuncia_id: null, produto_id: null })),
            ...autVend.map((a) => ({ id: `av-${a.id}`, em: a.created_at, origem: 'autorizacao' as const, acao: a.acao, rotulo: `Vendedor: ${this.rotulo(a.acao).toLowerCase()}`, motivo: a.motivo, porId: a.por, denuncia_id: null, produto_id: null })),
            ...autSem.map((a) => ({ id: `as-${a.id}`, em: a.created_at, origem: 'autorizacao' as const, acao: a.acao, rotulo: `Sementes crioulas: ${this.rotulo(a.acao).toLowerCase()}`, motivo: a.motivo, porId: a.por, denuncia_id: null, produto_id: null })),
        ];
        return this.resolver(brutos);
    }

    private static async resolver(brutos: Array<Omit<ItemLinhaDoTempo, 'por'> & { porId: string | null }>): Promise<ItemLinhaDoTempo[]> {
        const perfis = await fetchUserProfiles(brutos.map((b) => b.porId));
        return brutos
            .sort((a, b) => b.em.getTime() - a.em.getTime())
            .map(({ porId, ...b }) => ({ ...b, por: porId ? perfis.get(porId) ?? null : null }));
    }
}
