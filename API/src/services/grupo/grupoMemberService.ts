import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ConflictError, ForbiddenError } from '../../middleware/errorHandler';
import { GrupoAuthService } from './grupoAuthService';
import { GrupoPessoaService } from './grupoPessoaService';
import { NotificacaoService } from '../marketplace/notificacaoService';
import { compraPorGrupoAtiva } from '../marketplace/recursos';

interface GrantInput {
    granterId: string;
    grupoId: string;
    targetUserId: string;
    funcionalidadeId: string;
    acessoId: string;
}

/**
 * Which acessos MEAN something on each grupo-grantable funcionalidade — the
 * single source of truth for what the UI offers and what `grantAccess`
 * accepts. Anything outside this matrix (`plantas / aprovar`,
 * `perfil / visualizar`, `entrega_local / visualizar`…) is checked nowhere in
 * the backend, so storing it would only produce a tag that looks like a
 * permission and isn't.
 *
 *  - producao     → Nossa produção (plantas, plantios, colheitas, processamentos)
 *  - produtos     → Mercado, lado vendedor; `aprovar` = fila de aprovação de anúncios
 *  - financeiro   → Nossas finanças (lançamentos, repasses, comissão)
 *  - perfil       → gerenciar o grupo em si (perfil, membros, permissões). Só
 *                   `gerenciar`: é o super-grant, equivale ao criador em tudo.
 *  - entrega_*    → dar baixa em entregas daquele método (`entregar`);
 *                   `gerenciar` também abre o histórico + totais.
 *
 * `pessoas` exists in the funcionalidade catalogue but is NOT grupo-grantable:
 * no code path reads it, and offering it would let a coordinator believe they
 * delegated member management when they did not (that lives in `perfil`).
 * `seguranca`, `compliance`, `moderacao` are platform-scoped
 * and never group-grantable.
 */
export const GRUPO_GRANT_MATRIX: Readonly<Record<string, readonly string[]>> = {
    producao: ['visualizar', 'gerenciar'],
    produtos: ['visualizar', 'gerenciar', 'aprovar'],
    financeiro: ['visualizar', 'gerenciar'],
    perfil: ['gerenciar'],
    entrega_local: ['entregar', 'gerenciar'],
    entrega_correios: ['entregar', 'gerenciar'],
    entrega_retirada: ['entregar', 'gerenciar'],
    // Compras do grupo (sprint fiscal 2026-08-22): `visualizar` lê as compras
    // feitas em nome do grupo (só sob a lente); `gerenciar` fecha pedido em
    // nome do grupo (CNPJ) e age nele (comprovante, contestar, pedir nota).
    compras: ['visualizar', 'gerenciar'],
};

/** Funcionalidades that may be granted at the grupo level (keys of the matrix). */
export const GROUP_FUNCIONALIDADES = Object.keys(GRUPO_GRANT_MATRIX) as readonly string[];

/**
 * Member access management for a single grupo.
 *
 * Authorization:
 *  - Read endpoints (listMembers, listGrants) require canView; searchUsers
 *    requires canManage (it is the "add member" picker).
 *  - Write endpoints (grant, revoke) require canManage.
 *  - `perfil / gerenciar` (the super-grant) can only be granted or revoked by
 *    the grupo's creator or a root admin — a manager cannot mint peers, cannot
 *    demote peers, and cannot lock themselves out.
 *
 * Membership is derived: creator, or ≥1 active accepted grant.
 */
export class GrupoMemberService {
    /**
     * Throws unless (funcionalidade, acesso) is a meaningful grupo grant. Both
     * checks live here so the error message names the whole rule.
     */
    private static assertGrantable(funcionalidadeName: string, acessoName: string) {
        const acessos = GRUPO_GRANT_MATRIX[funcionalidadeName];
        if (!acessos) {
            throw new ForbiddenError(
                `A funcionalidade "${funcionalidadeName}" não pode ser concedida em um grupo. `
                + `Permitidas: ${GROUP_FUNCIONALIDADES.join(', ')}.`,
            );
        }
        if (!acessos.includes(acessoName)) {
            throw new ValidationError(
                `"${funcionalidadeName} / ${acessoName}" não é uma permissão de grupo válida. `
                + `Para "${funcionalidadeName}" os acessos possíveis são: ${acessos.join(', ')}.`,
            );
        }
    }

    /** Kept for callers/tests that only know the funcionalidade. */
    static assertGroupGrantable(funcionalidadeName: string) {
        if (!GRUPO_GRANT_MATRIX[funcionalidadeName]) {
            throw new ForbiddenError(
                `A funcionalidade "${funcionalidadeName}" não pode ser concedida em um grupo. `
                + `Permitidas: ${GROUP_FUNCIONALIDADES.join(', ')}.`,
            );
        }
    }

    private static isPerfilGerenciar(funcionalidade: string, acesso: string) {
        return funcionalidade === 'perfil' && acesso === 'gerenciar';
    }

    /**
     * How a grant reads to a person. `perfil / gerenciar` is the super-grant
     * (equals the creator everywhere) — calling it "perfil" would suggest it
     * only edits the group's page, so the copy says what it really is.
     */
    static rotulo(funcionalidade: string, acesso: string): string {
        if (this.isPerfilGerenciar(funcionalidade, acesso)) return 'Gestão do grupo (acesso total)';
        return `${funcionalidade} / ${acesso}`;
    }

    /** Nome humano da funcionalidade no PEDIDO de acesso ("compras" → "Compras do grupo").
     *  As etiquetas de permissão continuam "funcionalidade / acesso" (é o par que se concede). */
    static rotuloFuncionalidade(funcionalidade: string): string {
        const NOMES: Record<string, string> = {
            compras: 'Compras do grupo', produtos: 'Mercado do grupo', producao: 'Produção do grupo',
            financeiro: 'Finanças do grupo', perfil: 'Gestão do grupo',
            entrega_local: 'Delivery', entrega_correios: 'Postagens nos Correios', entrega_retirada: 'Retiradas no local',
        };
        return NOMES[funcionalidade] ?? funcionalidade;
    }

