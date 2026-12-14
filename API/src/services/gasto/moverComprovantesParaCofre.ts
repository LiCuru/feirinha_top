import { prisma } from '../../prismaClient';
import { SpacesService } from '../infra/spacesService';
import { ImageService } from '../content/imageService';
import { apagarMiniatura } from '../content/miniatura';

/**
 * Fotos de lançamento ANTIGAS (gasto ou ganho) para o cofre (2026-12-12).
 *
 * Até esta data a foto de um lançamento subia como foto comum: bucket público,
 * endereço que abre sem login. Daqui em diante ela nasce no bucket privado.
 * Esta rotina leva para lá o que já existia. Para cada imagem presa a um
 * lançamento (gasto ou ganho) cujo `imagem_url` ainda é um endereço http:
 *
 *   1. lê o arquivo do bucket público;
 *   2. grava no bucket privado, pasta `comprovantes/`;
 *   3. lê de volta e confere o tamanho;
 *   4. troca o `imagem_url` da linha pela chave privada;
 *   5. só então apaga o arquivo público e a miniatura dele.
 *
 * A ordem importa: se cair no meio, sobra uma cópia a mais, nunca um
 * comprovante perdido. Rodar de novo retoma de onde parou (quem já foi
 * movido não tem mais endereço http e não entra na lista).
 *
 * Não é movida a imagem que também é foto pública de outra coisa (anúncio,
 * perfil, grupo, produção, categoria): apagá-la do bucket público
 * quebraria a outra tela. Essas saem na lista `puladas`, para olhar à mão.
 *
 * Sem `aplicar: true` nada é alterado: a rotina só conta e lista.
 *
 * Como rodar no servidor (a imagem de produção não tem a pasta scripts/):
 *   docker exec -i -w /repo/API api node -e "require('./dist/services/gasto/moverComprovantesParaCofre').moverComprovantesAntigosParaCofre({ aplicar: true }).then(r => { console.log(JSON.stringify(r, null, 2)); process.exit(0) })"
 */
export interface ResultadoMoverComprovantes {
    aplicado: boolean;
    encontradas: number;
    movidas: number;
    puladas: { imagem_id: string; motivo: string }[];
    falhas: { imagem_id: string; erro: string }[];
}

async function lerTudo(stream: NodeJS.ReadableStream): Promise<Buffer> {
    const partes: Buffer[] = [];
    for await (const p of stream) partes.push(Buffer.isBuffer(p) ? p : Buffer.from(p));
    return Buffer.concat(partes);
}

export async function moverComprovantesAntigosParaCofre(opts: { aplicar?: boolean } = {}): Promise<ResultadoMoverComprovantes> {
    const aplicar = opts.aplicar === true;
    const r: ResultadoMoverComprovantes = { aplicado: aplicar, encontradas: 0, movidas: 0, puladas: [], falhas: [] };

    // Vínculo retirado e gasto apagado também contam: o arquivo continua no
    // bucket público e o endereço continua abrindo.
    const links = await prisma.atividadeFinanceiraImagem.findMany({
        where: { imagem: { imagem_url: { startsWith: 'http' } } },
        select: { imagem_id: true },
        distinct: ['imagem_id'],
    });
    r.encontradas = links.length;

    for (const { imagem_id } of links) {
        try {
            const img = await prisma.imagem.findUnique({
                where: { id: imagem_id },
                select: {
                    id: true, imagem_url: true, mime_type: true, video_url: true,
                    _count: {
                        select: {
                            produto_imagens: true, usuario_imagens: true, grupo_imagens: true,
                            produto_artesanal_imagens: true, registro_atividade_imagens: true,
                            atividade_avulsa_imagens: true,
                        },
                    },
                },
            });
            if (!img?.imagem_url || ImageService.isPrivada(img.imagem_url)) continue; // já movida por outra passada
            if (img.video_url) { r.puladas.push({ imagem_id, motivo: 'é um vídeo do YouTube, não um arquivo' }); continue; }
            const usos = Object.values(img._count).reduce((s, n) => s + n, 0);
            if (usos > 0) { r.puladas.push({ imagem_id, motivo: 'também é foto pública de outra coisa (anúncio, perfil, grupo ou produção)' }); continue; }
            const chavePublica = SpacesService.extractKeyFromUrl(img.imagem_url);
            if (!chavePublica) { r.puladas.push({ imagem_id, motivo: 'endereço fora do armazenamento desta instalação' }); continue; }
            if (!aplicar) { r.movidas++; continue; }

            const origem = await SpacesService.getPrivateObject(chavePublica, true);
            const buffer = await lerTudo(origem.body);
            if (buffer.length === 0) throw new Error('arquivo público vazio');
            const mimetype = img.mime_type || origem.contentType || 'image/jpeg';
            const nome = chavePublica.split('/').pop() || `${imagem_id}.jpg`;
            const destino = await SpacesService.uploadPrivateFile({ buffer, filename: nome, mimetype, folder: 'comprovantes' });
            const conferencia = await lerTudo((await SpacesService.getPrivateObject(destino.key)).body);
            if (conferencia.length !== buffer.length) throw new Error('a cópia no cofre saiu com tamanho diferente; o arquivo público foi mantido');

            await prisma.imagem.update({ where: { id: imagem_id }, data: { imagem_url: destino.key, mime_type: mimetype, file_size: buffer.length } });
            // Só agora o endereço público deixa de existir.
            await SpacesService.deleteFile(chavePublica);
            await apagarMiniatura(chavePublica).catch(() => {});
            r.movidas++;
        } catch (e) {
            r.falhas.push({ imagem_id, erro: (e as Error).message });
        }
    }
    return r;
}
