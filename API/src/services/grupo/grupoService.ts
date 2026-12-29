import { NotificacaoService } from '../marketplace/notificacaoService';
import { prisma } from '../../prismaClient';
import { MelhorEnvioService } from '../marketplace/melhorEnvioService';
import { normalizarChavePix } from '../../utils/chavePix';
import { FiscalService } from '../fiscal/fiscalService';
import { AppError, ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { exigirSenhaAtual } from '../security/confirmacaoDeSenha';
import { RotaService } from '../marketplace/rotaService';
import { GrupoAuthService } from './grupoAuthService';
import { ehGrupoPlataforma, grupoPlataformaId } from './plataforma';
import { assertSlugAvailable } from '../../utils/slugValidation';
import { buildHorariosPatch, HorariosInput } from '../../utils/horarioComercial';
import { parseEntregaCidades, replaceEntregaCidades } from '../marketplace/marketplaceUtils';
import { GrupoRepasseService } from '../marketplace/grupoRepasseService';
import { validarCiclo, oQueFaltaNoPar } from '../../utils/repasseCiclo';

const PIX_KEY_TYPES = new Set(['cpf', 'cnpj', 'email', 'telefone', 'aleatoria']);

interface CreateGrupoInput {
    nome: string;
    slug?: string;
    cnpj?: string;
    pix_key?: string;
    pix_key_type?: string;
    is_vendedor?: boolean;
    // perfil_publico não entra na criação: o grupo nasce visível (default do
    // banco) e a privacidade se ajusta depois, na edição.
    // D53: dia do repasse (obrigatório para anunciar; pode vir na criação).
    repasse_ciclo?: string | null;
    repasse_dia?: number | null;
}

interface UpdateGrupoInput {
    slug?: string | null;
    cnpj?: string | null;
    pix_key?: string | null;
    pix_key_type?: string | null;
    /** A04-1: senha de quem troca uma chave Pix que já existe. */
    senhaAtual?: string | null;
    /** D167: senha já conferida na confirmação em duas etapas desta sessão (vem do controller, nunca do corpo). */
    senhaConfirmada?: boolean;
    is_vendedor?: boolean;
    perfil_publico?: boolean;
    /** D116: anúncios do grupo no catálogo lido por outras feirinhas. */
    anuncios_viajam?: boolean;
    // D53: dia do repasse — os dois juntos (null nos dois = sem ciclo).
    repasse_ciclo?: string | null;
    repasse_dia?: number | null;
    /** Taxa fixa da entrega local (null = não oferece; 0 = grátis). */
    entrega_local_valor?: number | null;
    /** R$ por km de rota, somado à taxa (null ou 0 = só a taxa fixa). */
    entrega_local_km_valor?: number | null;
    envio_correios?: boolean;
    despacho_com_seguro?: boolean;
    /** Retirada no local: o comprador busca no endereço do grupo. */
    retirada_local?: boolean;
    /** Cidades atendidas na entrega local (replace-all; vazio = só o próprio município). */
    entrega_cidades?: Array<{ cidade: string; uf: string; ibge_code?: string | null }>;
}

export class GrupoService {
    private static normalizeCnpj(cnpj: string | null | undefined): string | null {
        if (!cnpj) return null;
        const trimmed = cnpj.trim();
        if (!trimmed) return null;
        if (trimmed.length > 18) {
            throw new ValidationError('CNPJ muito longo (máximo 18 caracteres)');
        }
        return trimmed;
    }

    private static normalizePixKey(key: string | null | undefined): string | null {
        if (!key) return null;
        const trimmed = key.trim();
        if (!trimmed) return null;
        if (trimmed.length > 255) {
            throw new ValidationError('Chave PIX muito longa (máximo 255 caracteres)');
        }
        return trimmed;
    }

    private static normalizePixType(type: string | null | undefined): string | null {
        if (!type) return null;
        const lowered = type.trim().toLowerCase();
        if (!lowered) return null;
        if (!PIX_KEY_TYPES.has(lowered)) {
            throw new ValidationError(`Tipo de chave PIX inválido (válidos: ${Array.from(PIX_KEY_TYPES).join(', ')})`);
        }
        return lowered;
    }

    private static validateNome(nome: string | null | undefined): string {
        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2) {
            throw new ValidationError('Nome do grupo deve ter ao menos 2 caracteres');
        }
        if (trimmed.length > 255) {
            throw new ValidationError('Nome do grupo muito longo (máximo 255 caracteres)');
        }
        return trimmed;
    }

    private static async getCurrentNome(grupoId: string): Promise<string | null> {
        const row = await prisma.grupoNome.findFirst({
            where: { grupo_id: grupoId },
            orderBy: { created_at: 'desc' },
            select: { nome: true },
        });
        return row?.nome ?? null;
    }

    /**
     * Create a new grupo. Inserts the grupo row + initial grupo_nome history
     * row. The creator is recorded in `grupo.created_by` and is implicitly the
     * grupo's owner — they can manage it without holding any explicit grupo
     * grant. See GrupoAuthService.canManage.
     */
    static async create(creatorId: string, input: CreateGrupoInput) {
        const nome = this.validateNome(input.nome);
        const slug = input.slug ? await assertSlugAvailable(input.slug) : null;
        const cnpj = this.normalizeCnpj(input.cnpj);
        const pixType = this.normalizePixType(input.pix_key_type);
        const pixKey = normalizarChavePix(this.normalizePixKey(input.pix_key), pixType);

        const isVendedor = input.is_vendedor === true;
        // Grupo novo não tem cadastro fiscal: "sem repasse" (só MEI) fica para depois.
        const ciclo = await this.normalizeCiclo(input.repasse_ciclo, input.repasse_dia, null);

        const grupoId = await prisma.$transaction(async (tx) => {
            const created = await tx.grupo.create({
                data: {
                    username_slug: slug,
                    cnpj,
                    created_by: creatorId,
                    pix_key: pixKey,
                    pix_key_type: pixType,
                    is_vendedor: isVendedor,
                    ...ciclo,
                },
                select: { id: true },
            });

            await tx.grupoNome.create({
                data: {
                    grupo_id: created.id,
                    nome,
                    created_by: creatorId,
                },
            });
            // Histórico do @ (auditoria): o @ que nasce com o grupo é a primeira linha.
            if (slug) {
                await tx.grupoUsernameSlug.create({
                    data: { grupo_id: created.id, username_slug: slug, origem: 'criacao', registrado_por: creatorId },
                });
            }

            return created.id;
        });

        return this.getById(grupoId, creatorId);
    }

    /**
     * Histórico do @ de um grupo, mais recente primeiro (auditoria). Uma linha
     * por valor assumido; re-salvar o mesmo @ não gera linha; grupo anterior à
     * tabela ganha o @ antigo como 'backfill' na primeira troca.
     */
    static async slugHistorico(grupoId: string) {
        return prisma.grupoUsernameSlug.findMany({
            where: { grupo_id: grupoId },
            orderBy: { timestamp: 'desc' },
            select: { id: true, username_slug: true, timestamp: true, origem: true, registrado_por: true },
        });
    }

    /** Grava a troca de @ no histórico (chamado por `update` DEPOIS de persistir). */
    private static async registrarTrocaDeSlug(grupoId: string, anterior: string | null, novo: string | null, atorId: string) {
        if (anterior === novo || !novo) return;
        if (anterior && (await prisma.grupoUsernameSlug.count({ where: { grupo_id: grupoId } })) === 0) {
            await prisma.grupoUsernameSlug.create({
                data: { grupo_id: grupoId, username_slug: anterior, origem: 'backfill', registrado_por: atorId },
            });
        }
        await prisma.grupoUsernameSlug.create({
            data: { grupo_id: grupoId, username_slug: novo, origem: 'alteracao', registrado_por: atorId },
        });
    }

    /**
     * List grupos the user can see — they're the creator or hold any active
     * grupo-level grant.
     */
    static async listMine(usuarioId: string) {
        const grupos = await prisma.grupo.findMany({
            where: {
                OR: [
                    { created_by: usuarioId },
                    {
                        grupo_funcionalidades: {
                            // Pending invitations (accepted_at NULL) don't list the
                            // grupo yet — the user sees the convite in /grupos instead.
                            some: { usuario_id: usuarioId, deleted_at: null, accepted_at: { not: null } },
                        },
                    },
                ],
            },
            orderBy: { created_at: 'desc' },
            select: {
                id: true,
                username_slug: true,
                cnpj: true,
                created_by: true,
                created_at: true,
                pix_key: true,
                pix_key_type: true,
                is_vendedor: true,
                grupo_nomes: {
                    orderBy: { created_at: 'desc' },
                    take: 1,
                    select: { nome: true },
                },
                // Logo do grupo — o seletor de lente mostra a imagem, não só a inicial.
                grupo_imagens: {
                    where: { deleted: false, imagem: { deleted: false } },
                    orderBy: { created_at: 'desc' },
                    take: 1,
                    select: { imagem: { select: { imagem_url: true } } },
                },
            },
        });

        // Nível em `compras` e se pode editar o perfil do grupo: o seletor
        // "Comprar como" do checkout precisa saber, por grupo, se a pessoa
        // pode fechar pedido em nome dele (compras/gerenciar), só ver
        // (visualizar) ou nada — sem uma chamada por grupo. Poucos grupos por
        // pessoa; duas consultas por grupo é barato.
        // Todas as permissões aceitas da pessoa nesses grupos, numa consulta
        // só (eram sete consultas por grupo). A regra de cada nível continua
        // sendo a do GrupoAuthService (`acessosQueSatisfazem`), e quem
        // administra o grupo (criador, perfil/gerenciar, conta raiz) passa em
        // tudo, como em `hasGrupoGrant`: `canManage` é perguntado uma vez por grupo.
        const concessoes = grupos.length
            ? await prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
                where: { grupo_id: { in: grupos.map((g) => g.id) }, usuario_id: usuarioId, deleted_at: null, accepted_at: { not: null } },
                select: { grupo_id: true, funcionalidade: { select: { funcionalidade: true } }, acesso: { select: { acesso: true } } },
            })
            : [];
        return Promise.all(grupos.map(async (g) => {
            const perfilGerenciar = await GrupoAuthService.canManage(usuarioId, g.id);
            const tem = (f: string, a: 'visualizar' | 'gerenciar'): boolean => {
                if (perfilGerenciar) return true;
                const niveis = GrupoAuthService.acessosQueSatisfazem(a);
                return concessoes.some((c) => c.grupo_id === g.id && c.funcionalidade.funcionalidade === f && niveis.includes(c.acesso.acesso));
            };
            // `compras`: o seletor "Comprar como" do checkout. `producao`: o
            // "Compartilhar com grupo". `produtos`: o "Migrar para o grupo".
            const gerenciar = tem('compras', 'gerenciar');
            const comprasVer = tem('compras', 'visualizar');
            const producaoGerenciar = tem('producao', 'gerenciar');
            const producaoVer = tem('producao', 'visualizar');
            const produtosGerenciar = tem('produtos', 'gerenciar');
            const financeiroVer = tem('financeiro', 'visualizar');
            const visualizar = gerenciar || comprasVer;
            const producaoVisualizar = producaoGerenciar || producaoVer;
            // Mesma máscara do getById: CNPJ e chave Pix do grupo só para quem
            // gerencia o perfil ou enxerga o financeiro — a listagem os
            // entregava a qualquer integrante.
            const podeVerFinanceiro = perfilGerenciar || financeiroVer;
            return {
                id: g.id,
                username_slug: g.username_slug,
                cnpj: podeVerFinanceiro ? g.cnpj : null,
                created_by: g.created_by,
                created_at: g.created_at,
                pix_key: podeVerFinanceiro ? g.pix_key : null,
                pix_key_type: podeVerFinanceiro ? g.pix_key_type : null,
                is_vendedor: g.is_vendedor,
                nome: g.grupo_nomes[0]?.nome ?? null,
                logo_url: g.grupo_imagens[0]?.imagem?.imagem_url ?? null,
                is_creator: g.created_by === usuarioId,
                compras_acesso: (gerenciar ? 'gerenciar' : visualizar ? 'visualizar' : null) as 'gerenciar' | 'visualizar' | null,
                producao_acesso: (producaoGerenciar ? 'gerenciar' : producaoVisualizar ? 'visualizar' : null) as 'gerenciar' | 'visualizar' | null,
                produtos_acesso: (produtosGerenciar ? 'gerenciar' : null) as 'gerenciar' | null,
                perfil_gerenciar: perfilGerenciar,
            };
        }));
    }

    static async getById(grupoId: string, viewerId: string) {
        await GrupoAuthService.assertCanView(viewerId, grupoId);

        const grupo = await prisma.grupo.findUnique({
            where: { id: grupoId },
            select: {
                id: true,
                username_slug: true,
                cnpj: true,
                created_by: true,
                created_at: true,
                pix_key: true,
                pix_key_type: true,
                entrega_local_valor: true,
                entrega_local_km_valor: true,
                envio_correios: true,
                despacho_com_seguro: true,
                retirada_local: true,
                is_vendedor: true,
                perfil_fiscal: true,
                perfil_fiscal_em: true,
                perfil_publico: true,
                anuncios_viajam: true,
                horario_pedidos_inicio: true,
                horario_pedidos_fim: true,
                horario_pedidos_dias: true,
                horario_entregas_inicio: true,
                horario_entregas_fim: true,
                horario_entregas_dias: true,
                repasse_ciclo: true,
                repasse_dia: true,
                grupo_nomes: {
                    orderBy: { created_at: 'desc' },
                    take: 1,
                    select: { nome: true },
                },
                // Latest bio row (append-only history) — the grupo's description.
                grupo_bios: {
                    orderBy: { created_at: 'desc' },
                    take: 1,
                    select: { bio: true },
                },
                // Latest commission row — the split the grupo takes on
                // group-branded sales (rest goes to the produtor).
                grupo_commissions: {
                    orderBy: { created_at: 'desc' },
                    take: 1,
                    select: { commission_percent: true },
                },
            },
        });
        if (!grupo) throw new NotFoundError('Grupo');

        const canManage = await GrupoAuthService.canManage(viewerId, grupoId);
        // Money-side fields (Pix key, CNPJ, the group↔produtor
        // split) are for whoever runs the grupo or its finances — not for a
        // member who only tends the plantas. canManage already implies it.
        const podeVerFinanceiro = canManage
            || await GrupoAuthService.hasGrupoGrant(viewerId, grupoId, 'financeiro', 'visualizar');
        const entregaCidades = await prisma.entregaLocalCidade.findMany({
            where: { grupo_id: grupoId },
            orderBy: [{ uf: 'asc' }, { cidade: 'asc' }],
            select: { cidade: true, uf: true, ibge_code: true },
        });
        const { grupo_nomes, grupo_bios, grupo_commissions, cnpj, pix_key, pix_key_type, ...rest } = grupo;
        return {
            ...rest,
            cnpj: podeVerFinanceiro ? cnpj : null,
            pix_key: podeVerFinanceiro ? pix_key : null,
            pix_key_type: podeVerFinanceiro ? pix_key_type : null,
            nome: grupo_nomes[0]?.nome ?? null,
            bio: grupo_bios[0]?.bio ?? null,
            // The split itself stays visible to every member — it is the deal
            // each produtor is under, not a bank detail.
            comissao_definida: grupo_commissions.length > 0,
            comissao_percent: grupo_commissions[0] ? Number(grupo_commissions[0].commission_percent) : 0,
            entrega_cidades: entregaCidades,
            can_manage: canManage,
            is_creator: grupo.created_by === viewerId,
            pode_ver_financeiro: podeVerFinanceiro,
            // 2026-10-22: quantas pessoas vivas administram (criador + perfil/gerenciar).
            // Com uma só, a tela avisa que o grupo depende dela.
            gestores: (await GrupoAuthService.gestores(grupoId)).length,
            // O grupo da própria Feirinha (GRUPO_PLATAFORMA_ID).
            plataforma: ehGrupoPlataforma(grupoId),
        };
    }

    /**
     * O grupo da plataforma como entrada de CONSULTA no seletor de lente (D79,
     * 2026-11-01): id, @, nome e logo, mais se a pessoa já é membro (aí ele já
     * está em listMine e o seletor não o repete). `null` sem
     * GRUPO_PLATAFORMA_ID, se o grupo não existe ou, desde a D128
     * (2026-12-12), se a pessoa não vende: para ela a entrada "Prestação de
     * contas" nem aparece no seletor.
     */
    static async consultaPublica(viewerId: string) {
        const id = grupoPlataformaId();
        if (!id) return null;
        if (!(await GrupoAuthService.podeConsultar(viewerId, id))) return null;
        const g = await prisma.grupo.findUnique({
            where: { id },
            select: {
                id: true,
                username_slug: true,
                grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                grupo_imagens: {
                    where: { deleted: false, imagem: { deleted: false } },
                    orderBy: { created_at: 'desc' },
                    take: 1,
                    select: { imagem: { select: { imagem_url: true } } },
                },
            },
        });
        if (!g) return null;
        return {
            id: g.id,
            username_slug: g.username_slug,
            nome: g.grupo_nomes[0]?.nome ?? null,
            logo_url: g.grupo_imagens[0]?.imagem?.imagem_url ?? null,
            consulta: true as const,
            membro: await GrupoAuthService.canView(viewerId, g.id),
        };
    }

    /**
     * Grupo dono de um @: o atual primeiro; se nenhum grupo tem esse @ hoje,
     * o último grupo que o teve (histórico `grupo_username_slug`). Um @
     * liberado e depois tomado por outro grupo resolve para o novo dono.
     */
    static async resolverIdPorSlug(slug: string): Promise<string | null> {
        const atual = await prisma.grupo.findFirst({ where: { username_slug: slug }, select: { id: true } });
        if (atual) return atual.id;
        const antigo = await prisma.grupoUsernameSlug.findFirst({
            where: { username_slug: slug },
            orderBy: { timestamp: 'desc' },
            select: { grupo_id: true },
        });
        return antigo?.grupo_id ?? null;
    }

    /**
     * Public grupo profile by slug — no auth, mirroring
     * UserService.getUserByUsernameSlug.
     *
     * Deliberately narrow: name, slug, bio, logo and the seller flag. Nothing
     * that only members should see (CNPJ, PIX keys, addresses, the member
     * roster) crosses this boundary — this feeds a page linked from public
     * product cards, so it is readable by anyone who can see a listing.
     */
    static async getPublicBySlug(slug: string) {
        // O @ atual sempre ganha. Se ninguém tem esse @ hoje, pode ser um @
        // ANTIGO de um grupo que trocou de nome (link na bio do Instagram,
        // cartão impresso, mensagem antiga no WhatsApp): o histórico aponta o
        // grupo e a resposta sai com o @ atual, para a página redirecionar.
        // Caso real (2026-10-11): a bio do @feirinha.top apontava para
        // /g/associacao-feirinha-da-esquina, trocado na véspera.
        const id = await this.resolverIdPorSlug(slug);
        const grupo = id ? await prisma.grupo.findUnique({
            where: { id },
            select: {
                id: true,
                username_slug: true,
                is_vendedor: true,
                perfil_publico: true,
                created_at: true,
                grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } },
                grupo_bios: { orderBy: { created_at: 'desc' }, take: 1, select: { bio: true } },
                grupo_imagens: {
                    where: { deleted: false },
                    orderBy: { created_at: 'desc' },
                    take: 1,
                    select: { imagem: { select: { imagem_url: true, deleted: true } } },
                },
            },
        }) : null;
        if (!grupo) throw new NotFoundError('Grupo');

        const { grupo_nomes, grupo_bios, grupo_imagens, ...rest } = grupo;
        const logo = grupo_imagens[0]?.imagem;

        // Contacts the grupo explicitly marked público — the identity header
        // on /g/:slug renders them. Everything else stays members-only.
        //
        // Duplo portão, igual ao do usuário: o contato precisa estar marcado
        // `publico` E o grupo precisa estar com a vitrine pública. Desligar
        // `perfil_publico` recolhe os contatos sem que o grupo tenha de
        // desmarcar cada um.
        const [whatsapps, redesSociais, enderecoPrincipal] = grupo.perfil_publico ? await Promise.all([
            prisma.grupoWhatsapp.findMany({
                where: { grupo_id: grupo.id, deleted_at: null, publico: true },
                orderBy: { added_at: 'desc' },
                select: { id: true, whatsapp_number: true },
            }),
            prisma.grupoSocialProfile.findMany({
                where: { grupo_id: grupo.id, deleted_at: null, publico: true },
                orderBy: { added_at: 'desc' },
                select: { id: true, social_profile: true },
            }),
            // Only the header's display address, and only if público.
            prisma.grupoEndereco.findFirst({
                where: { grupo_id: grupo.id, deleted: false, principal: true, publico: true },
                orderBy: { created_at: 'desc' },
                include: { endereco: true },
            }),
        ]) : [[], [], null] as const;

        return {
            ...rest,
            nome: grupo_nomes[0]?.nome ?? null,
            bio: grupo_bios[0]?.bio ?? null,
            logo_url: logo && !logo.deleted ? logo.imagem_url : null,
            whatsapps,
            redes_sociais: redesSociais,
            endereco: enderecoPrincipal?.endereco ?? null,
        };
    }

    /**
     * The caller's OWN grants on the grupo — what the UI needs to label each
     * surface ("Você pode gerenciar" / "Visualização") without pulling the
     * whole member roster just to find its own row.
     *
     * Returns the raw accepted grants plus `can_manage`; the client derives the
     * effective level per funcionalidade. `can_manage` is deliberately kept as
     * a separate flag rather than expanded into synthetic grants here, because
     * it is exactly the short-circuit `hasGrupoGrant` applies — creator, root
     * admin and perfil/gerenciar holders pass every check regardless of what
     * rows exist. Keeping the two apart lets the client mirror that rule
     * instead of guessing at it.
     *
     * Requires canView: you can only ask about your own access on a grupo you
     * are a member of.
     */
    static async getOwnPermissions(grupoId: string, viewerId: string) {
        // D79 (2026-11-01), D128 (2026-12-12): QUEM VENDE e não é do grupo da
        // PLATAFORMA ainda consulta as finanças dele — um nível próprio,
        // "consultar", implícito (sem linha de acesso, sem convite; a página
        // de configurações do grupo não lista ninguém a mais). O front
        // esconde o resto da lente. Quem não vende cai no assertCanView.
        if (!(await GrupoAuthService.canView(viewerId, grupoId)) && (await GrupoAuthService.podeConsultar(viewerId, grupoId))) {
            return {
                can_manage: false,
                is_creator: false,
                consulta: true,
                permissoes: [{ funcionalidade: 'financeiro', acesso: 'consultar' }],
            };
        }
        await GrupoAuthService.assertCanView(viewerId, grupoId);

        const rows = await prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
            where: {
                grupo_id: grupoId,
                usuario_id: viewerId,
                deleted_at: null,
                // Pending invitations confer nothing — same rule hasGrupoGrant uses.
                accepted_at: { not: null },
            },
            select: {
                funcionalidade: { select: { funcionalidade: true } },
                acesso: { select: { acesso: true } },
            },
        });

        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        const permissoes = rows.map((r) => ({
            funcionalidade: r.funcionalidade.funcionalidade,
            acesso: r.acesso.acesso,
        }));
        // D79: membro do grupo da plataforma SEM acesso a finanças consulta como
        // quem vende — o nível implícito entra na lista, sem linha no banco.
        if ((await GrupoAuthService.podeConsultar(viewerId, grupoId))
            && !(await GrupoAuthService.hasGrupoGrant(viewerId, grupoId, 'financeiro', 'visualizar'))) {
            permissoes.push({ funcionalidade: 'financeiro', acesso: 'consultar' });
        }
        return {
            can_manage: await GrupoAuthService.canManage(viewerId, grupoId),
            // Creator-only actions (request seller authorization, grant/revoke
            // perfil/gerenciar) are gated on this, not on can_manage.
            is_creator: grupo?.created_by === viewerId,
            permissoes,
        };
    }

    /**
     * Set the grupo's description (bio). Append-only history like GrupoNome —
     * the latest row is the current description. An empty string appends an
     * empty row, effectively clearing it.
     */
    static async updateBio(grupoId: string, userId: string, bio: string) {
        await GrupoAuthService.assertCanManage(userId, grupoId);
        const trimmed = (bio ?? '').trim();
        if (trimmed.length > 2000) {
            throw new ValidationError('Descrição muito longa (máximo 2000 caracteres)');
        }
        await prisma.grupoBio.create({
            data: { grupo_id: grupoId, bio: trimmed, created_by: userId },
        });
        return { bio: trimmed || null };
    }

    static async update(grupoId: string, userId: string, input: UpdateGrupoInput) {
        // D165 (2026-12-25): cada parte do cadastro tem o seu acesso.
        //  • chave Pix e dia do repasse são dinheiro: `financeiro / gerenciar`
        //    (como a comissão e os repasses já eram);
        //  • todo o resto é o perfil do grupo: `perfil / gerenciar`.
        // Quem criou o grupo e quem tem `perfil / gerenciar` passam nos dois
        // (regra de hasGrupoGrant, a mesma do sistema inteiro).
        const FINANCEIROS = ['pix_key', 'pix_key_type', 'repasse_ciclo', 'repasse_dia'];
        const pedidos = Object.keys(input).filter((k) => (input as any)[k] !== undefined && k !== 'senhaAtual' && k !== 'senhaConfirmada');
        const mexeNoDinheiro = pedidos.some((k) => FINANCEIROS.includes(k));
        const mexeNoPerfil = pedidos.some((k) => !FINANCEIROS.includes(k));
        if (mexeNoDinheiro) {
            const existe = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
            if (!existe) throw new NotFoundError('Grupo');
            if (!(await GrupoAuthService.hasGrupoGrant(userId, grupoId, 'financeiro', 'gerenciar'))) {
                throw new ForbiddenError('Só quem gerencia as finanças do grupo altera a chave Pix e o dia do repasse');
            }
        }
        if (mexeNoPerfil || !mexeNoDinheiro) await GrupoAuthService.assertCanManage(userId, grupoId);

        const data: Record<string, unknown> = {};
        if (input.slug !== undefined) {
            data.username_slug = input.slug
                ? await assertSlugAvailable(input.slug, { excludeGroupId: grupoId })
                : null;
        }
        if (input.cnpj !== undefined) {
            data.cnpj = input.cnpj === null ? null : this.normalizeCnpj(input.cnpj);
        }
        if (input.pix_key !== undefined) {
            data.pix_key = input.pix_key === null ? null : this.normalizePixKey(input.pix_key);
            // Receber em nome do grupo exige o cadastro fiscal do grupo respondido.
            if (data.pix_key) await FiscalService.exigirCadastro({ grupoId });
        }
        if (input.pix_key_type !== undefined) {
            data.pix_key_type = input.pix_key_type === null ? null : this.normalizePixType(input.pix_key_type);
        }
        // A chave vai para o BR Code como está salva: telefone precisa do +55,
        // CPF/CNPJ só dígitos. Chave e tipo chegam em chamadas separadas (a
        // tela salva o tipo na hora e a chave no Salvar), então normaliza com
        // o que ficar valendo dos dois.
        if (input.pix_key !== undefined || input.pix_key_type !== undefined) {
            const atual = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { pix_key: true, pix_key_type: true } });
            const chave = input.pix_key !== undefined ? (data.pix_key as string | null) : atual?.pix_key ?? null;
            const tipo = input.pix_key_type !== undefined ? (data.pix_key_type as string | null) : atual?.pix_key_type ?? null;
            data.pix_key = normalizarChavePix(chave, tipo);
            // A04-1: trocar ou tirar a chave que já recebe pede a senha de
            // quem está trocando. A primeira chave do grupo não.
            if (atual?.pix_key && atual.pix_key !== data.pix_key) {
                if (!input.senhaConfirmada) await exigirSenhaAtual(userId, input.senhaAtual, 'trocar a chave Pix do grupo');
            }
        }
        if (input.is_vendedor !== undefined) {
            data.is_vendedor = input.is_vendedor;
        }
        // Vitrine pública do grupo — mesmo opt-in do usuario.perfil_publico,
        // só que o grupo nasce visível (ver comentário no schema).
        if (input.perfil_publico !== undefined) {
            data.perfil_publico = input.perfil_publico;
        }
        if (input.anuncios_viajam !== undefined) {
            data.anuncios_viajam = input.anuncios_viajam;
        }
        if (input.entrega_local_valor !== undefined) {
            if (input.entrega_local_valor != null && (!Number.isFinite(input.entrega_local_valor) || input.entrega_local_valor < 0)) {
                throw new ValidationError('Valor de entrega inválido');
            }
            data.entrega_local_valor = input.entrega_local_valor;
        }
        if (input.entrega_local_km_valor !== undefined) {
            const km = input.entrega_local_km_valor;
            if (km != null && (!Number.isFinite(km) || km < 0 || km > 999)) throw new ValidationError('Valor por km inválido');
            if (km != null && km > 0 && !RotaService.isConfigured()) {
                throw new ValidationError('O Delivery por km não está disponível neste servidor (falta o serviço de mapas)');
            }
            // 0 = sem valor por km: volta a ser só a taxa fixa.
            data.entrega_local_km_valor = km != null && km > 0 ? km : null;
        }
        if (input.envio_correios !== undefined) {
            // Correios exige emitir nota: cadastro respondido e perfil ≠ nao_contribuinte.
            if (input.envio_correios) await FiscalService.exigirPerfilParaCorreios({ grupoId });
            // D117: despacho só pela conta do Melhor Envio do grupo.
            if (input.envio_correios) await MelhorEnvioService.exigirConectada({ grupoId });
            data.envio_correios = input.envio_correios;
        }
        if (input.retirada_local !== undefined) {
            data.retirada_local = input.retirada_local;
        }
        if (input.despacho_com_seguro !== undefined) {
            data.despacho_com_seguro = input.despacho_com_seguro;
        }
        // D53: o dia do repasse muda sempre aos pares (ciclo + dia); o CHECK do
        // banco garante o mesmo. Mudar o ciclo não reescreve vencimentos já
        // vencidos: o vencimento é calculado na leitura, da liberação de cada
        // venda com o ciclo ATUAL — o grupo não escapa do atraso trocando o dia.
        if (input.repasse_ciclo !== undefined || input.repasse_dia !== undefined) {
            const ciclo = await this.normalizeCiclo(input.repasse_ciclo ?? null, input.repasse_dia ?? null, grupoId);
            this.exigirParCompleto(await GrupoRepasseService.comissaoDefinida(grupoId), ciclo);
            Object.assign(data, ciclo);
        }
        if (input.entrega_cidades !== undefined) {
            await replaceEntregaCidades({ grupoId }, parseEntregaCidades(input.entrega_cidades));
        }

        if (Object.keys(data).length > 0) {
            // O @ anterior é lido ANTES de gravar, para o histórico registrar a troca.
            const anterior = input.slug !== undefined
                ? (await prisma.grupo.findUnique({ where: { id: grupoId }, select: { username_slug: true } }))?.username_slug ?? null
                : null;
            const pixAntes = data.pix_key !== undefined
                ? (await prisma.grupo.findUnique({ where: { id: grupoId }, select: { pix_key: true } }))?.pix_key ?? null
                : undefined;
            const vendiaAntes = data.is_vendedor === false
                && !!(await prisma.grupo.findUnique({ where: { id: grupoId }, select: { is_vendedor: true } }))?.is_vendedor;
            await prisma.grupo.update({ where: { id: grupoId }, data });
            if (vendiaAntes) await this.pausarAnuncios(grupoId, userId);
            // A04-1 (2026-12-21): a chave Pix do grupo mudou — todas as gestoras
            // e quem cuida do financeiro ficam sabendo (uma segunda gestora
            // trocava a chave em silêncio).
            if (pixAntes !== undefined && pixAntes !== (data.pix_key ?? null)) {
                const avisar = new Set<string>([
                    ...(await GrupoAuthService.gestores(grupoId)),
                    ...(await GrupoAuthService.usuariosComGrant(grupoId, 'financeiro', 'gerenciar')),
                ]);
                for (const usuarioId of avisar) {
                    await NotificacaoService.emit({
                        usuarioId, grupoId,
                        tipo: 'chave_pix_alterada',
                        titulo: 'A chave Pix de recebimento do grupo foi alterada',
                        corpo: 'Os próximos pagamentos do grupo irão para a chave nova. Se a troca não foi combinada, confira nas configurações do grupo.',
                        refTipo: 'grupo', refId: grupoId, createdBy: userId,
                    });
                }
            }
            if (input.slug !== undefined) await this.registrarTrocaDeSlug(grupoId, anterior, (data.username_slug as string | null) ?? null, userId);
        }

        return this.getById(grupoId, userId);
    }

    /**
     * D173 (2026-12-27): o grupo parou de vender. Os anúncios ficam pausados
     * (não apagados), como na revogação pela moderação; pedidos já feitos
     * seguem normalmente. Religar a venda não religa os anúncios sozinho.
     */
    private static async pausarAnuncios(grupoId: string, userId: string): Promise<void> {
        const noAr = await prisma.produtoVenda.findMany({ where: { grupo_vendedor_id: grupoId, ativo: true }, select: { id: true } });
        if (noAr.length === 0) return;
        await prisma.$transaction([
            prisma.produtoVenda.updateMany({ where: { id: { in: noAr.map((p) => p.id) } }, data: { ativo: false, updated_at: new Date() } }),
            prisma.produtoEvento.createMany({
                data: noAr.map((p) => ({ produto_id: p.id, tipo: 'desativado', detalhe: 'o grupo parou de vender', created_by: userId })),
            }),
        ]);
    }

    /**
     * D53: ciclo + dia validados juntos (mensagem legível no lugar do CHECK do
     * banco). "Sem repasse" ('nenhum', 2026-10-26) é a declaração de que o
     * grupo não paga parte a ninguém. D147 (2026-12-16): vale para qualquer
     * cadastro fiscal (antes, só MEI), com no máximo UMA pessoa autorizada como
     * produtora e sem dívida em aberto: com "sem repasse" a pendência sai da
     * tela e o bloqueio por atraso deixa de existir, então quem já tem a
     * receber precisa receber antes.
     */
    private static async normalizeCiclo(ciclo: unknown, dia: unknown, grupoId: string | null): Promise<{ repasse_ciclo: string | null; repasse_dia: number | null }> {
        let out: { repasse_ciclo: string | null; repasse_dia: number | null };
        try {
            out = validarCiclo(ciclo, dia);
        } catch (e: any) {
            throw new ValidationError(e?.message ?? 'Dia do repasse inválido');
        }
        if (out.repasse_ciclo === 'nenhum') {
            // Grupo que ainda está sendo criado não tem produtora nem venda a conferir.
            if (!grupoId) return out;
            const atual = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { mei: true, repasse_ciclo: true } });
            const produtoras = await prisma.grupoPessoa.count({ where: { grupo_id: grupoId, deleted_at: null, produtora_autorizada: true } });
            if (produtoras > 1) {
                throw new ValidationError(`"Sem repasse" exige um único produtor: há ${produtoras} pessoas marcadas como produtoras — desmarque as outras em Pessoas do grupo`);
            }
            // No MEI o dinheiro já caiu na conta de quem produz: não há dívida a conferir.
            if (!atual?.mei && atual?.repasse_ciclo !== 'nenhum' && await GrupoRepasseService.temQuinhaoEmAberto(grupoId)) {
                throw new ValidationError('O grupo ainda tem repasse a pagar por vendas já feitas. Pague o que está em aberto, em Finanças → Repasses, antes de escolher "sem repasse"');
            }
        }
        return out;
    }

    /**
     * Set/clear the grupo's daily windows ('HH:MM' pairs) — same semantics as
     * UserProfileService.updateHorarios: the pedidos window gates the grupo's
     * listings in the feirinha; entregas is informational.
     */
    static async updateHorarios(grupoId: string, userId: string, input: HorariosInput) {
        await GrupoAuthService.assertCanManage(userId, grupoId);
        const patch = buildHorariosPatch(input);
        return prisma.grupo.update({
            where: { id: grupoId },
            data: patch,
            select: {
                horario_pedidos_inicio: true,
                horario_pedidos_fim: true,
                horario_pedidos_dias: true,
                horario_entregas_inicio: true,
                horario_entregas_fim: true,
                horario_entregas_dias: true,
            },
        });
    }

    /**
     * Split de pagamento do grupo — quanto de cada venda grupo-branded fica
     * com o GRUPO; o restante vai ao produtor (o membro que anunciou). Leitura
     * para qualquer membro (mesmo gate do getById); a alteração é de quem
     * gerencia o perfil. Histórico append-only em grupo_commission — a divisão
     * de cada pagamento é congelada em pagamento_pix.splits na hora da compra,
     * então mudar o percentual nunca reescreve vendas passadas.
     */
    static async getComissao(grupoId: string, viewerId: string) {
        await GrupoAuthService.assertCanView(viewerId, grupoId);
        const rows = await prisma.grupoCommission.findMany({
            where: { grupo_id: grupoId },
            orderBy: { created_at: 'desc' },
            take: 20,
            select: { commission_percent: true, created_at: true, created_by: true },
        });
        const atual = rows[0] ? Number(rows[0].commission_percent) : 0;
        return {
            percentual_grupo: atual,
            percentual_produtor: Math.round((100 - atual) * 100) / 100,
            historico: rows.map((r) => ({
                percentual_grupo: Number(r.commission_percent),
                alterado_em: r.created_at,
                alterado_por: r.created_by,
            })),
        };
    }

    static async setComissao(
        grupoId: string, userId: string, percentualGrupo: number,
        repasse?: { repasse_ciclo?: string | null; repasse_dia?: number | null },
    ) {
        // The group↔produtor split is a finance decision: whoever manages the
        // grupo's finances sets it, same as who registers repasses. canManage
        // (creator / perfil-gerenciar) passes through hasGrupoGrant anyway.
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true, repasse_ciclo: true, repasse_dia: true } });
        if (!grupo) throw new NotFoundError('Grupo');
        if (!(await GrupoAuthService.hasGrupoGrant(userId, grupoId, 'financeiro', 'gerenciar'))) {
            throw new ForbiddenError('Só quem gerencia as finanças do grupo define a comissão');
        }
        const pct = Number(percentualGrupo);
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
            throw new ValidationError('Percentual do grupo deve estar entre 0 e 100');
        }
        // DECIMAL(5,2): duas casas.
        const rounded = Math.round(pct * 100) / 100;
        // D172 (2026-12-27): comissão e repasse são gravados juntos, na mesma
        // transação; sem `repasse`, vale o que o grupo já tem marcado.
        const ciclo = repasse
            ? await this.normalizeCiclo(repasse.repasse_ciclo ?? null, repasse.repasse_dia ?? null, grupoId)
            : { repasse_ciclo: grupo.repasse_ciclo, repasse_dia: grupo.repasse_dia };
        this.exigirParCompleto(rounded, ciclo);
        const antes = await GrupoRepasseService.comissaoDefinida(grupoId);
        await prisma.$transaction([
            ...(repasse ? [prisma.grupo.update({ where: { id: grupoId }, data: ciclo })] : []),
            // Mudou só o dia: o histórico da comissão não ganha linha repetida.
            ...(antes !== rounded ? [prisma.grupoCommission.create({
                data: { grupo_id: grupoId, commission_percent: rounded, created_by: userId },
            })] : []),
        ]);
        return { ...(await this.getComissao(grupoId, userId)), ...ciclo };
    }

    /** D172: não se cadastra comissão sem repasse, nem repasse sem comissão. */
    private static exigirParCompleto(comissao: number | null, ciclo: { repasse_ciclo: string | null; repasse_dia: number | null }): void {
        const falta = oQueFaltaNoPar(comissao, ciclo);
        if (falta === 'comissao') {
            throw new AppError(400, 'Defina a comissão do grupo junto com o repasse. Se o grupo não cobra nada, use 0%.', 'FALTA_COMISSAO');
        }
        if (falta === 'repasse') {
            const pct = String(comissao).replace('.', ',');
            throw new AppError(400, ciclo.repasse_ciclo === 'nenhum'
                ? `Marque o dia do repasse: com ${pct}% de comissão, o restante de cada venda é de quem produziu. "Sem repasse" só vale com 0% ou 100% de comissão.`
                : 'Marque o dia do repasse junto com a comissão, ou escolha "Sem repasse".', 'FALTA_REPASSE');
        }
    }
}
