import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { GrupoAuthService } from './grupoAuthService';
import { assertSlugAvailable } from '../../utils/slugValidation';
import { buildHorariosPatch, HorariosInput } from '../../utils/horarioComercial';
import { parseEntregaCidades, replaceEntregaCidades } from '../marketplace/marketplaceUtils';

const PIX_KEY_TYPES = new Set(['cpf', 'cnpj', 'email', 'telefone', 'aleatoria']);

interface CreateGrupoInput {
    nome: string;
    slug?: string;
    cnpj?: string;
    pix_key?: string;
    pix_key_type?: string;
    is_vendedor?: boolean;
}

interface UpdateGrupoInput {
    slug?: string | null;
    cnpj?: string | null;
    pix_key?: string | null;
    pix_key_type?: string | null;
    efi_conta?: string | null;
    is_vendedor?: boolean;
    /** Taxa fixa da entrega local (null = não oferece; 0 = grátis). */
    entrega_local_valor?: number | null;
    envio_correios?: boolean;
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
        const pixKey = this.normalizePixKey(input.pix_key);
        const pixType = this.normalizePixType(input.pix_key_type);

        const isVendedor = input.is_vendedor === true;

        const grupoId = await prisma.$transaction(async (tx) => {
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
        if (!grupo) throw new NotFoundError('Grupo');

        const canManage = await GrupoAuthService.canManage(viewerId, grupoId);
        const entregaCidades = await prisma.entregaLocalCidade.findMany({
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
    static async getPublicBySlug(slug: string) {
        const grupo = await prisma.grupo.findFirst({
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
        if (!grupo) throw new NotFoundError('Grupo');

        const { grupo_nomes, grupo_bios, grupo_imagens, ...rest } = grupo;
        const logo = grupo_imagens[0]?.imagem;

        // Contacts the grupo explicitly marked público — the identity header
        // on /g/:slug renders them. Everything else stays members-only.
        const [whatsapps, redesSociais, enderecoPrincipal] = await Promise.all([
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
    static async getOwnPermissions(grupoId: string, viewerId: string) {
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

        return {
            can_manage: await GrupoAuthService.canManage(viewerId, grupoId),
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
        await GrupoAuthService.assertCanManage(userId, grupoId);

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
        }
        if (input.pix_key_type !== undefined) {
            data.pix_key_type = input.pix_key_type === null ? null : this.normalizePixType(input.pix_key_type);
        }
        if (input.efi_conta !== undefined) {
            // Conta Efí do grupo (favorecido do split nativo Pix) — só dígitos.
            const digits = (input.efi_conta ?? '').replace(/\D/g, '');
            if (digits.length > 20) throw new ValidationError('Conta Efí inválida (máximo 20 dígitos)');
            data.efi_conta = digits || null;
        }
        if (input.is_vendedor !== undefined) {
            data.is_vendedor = input.is_vendedor;
        }
        if (input.entrega_local_valor !== undefined) {
            if (input.entrega_local_valor != null && (!Number.isFinite(input.entrega_local_valor) || input.entrega_local_valor < 0)) {
                throw new ValidationError('Valor de entrega local inválido');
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
            await replaceEntregaCidades({ grupoId }, parseEntregaCidades(input.entrega_cidades));
        }

        if (Object.keys(data).length > 0) {
            await prisma.grupo.update({ where: { id: grupoId }, data });
        }

        return this.getById(grupoId, userId);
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

    static async setComissao(grupoId: string, userId: string, percentualGrupo: number) {
        await GrupoAuthService.assertCanManage(userId, grupoId);
        const pct = Number(percentualGrupo);
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
            throw new ValidationError('Percentual do grupo deve estar entre 0 e 100');
        }
        // DECIMAL(5,2): duas casas.
        const rounded = Math.round(pct * 100) / 100;
        await prisma.grupoCommission.create({
            data: { grupo_id: grupoId, commission_percent: rounded, created_by: userId },
        });
        return this.getComissao(grupoId, userId);
    }
}
