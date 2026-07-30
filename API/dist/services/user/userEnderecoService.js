"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserEnderecoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const enderecoService_1 = require("./enderecoService");
const enderecoService = new enderecoService_1.EnderecoService();
class UserEnderecoService {
    /**
     * Look up CEP info via ViaCEP/BrasilAPI without persisting anything.
     */
    static async previewCep(cep) {
        return enderecoService.previewCep(cep);
    }
    /**
     * Return the user's currently-active addresses. The usuario_endereco table
     * is event-sourced (CREATE/DELETE rows). An address is active if the
     * latest event for that endereco_id is not DELETE.
     */
    static async listEnderecos(usuarioId) {
        const events = await prismaClient_1.prisma.usuarioEndereco.findMany({
            where: { usuario_id: usuarioId },
            orderBy: { timestamp: 'desc' },
            include: { endereco: true },
        });
        const latestByEnderecoId = new Map();
        for (const ev of events) {
            if (!latestByEnderecoId.has(ev.endereco_id)) {
                latestByEnderecoId.set(ev.endereco_id, ev);
            }
        }
        return Array.from(latestByEnderecoId.values())
            .filter((ev) => ev.modification_type !== 'DELETE')
            // `publico` lives on the link event, not on endereco (the same CEP
            // can be linked by several people with different visibility), so it
            // is spread in from the event AFTER the endereco fields.
            .map((ev) => ({ ...ev.endereco, publico: ev.publico, link_timestamp: ev.timestamp }));
    }
    /**
     * Create a new endereco record (with full CEP enrichment) and link it to
     * the user. Always creates a new endereco — supports per-user complementos
     * for the same CEP.
     */
    static async addEndereco(usuarioId, cep, complemento, nome, publico = false) {
        const endereco = await enderecoService.createEndereco({
            cep,
            complemento,
            nome,
            created_by: usuarioId,
        });
        await prismaClient_1.prisma.usuarioEndereco.create({
            data: {
                usuario_id: usuarioId,
                endereco_id: endereco.id,
                modified_by: usuarioId,
                modification_type: 'CREATE',
                publico,
            },
        });
        return { ...endereco, publico };
    }
    /**
     * Soft-remove by appending a DELETE event. Verifies the address is
     * currently linked (and active) to this user before doing so.
     */
    static async removeEndereco(usuarioId, enderecoId) {
        if (!enderecoId)
            throw new errorHandler_1.ValidationError('endereco_id é obrigatório');
        const events = await prismaClient_1.prisma.usuarioEndereco.findMany({
            where: { usuario_id: usuarioId, endereco_id: enderecoId },
            orderBy: { timestamp: 'desc' },
            take: 1,
        });
        const latest = events[0];
        if (!latest || latest.modification_type === 'DELETE') {
            throw new errorHandler_1.NotFoundError('Endereço');
        }
        await prismaClient_1.prisma.usuarioEndereco.create({
            data: {
                usuario_id: usuarioId,
                endereco_id: enderecoId,
                modified_by: usuarioId,
                modification_type: 'DELETE',
            },
        });
    }
}
exports.UserEnderecoService = UserEnderecoService;
//# sourceMappingURL=userEnderecoService.js.map