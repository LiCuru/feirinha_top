import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { EnderecoService } from '../user/enderecoService';
import { GrupoAuthService } from './grupoAuthService';

const enderecoService = new EnderecoService();

/**
 * Manage addresses linked to a grupo. Uses Prisma directly — `GrupoEndereco`
 * model matches the live DB.
 *
 * Each add appends a row with `deleted = false` and `created_by/_at` filled.
 * Removing an address is an in-place soft delete: the latest non-deleted row
 * for that endereco_id gets `deleted = true`, `deleted_at = now()`, and
 * `deleted_by = userId`. "Active" addresses = rows with `deleted = false`.
 */
export class GrupoEnderecoService {
    static async previewCep(usuarioId: string, grupoId: string, cep: string) {
        await GrupoAuthService.assertCanView(usuarioId, grupoId);
        return enderecoService.previewCep(cep);
    }

    static async list(usuarioId: string, grupoId: string) {
        await GrupoAuthService.assertCanView(usuarioId, grupoId);

        const rows = await prisma.grupoEndereco.findMany({
            where: { grupo_id: grupoId, deleted: false },
            orderBy: { created_at: 'desc' },
            include: { endereco: true },
        });

        // One active row per endereco_id (a re-add after delete would create a
        // new row); de-dupe by keeping the most recent active row per address.
        const latest = new Map<string, typeof rows[number]>();
        for (const r of rows) {
            if (!latest.has(r.endereco_id)) latest.set(r.endereco_id, r);
        }

        return Array.from(latest.values()).map((r) => ({
            ...r.endereco,
            link_timestamp: r.created_at,
        }));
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
                created_by: usuarioId,
            },
        });

        return endereco;
    }

    static async remove(usuarioId: string, grupoId: string, enderecoId: string) {
        await GrupoAuthService.assertCanManage(usuarioId, grupoId);

        if (!enderecoId) throw new ValidationError('endereco_id é obrigatório');

        const latest = await prisma.grupoEndereco.findFirst({
            where: { grupo_id: grupoId, endereco_id: enderecoId, deleted: false },
            orderBy: { created_at: 'desc' },
            select: { id: true },
        });
        if (!latest) throw new NotFoundError('Endereço');

        await prisma.grupoEndereco.update({
            where: { id: latest.id },
            data: {
                deleted: true,
                deleted_at: new Date(),
                deleted_by: usuarioId,
            },
        });
    }
}
