"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserProfileService = void 0;
const client_1 = require("@prisma/client");
const chavePix_1 = require("../../utils/chavePix");
const prismaClient_1 = require("../../prismaClient");
const fiscalService_1 = require("../fiscal/fiscalService");
const errorHandler_1 = require("../../middleware/errorHandler");
const slugValidation_1 = require("../../utils/slugValidation");
const horarioComercial_1 = require("../../utils/horarioComercial");
const marketplaceUtils_1 = require("../marketplace/marketplaceUtils");
class UserProfileService {
    /**
     * Append a new name row to usuario_nome. Latest row by timestamp = current name.
     */
    static async updateNome(usuarioId, nome) {
        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2) {
            throw new errorHandler_1.ValidationError('Nome deve ter ao menos 2 caracteres');
        }
        if (trimmed.length > 255) {
            throw new errorHandler_1.ValidationError('Nome muito longo (máximo 255 caracteres)');
        }
        await prismaClient_1.prisma.usuarioNome.create({
            data: { usuario_id: usuarioId, nome: trimmed },
        });
        return { nome: trimmed };
    }
    /**
     * Append a new bio row to usuario_bio (append-only history). Latest row by
     * created_at = current bio. An empty string clears the displayed bio.
     */
    static async updateBio(usuarioId, bio) {
        const trimmed = (bio ?? '').trim();
        if (trimmed.length > 2000) {
            throw new errorHandler_1.ValidationError('Bio muito longa (máximo 2000 caracteres)');
        }
        await prismaClient_1.prisma.usuarioBio.create({
            data: { usuario_id: usuarioId, bio: trimmed },
        });
        return { bio: trimmed };
    }
    /**
     * Set the user's username_slug. Validates regex (lowercase letters/numbers/hyphens, ≥2 chars)
     * and uniqueness across the usuario table.
     */
    static async updateSlug(usuarioId, slug) {
        const normalized = await (0, slugValidation_1.assertSlugAvailable)(slug, { excludeUserId: usuarioId });
        await prismaClient_1.prisma.$transaction(async (tx) => {
            const atual = await tx.usuario.findUnique({ where: { id: usuarioId }, select: { username_slug: true } });
            await tx.usuario.update({
                where: { id: usuarioId },
                data: { username_slug: normalized },
            });
            // Histórico append-only do @ (auditoria): uma linha por valor
            // assumido. Re-salvar o mesmo @ não gera linha. Conta que ainda
            // não tem histórico (anterior à tabela) ganha o @ antigo como
            // 'backfill' antes da troca, para a trilha não começar no meio.
            if (atual?.username_slug !== normalized) {
                if (atual?.username_slug) {
                    const tem = await tx.usuarioUsernameSlug.count({ where: { usuario_id: usuarioId } });
                    if (tem === 0) {
                        await tx.usuarioUsernameSlug.create({
                            data: { usuario_id: usuarioId, username_slug: atual.username_slug, origem: 'backfill', registrado_por: usuarioId },
                        });
                    }
                }
                await tx.usuarioUsernameSlug.create({
                    data: { usuario_id: usuarioId, username_slug: normalized, origem: 'alteracao', registrado_por: usuarioId },
                });
            }
        });
        return { username_slug: normalized };
    }
    /** Histórico do @ de uma conta, mais recente primeiro (auditoria). */
    static async slugHistorico(usuarioId) {
        const rows = await prismaClient_1.prisma.usuarioUsernameSlug.findMany({
            where: { usuario_id: usuarioId },
            orderBy: { timestamp: 'desc' },
            select: { id: true, username_slug: true, timestamp: true, origem: true, registrado_por: true },
        });
        return rows;
    }
    /**
     * Mark an existing image (which the user has uploaded) as their on-display
     * avatar. Appends a new usuario_imagem row; older rows are kept as history.
     */
    static async setAvatar(usuarioId, imagemId) {
        if (!imagemId)
            throw new errorHandler_1.ValidationError('imagem_id é obrigatório');
        const imagem = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (!imagem || imagem.deleted)
            throw new errorHandler_1.NotFoundError('Imagem');
        if (imagem.uploaded_by !== usuarioId) {
            throw new errorHandler_1.ValidationError('Você só pode usar imagens que você mesmo enviou');
        }
        await prismaClient_1.prisma.usuarioImagem.create({
            data: {
                usuario_id: usuarioId,
                imagem_id: imagemId,
                modified_by: usuarioId,
                on_display: true,
            },
        });
        return { imagem_id: imagemId };
    }
    /**
     * Return the URL of the user's current avatar (most recent usuario_imagem
     * row where on_display=true). Returns null if no avatar has been set or
     * the linked image has been deleted.
     */
    static async getCurrentAvatarUrl(usuarioId) {
        const row = await prismaClient_1.prisma.usuarioImagem.findFirst({
            where: { usuario_id: usuarioId, on_display: true },
            orderBy: { timestamp: 'desc' },
            select: { imagem: { select: { imagem_url: true, deleted: true } } },
        });
        if (!row || row.imagem.deleted)
            return null;
        return row.imagem.imagem_url;
    }
    /**
     * Return all profile data needed by the perfil page in one round-trip.
     */
    static async getFullProfile(usuarioId) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                id: true,
                email: true,
                username_slug: true,
                website: true,
                cpf: true,
                pix_key: true,
                pix_key_type: true,
                // A edição do perfil é onde o toggle público/privado vive agora.
                perfil_publico: true,
                entrega_local_valor: true,
                envio_correios: true,
                retirada_local: true,
                horario_pedidos_inicio: true,
                horario_pedidos_fim: true,
                horario_pedidos_dias: true,
                horario_entregas_inicio: true,
                horario_entregas_fim: true,
                horario_entregas_dias: true,
                usuario_nomes: {
                    orderBy: { timestamp: 'desc' },
                    take: 1,
                    select: { nome: true },
                },
                usuario_bios: {
                    orderBy: { created_at: 'desc' },
                    take: 1,
                    select: { bio: true },
                },
            },
        });
        if (!user)
            throw new errorHandler_1.NotFoundError('Usuário');
        const avatarUrl = await this.getCurrentAvatarUrl(usuarioId);
        const entregaCidades = await prismaClient_1.prisma.entregaLocalCidade.findMany({
            where: { usuario_id: usuarioId },
            orderBy: [{ uf: 'asc' }, { cidade: 'asc' }],
            select: { cidade: true, uf: true, ibge_code: true },
        });
        const cadastroFiscal = await fiscalService_1.FiscalService.getCadastro({ usuarioId }, { cru: true });
        const { usuario_nomes, usuario_bios, ...rest } = user;
        return {
            ...rest,
            nome: usuario_nomes[0]?.nome ?? null,
            bio: usuario_bios[0]?.bio ?? null,
            avatar_url: avatarUrl,
            entrega_cidades: entregaCidades,
            // Cadastro fiscal (crus — é o próprio dono lendo).
            cadastro_fiscal: cadastroFiscal,
        };
    }
    /**
     * Set/clear the seller's daily windows ('HH:MM' pairs). The pedidos window
     * gates the user's listings in the feirinha; entregas is informational.
     * Fields absent from `input` are left untouched.
     */
    static async updateHorarios(usuarioId, input) {
        const patch = (0, horarioComercial_1.buildHorariosPatch)(input);
        return prismaClient_1.prisma.usuario.update({
            where: { id: usuarioId },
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
     * Dados de recebimento do vendedor: CPF (Tier 0 — exigido pela fila de
     * aprovação), chave Pix (Tier 1 — sem ela os compradores não fecham
     * pedido). Campos ausentes ficam intocados; string vazia/null limpa.
     */
    static async updateRecebimento(usuarioId, input) {
        const data = {};
        if (input.cpf !== undefined) {
            const digits = (input.cpf ?? '').replace(/\D/g, '');
            if (digits && !(0, marketplaceUtils_1.isValidCpf)(digits)) {
                throw new errorHandler_1.ValidationError('CPF inválido (confira os dígitos)');
            }
            // Um CPF, uma conta: o mesmo documento não pode estar em dois
            // perfis (o índice único parcial uq_usuario_cpf é a garantia no
            // banco; aqui é a checagem que devolve um erro que se entende em
            // vez de um 500). O catch do P2002 abaixo cobre a corrida.
            if (digits) {
                const dono = await prismaClient_1.prisma.usuario.findFirst({
                    where: { cpf: digits, id: { not: usuarioId } },
                    select: { id: true },
                });
                if (dono)
                    throw new errorHandler_1.ValidationError('CPF já cadastrado em outra conta');
            }
            data.cpf = digits || null;
        }
        if (input.pix_key !== undefined) {
            const trimmed = (input.pix_key ?? '').trim();
            if (trimmed.length > 255)
                throw new errorHandler_1.ValidationError('Chave Pix muito longa (máximo 255 caracteres)');
            // Receber dinheiro (Tier 1) exige o cadastro fiscal respondido.
            if (trimmed)
                await fiscalService_1.FiscalService.exigirCadastro({ usuarioId });
            data.pix_key = trimmed || null;
        }
        if (input.pix_key_type !== undefined) {
            const lowered = (input.pix_key_type ?? '').trim().toLowerCase();
            const valid = ['cpf', 'cnpj', 'email', 'telefone', 'aleatoria'];
            if (lowered && !valid.includes(lowered)) {
                throw new errorHandler_1.ValidationError(`Tipo de chave Pix inválido (válidos: ${valid.join(', ')})`);
            }
            data.pix_key_type = lowered || null;
        }
        // Mesma regra do grupo: a chave vai crua para o BR Code, então telefone
        // precisa do +55 e CPF/CNPJ só dígitos (utils/chavePix.ts). Chave e
        // tipo chegam em chamadas separadas; normaliza com o que ficar valendo.
        if (input.pix_key !== undefined || input.pix_key_type !== undefined) {
            const atual = await prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { pix_key: true, pix_key_type: true } });
            const chave = input.pix_key !== undefined ? data.pix_key : atual?.pix_key ?? null;
            const tipo = input.pix_key_type !== undefined ? data.pix_key_type : atual?.pix_key_type ?? null;
            data.pix_key = (0, chavePix_1.normalizarChavePix)(chave, tipo);
        }
        if (Object.keys(data).length === 0) {
            throw new errorHandler_1.ValidationError('Ao menos um campo deve ser informado');
        }
        try {
            return await prismaClient_1.prisma.usuario.update({
                where: { id: usuarioId },
                data,
                select: { cpf: true, pix_key: true, pix_key_type: true },
            });
        }
        catch (e) {
            // Corrida entre a checagem acima e o UPDATE: o índice único fala.
            if (e instanceof client_1.Prisma.PrismaClientKnownRequestError && e.code === 'P2002' && /cpf/.test(String(e.meta?.target ?? ''))) {
                throw new errorHandler_1.ValidationError('CPF já cadastrado em outra conta');
            }
            throw e;
        }
    }
    /**
     * Configuração de entrega do vendedor: taxa fixa da entrega local
     * (null = não oferece; 0 = grátis), opt-in de despacho pelos Correios,
     * opt-in de retirada no local (o comprador busca no endereço dele) e as
     * cidades que ele atende na entrega local (replace-all; vazio = só o
     * próprio município). O frete cotado/cobrado no checkout deriva daqui
     * (FreteService).
     */
    static async updateEntrega(usuarioId, input) {
        const data = {};
        if (input.entrega_local_valor !== undefined) {
            if (input.entrega_local_valor != null && (!Number.isFinite(input.entrega_local_valor) || input.entrega_local_valor < 0)) {
                throw new errorHandler_1.ValidationError('Valor de entrega inválido');
            }
            data.entrega_local_valor = input.entrega_local_valor;
        }
        if (input.envio_correios !== undefined) {
            // Correios exige emitir nota: cadastro respondido e perfil ≠ nao_contribuinte.
            if (input.envio_correios)
                await fiscalService_1.FiscalService.exigirPerfilParaCorreios({ usuarioId });
            data.envio_correios = input.envio_correios;
        }
        if (input.retirada_local !== undefined)
            data.retirada_local = input.retirada_local;
        const temCidades = input.entrega_cidades !== undefined;
        if (Object.keys(data).length === 0 && !temCidades) {
            throw new errorHandler_1.ValidationError('Ao menos um campo deve ser informado');
        }
        if (temCidades) {
            await (0, marketplaceUtils_1.replaceEntregaCidades)({ usuarioId }, (0, marketplaceUtils_1.parseEntregaCidades)(input.entrega_cidades));
        }
        const selectEntrega = { entrega_local_valor: true, envio_correios: true, retirada_local: true };
        const row = Object.keys(data).length > 0
            ? await prismaClient_1.prisma.usuario.update({ where: { id: usuarioId }, data, select: selectEntrega })
            : await prismaClient_1.prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId }, select: selectEntrega });
        const entrega_cidades = await prismaClient_1.prisma.entregaLocalCidade.findMany({
            where: { usuario_id: usuarioId },
            orderBy: [{ uf: 'asc' }, { cidade: 'asc' }],
            select: { cidade: true, uf: true, ibge_code: true },
        });
        return { ...row, entrega_cidades };
    }
}
exports.UserProfileService = UserProfileService;
//# sourceMappingURL=userProfileService.js.map