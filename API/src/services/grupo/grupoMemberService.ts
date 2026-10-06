import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ConflictError, ForbiddenError } from '../../middleware/errorHandler';
import { GrupoAuthService } from './grupoAuthService';
import { GrupoPessoaService } from './grupoPessoaService';
import { NotificacaoService } from '../marketplace/notificacaoService';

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
 * `seguranca`, `compliance`, `moderacao`, `planta_admin`, `revisor_botanico`
 * are platform-scoped and never group-grantable.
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
        if (this.isPerfilGerenciar(funcionalidade, acesso)) return 'gestão do grupo (acesso total)';
        return `${funcionalidade} / ${acesso}`;
    }

    /** Nome humano da funcionalidade no PEDIDO de acesso ("compras" → "Compras do grupo").
     *  As etiquetas de permissão continuam "funcionalidade / acesso" (é o par que se concede). */
    static rotuloFuncionalidade(funcionalidade: string): string {
        const NOMES: Record<string, string> = {
            compras: 'Compras do grupo', produtos: 'Mercado do grupo', producao: 'Produção do grupo',
            financeiro: 'Finanças do grupo', perfil: 'gestão do grupo',
            entrega_local: 'Entregas na cidade', entrega_correios: 'Postagens nos Correios', entrega_retirada: 'Retiradas no local',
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
        return GROUP_FUNCIONALIDADES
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
            pessoa_id: string | null;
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
            ...(comPix ? { pix_key: p.pix_key ?? null } : {}),
            grants: [] as Array<{ id: string; funcionalidade: { id: string; funcionalidade: string }; acesso: { id: string; acesso: string }; granted_at: Date; granted_by: string; pending: boolean }>,
        }));

        // Accepted members first (creator on top by construction), then invites.
        const lista = [...Array.from(byUserId.values()).sort((a, b) => Number(a.pending) - Number(b.pending)), ...semConta];
        if (gerente) return lista;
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

        const excluded = new Set<string>(grupo.grupo_funcionalidades.map((g) => g.usuario_id));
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
        }));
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
        if (!target || target.banned || target.deleted_at) throw new NotFoundError('Usuário');
        if (grupoRow?.created_by === targetUserId) {
            throw new ConflictError('Quem criou o grupo já tem acesso total — não precisa de permissões.');
        }

        // The super-grant is minted only by the creator / root admin. A manager
        // holding perfil/gerenciar can do everything else, but not create peers.
        if (this.isPerfilGerenciar(funcionalidade.funcionalidade, acesso.acesso)) {
            const isCreator = grupoRow?.created_by === granterId;
            if (!isCreator && !(await GrupoAuthService.isRootAdmin(granterId))) {
                throw new ForbiddenError('Só quem criou o grupo pode conceder "perfil / gerenciar".');
            }
        }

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
                    usuario: { select: { id: true, email: true } },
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
                corpo: `Você foi convidado(a) para participar de ${nome} com "${par}". Aceite ou recuse em Perfil → Meus grupos.`,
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
            throw new ForbiddenError('Quem criou o grupo não pode sair dele.');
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
            ? `${quem} pediu permissão para registrar entregas do grupo ${nome} (entrega na cidade, Correios ou retirada). Conceda na página do grupo, em Membros — "entregar" no(s) tipo(s) que a pessoa faz.`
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

        if (this.isPerfilGerenciar(grant.funcionalidade.funcionalidade, grant.acesso.acesso)) {
            const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
            const isCreator = grupo?.created_by === revokerId;
            if (!isCreator && !(await GrupoAuthService.isRootAdmin(revokerId))) {
                throw new ForbiddenError(
                    grant.usuario_id === revokerId
                        ? 'Você não pode remover a própria permissão "perfil / gerenciar" — peça a quem criou o grupo.'
                        : 'Só quem criou o grupo pode remover "perfil / gerenciar" de alguém.',
                );
            }
        }

        const result = await prisma.grupoUsuarioFuncionalidadeAcesso.updateMany({
            where: { id: grantId, grupo_id: grupoId, deleted_at: null },
            data: { deleted_at: new Date(), deleted_by: revokerId },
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
