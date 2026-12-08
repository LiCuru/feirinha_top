import { prisma } from '../../prismaClient';
import { SpacesService } from '../infra/spacesService';
import { chaveDaMiniatura, guardarMiniatura } from './miniatura';

/**
 * Miniatura das fotos que JÁ existiam antes de 2026-12-07 (D120).
 *
 * Foto nova ganha a miniatura na hora (miniatura.ts). Isto cobre as
 * anteriores: lê as fotos públicas do banco (tabela `imagem` e as cópias da
 * federação em `anuncio_federado`) e, para cada uma que ainda não tem
 * miniatura no acervo, baixa a foto, gera a miniatura e a guarda ao lado
 * (sufixo _p).
 *
 * Só ACRESCENTA arquivos: não muda o banco, não toca nas fotos. Pode rodar
 * quantas vezes quiser — o que já tem miniatura é pulado. Sem isto o app
 * continua funcionando: o cartão cai na foto inteira quando não acha a
 * miniatura.
 *
 * Como rodar: scripts/gerar-miniaturas.ts (o cabeçalho de lá tem os comandos).
 */
const FOTO_MAX_BYTES = 12 * 1024 * 1024;

async function baixar(url: string): Promise<Buffer> {
    const r = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`o acervo respondeu ${r.status}`);
    const buffer = Buffer.from(await r.arrayBuffer());
    if (buffer.length > FOTO_MAX_BYTES) throw new Error('foto grande demais');
    return buffer;
}

export async function gerarMiniaturasAntigas(opcoes: { simular?: boolean; limite?: number } = {}): Promise<{ fotos: number; jaTinham: number; feitas: number; falhas: number }> {
    const SIMULAR = opcoes.simular === true;
    const LIMITE = opcoes.limite && opcoes.limite > 0 ? opcoes.limite : Infinity;
    if (!SpacesService.isConfigured()) throw new Error('O acervo de fotos (SPACES_*) não está configurado neste ambiente.');

    // key da foto → endereço público dela. O Map tira as repetidas.
    const fotos = new Map<string, string>();
    const entra = (url: unknown) => {
        if (typeof url !== 'string' || !url.startsWith('http')) return;
        const key = SpacesService.extractKeyFromUrl(url);
        if (key && chaveDaMiniatura(key)) fotos.set(key, url);
    };

    const imagens = await prisma.imagem.findMany({ where: { deleted: false }, select: { imagem_url: true } });
    imagens.forEach((i) => entra(i.imagem_url));
    const deFora = await prisma.anuncioFederado.findMany({ select: { imagens: true } });
    for (const a of deFora) for (const f of (Array.isArray(a.imagens) ? a.imagens : []) as any[]) entra(f?.url);

    console.log(`Fotos públicas com direito a miniatura: ${fotos.size}${SIMULAR ? '  (simulação: nada será guardado)' : ''}`);
    let jaTinha = 0, feitas = 0, falhas = 0;
    for (const [key, url] of fotos) {
        if (feitas >= LIMITE) break;
        if (await SpacesService.fileExists(chaveDaMiniatura(key)!)) { jaTinha++; continue; }
        if (SIMULAR) { feitas++; continue; }
        try {
            if (await guardarMiniatura(key, await baixar(url))) feitas++; else falhas++;
        } catch (e) {
            falhas++;
            console.warn(`  não foi: ${key} — ${(e as Error).message}`);
        }
        if ((feitas + falhas) % 50 === 0) console.log(`  … ${feitas} guardadas, ${falhas} falhas`);
    }
    console.log(`Já tinham miniatura: ${jaTinha}`);
    console.log(`${SIMULAR ? 'Seriam geradas' : 'Geradas agora'}: ${feitas}`);
    if (falhas) console.log(`Falharam (o cartão usa a foto inteira nelas; rode de novo depois): ${falhas}`);
    return { fotos: fotos.size, jaTinham: jaTinha, feitas, falhas };
}