    /**
     * The catalogue the "conceder permissão" form needs: each grupo-grantable
     * funcionalidade with the acesso rows that are valid for it (ids included,
     * since grants are issued by id). Requires the rows to be seeded — a
     * funcionalidade/acesso missing from the DB is simply absent here, which is
     * exactly what should happen on a live DB that skipped a migration.
     */
    static async catalogo() {
        const [funcs, acessos] = await Promise.all([
            prisma.funcionalidade.findMany({
                where: { funcionalidade: { in: [...GROUP_FUNCIONALIDADES] } },
                select: { id: true, funcionalidade: true },
            }),
            prisma.acesso.findMany({ select: { id: true, acesso: true } }),
        ]);
        const acessoByName = new Map(acessos.map((a) => [a.acesso, a]));
        // Compra em nome do grupo desligada: o acesso `compras` não é oferecido.
        return GROUP_FUNCIONALIDADES
            .filter((name) => name !== 'compras' || compraPorGrupoAtiva())
            .map((name) => {
                const f = funcs.find((x) => x.funcionalidade === name);
                if (!f) return null;
                return {
                    id: f.id,
                    funcionalidade: name,
                    acessos: GRUPO_GRANT_MATRIX[name]
                        .map((a) => acessoByName.get(a))
                        .filter((a): a is { id: string; acesso: string } => !!a),
                };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null);
    }

    /**
     * List the grupo's members (creator + any user with at least one active
     * grant), each with the array of their grants. Pending invitations are
     * INCLUDED, flagged `pending: true` at both levels, so the admin can see
     * who hasn't answered yet and cancel the invite (revoke) — otherwise an
     * invited-but-silent person is invisible here and excluded from the
     * search picker at the same time, with no way out for the admin.
     */
    /**
     * D53: histórico de concessões de uma funcionalidade no grupo — ativas e
     * revogadas, com quem concedeu, quando aceitou e quem revogou. A tabela já
     * é append-only por soft delete, então isto é só leitura. Quem pode: quem
     * vê a funcionalidade em questão (financeiro/visualizar para o "i" de
     * Repasses) ou quem gerencia o grupo.
     */
    static async historicoGrants(viewerId: string, grupoId: string, funcionalidade: string) {
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true, created_by: true, created_at: true } });
        if (!grupo) throw new NotFoundError('Grupo');
        if (!(await GrupoAuthService.hasGrupoGrant(viewerId, grupoId, funcionalidade, 'visualizar'))) {
            throw new ForbiddenError('Você não tem acesso a esta funcionalidade do grupo');
        }
        const rows = await prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
            where: { grupo_id: grupoId, funcionalidade: { funcionalidade } },
            orderBy: { granted_at: 'desc' },
            select: {
                id: true, usuario_id: true, granted_by: true, granted_at: true, accepted_at: true, deleted_by: true, deleted_at: true,
                acesso: { select: { acesso: true } },
            },
        });
        const ids = [...new Set([
            grupo.created_by,
            ...rows.flatMap((r) => [r.usuario_id, r.granted_by, r.deleted_by]),
        ].filter((x): x is string => !!x))];
        const perfis = await prisma.usuario.findMany({
            where: { id: { in: ids } },
            select: { id: true, username_slug: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } },
        });
        const nome = new Map(perfis.map((p) => [p.id, { usuario_id: p.id, nome: p.usuario_nomes[0]?.nome ?? null, username_slug: p.username_slug }]));
        const pessoa = (id: string | null) => (id ? nome.get(id) ?? { usuario_id: id, nome: null, username_slug: null } : null);
        return {
            funcionalidade,
            criador: grupo.created_by ? { ...pessoa(grupo.created_by)!, desde: grupo.created_at } : null,
            concessoes: rows.map((r) => ({
                id: r.id,
                usuario: pessoa(r.usuario_id),
                acesso: r.acesso.acesso,
                concedido_por: pessoa(r.granted_by),
                concedido_em: r.granted_at,
                aceito_em: r.accepted_at,
                revogado_por: pessoa(r.deleted_by),
                revogado_em: r.deleted_at,
                ativo: !r.deleted_at && !!r.accepted_at,
            })),
        };
    }

    /**
     * Histórico de acessos de UMA pessoa no grupo (2026-10-22): toda
     * concessão — ativa ou revogada —, quem concedeu, quando aceitou, quem
     * revogou; e, derivado disso, quando a pessoa entrou, saiu e voltou ao
     * grupo (uma revogação que zera os acessos aceitos é uma saída; uma
     * concessão aceita depois disso é uma volta). A tabela é append-only por
     * soft delete, então é só leitura. Serve também para quem já saiu — por
     * isso não exige que a pessoa seja membro hoje. Quem lê: quem gerencia.
     */
    static async historicoAcessosMembro(viewerId: string, grupoId: string, usuarioId: string) {
        await GrupoAuthService.assertCanManage(viewerId, grupoId);
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true, created_at: true } });
        if (!grupo) throw new NotFoundError('Grupo');
        const rows = await prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
            where: { grupo_id: grupoId, usuario_id: usuarioId },
            orderBy: { granted_at: 'asc' },
            select: {
                id: true, granted_by: true, granted_at: true, accepted_at: true, deleted_by: true, deleted_at: true,
                funcionalidade: { select: { funcionalidade: true } }, acesso: { select: { acesso: true } },
            },
        });
        const ehCriador = grupo.created_by === usuarioId;
        if (rows.length === 0 && !ehCriador) throw new NotFoundError('Esta pessoa nunca teve acesso neste grupo');

        const ids = [...new Set([usuarioId, ...rows.flatMap((r) => [r.granted_by, r.deleted_by])].filter((x): x is string => !!x))];
        const perfis = await prisma.usuario.findMany({
            where: { id: { in: ids } },
            select: { id: true, email: true, username_slug: true, deleted: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } },
        });
        const mapa = new Map(perfis.map((p) => [p.id, { usuario_id: p.id, nome: p.usuario_nomes[0]?.nome ?? null, username_slug: p.username_slug, email: p.email, conta_apagada: p.deleted }]));
        // E-mail só de quem chegou a fazer parte (A01-3): convite cancelado ou
        // recusado, e conta apagada, saem sem ele.
        const fezParte = ehCriador || rows.some((r) => r.accepted_at !== null);
        for (const p of mapa.values()) {
            if (p.conta_apagada || (p.usuario_id === usuarioId && !fezParte)) (p as { email: string | null }).email = null;
        }
        const pessoa = (id: string | null) => (id ? mapa.get(id) ?? { usuario_id: id, nome: null, username_slug: null, email: null, conta_apagada: true } : null);
        const rotulo = (f: string, a: string) => this.rotulo(f, a);

        type Evento = {
            tipo: 'criou_grupo' | 'convite' | 'concedido' | 'aceito' | 'convite_recusado' | 'revogado' | 'saiu' | 'entrou' | 'voltou' | 'removido_do_grupo';
            em: Date; por: ReturnType<typeof pessoa>; permissao: string | null;
        };
        const eventos: Evento[] = [];
        if (ehCriador) eventos.push({ tipo: 'criou_grupo', em: grupo.created_at, por: pessoa(usuarioId), permissao: null });
        for (const r of rows) {
            const perm = rotulo(r.funcionalidade.funcionalidade, r.acesso.acesso);
            // Convite = concessão que nasceu sem aceite (accepted_at NULL na
            // criação). Concessão direta a quem já é membro deixa as duas colunas
            // no DEFAULT CURRENT_TIMESTAMP do mesmo INSERT — valores idênticos;
            // o aceite de um convite é um UPDATE posterior, com outro instante.
            const foiConvite = !r.accepted_at || r.accepted_at.getTime() !== r.granted_at.getTime();
            eventos.push({ tipo: foiConvite ? 'convite' : 'concedido', em: r.granted_at, por: pessoa(r.granted_by), permissao: perm });
            if (foiConvite && r.accepted_at) eventos.push({ tipo: 'aceito', em: r.accepted_at, por: pessoa(usuarioId), permissao: perm });
            if (r.deleted_at) {
                if (!r.accepted_at) eventos.push({ tipo: 'convite_recusado', em: r.deleted_at, por: pessoa(r.deleted_by), permissao: perm });
                else if (r.deleted_by === usuarioId) eventos.push({ tipo: 'saiu', em: r.deleted_at, por: pessoa(usuarioId), permissao: perm });
                else eventos.push({ tipo: 'revogado', em: r.deleted_at, por: pessoa(r.deleted_by), permissao: perm });
            }
        }
        // Entradas e saídas do grupo, derivadas: membro = ao menos um acesso
        // aceito e não revogado. Cada vez que esse número passa de 0 para 1 é
        // uma entrada (a primeira) ou uma volta; de 1 para 0, uma saída.
        const marcos: { em: Date; delta: number; porSi: boolean; por: ReturnType<typeof pessoa> }[] = [];
        for (const r of rows) {
            if (!r.accepted_at) continue;
            marcos.push({ em: r.accepted_at, delta: +1, porSi: true, por: pessoa(usuarioId) });
            if (r.deleted_at) marcos.push({ em: r.deleted_at, delta: -1, porSi: r.deleted_by === usuarioId, por: pessoa(r.deleted_by) });
        }
        marcos.sort((a, b) => a.em.getTime() - b.em.getTime() || b.delta - a.delta);
        let ativos = 0; let entradas = 0;
        for (const m of marcos) {
            const antes = ativos;
            ativos += m.delta;
            if (antes === 0 && ativos === 1) { entradas++; eventos.push({ tipo: entradas === 1 ? 'entrou' : 'voltou', em: m.em, por: null, permissao: null }); }
            if (antes === 1 && ativos === 0) eventos.push({ tipo: m.porSi ? 'saiu' : 'removido_do_grupo', em: m.em, por: m.por, permissao: null });
        }
        // 'saiu' por permissão + 'saiu' do grupo no mesmo instante: fica só o do grupo.
        const saidas = new Set(eventos.filter((e) => e.tipo === 'saiu' && e.permissao === null).map((e) => e.em.getTime()));
        const lista = eventos.filter((e) => !(e.tipo === 'saiu' && e.permissao !== null && saidas.has(e.em.getTime())));
        // Mais recente primeiro; no mesmo instante, a permissão antes do que
        // ela causou no grupo (concedido → entrou; revogado → saiu), lido de
        // baixo para cima na tela.
        const ordem: Record<Evento['tipo'], number> = { criou_grupo: 0, convite: 0, concedido: 0, aceito: 1, revogado: 2, convite_recusado: 2, saiu: 2, entrou: 3, voltou: 3, removido_do_grupo: 3 };
        const peso = (e: Evento) => (e.tipo === 'saiu' && e.permissao === null ? 3 : ordem[e.tipo]);
        lista.sort((a, b) => b.em.getTime() - a.em.getTime() || peso(b) - peso(a));
        const membroAtual = ehCriador || rows.some((r) => !r.deleted_at && !!r.accepted_at);
        return { usuario: pessoa(usuarioId), criador: ehCriador, membro_atual: membroAtual, eventos: lista };
    }

    /**
     * Quem já passou pelo grupo e não está mais (2026-10-22): teve acesso
     * aceito e hoje não tem nenhum ativo. Com a data da última saída e quem a
     * fez, para a gestora consultar o histórico de quem saiu. Quem lê: quem gerencia.
     */
    static async exMembros(viewerId: string, grupoId: string) {
        await GrupoAuthService.assertCanManage(viewerId, grupoId);
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        if (!grupo) throw new NotFoundError('Grupo');
        const rows = await prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
            where: { grupo_id: grupoId, accepted_at: { not: null } },
            select: { usuario_id: true, deleted_at: true, deleted_by: true },
        });
        const porUsuario = new Map<string, { ativo: boolean; ultimaSaida: Date | null; porSi: boolean }>();
        for (const r of rows) {
            if (r.usuario_id === grupo.created_by) continue;
            const e = porUsuario.get(r.usuario_id) ?? { ativo: false, ultimaSaida: null, porSi: false };
            if (!r.deleted_at) e.ativo = true;
            else if (!e.ultimaSaida || r.deleted_at > e.ultimaSaida) { e.ultimaSaida = r.deleted_at; e.porSi = r.deleted_by === r.usuario_id; }
            porUsuario.set(r.usuario_id, e);
        }
        const ids = [...porUsuario.entries()].filter(([, e]) => !e.ativo).map(([id]) => id);
        if (ids.length === 0) return [];
        const perfis = await prisma.usuario.findMany({
            where: { id: { in: ids } },
            select: { id: true, email: true, username_slug: true, deleted: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } },
        });
        return perfis
            .map((p) => ({
                id: p.id, email: p.deleted ? null : p.email, username_slug: p.username_slug, nome: p.usuario_nomes[0]?.nome ?? null, conta_apagada: p.deleted,
                saiu_em: porUsuario.get(p.id)!.ultimaSaida, saiu_por_si: porUsuario.get(p.id)!.porSi,
            }))
            .sort((a, b) => (b.saiu_em?.getTime() ?? 0) - (a.saiu_em?.getTime() ?? 0));
    }

    static async listMembers(viewerId: string, grupoId: string) {
        await GrupoAuthService.assertCanView(viewerId, grupoId);
        // Managers see everything (they run the roster). Plain members see who
        // holds which role — governance is public inside the grupo — but not
        // e-mails (name + public slug is enough to find someone) and not
        // people who haven't accepted an invitation yet (not members).
        const gerente = await GrupoAuthService.canManage(viewerId, grupoId);

        const grupo = await prisma.grupo.findUnique({
            where: { id: grupoId },
            select: {
                created_by: true,
                criador: {
                    select: {
                        id: true,
                        email: true,
                        username_slug: true,
                        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                        // Current avatar + bio — the "Nosso perfil" member cards
                        // render these like the public user directory does.
                        usuario_imagens: {
                            where: { on_display: true, imagem: { deleted: false } },
                            orderBy: { timestamp: 'desc' },
                            take: 1,
                            select: { imagem: { select: { imagem_url: true } } },
                        },
                        usuario_bios: { orderBy: { created_at: 'desc' }, take: 1, select: { bio: true } },
                    },
                },
                grupo_funcionalidades: {
                    where: { deleted_at: null },
                    orderBy: { granted_at: 'desc' },
                    select: {
                        id: true,
                        granted_at: true,
                        granted_by: true,
                        accepted_at: true,
                        funcionalidade: { select: { id: true, funcionalidade: true } },
                        acesso: { select: { id: true, acesso: true } },
                        usuario: {
                            select: {
                                id: true,
                                email: true,
                                username_slug: true,
                                usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                                usuario_imagens: {
                                    where: { on_display: true, imagem: { deleted: false } },
                                    orderBy: { timestamp: 'desc' },
                                    take: 1,
                                    select: { imagem: { select: { imagem_url: true } } },
                                },
                                usuario_bios: { orderBy: { created_at: 'desc' }, take: 1, select: { bio: true } },
                            },
                        },
                    },
                },
            },
        });
        if (!grupo) throw new NotFoundError('Grupo');

        // Group grants by user
        const byUserId = new Map<string, {
            id: string;
            email: string;
            nome: string | null;
            username_slug: string | null;
            avatar_url: string | null;
            bio: string | null;
            is_creator: boolean;
            /** True while the user has ONLY pending grants (invite not answered). */
            pending: boolean;
            /** D42: pessoa do grupo sem conta — `id` é o id da pessoa, não de usuario. */
            sem_conta: boolean;
            /** Pessoa do grupo. Desde 2026-10-26 vem para TODO membro (a linha vinculada à conta). */
            pessoa_id: string | null;
            /** 2026-10-26: pode ser vinculada como produtora de um anúncio. */
            produtora_autorizada: boolean;
            /** Chave Pix da pessoa sem conta — só para quem gerencia ou vê o financeiro. */
            pix_key?: string | null;
            grants: Array<{
                id: string;
                funcionalidade: { id: string; funcionalidade: string };
                acesso: { id: string; acesso: string };
                granted_at: Date;
                granted_by: string;
                pending: boolean;
            }>;
        }>();

        if (grupo.criador) {
            byUserId.set(grupo.criador.id, {
                id: grupo.criador.id,
                email: grupo.criador.email,
                nome: grupo.criador.usuario_nomes[0]?.nome ?? null,
                username_slug: grupo.criador.username_slug,
                avatar_url: grupo.criador.usuario_imagens[0]?.imagem?.imagem_url ?? null,
                bio: grupo.criador.usuario_bios[0]?.bio ?? null,
                is_creator: true,
                pending: false,
                sem_conta: false,
                pessoa_id: null,
                produtora_autorizada: false,
                grants: [],
            });
        }

        for (const g of grupo.grupo_funcionalidades) {
            const u = g.usuario;
            const pending = g.accepted_at === null;
            const entry = byUserId.get(u.id) ?? {
                id: u.id,
                email: u.email,
                nome: u.usuario_nomes[0]?.nome ?? null,
                username_slug: u.username_slug,
                avatar_url: u.usuario_imagens[0]?.imagem?.imagem_url ?? null,
                bio: u.usuario_bios[0]?.bio ?? null,
                is_creator: u.id === grupo.created_by,
                pending: true,
                sem_conta: false,
                pessoa_id: null,
                produtora_autorizada: false,
                grants: [],
            };
            entry.grants.push({
                id: g.id,
                funcionalidade: g.funcionalidade,
                acesso: g.acesso,
                granted_at: g.granted_at,
                granted_by: g.granted_by,
                pending,
            });
            // A member is "pending" only while every grant is pending.
            entry.pending = entry.pending && pending && !entry.is_creator;
            byUserId.set(u.id, entry);
        }

        // D42: pessoas sem conta entram no quadro para todo membro (governança
        // e produção são coletivas), sem e-mail nem perfil — não há conta.
        // A chave Pix acompanha a linha para quem gerencia ou vê o financeiro
        // (mesma regra de GET …/pessoas): é dado de repasse, não de quadro.
        // Cada membro com conta tem a própria linha em grupo_pessoa (criada
        // aqui se faltar): é nela que mora "produtora autorizada" (2026-10-26).
        await GrupoPessoaService.garantirParaMembros(grupoId);
        const pessoasComConta = await prisma.grupoPessoa.findMany({
            where: { grupo_id: grupoId, deleted_at: null, usuario_id: { in: [...byUserId.keys()] } },
            select: { id: true, usuario_id: true, produtora_autorizada: true },
        });
        for (const p of pessoasComConta) {
            const m = p.usuario_id ? byUserId.get(p.usuario_id) : undefined;
            if (m) { m.pessoa_id = p.id; m.produtora_autorizada = p.produtora_autorizada; }
        }
        const comPix = gerente || (await GrupoAuthService.hasGrupoGrant(viewerId, grupoId, 'financeiro', 'visualizar'));
        const semConta = (await GrupoPessoaService.listarSemConta(grupoId, { comPix })).map((p) => ({
            id: p.id,
            email: '',
            nome: p.nome,
            username_slug: null as string | null,
            avatar_url: null as string | null,
            bio: null as string | null,
            is_creator: false,
            pending: false,
            sem_conta: true,
            pessoa_id: p.id,
            produtora_autorizada: p.produtora_autorizada,
            ...(comPix ? { pix_key: p.pix_key ?? null } : {}),
            grants: [] as Array<{ id: string; funcionalidade: { id: string; funcionalidade: string }; acesso: { id: string; acesso: string }; granted_at: Date; granted_by: string; pending: boolean }>,
        }));

        // Accepted members first (creator on top by construction), then invites.
        const lista = [...Array.from(byUserId.values()).sort((a, b) => Number(a.pending) - Number(b.pending)), ...semConta];
        // Convite ainda não aceito: nem a gestora vê e-mail e bio (A01-3) —
        // a pessoa não escolheu estar neste grupo.
        if (gerente) return lista.map((m) => (m.pending ? { ...m, email: '', bio: null } : m));
        return lista
            .filter((m) => !m.pending)
            .map((m) => ({ ...m, email: '', grants: m.grants.filter((g) => !g.pending) }));
    }

    /**
     * Search users for the "add member" picker. Requires a non-empty query
     * (positive lookup, not a directory dump). Excludes the grupo's creator
     * and users who already have active grants on this grupo (accepted or
     * pending — those show in the members list, where more grants are added
     * per row).
     */
    static async searchUsers(viewerId: string, grupoId: string, query: string) {
        await GrupoAuthService.assertCanManage(viewerId, grupoId);

        const trimmed = (query ?? '').trim();
        if (trimmed.length < 2) return [];

        // Como se encontra uma pessoa para convidar — sem transformar a busca
        // num extrator de e-mails (qualquer conta cria um grupo e passa em
        // assertCanManage; com `email contains` bastava repetir "@g", "a@",
        // ".com" para baixar e-mail, nome e id da base inteira):
        //   • e-mail COMPLETO → casamento exato (quem busca já sabe o e-mail);
        //   • @usuario        → casamento exato do @;
        //   • nome            → só perfis PÚBLICOS, a partir de 3 letras.
        // O e-mail nunca é procurado por pedaço e só volta inteiro para quem o
        // digitou inteiro; nos outros casos volta mascarado, o bastante para
        // distinguir homônimos.
        const ehEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed);
        const ehSlug = trimmed.startsWith('@') && trimmed.length > 2;
        if (!ehEmail && !ehSlug && trimmed.length < 3) return [];
        const criterio = ehEmail
            ? { email: { equals: trimmed, mode: 'insensitive' as const } }
            : ehSlug
            ? { username_slug: { equals: trimmed.slice(1), mode: 'insensitive' as const } }
            : { perfil_publico: true, usuario_nomes: { some: { nome: { contains: trimmed, mode: 'insensitive' as const } } } };

        const grupo = await prisma.grupo.findUnique({
            where: { id: grupoId },
            select: {
                created_by: true,
                grupo_funcionalidades: {
                    where: { deleted_at: null },
                    select: { usuario_id: true },
                },
            },
        });
        if (!grupo) throw new NotFoundError('Grupo');

        // 2026-10-22: quem já é membro APARECE, marcado (`membro: true`) — é
        // assim que se soma uma permissão a quem já está no grupo. Antes a
        // busca escondia os membros e a tela dizia "ninguém encontrado" para
        // um e-mail que existia. Só o criador fica de fora (já tem tudo).
        const membros = new Set<string>(grupo.grupo_funcionalidades.map((g) => g.usuario_id));
        const excluded = new Set<string>();
        if (grupo.created_by) excluded.add(grupo.created_by);

        const users = await prisma.usuario.findMany({
            where: {
                banned: false,
                deleted_at: null,
                id: excluded.size ? { notIn: Array.from(excluded) } : undefined,
                ...criterio,
            },
            select: {
                id: true,
                email: true,
                usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
            },
            take: 20,
            orderBy: { email: 'asc' },
        });

        const mascarar = (email: string) => {
            const [local, dominio] = email.split('@');
            return `${local.slice(0, 1)}•••@${dominio ?? ''}`;
        };
        return users.map((u) => ({
            id: u.id,
            email: ehEmail ? u.email : mascarar(u.email),
            nome: u.usuario_nomes[0]?.nome ?? null,
            membro: membros.has(u.id),
        }));
    }

    /**
     * Sucessão do criador (2026-10-22): quando quem criou o grupo sai, apaga a
     * conta ou morre, a coordenação (grupo.created_by) passa para a gestora
     * mais antiga com conta viva; sem gestora, para o membro aceito mais antigo,
     * que ganha `perfil / gerenciar` no ato. Avisa quem assume e as demais
     * gestoras. Devolve o id de quem assumiu, ou null se o grupo não tem mais
     * ninguém (fica como está — só a operadora da plataforma resolve).
     */
    static async sucederCriador(
        grupoId: string, criadorId: string, motivo: string,
        // Gravado na MESMA transação da troca de coordenação (ex.: revogar as
        // permissões de quem saiu): ou tudo entra, ou nada.
        junto?: (tx: Prisma.TransactionClient) => Promise<void>,
    ): Promise<string | null> {
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        if (!grupo || grupo.created_by !== criadorId) return null;
        let sucessor = (await GrupoAuthService.gestores(grupoId)).find((id) => id !== criadorId) ?? null;
        let concessao: { funcionalidade_id: string; acesso_id: string } | null = null;
        if (!sucessor) {
            const membro = await prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
                where: { grupo_id: grupoId, deleted_at: null, accepted_at: { not: null }, usuario_id: { not: criadorId }, usuario: { deleted: false, banned: false } },
                orderBy: { accepted_at: 'asc' },
                select: { usuario_id: true },
            });
            if (!membro) {
                console.warn(`[Grupo] ${grupoId} ficou sem ninguém para administrar (criador ${criadorId} ${motivo})`);
                return null;
            }
            sucessor = membro.usuario_id;
            const [f, a] = await Promise.all([
                prisma.funcionalidade.findUnique({ where: { funcionalidade: 'perfil' }, select: { id: true } }),
                prisma.acesso.findUnique({ where: { acesso: 'gerenciar' }, select: { id: true } }),
            ]);
            if (f && a) concessao = { funcionalidade_id: f.id, acesso_id: a.id };
        }
        const novoCriador = sucessor;
        // Uma transação só: a permissão da sucessora, a troca de
        // `grupo.created_by` e o que o chamador pediu junto. Eram gravações
        // soltas; uma queda no meio deixava a coordenação trocada com a antiga
        // ainda com as permissões, ou a permissão criada sem a troca.
        await prisma.$transaction(async (tx) => {
            if (concessao) {
                await tx.grupoUsuarioFuncionalidadeAcesso.create({
                    // Sem accepted_at explícito: o DEFAULT do banco iguala às duas
                    // colunas (concessão direta, já aceita), como as demais.
                    data: { grupo_id: grupoId, usuario_id: novoCriador, ...concessao, granted_by: criadorId },
                });
            }
            // Só troca se o criador ainda é quem lemos (duas saídas juntas).
            const { count } = await tx.grupo.updateMany({ where: { id: grupoId, created_by: criadorId }, data: { created_by: novoCriador } });
            if (count === 0) throw new ValidationError('A coordenação do grupo mudou agora há pouco — atualize a tela');
            if (junto) await junto(tx);
        });
        console.log(`[Grupo] ${grupoId}: coordenação passou de ${criadorId} para ${sucessor} (criador ${motivo})`);
        const nome = await this.grupoNome(grupoId);
        await NotificacaoService.emit({
            usuarioId: sucessor, tipo: 'grupo_coordenacao_assumida',
            titulo: `Você passou a responder por ${nome}`,
            corpo: `Quem criou o grupo ${motivo}. A coordenação passou para você, a gestora mais antiga: responder pelo grupo, as permissões e a autorização de venda.`,
            refTipo: 'grupo', refId: grupoId, grupoId,
        });
        for (const id of await GrupoAuthService.gestores(grupoId)) {
            if (id === sucessor) continue;
            await NotificacaoService.emit({
                usuarioId: id, tipo: 'grupo_coordenacao_assumida',
                titulo: `${nome} tem nova coordenação`,
                corpo: `Quem criou o grupo ${motivo}; a coordenação passou para a gestora mais antiga.`,
                refTipo: 'grupo', refId: grupoId, grupoId,
            });
        }
        return sucessor;
    }

    /** Latest display name of the grupo, for notification copy. */
    private static async grupoNome(grupoId: string): Promise<string> {
        const row = await prisma.grupoNome.findFirst({
            where: { grupo_id: grupoId },
            orderBy: { created_at: 'desc' },
            select: { nome: true },
        });
        return row?.nome ?? 'um grupo';
    }

    static async grantAccess(input: GrantInput) {
        const { granterId, grupoId, targetUserId, funcionalidadeId, acessoId } = input;
        await GrupoAuthService.assertCanManage(granterId, grupoId);

        const [funcionalidade, acesso, target, grupoRow] = await Promise.all([
            prisma.funcionalidade.findUnique({ where: { id: funcionalidadeId }, select: { id: true, funcionalidade: true } }),
            prisma.acesso.findUnique({ where: { id: acessoId }, select: { id: true, acesso: true } }),
            prisma.usuario.findUnique({ where: { id: targetUserId }, select: { id: true, email: true, banned: true, deleted_at: true } }),
            prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } }),
        ]);
        if (!funcionalidade) throw new NotFoundError('Funcionalidade');
        if (!acesso) throw new NotFoundError('Acesso');
        this.assertGrantable(funcionalidade.funcionalidade, acesso.acesso);
        if (funcionalidade.funcionalidade === 'compras' && !compraPorGrupoAtiva()) {
            throw new ValidationError('A compra em nome de grupo está desligada: o acesso "Compras do grupo" não pode ser concedido.');
        }
        if (!target || target.banned || target.deleted_at) throw new NotFoundError('Usuário');
        if (grupoRow?.created_by === targetUserId) {
            throw new ConflictError('Quem criou o grupo já tem acesso total — não precisa de permissões.');
        }

        // 2026-10-22: `perfil / gerenciar` deixou de ser exclusividade do
        // criador. Quem administra o grupo (assertCanManage acima) concede o
        // acesso total a outra pessoa — é assim que um grupo sobrevive à falta
        // de quem o criou. O que segura o abuso é a regra espelho em
        // revokeAccess: a última gestora não pode ser removida.

        const existing = await prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
            where: {
                grupo_id: grupoId,
                usuario_id: targetUserId,
                funcionalidade_id: funcionalidadeId,
                acesso_id: acessoId,
                deleted_at: null,
            },
            select: { id: true },
        });
        if (existing) {
            throw new ConflictError(
                `Este usuário já possui a permissão "${funcionalidade.funcionalidade} / ${acesso.acesso}" neste grupo.`,
            );
        }

        // First grant for a non-member becomes a *pending invitation*
        // (accepted_at NULL): the invitee sees it in /grupos and only joins —
        // and appears as a member — after accepting (LGPD-friendly consent
        // step). Grants to someone who is already a member apply immediately.
        // While an invite is still unanswered, further grants stay pending too
        // (they all get accepted together).
        const acceptedGrant = await prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
            where: { grupo_id: grupoId, usuario_id: targetUserId, deleted_at: null, accepted_at: { not: null } },
            select: { id: true },
        });
        const isMember = acceptedGrant !== null;
        const hadPending = !isMember && (await prisma.grupoUsuarioFuncionalidadeAcesso.count({
            where: { grupo_id: grupoId, usuario_id: targetUserId, deleted_at: null, accepted_at: null },
        })) > 0;

        let created;
        try {
            created = await prisma.grupoUsuarioFuncionalidadeAcesso.create({
                data: {
                    grupo_id: grupoId,
                    usuario_id: targetUserId,
                    funcionalidade_id: funcionalidadeId,
                    acesso_id: acessoId,
                    granted_by: granterId,
                    accepted_at: isMember ? new Date() : null,
                },
                select: {
                    id: true,
                    granted_at: true,
                    accepted_at: true,
                    funcionalidade: { select: { id: true, funcionalidade: true } },
                    acesso: { select: { id: true, acesso: true } },
                    // Sem e-mail (A01-3): convidar um id qualquer não pode
                    // devolver o e-mail da pessoa convidada.
                    usuario: { select: { id: true } },
                },
            });
        } catch (e: any) {
            // uq_grupo_grant_ativo — two concurrent grants of the same pair.
            if (e?.code === 'P2002') {
                throw new ConflictError(
                    `Este usuário já possui a permissão "${funcionalidade.funcionalidade} / ${acesso.acesso}" neste grupo.`,
                );
            }
            throw e;
        }

        // Tell the person. Best-effort (emit swallows failures). A brand-new
        // invite says "convite"; extra grants on an unanswered invite stay
        // quiet (the first notification already points at /grupos); grants to
        // an existing member name the permission.
        const nome = await this.grupoNome(grupoId);
        const par = this.rotulo(funcionalidade.funcionalidade, acesso.acesso);
        if (isMember) {
            await NotificacaoService.emit({
                usuarioId: targetUserId,
                tipo: 'grupo_permissao_concedida',
                titulo: `Nova permissão em ${nome}`,
                corpo: `Você agora tem "${par}" no grupo ${nome}.`,
                refTipo: 'grupo',
                refId: grupoId,
                grupoId: grupoId,
                createdBy: granterId,
            });
        } else if (!hadPending) {
            await NotificacaoService.emit({
                usuarioId: targetUserId,
                tipo: 'grupo_convite',
                titulo: `Convite para o grupo ${nome}`,
                corpo: `Agora você pode fazer parte do grupo ${nome}, com o acesso "${par}". Toque para ver o convite e aceitar ou recusar.`,
                refTipo: 'grupo_convite',
                refId: grupoId,
                grupoId: grupoId,
                createdBy: granterId,
            });
        }

        return { ...created, pending: created.accepted_at === null };
    }

    // ── Invitations (pending first-time grants) ─────────────────────────────
    /**
     * Pending invitations for the user, grouped by grupo — each carries the
     * grupo's name, who invited, and the offered permissions.
     */
    static async listMyInvites(userId: string) {
        const rows = await prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
            where: { usuario_id: userId, deleted_at: null, accepted_at: null },
            orderBy: { granted_at: 'asc' },
            select: {
                id: true,
                granted_at: true,
                granted_by: true,
                grupo: {
                    select: {
                        id: true,
                        username_slug: true,
                        is_vendedor: true,
                        grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
                granter: {
                    select: {
                        email: true,
                        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
                funcionalidade: { select: { funcionalidade: true } },
                acesso: { select: { acesso: true } },
            },
        });

        const byGrupo = new Map<string, {
            grupo_id: string;
            grupo_nome: string | null;
            grupo_slug: string | null;
            /** Grupo que vende: o convite mostra o aviso de repasse (Termos 7.4–7.8). */
            grupo_is_vendedor: boolean;
            convidado_por: string | null;
            granted_at: Date;
            permissoes: { funcionalidade: string; acesso: string }[];
        }>();
        for (const r of rows) {
            let inv = byGrupo.get(r.grupo.id);
            if (!inv) {
                inv = {
                    grupo_id: r.grupo.id,
                    grupo_nome: r.grupo.grupo_nomes[0]?.nome ?? null,
                    grupo_slug: r.grupo.username_slug,
                    grupo_is_vendedor: r.grupo.is_vendedor,
                    convidado_por: r.granter.usuario_nomes[0]?.nome ?? r.granter.email,
                    granted_at: r.granted_at,
                    permissoes: [],
                };
                byGrupo.set(r.grupo.id, inv);
            }
            inv.permissoes.push({
                funcionalidade: r.funcionalidade.funcionalidade,
                acesso: r.acesso.acesso,
            });
        }
        return [...byGrupo.values()];
    }

    /** Who to tell when an invite is answered: the inviter(s) of the pending rows. */
    private static async invitersOf(userId: string, grupoId: string): Promise<string[]> {
        const rows = await prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
            where: { grupo_id: grupoId, usuario_id: userId, deleted_at: null, accepted_at: null },
            select: { granted_by: true },
        });
        return [...new Set(rows.map((r) => r.granted_by))];
    }

    private static async nomeDoUsuario(userId: string): Promise<string> {
        const u = await prisma.usuario.findUnique({
            where: { id: userId },
            select: { email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } },
        });
        return u?.usuario_nomes[0]?.nome ?? u?.email ?? 'Alguém';
    }

    /** Accept every pending grant this user has on the grupo. */
    static async acceptInvite(userId: string, grupoId: string) {
        const inviters = await this.invitersOf(userId, grupoId);
        const result = await prisma.grupoUsuarioFuncionalidadeAcesso.updateMany({
            where: { grupo_id: grupoId, usuario_id: userId, deleted_at: null, accepted_at: null },
            data: { accepted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Convite');
        const [nome, quem] = await Promise.all([this.grupoNome(grupoId), this.nomeDoUsuario(userId)]);
        for (const inviterId of inviters) {
            await NotificacaoService.emit({
                usuarioId: inviterId,
                tipo: 'grupo_convite_aceito',
                titulo: `${quem} entrou em ${nome}`,
                corpo: `${quem} aceitou o convite para o grupo ${nome}.`,
                refTipo: 'grupo',
                refId: grupoId,
                grupoId: grupoId,
                createdBy: userId,
            });
        }
        return { accepted: result.count };
    }

    /** Decline: soft-delete every pending grant this user has on the grupo. */
    static async declineInvite(userId: string, grupoId: string) {
        const inviters = await this.invitersOf(userId, grupoId);
        const result = await prisma.grupoUsuarioFuncionalidadeAcesso.updateMany({
            where: { grupo_id: grupoId, usuario_id: userId, deleted_at: null, accepted_at: null },
            data: { deleted_at: new Date(), deleted_by: userId },
        });
        if (result.count === 0) throw new NotFoundError('Convite');
        const [nome, quem] = await Promise.all([this.grupoNome(grupoId), this.nomeDoUsuario(userId)]);
        for (const inviterId of inviters) {
            await NotificacaoService.emit({
                usuarioId: inviterId,
                tipo: 'grupo_convite_recusado',
                titulo: `${quem} recusou o convite de ${nome}`,
                corpo: `${quem} não aceitou o convite para o grupo ${nome}.`,
                refTipo: 'grupo',
                refId: grupoId,
                grupoId: grupoId,
                createdBy: userId,
            });
        }
        return { declined: result.count };
    }

    /**
     * Leave the grupo: soft-revoke every active grant (accepted or pending) the
     * user holds on it. The creator cannot leave — their power is not a row,
     * and a grupo without a creator has no one to manage it.
     */
    static async leave(userId: string, grupoId: string) {
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        if (!grupo) throw new NotFoundError('Grupo');
        if (grupo.created_by === userId) {
            // 2026-10-22: o criador sai se houver outra gestora — a coordenação
            // passa para ela (a mais antiga). Sozinho, não: o grupo ficaria órfão.
            let revoked = 0;
            const sucessor = await this.sucederCriador(grupoId, userId, 'saiu do grupo', async (tx) => {
                const result = await tx.grupoUsuarioFuncionalidadeAcesso.updateMany({
                    where: { grupo_id: grupoId, usuario_id: userId, deleted_at: null },
                    data: { deleted_at: new Date(), deleted_by: userId },
                });
                revoked = result.count;
            });
            if (!sucessor) {
                throw new ForbiddenError('Você é a única pessoa que administra este grupo. Conceda "perfil / gerenciar" a outra pessoa antes de sair.');
            }
            return { revoked, sucessor };
        }
        const result = await prisma.grupoUsuarioFuncionalidadeAcesso.updateMany({
            where: { grupo_id: grupoId, usuario_id: userId, deleted_at: null },
            data: { deleted_at: new Date(), deleted_by: userId },
        });
        if (result.count === 0) throw new NotFoundError('Grupo');
        // Tell the creator — the one person who is always there to notice.
        if (grupo.created_by) {
            const [nome, quem] = await Promise.all([this.grupoNome(grupoId), this.nomeDoUsuario(userId)]);
            await NotificacaoService.emit({
                usuarioId: grupo.created_by,
                tipo: 'grupo_membro_saiu',
                titulo: `${quem} saiu de ${nome}`,
                corpo: `${quem} deixou o grupo ${nome}.`,
                refTipo: 'grupo',
                refId: grupoId,
                grupoId: grupoId,
                createdBy: userId,
            });
        }
        return { revoked: result.count };
    }

    // ── "Knock": a member asks the managers for a permission ──────────────
    /** Managers of the grupo = creator + accepted `perfil / gerenciar` holders. */
    private static async gestoresDe(grupoId: string): Promise<string[]> {
        return GrupoAuthService.usuariosComGrant(grupoId, 'perfil', 'gerenciar');
    }

    private static readonly PEDIDO_JANELA_DIAS = 7;
    /** The Nossas entregas surface, knockable as one thing (see pedirAcesso). */
    static readonly SUPERFICIE_ENTREGAS = 'entregas';

    /**
     * Funcionalidades this member asked for in the last PEDIDO_JANELA_DIAS —
     * so the modal shows "já pedido" instead of a second button. Derived from
     * the notifications the request produced (no extra table for a knock).
     */
    static async pedidosRecentes(userId: string, grupoId: string): Promise<string[]> {
        await GrupoAuthService.assertCanView(userId, grupoId);
        const desde = new Date(Date.now() - this.PEDIDO_JANELA_DIAS * 24 * 60 * 60 * 1000);
        const rows = await prisma.notificacao.findMany({
            where: { tipo: 'grupo_pedido_acesso', created_by: userId, ref_id: grupoId, created_at: { gte: desde } },
            select: { dados: true },
        });
        const funcs = new Set<string>();
        for (const r of rows) {
            const f = (r.dados as any)?.funcionalidade;
            if (typeof f === 'string') funcs.add(f);
        }
        return [...funcs];
    }

    /**
     * A member (any accepted grant, or the creator — who never needs it) asks
     * for access to a funcionalidade. Notifies every manager once; a repeat
     * within the window is answered with `ja_pedido: true` and sends nothing —
     * the knock is a signal, not a channel for nagging.
     */
    static async pedirAcesso(userId: string, grupoId: string, funcionalidade: string) {
        await GrupoAuthService.assertCanView(userId, grupoId);
        // "entregas" is a SURFACE (the Nossas entregas tab), not a funcionalidade:
        // it sits over entrega_local / entrega_correios / entrega_retirada. One
        // knock for the surface — the manager picks which method(s) to grant —
        // rather than three notifications per gestor for a single request.
        const superficieEntregas = funcionalidade === this.SUPERFICIE_ENTREGAS;
        if (!superficieEntregas && !GRUPO_GRANT_MATRIX[funcionalidade]) {
            throw new ValidationError(`"${funcionalidade}" não é uma funcionalidade de grupo.`);
        }
        const gestores = (await this.gestoresDe(grupoId)).filter((id) => id !== userId);
        if (gestores.length === 0) throw new NotFoundError('Gestor do grupo');
        if ((await this.pedidosRecentes(userId, grupoId)).includes(funcionalidade)) {
            return { enviado: false, ja_pedido: true, gestores: gestores.length };
        }
        const [nome, quem] = await Promise.all([this.grupoNome(grupoId), this.nomeDoUsuario(userId)]);
        const titulo = superficieEntregas
            ? `${quem} pediu para registrar entregas`
            : `${quem} pediu acesso a ${this.rotuloFuncionalidade(funcionalidade)}`;
        const corpo = superficieEntregas
            ? `${quem} pediu permissão para registrar entregas do grupo ${nome} (Delivery, Correios ou retirada). Conceda na página do grupo, em Membros — "entregar" no(s) tipo(s) que a pessoa faz.`
            : `${quem} pediu permissão em "${this.rotuloFuncionalidade(funcionalidade)}" no grupo ${nome}. Conceda na página do grupo, em Membros.`;
        for (const gestorId of gestores) {
            await NotificacaoService.emit({
                usuarioId: gestorId,
                tipo: 'grupo_pedido_acesso',
                titulo,
                corpo,
                refTipo: 'grupo',
                refId: grupoId,
                grupoId: grupoId,
                dados: { funcionalidade, solicitante_id: userId },
                createdBy: userId,
            });
        }
        return { enviado: true, ja_pedido: false, gestores: gestores.length };
    }

    /**
     * Soft-revoke a single grant by id. The grant must belong to the grupo.
     * Revoking a pending grant cancels the invitation (or part of it).
     *
     * `perfil / gerenciar` may only be revoked by the creator or a root admin:
     * a manager can neither demote a peer manager nor lock themselves out.
     */
    static async revokeAccess(revokerId: string, grupoId: string, grantId: string) {
        await GrupoAuthService.assertCanManage(revokerId, grupoId);

        if (!grantId) throw new ValidationError('grantId é obrigatório');

        const grant = await prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
            where: { id: grantId, grupo_id: grupoId, deleted_at: null },
            select: {
                usuario_id: true,
                accepted_at: true,
                funcionalidade: { select: { funcionalidade: true } },
                acesso: { select: { acesso: true } },
            },
        });
        if (!grant) throw new NotFoundError('Permissão');

        // 2026-10-22: qualquer gestora remove `perfil / gerenciar` (o próprio
        // inclusive), MENOS quando isso deixaria o grupo sem ninguém vivo para
        // administrá-lo. O criador conta enquanto a conta dele existir.
        const ehGestao = this.isPerfilGerenciar(grant.funcionalidade.funcionalidade, grant.acesso.acesso) && grant.accepted_at !== null;
        const result = await prisma.$transaction(async (tx) => {
            if (ehGestao) {
                // Trava a linha do grupo ANTES de contar as gestoras: duas
                // gestoras tirando a permissão uma da outra no mesmo instante
                // contavam "ainda sobra uma" as duas, e o grupo ficava sem
                // ninguém. Com a trava, a segunda só conta depois que a
                // primeira terminou (a contagem lê o que já foi confirmado).
                await tx.$queryRaw`SELECT id FROM grupo WHERE id = ${grupoId}::uuid FOR NO KEY UPDATE`;
                const restantes = (await GrupoAuthService.gestores(grupoId, tx)).filter((id) => id !== grant.usuario_id);
                if (restantes.length === 0) {
                    throw new ForbiddenError(
                        grant.usuario_id === revokerId
                            ? 'Você é a única pessoa que administra este grupo. Conceda "perfil / gerenciar" a outra pessoa antes de remover o seu.'
                            : 'Esta é a única pessoa que administra o grupo — conceda "perfil / gerenciar" a outra antes de remover.',
                    );
                }
            }
            return tx.grupoUsuarioFuncionalidadeAcesso.updateMany({
                where: { id: grantId, grupo_id: grupoId, deleted_at: null },
                data: { deleted_at: new Date(), deleted_by: revokerId },
            });
        });
        if (result.count === 0) throw new NotFoundError('Permissão');

        // Tell the person — unless they revoked it themselves or it was an
        // unanswered invite (nothing was ever theirs to lose).
        if (grant.usuario_id !== revokerId && grant.accepted_at !== null) {
            const nome = await this.grupoNome(grupoId);
            await NotificacaoService.emit({
                usuarioId: grant.usuario_id,
                tipo: 'grupo_permissao_revogada',
                titulo: `Permissão removida em ${nome}`,
                corpo: `Sua permissão "${this.rotulo(grant.funcionalidade.funcionalidade, grant.acesso.acesso)}" no grupo ${nome} foi removida.`,
                refTipo: 'grupo',
                refId: grupoId,
                grupoId: grupoId,
                createdBy: revokerId,
            });
        }
    }
}
