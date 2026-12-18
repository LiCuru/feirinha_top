import { prisma } from '../../prismaClient';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';
import { cadastroParaModeracao } from '../marketplace/vendedorAutorizacaoService';
import { NotFoundError } from '../../middleware/errorHandler';

/**
 * Registro de consultas a dados pessoais pela moderação (D139, 2026-12-14;
 * por pessoa desde a D140, no mesmo dia).
 *
 * As filas da moderação só trazem NOME e @ de cada pessoa. O restante (CPF,
 * WhatsApp, cidade, documentos, anotações de conversa) vem de uma rota de
 * detalhe, pedida quando quem modera abre o cartão daquela pessoa. É essa
 * rota que grava aqui, ação `dados_consultados`, com `usuario_id` = de quem
 * são os dados. Assim o registro diz exatamente o que foi visto e de quem,
 * e não "a fila inteira foi carregada". A abertura de um documento continua
 * registrada à parte (D138, `documento_consultado`).
 *
 * Tudo mora em `moderacao_evento`, então a consulta também aparece na linha
 * do tempo da conta consultada.
 */
/** A tela recarrega o cartão aberto depois de cada ação; a mesma consulta conta uma vez a cada 5 minutos. */
const JANELA_MS = 5 * 60 * 1000;

export class ConsultaDadosService {
    /**
     * Alguém da moderação ABRIU os dados de uma pessoa (ou de um grupo, com
     * `usuarioId` = quem pediu pelo grupo, quando houver). Chamado pelas rotas
     * de detalhe, depois da autorização e antes de responder. Nunca lança.
     */
    static async registrarPessoa(moderadorId: string, usuarioId: string | null, oQue: string): Promise<void> {
        try {
            const motivo = oQue.slice(0, 300);
            const recente = await prisma.moderacaoEvento.findFirst({
                where: {
                    alvo_tipo: 'dados', acao: 'dados_consultados', registrado_por: moderadorId, motivo, usuario_id: usuarioId,
                    registrado_em: { gte: new Date(Date.now() - JANELA_MS) },
                },
                select: { id: true },
            });
            if (recente) return;
            await prisma.moderacaoEvento.create({
                data: { alvo_tipo: 'dados', alvo_id: usuarioId ?? moderadorId, acao: 'dados_consultados', motivo, usuario_id: usuarioId, registrado_por: moderadorId },
            });
        } catch (err) {
            console.error('[ConsultaDados] falha ao registrar', oQue, err);
        }
    }

    /**
     * Os dados de uma conta que aparece no registro (quem consultou ou quem
     * foi consultada), para quem lê a aba Segurança saber de quem se trata.
     * Abrir isto também é uma consulta, e fica registrada (D141).
     */
    static async pessoa(leitorId: string, usuarioId: string) {
        const u = await prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { id: true, email: true, created_at: true },
        });
        if (!u) throw new NotFoundError('Conta');
        const [perfis, cadastros, identidade, grants] = await Promise.all([
            fetchUserProfiles([usuarioId]),
            cadastroParaModeracao([usuarioId]),
            prisma.usuarioIdentidade.findUnique({ where: { usuario_id: usuarioId }, select: { status: true } }),
            prisma.usuarioFuncionalidadeAcesso.findMany({
                where: { usuario_id: usuarioId, deleted_at: null },
                select: { funcionalidade: { select: { funcionalidade: true } }, acesso: { select: { acesso: true } } },
            }),
        ]);
        await this.registrarPessoa(leitorId, usuarioId, 'Dados da conta, pela aba Segurança: nome, e-mail, CPF, WhatsApp, cidade e acessos');
        const c = cadastros.get(usuarioId);
        return {
            usuario: perfis.get(usuarioId) ?? { id: usuarioId, nome: null },
            email: u.email,
            conta_criada_em: u.created_at,
            cpf: c?.cpf ?? null,
            whatsapp: c?.whatsapp ?? null,
            cidade: c?.cidade ?? null,
            uf: c?.uf ?? null,
            identidade: identidade?.status ?? 'nenhum',
            /** Acessos de administração da plataforma, ex.: "moderacao / gerenciar". */
            acessos: grants.map((g) => `${g.funcionalidade.funcionalidade} / ${g.acesso.acesso}`).sort(),
        };
    }

    /**
     * O que foi consultado, da consulta mais recente para a mais antiga.
     * `por` filtra por quem consultou.
     */
    static async listar(opts: { por?: string | null; dias?: number; limite?: number } = {}) {
        const dias = Math.min(Math.max(opts.dias ?? 30, 1), 365);
        const limite = Math.min(Math.max(opts.limite ?? 200, 1), 500);
        const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
        const where = {
            acao: { in: ['documento_consultado', 'dados_consultados'] },
            registrado_em: { gte: desde },
            ...(opts.por ? { registrado_por: opts.por } : {}),
        };
        const [rows, quemConsultou] = await Promise.all([
            prisma.moderacaoEvento.findMany({
                where, orderBy: { registrado_em: 'desc' }, take: limite,
                select: { id: true, acao: true, motivo: true, usuario_id: true, registrado_por: true, registrado_em: true },
            }),
            prisma.moderacaoEvento.findMany({
                where: { acao: { in: ['documento_consultado', 'dados_consultados'] }, registrado_em: { gte: desde }, registrado_por: { not: null } },
                distinct: ['registrado_por'], select: { registrado_por: true },
            }),
        ]);
        const perfis = await fetchUserProfiles([
            ...rows.flatMap((r) => [r.registrado_por, r.usuario_id]),
            ...quemConsultou.map((q) => q.registrado_por),
        ]);
        const perfil = (id: string | null) => (id ? perfis.get(id) ?? { id, nome: null } : null);
        return {
            dias,
            consultas: rows.map((r) => ({
                id: r.id,
                em: r.registrado_em,
                tipo: r.acao === 'documento_consultado' ? 'documento' as const : 'dados' as const,
                o_que: r.motivo,
                por: perfil(r.registrado_por),
                de_quem: perfil(r.usuario_id),
            })),
            quem_consultou: quemConsultou.map((q) => perfil(q.registrado_por)).filter(Boolean),
        };
    }
}
