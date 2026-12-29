import { randomUUID } from 'crypto';
import { jest } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { ImageService } from '../../src/services/content/imageService';
import { SpacesService } from '../../src/services/infra/spacesService';
import { createUserWithPassword } from '../helpers/testHelpers';

// 2026-12-27: documento em PDF (identidade e pedido de venda) fica SÓ no
// armazenamento privado, e um arquivo que só diz ser PDF é recusado.
describe('documento em PDF', () => {
    let userId: string;
    const arquivo = (conteudo: string) => ({ buffer: Buffer.from(conteudo), mimetype: 'application/pdf', originalname: 'cnh.pdf', size: conteudo.length }) as Express.Multer.File;
    beforeAll(async () => { userId = (await createUserWithPassword({ email: `docpdf-${randomUUID()}@example.com`, senha: 'Senha123!' })).id; });
    beforeEach(() => { jest.spyOn(SpacesService, 'isConfigured').mockReturnValue(true); });
    afterEach(() => jest.restoreAllMocks());
    afterAll(async () => {
        await prisma.imagem.deleteMany({ where: { uploaded_by: userId } });
        await prisma.usuario.deleteMany({ where: { id: userId } });
        await prisma.$disconnect();
    });

    it('vai para o privado, na pasta documentos, sem endereço público', async () => {
        const privado = jest.spyOn(SpacesService, 'uploadPrivateFile').mockImplementation(async (o: any) => ({ key: `${o.folder}/${o.filename}` }) as any);
        const publico = jest.spyOn(SpacesService, 'uploadFile').mockRejectedValue(new Error('não deveria ser chamado'));
        const img = await ImageService.createDocumento({ file: arquivo('%PDF-1.4 teste'), userId });
        expect(privado).toHaveBeenCalledWith(expect.objectContaining({ folder: 'documentos', mimetype: 'application/pdf' }));
        expect(publico).not.toHaveBeenCalled();
        const linha = await prisma.imagem.findUniqueOrThrow({ where: { id: img.id } });
        expect(linha.imagem_url).toMatch(/^documentos\/.+\.pdf$/);
        expect(ImageService.isPrivada(linha.imagem_url)).toBe(true);
    });

    it('arquivo que só diz ser PDF é recusado e nada é guardado', async () => {
        const privado = jest.spyOn(SpacesService, 'uploadPrivateFile').mockResolvedValue({} as any);
        await expect(ImageService.createDocumento({ file: arquivo('<html>oi</html>'), userId })).rejects.toThrow(/PDF válido/);
        expect(privado).not.toHaveBeenCalled();
    });
});
