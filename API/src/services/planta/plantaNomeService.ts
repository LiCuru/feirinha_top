import { prisma } from '../../prismaClient';
import { ValidationError } from '../../middleware/errorHandler';
import { PlantaAuthService } from './plantaAuthService';

/**
 * Append-only name history for plantas. The latest row is the current name.
 * (Same shape as UserProfileService.updateNome / GrupoNomeService.update.)
 */
export class PlantaNomeService {
    static async update(plantaId: string, userId: string, nome: string) {
        await PlantaAuthService.assertCanManage(userId, plantaId);

        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2) throw new ValidationError('Nome deve ter ao menos 2 caracteres');
        if (trimmed.length > 255) throw new ValidationError('Nome muito longo (máximo 255 caracteres)');

        await prisma.plantaNome.create({
            data: { planta_ou_semente_id: plantaId, nome: trimmed, created_by: userId },
        });
        return { nome: trimmed };
    }
}
