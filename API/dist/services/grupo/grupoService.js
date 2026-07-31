"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("./grupoAuthService");
const slugValidation_1 = require("../../utils/slugValidation");
const horarioComercial_1 = require("../../utils/horarioComercial");
const marketplaceUtils_1 = require("../marketplace/marketplaceUtils");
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
        const pixKey = this.normalizePixKey(input.pix_key);
        const pixType = this.normalizePixType(input.pix_key_type);
        const isVendedor = input.is_vendedor === true;
        const grupoId = await prismaClient_1.prisma.$transaction(async (tx) => {
            const created = await tx.grupo.create({
                data: {
                    username_slug: slug,
                    cnpj,
                    created_by: creatorId,
                    pix_key: pixKey,
                    pix_key_type: pixType,
                    is_vendedor: isVendedor,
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
            return created.id;
        });
        return this.getById(grupoId, creatorId);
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
            },
        });
        return grupos.map((g) => ({
            id: g.id,
            username_slug: g.username_slug,
            cnpj: g.cnpj,
            created_by: g.created_by,
            created_at: g.created_at,
            pix_key: g.pix_key,
            pix_key_type: g.pix_key_type,
            is_vendedor: g.is_vendedor,
            nome: g.grupo_nomes[0]?.nome ?? null,
            is_creator: g.created_by === usuarioId,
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
                efi_conta: true,
                entrega_local_valor: true,
                envio_correios: true,
                retirada_local: true,
                is_vendedor: true,
                horario_pedidos_inicio: true,
                horario_pedidos_fim: true,
                horario_pedidos_dias: true,
                horario_entregas_inicio: true,
                horario_entregas_fim: true,
                horario_entregas_dias: true,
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
        const entregaCidades = await prismaClient_1.prisma.entregaLocalCidade.findMany({
            where: { grupo_id: grupoId },
            orderBy: [{ uf: 'asc' }, { cidade: 'asc' }],
            select: { cidade: true, uf: true, ibge_code: true },
        });
        const { grupo_nomes, grupo_bios, grupo_commissions, ...rest } = grupo;
        return {
            ...rest,
            nome: grupo_nomes[0]?.nome ?? null,
            bio: grupo_bios[0]?.bio ?? null,
            comissao_percent: grupo_commissions[0] ? Number(grupo_commissions[0].commission_percent) : 0,
            entrega_cidades: entregaCidades,
            can_manage: canManage,
        };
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
        const grupo = await prismaClient_1.prisma.grupo.findFirst({
            where: { username_slug: slug },
            select: {
                id: true,
                username_slug: true,
                is_vendedor: true,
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
        });
        if (!grupo)
            throw new errorHandler_1.NotFoundError('Grupo');
        const { grupo_nomes, grupo_bios, grupo_imagens, ...rest } = grupo;
        const logo = grupo_imagens[0]?.imagem;
        // Contacts the grupo explicitly marked público — the identity header
        // on /g/:slug renders them. Everything else stays members-only.
        const [whatsapps, redesSociais, enderecoPrincipal] = await Promise.all([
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
        ]);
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
    static async getOwnPermissions(grupoId, viewerId) {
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
        return {
            can_manage: await grupoAuthService_1.GrupoAuthService.canManage(viewerId, grupoId),
            permissoes: rows.map((r) => ({
                funcionalidade: r.funcionalidade.funcionalidade,
                acesso: r.acesso.acesso,
            })),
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
        }
        if (input.pix_key_type !== undefined) {
            data.pix_key_type = input.pix_key_type === null ? null : this.normalizePixType(input.pix_key_type);
        }
        if (input.efi_conta !== undefined) {
            // Conta Efí do grupo (favorecido do split nativo Pix) — só dígitos.
            const digits = (input.efi_conta ?? '').replace(/\D/g, '');
            if (digits.length > 20)
                throw new errorHandler_1.ValidationError('Conta Efí inválida (máximo 20 dígitos)');
            data.efi_conta = digits || null;
        }
        if (input.is_vendedor !== undefined) {
            data.is_vendedor = input.is_vendedor;
        }
        if (input.entrega_local_valor !== undefined) {
            if (input.entrega_local_valor != null && (!Number.isFinite(input.entrega_local_valor) || input.entrega_local_valor < 0)) {
                throw new errorHandler_1.ValidationError('Valor de entrega local inválido');
            }
            data.entrega_local_valor = input.entrega_local_valor;
        }
        if (input.envio_correios !== undefined) {
            data.envio_correios = input.envio_correios;
        }
        if (input.retirada_local !== undefined) {
            data.retirada_local = input.retirada_local;
        }
        if (input.entrega_cidades !== undefined) {
            await (0, marketplaceUtils_1.replaceEntregaCidades)({ grupoId }, (0, marketplaceUtils_1.parseEntregaCidades)(input.entrega_cidades));
        }
        if (Object.keys(data).length > 0) {
            await prismaClient_1.prisma.grupo.update({ where: { id: grupoId }, data });
        }
        return this.getById(grupoId, userId);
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
        await grupoAuthService_1.GrupoAuthService.assertCanManage(userId, grupoId);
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