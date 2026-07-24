"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoEnderecoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const enderecoService_1 = require("../user/enderecoService");
const grupoAuthService_1 = require("./grupoAuthService");
const enderecoService = new enderecoService_1.EnderecoService();
/**
 * Manage addresses linked to a grupo. Uses Prisma directly — `GrupoEndereco`
 * model matches the live DB.
 *
 * Each add appends a row with `deleted = false` and `created_by/_at` filled.
 * Removing an address is an in-place soft delete: the latest non-deleted row
 * for that endereco_id gets `deleted = true`, `deleted_at = now()`, and
 * `deleted_by = userId`. "Active" addresses = rows with `deleted = false`.
 */
class GrupoEnderecoService {
    static async previewCep(usuarioId, grupoId, cep) {
        await grupoAuthService_1.GrupoAuthService.assertCanView(usuarioId, grupoId);
        return enderecoService.previewCep(cep);
    }
    static async list(usuarioId, grupoId) {
        await grupoAuthService_1.GrupoAuthService.assertCanView(usuarioId, grupoId);
        const rows = await prismaClient_1.prisma.grupoEndereco.findMany({
            where: { grupo_id: grupoId, deleted: false },
            orderBy: { created_at: 'desc' },
            include: { endereco: true },
        });
        // One active row per endereco_id (a re-add after delete would create a
        // new row); de-dupe by keeping the most recent active row per address.
        const latest = new Map();
        for (const r of rows) {
            if (!latest.has(r.endereco_id))
                latest.set(r.endereco_id, r);
        }
        return Array.from(latest.values()).map((r) => ({
            ...r.endereco,
            publico: r.publico,
            principal: r.principal,
            link_timestamp: r.created_at,
        }));
    }
    static async add(usuarioId, grupoId, cep, complemento, nome, publico = false, horario) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(usuarioId, grupoId);
        const endereco = await enderecoService.createEndereco({
            cep,
            complemento,
            nome,
            horario,
            created_by: usuarioId,
        });
        // The very first active address becomes the principal (the one the
        // identity header displays) — later ones need an explicit pick.
        const jaTem = await prismaClient_1.prisma.grupoEndereco.count({
            where: { grupo_id: grupoId, deleted: false },
        });
        await prismaClient_1.prisma.grupoEndereco.create({
            data: {
                grupo_id: grupoId,
                endereco_id: endereco.id,
                publico,
                principal: jaTem === 0,
                created_by: usuarioId,
            },
        });
        return endereco;
    }
    /**
     * Mark ONE address as the header's display address — unsets every other
     * active link first, so at most one is principal per grupo.
     */
    static async setPrincipal(usuarioId, grupoId, enderecoId) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(usuarioId, grupoId);
        const alvo = await prismaClient_1.prisma.grupoEndereco.findFirst({
            where: { grupo_id: grupoId, endereco_id: enderecoId, deleted: false },
            orderBy: { created_at: 'desc' },
            select: { id: true },
        });
        if (!alvo)
            throw new errorHandler_1.NotFoundError('Endereço');
        await prismaClient_1.prisma.$transaction([
            prismaClient_1.prisma.grupoEndereco.updateMany({
                where: { grupo_id: grupoId, deleted: false, principal: true },
                data: { principal: false },
            }),
            prismaClient_1.prisma.grupoEndereco.update({
                where: { id: alvo.id },
                data: { principal: true },
            }),
        ]);
    }
    static async remove(usuarioId, grupoId, enderecoId) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(usuarioId, grupoId);
        if (!enderecoId)
            throw new errorHandler_1.ValidationError('endereco_id é obrigatório');
        const latest = await prismaClient_1.prisma.grupoEndereco.findFirst({
            where: { grupo_id: grupoId, endereco_id: enderecoId, deleted: false },
            orderBy: { created_at: 'desc' },
            select: { id: true },
        });
        if (!latest)
            throw new errorHandler_1.NotFoundError('Endereço');
        await prismaClient_1.prisma.grupoEndereco.update({
            where: { id: latest.id },
            data: {
                deleted: true,
                deleted_at: new Date(),
                deleted_by: usuarioId,
            },
        });
    }
}
exports.GrupoEnderecoService = GrupoEnderecoService;
//# sourceMappingURL=grupoEnderecoService.js.map