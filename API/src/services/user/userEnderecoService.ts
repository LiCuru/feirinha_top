import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { EnderecoService } from './enderecoService';

const enderecoService = new EnderecoService();

export class UserEnderecoService {
    /**
     * Look up CEP info via ViaCEP/BrasilAPI without persisting anything.
     */
    static async previewCep(cep: string) {
        return enderecoService.previewCep(cep);
    }

    /**
     * Return the user's currently-active addresses. The usuario_endereco table
     * is event-sourced (CREATE/DELETE rows). An address is active if the
     * latest event for that endereco_id is not DELETE.
     */
    static async listEnderecos(usuarioId: string) {
        const events = await prisma.usuarioEndereco.findMany({
            where: { usuario_id: usuarioId },
            orderBy: { timestamp: 'desc' },
            include: { endereco: true },
        });

        const latestByEnderecoId = new Map<string, typeof events[number]>();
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
    static async addEndereco(
        usuarioId: string,
        cep: string,
        complemento?: string,
        nome?: string,
        publico = false,
    ) {
        const endereco = await enderecoService.createEndereco({
            cep,
            complemento,
            nome,
            created_by: usuarioId,
        });

        await prisma.usuarioEndereco.create({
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
    static async removeEndereco(usuarioId: string, enderecoId: string) {
        if (!enderecoId) throw new ValidationError('endereco_id é obrigatório');

        const events = await prisma.usuarioEndereco.findMany({
            where: { usuario_id: usuarioId, endereco_id: enderecoId },
            orderBy: { timestamp: 'desc' },
            take: 1,
        });
        const latest = events[0];
        if (!latest || latest.modification_type === 'DELETE') {
            throw new NotFoundError('Endereço');
        }

        await prisma.usuarioEndereco.create({
            data: {
                usuario_id: usuarioId,
                endereco_id: enderecoId,
                modified_by: usuarioId,
                modification_type: 'DELETE',
            },
        });
    }

    /**
     * Torna um endereço já cadastrado público ou privado (2026-11-27). O
     * vínculo é uma trilha de eventos: acrescenta um UPDATE com a nova
     * visibilidade — quem lê usa o evento mais recente que não seja DELETE.
     */
    static async setPublico(usuarioId: string, enderecoId: string, publico: boolean) {
        const latest = await prisma.usuarioEndereco.findFirst({
            where: { usuario_id: usuarioId, endereco_id: enderecoId },
            orderBy: { timestamp: 'desc' },
        });
        if (!latest || latest.modification_type === 'DELETE') throw new NotFoundError('Endereço');
        if (latest.publico === publico) return;
        await prisma.usuarioEndereco.create({
            data: { usuario_id: usuarioId, endereco_id: enderecoId, modified_by: usuarioId, modification_type: 'UPDATE', publico },
        });
    }
}
