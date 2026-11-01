"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const chavePix_1 = require("../../utils/chavePix");
const fiscalService_1 = require("../fiscal/fiscalService");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("./grupoAuthService");
const plataforma_1 = require("./plataforma");
const slugValidation_1 = require("../../utils/slugValidation");
const horarioComercial_1 = require("../../utils/horarioComercial");
const marketplaceUtils_1 = require("../marketplace/marketplaceUtils");
const grupoRepasseService_1 = require("../marketplace/grupoRepasseService");
const repasseCiclo_1 = require("../../utils/repasseCiclo");
const PIX_KEY_TYPES = new Set(['cpf', 'cnpj', 'email', 'telefone', 'aleatoria']);
class GrupoService {
    static normalizeCnpj(cnpj) {
        if (!cnpj)
            return null;
        const trimmed = cnpj.trim();
        if (!trimmed)
            return null;
        if (trimmed.length > 18) {
            throw new errorHandler_1.ValidationError('CNPJ muito longo (máximo 18 caracteres)');
        }
        return trimmed;
    }
    static normalizePixKey(key) {
        if (!key)
            return null;
        const trimmed = key.trim();
        if (!trimmed)
            return null;
        if (trimmed.length > 255) {
            throw new errorHandler_1.ValidationError('Chave PIX muito longa (máximo 255 caracteres)');
        }
        return trimmed;
    }
    static normalizePixType(type) {
        if (!type)
            return null;
        const lowered = type.trim().toLowerCase();
        if (!lowered)
            return null;
        if (!PIX_KEY_TYPES.has(lowered)) {
            throw new errorHandler_1.ValidationError(`Tipo de chave PIX inválido (válidos: ${Array.from(PIX_KEY_TYPES).join(', ')})`);
        }
        return lowered;
    }
    static validateNome(nome) {
        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2) {
            throw new errorHandler_1.ValidationError('Nome do grupo deve ter ao menos 2 caracteres');
        }
        if (trimmed.length > 255) {
            throw new errorHandler_1.ValidationError('Nome do grupo muito longo (máximo 255 caracteres)');
        }
        return trimmed;
    }
    static async getCurrentNome(grupoId) {
        const row = await prismaClient_1.prisma.grupoNome.findFirst({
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
    static async create(creatorId, input) {
        const nome = this.validateNome(input.nome);
        const slug = input.slug ? await (0, slugValidation_1.assertSlugAvailable)(input.slug) : null;
        const cnpj = this.normalizeCnpj(input.cnpj);
        const pixType = this.normalizePixType(input.pix_key_type);
        const pixKey = (0, chavePix_1.normalizarChavePix)(this.normalizePixKey(input.pix_key), pixType);
        const isVendedor = input.is_vendedor === true;
        // Grupo novo não tem cadastro fiscal: "sem repasse" (só MEI) fica para depois.
        const ciclo = await this.normalizeCiclo(input.repasse_ciclo, input.repasse_dia, null);
        const grupoId = await prismaClient_1.prisma.$transaction(async (tx) => {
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
    static async slugHistorico(grupoId) {
        return prismaClient_1.prisma.grupoUsernameSlug.findMany({
            where: { grupo_id: grupoId },
            orderBy: { timestamp: 'desc' },
            select: { id: true, username_slug: true, timestamp: true, origem: true, registrado_por: true },
        });
    }
    /** Grava a troca de @ no histórico (chamado por `update` DEPOIS de persistir). */
    static async registrarTrocaDeSlug(grupoId, anterior, novo, atorId) {
        if (anterior === novo || !novo)
            return;
        if (anterior && (await prismaClient_1.prisma.grupoUsernameSlug.count({ where: { grupo_id: grupoId } })) === 0) {
            await prismaClient_1.prisma.grupoUsernameSlug.create({
                data: { grupo_id: grupoId, username_slug: anterior, origem: 'backfill', registrado_por: atorId },
            });
        }
        await prismaClient_1.prisma.grupoUsernameSlug.create({
            data: { grupo_id: grupoId, username_slug: novo, origem: 'alteracao', registrado_por: atorId },
        });
    }
    /**
     * List grupos the user can see — they're the creator or hold any active
     * grupo-level grant.
     */
    static async listMine(usuarioId) {
        const grupos = await prismaClient_1.prisma.grupo.findMany({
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
        return Promise.all(grupos.map(async (g) => {
            const gerenciar = await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(usuarioId, g.id, 'compras', 'gerenciar');
            const visualizar = gerenciar || await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(usuarioId, g.id, 'compras', 'visualizar');
            // Nível em `producao`: o "Compartilhar com grupo" da planta/produto
            // só oferece grupos onde a pessoa pode gerenciar a produção.
            const producaoGerenciar = await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(usuarioId, g.id, 'producao', 'gerenciar');
            const producaoVisualizar = producaoGerenciar || await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(usuarioId, g.id, 'producao', 'visualizar');
            // Nível em `produtos`: o "Migrar para o grupo" do anúncio pessoal (2026-10-23)
            // só oferece grupos onde a pessoa gerencia os anúncios.
            const produtosGerenciar = await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(usuarioId, g.id, 'produtos', 'gerenciar');
            // Mesma máscara do getById: CNPJ e chave Pix do grupo só para quem
            // gerencia o perfil ou enxerga o financeiro — a listagem os
            // entregava a qualquer integrante.
            const podeVerFinanceiro = await grupoAuthService_1.GrupoAuthService.canManage(usuarioId, g.id)
                || await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(usuarioId, g.id, 'financeiro', 'visualizar');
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
                compras_acesso: (gerenciar ? 'gerenciar' : visualizar ? 'visualizar' : null),
                producao_acesso: (producaoGerenciar ? 'gerenciar' : producaoVisualizar ? 'visualizar' : null),
                produtos_acesso: (produtosGerenciar ? 'gerenciar' : null),
                perfil_gerenciar: await grupoAuthService_1.GrupoAuthService.canManage(usuarioId, g.id),
            };
        }));
    }
    static async getById(grupoId, viewerId) {
        await grupoAuthService_1.GrupoAuthService.assertCanView(viewerId, grupoId);
        const grupo = await prismaClient_1.prisma.grupo.findUnique({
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
                envio_correios: true,
                retirada_local: true,
                is_vendedor: true,
                perfil_fiscal: true,
                perfil_fiscal_em: true,
                perfil_publico: true,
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
        if (!grupo)
            throw new errorHandler_1.NotFoundError('Grupo');
        const canManage = await grupoAuthService_1.GrupoAuthService.canManage(viewerId, grupoId);
        // Money-side fields (Pix key, CNPJ, the group↔produtor
        // split) are for whoever runs the grupo or its finances — not for a
        // member who only tends the plantas. canManage already implies it.
        const podeVerFinanceiro = canManage
            || await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(viewerId, grupoId, 'financeiro', 'visualizar');
        const entregaCidades = await prismaClient_1.prisma.entregaLocalCidade.findMany({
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
            comissao_percent: grupo_commissions[0] ? Number(grupo_commissions[0].commission_percent) : 0,
            entrega_cidades: entregaCidades,
            can_manage: canManage,
            is_creator: grupo.created_by === viewerId,
            pode_ver_financeiro: podeVerFinanceiro,
            // 2026-10-22: quantas pessoas vivas administram (criador + perfil/gerenciar).
            // Com uma só, a tela avisa que o grupo depende dela.
            gestores: (await grupoAuthService_1.GrupoAuthService.gestores(grupoId)).length,
            // O grupo da própria Feirinha (GRUPO_PLATAFORMA_ID): o das contas
            // abertas a qualquer pessoa logada (D79, 2026-11-01).
            plataforma: (0, plataforma_1.ehGrupoPlataforma)(grupoId),
        };
    }
    /**
     * O grupo da plataforma como entrada de CONSULTA no seletor de lente (D79,
     * 2026-11-01): id, @, nome e logo, mais se a pessoa já é membro (aí ele já
     * está em listMine e o seletor não o repete). `null` sem
     * GRUPO_PLATAFORMA_ID ou se o grupo não existe.
     */
    static async consultaPublica(viewerId) {
        const id = (0, plataforma_1.grupoPlataformaId)();
        if (!id)
            return null;
        const g = await prismaClient_1.prisma.grupo.findUnique({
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
        if (!g)
            return null;
        return {
            id: g.id,
            username_slug: g.username_slug,
            nome: g.grupo_nomes[0]?.nome ?? null,
            logo_url: g.grupo_imagens[0]?.imagem?.imagem_url ?? null,
            consulta: true,
            membro: await grupoAuthService_1.GrupoAuthService.canView(viewerId, g.id),
        };
    }
    /**
     * Grupo dono de um @: o atual primeiro; se nenhum grupo tem esse @ hoje,
     * o último grupo que o teve (histórico `grupo_username_slug`). Um @
     * liberado e depois tomado por outro grupo resolve para o novo dono.
     */
    static async resolverIdPorSlug(slug) {
        const atual = await prismaClient_1.prisma.grupo.findFirst({ where: { username_slug: slug }, select: { id: true } });
        if (atual)
            return atual.id;
        const antigo = await prismaClient_1.prisma.grupoUsernameSlug.findFirst({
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
    static async getPublicBySlug(slug) {
        // O @ atual sempre ganha. Se ninguém tem esse @ hoje, pode ser um @
        // ANTIGO de um grupo que trocou de nome (link na bio do Instagram,
        // cartão impresso, mensagem antiga no WhatsApp): o histórico aponta o
        // grupo e a resposta sai com o @ atual, para a página redirecionar.
        // Caso real (2026-10-11): a bio do @feirinha.top apontava para
        // /g/associacao-feirinha-da-esquina, trocado na véspera.
        const id = await this.resolverIdPorSlug(slug);
        const grupo = id ? await prismaClient_1.prisma.grupo.findUnique({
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
        if (!grupo)
            throw new errorHandler_1.NotFoundError('Grupo');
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
            prismaClient_1.prisma.grupoWhatsapp.findMany({
                where: { grupo_id: grupo.id, deleted_at: null, publico: true },
                orderBy: { added_at: 'desc' },
                select: { id: true, whatsapp_number: true },
            }),
            prismaClient_1.prisma.grupoSocialProfile.findMany({
                where: { grupo_id: grupo.id, deleted_at: null, publico: true },
                orderBy: { added_at: 'desc' },
                select: { id: true, social_profile: true },
            }),
            // Only the header's display address, and only if público.
            prismaClient_1.prisma.grupoEndereco.findFirst({
                where: { grupo_id: grupo.id, deleted: false, principal: true, publico: true },
                orderBy: { created_at: 'desc' },
                include: { endereco: true },
            }),
        ]) : [[], [], null];
        // D48: grupo com repasse atrasado sai da vitrine inteiro. A página
        // pública precisa saber disso para não dizer "ainda não tem anúncios"
        // quando há anúncios no ar, só escondidos. Só o booleano cruza esta
        // fronteira — quanto e a quem é assunto de quem gere (Repasses). A
        // mesma pergunta em lote que a vitrine faz (pré-filtro barato: grupo
        // sem venda paga e liberada nunca está em atraso).
        const vendas_suspensas = (await grupoRepasseService_1.GrupoRepasseService.gruposEmAtraso([grupo.id])).has(grupo.id);
        return {
            ...rest,
            nome: grupo_nomes[0]?.nome ?? null,
            bio: grupo_bios[0]?.bio ?? null,
            logo_url: logo && !logo.deleted ? logo.imagem_url : null,
            vendas_suspensas,
            whatsapps,
            redes_sociais: redesSociais,
            endereco: enderecoPrincipal?.endereco ?? null,
            membros: grupo.perfil_publico ? await this.membrosPublicos(grupo.id) : [],
        };
    }
    /**
     * Membros visíveis na vitrine pública do grupo — criador + quem tem grant
     * aceito.
     *
     * Filtra por `perfil_publico` de CADA PESSOA: participar de um grupo não
     * publica ninguém. A vitrine do grupo é pública, mas o membro só aparece
     * nela se já tiver optado por ser visível a quem não está logado — é o
     * mesmo portão que /u/<slug> usa. E-mail nunca cruza esta fronteira (o
     * `listMembers` interno o expõe; este, não).
     */
    static async membrosPublicos(grupoId) {
        const select = {
            id: true,
            username_slug: true,
            usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
            usuario_bios: { orderBy: { created_at: 'desc' }, take: 1, select: { bio: true } },
            usuario_imagens: {
                where: { on_display: true, imagem: { deleted: false } },
                orderBy: { timestamp: 'desc' },
                take: 1,
                select: { imagem: { select: { imagem_url: true } } },
            },
        };
        const grupo = await prismaClient_1.prisma.grupo.findUnique({
            where: { id: grupoId },
            select: {
                created_by: true,
                criador: { select: select },
                grupo_funcionalidades: {
                    where: { deleted_at: null, accepted_at: { not: null }, usuario: { perfil_publico: true } },
                    select: { usuario: { select: select } },
                },
            },
        });
        if (!grupo)
            return [];
        // O criador entra na lista pelo mesmo portão dos demais.
        const criadorPublico = grupo.created_by
            ? await prismaClient_1.prisma.usuario.findFirst({
                where: { id: grupo.created_by, perfil_publico: true },
                select: { id: true },
            })
            : null;
        const vistos = new Set();
        const out = [];
        const push = (u) => {
            if (!u || vistos.has(u.id))
                return;
            vistos.add(u.id);
            out.push({
                id: u.id,
                nome: u.usuario_nomes[0]?.nome ?? null,
                username_slug: u.username_slug,
                avatar_url: u.usuario_imagens[0]?.imagem.imagem_url ?? null,
                bio: u.usuario_bios[0]?.bio ?? null,
                is_creator: u.id === grupo.created_by,
            });
        };
        if (criadorPublico)
            push(grupo.criador);
        for (const g of grupo.grupo_funcionalidades)
            push(g.usuario);
        return out;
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
    static async getOwnPermissions(grupoId, viewerId) {
        // D79 (2026-11-01): quem não é do grupo da PLATAFORMA ainda consulta
        // as finanças dele — um nível próprio, "consultar", implícito (sem
        // linha de acesso, sem convite; a página de configurações do grupo não
        // lista ninguém a mais). O front esconde o resto da lente.
        if (!(await grupoAuthService_1.GrupoAuthService.canView(viewerId, grupoId)) && grupoAuthService_1.GrupoAuthService.ehConsultaPublica(grupoId)) {
            return {
                can_manage: false,
                is_creator: false,
                consulta: true,
                permissoes: [{ funcionalidade: 'financeiro', acesso: 'consultar' }],
            };
        }
        await grupoAuthService_1.GrupoAuthService.assertCanView(viewerId, grupoId);
        const rows = await prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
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
        const grupo = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        const permissoes = rows.map((r) => ({
            funcionalidade: r.funcionalidade.funcionalidade,
            acesso: r.acesso.acesso,
        }));
        // D79: membro do grupo da plataforma SEM acesso a finanças consulta como
        // qualquer pessoa — o nível implícito entra na lista, sem linha no banco.
        if (grupoAuthService_1.GrupoAuthService.ehConsultaPublica(grupoId)
            && !(await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(viewerId, grupoId, 'financeiro', 'visualizar'))) {
            permissoes.push({ funcionalidade: 'financeiro', acesso: 'consultar' });
        }
        return {
            can_manage: await grupoAuthService_1.GrupoAuthService.canManage(viewerId, grupoId),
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
    static async updateBio(grupoId, userId, bio) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(userId, grupoId);
        const trimmed = (bio ?? '').trim();
        if (trimmed.length > 2000) {
            throw new errorHandler_1.ValidationError('Descrição muito longa (máximo 2000 caracteres)');
        }
        await prismaClient_1.prisma.grupoBio.create({
            data: { grupo_id: grupoId, bio: trimmed, created_by: userId },
        });
        return { bio: trimmed || null };
    }
    static async update(grupoId, userId, input) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(userId, grupoId);
        const data = {};
        if (input.slug !== undefined) {
            data.username_slug = input.slug
                ? await (0, slugValidation_1.assertSlugAvailable)(input.slug, { excludeGroupId: grupoId })
                : null;
        }
        if (input.cnpj !== undefined) {
            data.cnpj = input.cnpj === null ? null : this.normalizeCnpj(input.cnpj);
        }
        if (input.pix_key !== undefined) {
            data.pix_key = input.pix_key === null ? null : this.normalizePixKey(input.pix_key);
            // Receber em nome do grupo exige o cadastro fiscal do grupo respondido.
            if (data.pix_key)
                await fiscalService_1.FiscalService.exigirCadastro({ grupoId });
        }
        if (input.pix_key_type !== undefined) {
            data.pix_key_type = input.pix_key_type === null ? null : this.normalizePixType(input.pix_key_type);
        }
        // A chave vai para o BR Code como está salva: telefone precisa do +55,
        // CPF/CNPJ só dígitos. Chave e tipo chegam em chamadas separadas (a
        // tela salva o tipo na hora e a chave no Salvar), então normaliza com
        // o que ficar valendo dos dois.
        if (input.pix_key !== undefined || input.pix_key_type !== undefined) {
            const atual = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { pix_key: true, pix_key_type: true } });
            const chave = input.pix_key !== undefined ? data.pix_key : atual?.pix_key ?? null;
            const tipo = input.pix_key_type !== undefined ? data.pix_key_type : atual?.pix_key_type ?? null;
            data.pix_key = (0, chavePix_1.normalizarChavePix)(chave, tipo);
        }
        if (input.is_vendedor !== undefined) {
            data.is_vendedor = input.is_vendedor;
        }
        // Vitrine pública do grupo — mesmo opt-in do usuario.perfil_publico,
        // só que o grupo nasce visível (ver comentário no schema).
        if (input.perfil_publico !== undefined) {
            data.perfil_publico = input.perfil_publico;
        }
        if (input.entrega_local_valor !== undefined) {
            if (input.entrega_local_valor != null && (!Number.isFinite(input.entrega_local_valor) || input.entrega_local_valor < 0)) {
                throw new errorHandler_1.ValidationError('Valor de entrega inválido');
            }
            data.entrega_local_valor = input.entrega_local_valor;
        }
        if (input.envio_correios !== undefined) {
            // Correios exige emitir nota: cadastro respondido e perfil ≠ nao_contribuinte.
            if (input.envio_correios)
                await fiscalService_1.FiscalService.exigirPerfilParaCorreios({ grupoId });
            data.envio_correios = input.envio_correios;
        }
        if (input.retirada_local !== undefined) {
            data.retirada_local = input.retirada_local;
        }
        // D53: o dia do repasse muda sempre aos pares (ciclo + dia); o CHECK do
        // banco garante o mesmo. Mudar o ciclo não reescreve vencimentos já
        // vencidos: o vencimento é calculado na leitura, da liberação de cada
        // venda com o ciclo ATUAL — o grupo não escapa do atraso trocando o dia.
        if (input.repasse_ciclo !== undefined || input.repasse_dia !== undefined) {
            Object.assign(data, await this.normalizeCiclo(input.repasse_ciclo ?? null, input.repasse_dia ?? null, grupoId));
        }
        if (input.entrega_cidades !== undefined) {
            await (0, marketplaceUtils_1.replaceEntregaCidades)({ grupoId }, (0, marketplaceUtils_1.parseEntregaCidades)(input.entrega_cidades));
        }
        if (Object.keys(data).length > 0) {
            // O @ anterior é lido ANTES de gravar, para o histórico registrar a troca.
            const anterior = input.slug !== undefined
                ? (await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { username_slug: true } }))?.username_slug ?? null
                : null;
            await prismaClient_1.prisma.grupo.update({ where: { id: grupoId }, data });
            if (input.slug !== undefined)
                await this.registrarTrocaDeSlug(grupoId, anterior, data.username_slug ?? null, userId);
        }
        return this.getById(grupoId, userId);
    }
    /**
     * D53: ciclo + dia validados juntos (mensagem legível no lugar do CHECK do
     * banco). "Sem repasse" ('nenhum', 2026-10-26) só para grupo com cadastro
     * fiscal MEI e no máximo UMA pessoa autorizada como produtora — é a
     * declaração de que todo o dinheiro já cai na conta dessa pessoa.
     */
    static async normalizeCiclo(ciclo, dia, grupoId) {
        let out;
        try {
            out = (0, repasseCiclo_1.validarCiclo)(ciclo, dia);
        }
        catch (e) {
            throw new errorHandler_1.ValidationError(e?.message ?? 'Dia do repasse inválido');
        }
        if (out.repasse_ciclo === 'nenhum') {
            const g = grupoId ? await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { mei: true } }) : null;
            if (!g?.mei) {
                throw new errorHandler_1.ValidationError('"Sem repasse" só vale para grupo com cadastro fiscal MEI — marque MEI no cadastro fiscal do grupo primeiro');
            }
            const produtoras = await prismaClient_1.prisma.grupoPessoa.count({ where: { grupo_id: grupoId, deleted_at: null, produtora_autorizada: true } });
            if (produtoras > 1) {
                throw new errorHandler_1.ValidationError(`"Sem repasse" exige um único produtor: há ${produtoras} pessoas marcadas como produtoras — desmarque as outras em Pessoas do grupo`);
            }
        }
        return out;
    }
    /**
     * Set/clear the grupo's daily windows ('HH:MM' pairs) — same semantics as
     * UserProfileService.updateHorarios: the pedidos window gates the grupo's
     * listings in the feirinha; entregas is informational.
     */
    static async updateHorarios(grupoId, userId, input) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(userId, grupoId);
        const patch = (0, horarioComercial_1.buildHorariosPatch)(input);
        return prismaClient_1.prisma.grupo.update({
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
    static async getComissao(grupoId, viewerId) {
        await grupoAuthService_1.GrupoAuthService.assertCanView(viewerId, grupoId);
        const rows = await prismaClient_1.prisma.grupoCommission.findMany({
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
    static async setComissao(grupoId, userId, percentualGrupo) {
        // The group↔produtor split is a finance decision: whoever manages the
        // grupo's finances sets it, same as who registers repasses. canManage
        // (creator / perfil-gerenciar) passes through hasGrupoGrant anyway.
        const grupo = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
        if (!grupo)
            throw new errorHandler_1.NotFoundError('Grupo');
        if (!(await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(userId, grupoId, 'financeiro', 'gerenciar'))) {
            throw new errorHandler_1.ForbiddenError('Só quem gerencia as finanças do grupo define a comissão');
        }
        const pct = Number(percentualGrupo);
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
            throw new errorHandler_1.ValidationError('Percentual do grupo deve estar entre 0 e 100');
        }
        // DECIMAL(5,2): duas casas.
        const rounded = Math.round(pct * 100) / 100;
        await prismaClient_1.prisma.grupoCommission.create({
            data: { grupo_id: grupoId, commission_percent: rounded, created_by: userId },
        });
        return this.getComissao(grupoId, userId);
    }
}
exports.GrupoService = GrupoService;
//# sourceMappingURL=grupoService.js.map