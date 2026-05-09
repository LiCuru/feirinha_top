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
 * The link is event-sourced: every add/remove appends a row. An address is
 * "active" for the grupo when its latest event for that endereco_id is not
 * DELETE.
 */
class GrupoEnderecoService {
    static async previewCep(usuarioId, grupoId, cep) {
        await grupoAuthService_1.GrupoAuthService.assertCanView(usuarioId, grupoId);
        return enderecoService.previewCep(cep);
    }
    static async list(usuarioId, grupoId) {
        await grupoAuthService_1.GrupoAuthService.assertCanView(usuarioId, grupoId);
        const events = await prismaClient_1.prisma.grupoEndereco.findMany({
            where: { grupo_id: grupoId },
            orderBy: { timestamp: 'desc' },
            include: { endereco: true },
        });
        const latest = new Map();
        for (const ev of events) {
            if (!latest.has(ev.endereco_id))
                latest.set(ev.endereco_id, ev);
        }
        return Array.from(latest.values())
            .filter((ev) => ev.modification_type !== 'DELETE')
            .map((ev) => ({ ...ev.endereco, link_timestamp: ev.timestamp }));
    }
    static async add(usuarioId, grupoId, cep, complemento, nome) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(usuarioId, grupoId);
        const endereco = await enderecoService.createEndereco({
            cep,
            complemento,
            nome,
            created_by: usuarioId,
        });
        await prismaClient_1.prisma.grupoEndereco.create({
            data: {
                grupo_id: grupoId,
                endereco_id: endereco.id,
                modified_by: usuarioId,
                modification_type: 'CREATE',
            },
        });
        return endereco;
    }
    static async remove(usuarioId, grupoId, enderecoId) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(usuarioId, grupoId);
        if (!enderecoId)
            throw new errorHandler_1.ValidationError('endereco_id é obrigatório');
        const events = await prismaClient_1.prisma.grupoEndereco.findMany({
            where: { grupo_id: grupoId, endereco_id: enderecoId },
            orderBy: { timestamp: 'desc' },
            take: 1,
        });
        const latest = events[0];
        if (!latest || latest.modification_type === 'DELETE') {
            throw new errorHandler_1.NotFoundError('Endereço');
        }
        await prismaClient_1.prisma.grupoEndereco.create({
            data: {
                grupo_id: grupoId,
                endereco_id: enderecoId,
                modified_by: usuarioId,
                modification_type: 'DELETE',
            },
        });
    }
}
exports.GrupoEnderecoService = GrupoEnderecoService;
//# sourceMappingURL=grupoEnderecoService.js.map