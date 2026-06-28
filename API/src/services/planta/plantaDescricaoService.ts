import { prisma } from '../../prismaClient';
import { ValidationError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';

/**
 * Append-only description history. Latest row is the current description.
 * Empty string clears (returns null and skips the insert).
 */
export class PlantaDescricaoService {
    static async update(plantaId: string, userId: string, descricao: string) {
        await ResourceAuthService.assertCanManage(userId, 'planta', plantaId);

        const trimmed = (descricao ?? '').trim();
        if (trimmed.length > 5000) throw new ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        if (!trimmed) return { descricao: null };

        await prisma.plantaDescricao.create({
            data: { planta_ou_semente_id: plantaId, descricao: trimmed, created_by: userId },
        });
        return { descricao: trimmed };
    }
}
