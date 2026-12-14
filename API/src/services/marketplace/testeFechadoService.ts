import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchGrupoRefs, fetchUserProfiles } from './marketplaceUtils';
import { nomeDaFeirinha } from '../../utils/nomeDaFeirinha';

/**
 * Teste fechado (D100, 2026-11-25).
 *
 * Com MODO_TESTE_FECHADO=true, só pede autorização para vender quem a
 * moderação convidou: a PESSOA pelo e-mail da conta, o GRUPO pelo próprio
 * grupo. Quem não foi convidado continua comprando, criando grupo e usando o
 * resto — só a porta de "virar vendedor" fica fechada, e antes de qualquer
 * documento ser enviado.
 *
 * O que NÃO é barrado: quem já tem solicitação em andamento ou aprovada (a
 * moderação já olhou) segue o fluxo normal — inclusive responder a um pedido
 * de documento. A moderação continua aprovando cada inscrição, convidada ou
 * não: o convite só abre a porta do pedido.
 *
 * Sem a variável (ou com outro valor) nada aqui é consultado.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const MSG_FECHADO_PESSOA =
    `A ${nomeDaFeirinha()} está em fase de teste: por enquanto só vende quem foi convidado. As inscrições para todo mundo ainda estão sem data marcada.`;
export const MSG_FECHADO_GRUPO =
    `A ${nomeDaFeirinha()} está em fase de teste: por enquanto só vendem os grupos convidados. As inscrições para todos ainda estão sem data marcada.`;

export interface TesteFechadoEstado {
    /** O modo de teste fechado está ligado nesta instância? */
    ativo: boolean;
    /** Convidado (só faz sentido com `ativo`). */
    convidado: boolean;
    /** Pode pedir a autorização agora? (modo desligado, ou convidado) */
    inscricao_aberta: boolean;
}

function normalizarEmail(email: string): string {
    return email.trim().toLowerCase();
}

export class TesteFechadoService {
    static ativo(): boolean {
        return process.env.MODO_TESTE_FECHADO === 'true';
    }

    static async pessoaConvidada(userId: string): Promise<boolean> {
        const u = await prisma.usuario.findUnique({ where: { id: userId }, select: { email: true } });
        if (!u?.email) return false;
        const c = await prisma.conviteTeste.findFirst({
            where: { tipo: 'pessoa', email: normalizarEmail(u.email), removido_em: null },
            select: { id: true },
        });
        return c != null;
    }

    static async grupoConvidado(grupoId: string): Promise<boolean> {
        const c = await prisma.conviteTeste.findFirst({
            where: { tipo: 'grupo', grupo_id: grupoId, removido_em: null },
            select: { id: true },
        });
        return c != null;
    }

    static async estadoPessoa(userId: string): Promise<TesteFechadoEstado> {
        if (!this.ativo()) return { ativo: false, convidado: false, inscricao_aberta: true };
        const convidado = await this.pessoaConvidada(userId);
        return { ativo: true, convidado, inscricao_aberta: convidado };
    }

    static async estadoGrupo(grupoId: string): Promise<TesteFechadoEstado> {
        if (!this.ativo()) return { ativo: false, convidado: false, inscricao_aberta: true };
        const convidado = await this.grupoConvidado(grupoId);
        return { ativo: true, convidado, inscricao_aberta: convidado };
    }

    /** Barra a inscrição (e o envio de documento) de quem não foi convidado. */
    static async exigirPessoaConvidada(userId: string): Promise<void> {
        if (!this.ativo()) return;
        if (await this.pessoaConvidada(userId)) return;
        throw new ForbiddenError(MSG_FECHADO_PESSOA);
    }

    static async exigirGrupoConvidado(grupoId: string): Promise<void> {
        if (!this.ativo()) return;
        if (await this.grupoConvidado(grupoId)) return;
        throw new ForbiddenError(MSG_FECHADO_GRUPO);
    }

    // ── Moderação ───────────────────────────────────────────────────────────

