import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { CardHistoricoService } from '../historico/cardHistoricoService';

/**
 * Produto artesanal images (produto_artesanal_imagem). Soft-delete via
 * deleted/deleted_by/deleted_at. Only one image is "principal" at a time.
 * Same shape as AtividadeImagemService.
 */
export class ProdutoArtesanalImagemService {
    static async add(userId: string, produtoId: string, imagemId: string, makePrincipal = false) {
        await ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        if (!imagemId) throw new ValidationError('imagem_id é obrigatório');

        const imagem = await prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (!imagem || imagem.deleted) throw new NotFoundError('Imagem');
        if (imagem.uploaded_by !== userId) {
            throw new ValidationError('Você só pode usar imagens que você mesmo enviou');
        }

        const existing = await prisma.produtoArtesanalImagem.count({
            where: { produto_artesanal_id: produtoId, deleted: false },
        });
        const principal = makePrincipal || existing === 0;

        if (principal) {
            await prisma.produtoArtesanalImagem.updateMany({
                where: { produto_artesanal_id: produtoId, deleted: false, principal: true },
                data: { principal: false },
            });
        }

        const link = await prisma.produtoArtesanalImagem.create({
            data: {
                produto_artesanal_id: produtoId,
                imagem_id: imagemId,
                principal,
                created_by: userId,
            },
            select: {
                id: true,
                principal: true,
                created_at: true,
                imagem: { select: { id: true, imagem_url: true } },
            },
        });
        await CardHistoricoService.registrar(userId, [{ tipo: 'produto_artesanal', id: produtoId }], 'producao', 'foto_adicionada', 'Foto adicionada');
        return link;
    }

    static async list(userId: string, produtoId: string) {
        await ResourceAuthService.assertCanView(userId, 'produto_artesanal', produtoId);

        return prisma.produtoArtesanalImagem.findMany({
            where: { produto_artesanal_id: produtoId, deleted: false },
            orderBy: [{ principal: 'desc' }, { created_at: 'asc' }],
            select: {
                id: true,
                principal: true,
                created_at: true,
                imagem: { select: { id: true, imagem_url: true } },
            },
        });
    }

    static async setPrincipal(userId: string, produtoId: string, produtoImagemId: string) {
        await ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);

        const target = await prisma.produtoArtesanalImagem.findUnique({
            where: { id: produtoImagemId },
            select: { produto_artesanal_id: true, deleted: true },
        });
        if (!target || target.deleted || target.produto_artesanal_id !== produtoId) {
            throw new NotFoundError('Imagem do produto');
        }

        await prisma.$transaction([
            prisma.produtoArtesanalImagem.updateMany({
                where: { produto_artesanal_id: produtoId, deleted: false, principal: true },
                data: { principal: false },
            }),
            prisma.produtoArtesanalImagem.update({ where: { id: produtoImagemId }, data: { principal: true } }),
        ]);
        await CardHistoricoService.registrar(userId, [{ tipo: 'produto_artesanal', id: produtoId }], 'producao', 'foto_principal', 'Foto principal trocada');
    }

    static async remove(userId: string, produtoId: string, produtoImagemId: string) {
        await ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);

        const result = await prisma.produtoArtesanalImagem.updateMany({
            where: { id: produtoImagemId, produto_artesanal_id: produtoId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Imagem do produto');
        await CardHistoricoService.registrar(userId, [{ tipo: 'produto_artesanal', id: produtoId }], 'producao', 'foto_removida', 'Foto removida');
    }
}
