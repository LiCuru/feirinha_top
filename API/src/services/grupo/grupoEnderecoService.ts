import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { EnderecoService } from '../user/enderecoService';
import { GrupoAuthService } from './grupoAuthService';

const enderecoService = new EnderecoService();

/**
 * Manage addresses linked to a grupo. Uses Prisma directly — `GrupoEndereco`
 * model matches the live DB.
 *
 * The link is event-sourced: every add/remove appends a row. An address is
 * "active" for the grupo when its latest event for that endereco_id is not
 * DELETE.
 */
export class GrupoEnderecoService {
    static async previewCep(usuarioId: string, grupoId: string, cep: string) {
        await GrupoAuthService.assertCanView(usuarioId, grupoId);
        return enderecoService.previewCep(cep);
    }

    static async list(usuarioId: string, grupoId: string) {
        await GrupoAuthService.assertCanView(usuarioId, grupoId);

        const events = await prisma.grupoEndereco.findMany({
            where: { grupo_id: grupoId },
            orderBy: { timestamp: 'desc' },
            include: { endereco: true },
        });

        const latest = new Map<string, typeof events[number]>();
        for (const ev of events) {
            if (!latest.has(ev.endereco_id)) latest.set(ev.endereco_id, ev);
        }

        return Array.from(latest.values())
            .filter((ev) => ev.modification_type !== 'DELETE')
            .map((ev) => ({ ...ev.endereco, link_timestamp: ev.timestamp }));
    }

    static async add(
        usuarioId: string,
        grupoId: string,
        cep: string,
        complemento?: string,
        nome?: string,
    ) {
        await GrupoAuthService.assertCanManage(usuarioId, grupoId);

        const endereco = await enderecoService.createEndereco({
            cep,
            complemento,
            nome,
            created_by: usuarioId,
        });

        await prisma.grupoEndereco.create({
            data: {
                grupo_id: grupoId,
                endereco_id: endereco.id,
                modified_by: usuarioId,
                modification_type: 'CREATE',
            },
        });

        return endereco;
    }

    static async remove(usuarioId: string, grupoId: string, enderecoId: string) {
        await GrupoAuthService.assertCanManage(usuarioId, grupoId);

        if (!enderecoId) throw new ValidationError('endereco_id é obrigatório');

        const events = await prisma.grupoEndereco.findMany({
            where: { grupo_id: grupoId, endereco_id: enderecoId },
            orderBy: { timestamp: 'desc' },
            take: 1,
        });
        const latest = events[0];
        if (!latest || latest.modification_type === 'DELETE') {
            throw new NotFoundError('Endereço');
        }

        await prisma.grupoEndereco.create({
            data: {
                grupo_id: grupoId,
                endereco_id: enderecoId,
                modified_by: usuarioId,
                modification_type: 'DELETE',
            },
        });
    }
}