    static async listar() {
        const sel = { id: true, tipo: true, email: true, grupo_id: true, convidado_por: true, created_at: true, removido_em: true, removido_por: true } as const;
        const [ativos, retirados] = await Promise.all([
            prisma.conviteTeste.findMany({ where: { removido_em: null }, orderBy: { created_at: 'desc' }, select: sel }),
            // Histórico: convites retirados de quem tem conta, ou de grupo
            // (o de pessoa sem conta é apagado de vez em `remover`).
            prisma.conviteTeste.findMany({ where: { removido_em: { not: null } }, orderBy: { removido_em: 'desc' }, take: 200, select: sel }),
        ]);
        const rows = [...ativos, ...retirados];
        const emails = rows.filter((r) => r.email).map((r) => r.email as string);
        const contas = emails.length
            ? await prisma.usuario.findMany({
                where: { OR: emails.map((e) => ({ email: { equals: e, mode: 'insensitive' as const } })) },
                select: { id: true, email: true },
            })
            : [];
        const contaPorEmail = new Map(contas.map((c) => [normalizarEmail(c.email), c.id]));
        const [perfis, grupos] = await Promise.all([
            fetchUserProfiles([...contaPorEmail.values(), ...rows.map((r) => r.convidado_por), ...rows.map((r) => r.removido_por)]),
            fetchGrupoRefs(rows.map((r) => r.grupo_id)),
        ]);
        const montar = (r: (typeof rows)[number]) => {
                const contaId = r.email ? contaPorEmail.get(r.email) ?? null : null;
                const g = r.grupo_id ? grupos.get(r.grupo_id) ?? null : null;
                return {
                    id: r.id,
                    tipo: r.tipo,
                    email: r.email,
                    // A pessoa já criou a conta com este e-mail?
                    tem_conta: r.tipo === 'pessoa' ? contaId != null : null,
                    pessoa_nome: contaId ? perfis.get(contaId)?.nome ?? null : null,
                    grupo: g ? { id: g.id, nome: g.nome, username_slug: g.username_slug } : null,
                    convidado_por_nome: r.convidado_por ? perfis.get(r.convidado_por)?.nome ?? null : null,
                    created_at: r.created_at,
                    removido_em: r.removido_em,
                    removido_por_nome: r.removido_por ? perfis.get(r.removido_por)?.nome ?? null : null,
                };
        };
        return {
            ativo: this.ativo(),
            convites: ativos.map(montar),
            retirados: retirados.map(montar),
        };
    }

    static async convidarPessoa(email: string, moderadorId: string) {
        const e = normalizarEmail(email ?? '');
        if (!EMAIL_RE.test(e) || e.length > 100) throw new ValidationError('Informe um e-mail válido');
        const ja = await prisma.conviteTeste.findFirst({
            where: { tipo: 'pessoa', email: e, removido_em: null },
            select: { id: true },
        });
        if (ja) throw new ValidationError('Este e-mail já está convidado');
        const row = await prisma.conviteTeste.create({
            data: { tipo: 'pessoa', email: e, convidado_por: moderadorId },
            select: { id: true },
        });
        return { id: row.id };
    }

    /** `ref`: o endereço do grupo (o que vem depois de /g/) ou o id dele. */
    static async convidarGrupo(ref: string, moderadorId: string) {
        const r = (ref ?? '').trim().replace(/^.*\/g\//, '').replace(/^@/, '').replace(/\/+$/, '');
        if (!r) throw new ValidationError('Informe o endereço do grupo (o que vem depois de /g/)');
        const grupo = await prisma.grupo.findFirst({
            where: UUID_RE.test(r) ? { id: r } : { username_slug: r.toLowerCase() },
            select: { id: true },
        });
        if (!grupo) throw new NotFoundError('Grupo');
        if (await this.grupoConvidado(grupo.id)) throw new ValidationError('Este grupo já está convidado');
        const row = await prisma.conviteTeste.create({
            data: { tipo: 'grupo', grupo_id: grupo.id, convidado_por: moderadorId },
            select: { id: true },
        });
        return { id: row.id };
    }

    /**
     * Tira o convite. Não desfaz o que já aconteceu: uma autorização aprovada
     * continua aprovada (para isso existe "revogar" na fila).
     */
    static async remover(id: string, moderadorId: string) {
        // Pessoa que ainda NÃO criou a conta: o e-mail é o único dado dela que
        // temos, e não há histórico de venda a preservar — a linha é apagada
        // de vez (Política, item 3.11). Com conta, ou grupo: fica o registro
        // de quem convidou e de quem tirou.
        const alvo = await prisma.conviteTeste.findFirst({
            where: { id, removido_em: null },
            select: { tipo: true, email: true },
        });
        if (!alvo) throw new NotFoundError('Convite');
        if (alvo.tipo === 'pessoa' && alvo.email) {
            const conta = await prisma.usuario.findFirst({
                where: { email: { equals: alvo.email, mode: 'insensitive' } },
                select: { id: true },
            });
            if (!conta) {
                await prisma.conviteTeste.delete({ where: { id } });
                return { ok: true, apagado: true };
            }
        }
        const r = await prisma.conviteTeste.updateMany({
            where: { id, removido_em: null },
            data: { removido_em: new Date(), removido_por: moderadorId },
        });
        if (r.count === 0) throw new NotFoundError('Convite');
        return { ok: true };
    }
}
