#!/usr/bin/env ts-node
/**
 * import-zarc.ts
 *
 * Loads an official MAPA "Tábua de Risco" CSV (Zoneamento Agrícola de Risco
 * Climático) into `zarc_recomendacao` and seeds the `municipio` table.
 *
 * Usage (from the API/ directory):
 *   DATABASE_URL="postgresql://..." npx ts-node scripts/import-zarc.ts <caminho-do-csv>
 *   DATABASE_URL="postgresql://..." npx ts-node scripts/import-zarc.ts --download <safra>
 *
 *   <safra> examples:  2025/2026   2026-2027   perene
 *
 * --download resolves the file from the open-data catalog (CKAN), so it keeps
 * working for safras MAPA publishes in the future — no code change needed.
 *
 * Idempotent: re-running refreshes each safra found in the file.
 */

import { createWriteStream, existsSync, statSync } from 'fs';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import * as os from 'os';
import * as path from 'path';

/** "Tábua de Risco" dataset on the Portal de Dados Abertos da Agricultura. */
const DATASET_ID = '6d3d141c-885e-41a4-ab7f-dc8ff323b96f';
const CKAN_API = 'https://dados.agricultura.gov.br/api/3/action';
/** The open-data portal rejects the default fetch agent. */
const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36';

interface CkanResource {
    name: string;
    url: string;
    format: string;
}

/** All CSV resources currently published in the dataset. */
async function listCsvResources(): Promise<CkanResource[]> {
    const res = await fetch(`${CKAN_API}/package_show?id=${DATASET_ID}`, {
        headers: { 'User-Agent': BROWSER_UA },
    });
    if (!res.ok) throw new Error(`Catálogo CKAN indisponível: HTTP ${res.status}`);
    const data = (await res.json()) as { result?: { resources?: CkanResource[] } };
    return (data.result?.resources ?? []).filter(
        (r) => /csv/i.test(r.format ?? '') || /\.csv(\?|$)/i.test(r.url ?? ''),
    );
}

/**
 * Resolve a safra spec to a CSV download URL via the open-data catalog.
 *   "2026/2027" | "2026-2027"   -> the annual Tábua de Risco for that safra
 *   "perene" | "olericola" ...  -> the Perene/Olerícola/Sem Safra file
 */
async function resolveDownload(spec: string): Promise<{ name: string; url: string }> {
    const resources = await listCsvResources();
    const wantsPerene = /peren|oleric|sem.?safra/i.test(spec);
    const safra = spec.trim().replace(/[-_]/g, '/'); // 2026-2027 -> 2026/2027
    const match = resources.find((r) =>
        wantsPerene ? /peren/i.test(r.name) : r.name.includes(safra),
    );
    if (!match) {
        throw new Error(
            `Nenhum arquivo encontrado para "${spec}". Recursos disponíveis:\n  ` +
                resources.map((r) => r.name).join('\n  '),
        );
    }
    return { name: match.name, url: match.url };
}

async function download(url: string, dest: string): Promise<void> {
    console.log(`Baixando ${url}`);
    const res = await fetch(url, { headers: { 'User-Agent': BROWSER_UA } });
    if (!res.ok || !res.body) throw new Error(`Download falhou: HTTP ${res.status}`);
    await pipeline(Readable.fromWeb(res.body as any), createWriteStream(dest));
    console.log(`Salvo em ${dest} (${statSync(dest).size.toLocaleString('pt-BR')} bytes)`);
}

function printUsage(): void {
    console.error(
        [
            'Uso (a partir de API/):',
            '  npx ts-node scripts/import-zarc.ts <caminho-do-csv>',
            '  npx ts-node scripts/import-zarc.ts --download <safra>',
            '',
            'Exemplos de <safra>: 2025/2026, 2026-2027, perene',
        ].join('\n'),
    );
}

async function main(): Promise<void> {
    const arg = process.argv[2];
    if (!arg) {
        printUsage();
        process.exit(1);
    }
    if (!process.env.DATABASE_URL) {
        console.error('DATABASE_URL não definida no ambiente.');
        process.exit(1);
    }

    let csvPath: string;
    if (arg === '--download') {
        const spec = process.argv[3];
        if (!spec) {
            console.error('Informe a safra: --download <safra>  (ex.: 2026/2027, perene)');
            process.exit(1);
        }
        const { name, url } = await resolveDownload(spec);
        console.log(`Recurso: ${name}`);
        csvPath = path.join(os.tmpdir(), `zarc-${spec.replace(/[^a-z0-9]+/gi, '-')}.csv`);
        await download(url, csvPath);
    } else if (existsSync(arg)) {
        csvPath = arg;
    } else {
        console.error(`Arquivo não encontrado: ${arg}`);
        process.exit(1);
    }

    // Required after DATABASE_URL is confirmed — prismaClient reads it on load.
    const { importZarcCsv } = require('../src/services/geo/zarcImporter');
    const { prisma } = require('../src/prismaClient');

    console.log(`Importando ${csvPath} ...`);
    const startedAt = Date.now();
    const result = await importZarcCsv(csvPath, (rows: number) => {
        console.log(`  ... ${rows.toLocaleString('pt-BR')} linhas lidas`);
    });
    const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);

    console.log('\n✅ Importação concluída:');
    console.log(`   safras:        ${result.safras.join(', ')}`);
    console.log(`   linhas CSV:    ${result.csvRows.toLocaleString('pt-BR')}`);
    console.log(`   recomendações: ${result.recomendacoes.toLocaleString('pt-BR')}`);
    console.log(`   municípios:    ${result.municipios.toLocaleString('pt-BR')}`);
    console.log(`   ignoradas:     ${result.skipped.toLocaleString('pt-BR')}`);
    console.log(`   tempo:         ${seconds}s`);

    await prisma.$disconnect();
}

main().catch((err) => {
    console.error('❌ Erro na importação:', err);
    process.exit(1);
});
