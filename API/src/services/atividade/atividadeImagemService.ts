import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';
import { mascaraDeAutor } from './atividadeAutor';
import { ProdutoVendaService } from '../marketplace/produtoVendaService';

/**
 * Imagens de uma atividade (produção). Soft-delete via
 * deleted/deleted_by/deleted_at; uma principal por vez. Espelha ProdutoArtesanalImagemService.
 */
export class AtividadeImagemService {
    static async add(
        userId: string,
        atividadeId: string,
        imagemId: string,
        opts: { makePrincipal?: boolean; dataDaImagem?: string | null } = {},
    ) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        if (!imagemId) throw new ValidationError('imagem_id é obrigatório');

        const imagem = await prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (!imagem || imagem.deleted) throw new NotFoundError('Imagem');
        if (imagem.uploaded_by !== userId) throw new ValidationError('Você só pode usar imagens que você mesmo enviou');

        let dataDaImagem: Date | null = null;
        if (opts.dataDaImagem?.trim()) {
            const parsed = new Date(opts.dataDaImagem.trim());
            if (Number.isNaN(parsed.getTime())) throw new ValidationError('data_da_imagem inválida');
            dataDaImagem = parsed;
        }

        const existing = await prisma.atividadeImagem.count({ where: { atividade_id: atividadeId, deleted: false } });
        const principal = !!opts.makePrincipal || existing === 0;
        if (principal) {
            await prisma.atividadeImagem.updateMany({
                where: { atividade_id: atividadeId, deleted: false, principal: true },
                data: { principal: false },
            });
        }
        return prisma.atividadeImagem.create({
            data: { atividade_id: atividadeId, imagem_id: imagemId, principal, data_da_imagem: dataDaImagem, created_by: userId },
            select: {
                id: true, principal: true, data_da_imagem: true, created_at: true,
                imagem: { select: { id: true, imagem_url: true, video_url: true } },
            },
        });
    }

    static async list(userId: string | null, atividadeId: string) {
        await ResourceAuthService.assertCanView(userId, 'atividade', atividadeId);
        const rows = await prisma.atividadeImagem.findMany({
            where: { atividade_id: atividadeId, deleted: false },
            // Da mais nova para a mais velha: as datadas em ordem decrescente
            // (empate pelo envio mais recente) e, por último, as sem data — a
            // foto do dia da criação, a mais antiga da linha do tempo.
            orderBy: [{ data_da_imagem: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: {
                id: true, principal: true, data_da_imagem: true, created_at: true,
                imagem: { select: { id: true, imagem_url: true, video_url: true } },
                creator: { select: userProfileSelect },
            },
        });
        // De fora, o autor de cada foto é o grupo (ver atividadeAutor.ts).
        const { autor } = await mascaraDeAutor(userId, atividadeId);
        return rows.map((r) => ({ ...r, creator: autor(toUserProfile(r.creator)) }));
    }

    static async setPrincipal(userId: string, atividadeId: string, atividadeImagemId: string) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const target = await prisma.atividadeImagem.findUnique({
            where: { id: atividadeImagemId },
            select: { atividade_id: true, deleted: true },
        });
        if (!target || target.deleted || target.atividade_id !== atividadeId) throw new NotFoundError('Imagem da atividade');
        await prisma.$transaction([
            prisma.atividadeImagem.updateMany({
                where: { atividade_id: atividadeId, deleted: false, principal: true },
                data: { principal: false },
            }),
            prisma.atividadeImagem.update({ where: { id: atividadeImagemId }, data: { principal: true } }),
        ]);
    }

    /**
     * Remove a foto. Se era a última e a produção estava em algum anúncio, o
     * vínculo é desfeito (produção sem foto não aparece na vitrine) e os
     * anúncios afetados voltam em `anuncios_desvinculados`.
     */
    static async remove(userId: string, atividadeId: string, atividadeImagemId: string) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const result = await prisma.atividadeImagem.updateMany({
            where: { id: atividadeImagemId, atividade_id: atividadeId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Imagem da atividade');
        // 2026-11-29: sem foto, a produção sai dos anúncios da vitrine.
        return { anuncios_desvinculados: await ProdutoVendaService.desvincularProducaoSemFoto(atividadeId, userId) };
    }
}
