#!/usr/bin/env ts-node
/**
 * import-zarc.ts
 *
 * Loads the official MAPA "Tábua de Risco" open-data CSV (Zoneamento Agrícola de
 * Risco Climático) into `zarc_recomendacao` and seeds the `municipio` table.
 *
 * Usage (from the API/ directory):
 *   DATABASE_URL="postgresql://..." npx ts-node scripts/import-zarc.ts <caminho-do-csv>
 *   DATABASE_URL="postgresql://..." npx ts-node scripts/import-zarc.ts --download
 *
 * --download fetches the current Safra 2025/2026 file from the Portal de Dados
 * Abertos da Agricultura (~220 MB) to a temp file, then imports it.
 *
 * Idempotent: re-running refreshes each safra found in the file.
 */

import { createWriteStream, existsSync, statSync } from 'fs';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import * as os from 'os';
import * as path from 'path';

/** Safra 2025/2026 "Tábua de Risco" resource on dados.agricultura.gov.br. */
const ZARC_2025_2026_URL =
    'https://dados.agricultura.gov.br/dataset/6d3d141c-885e-41a4-ab7f-dc8ff323b96f' +
    '/resource/f9d597f9-0fee-47eb-9344-8642274ca9da/download/' +
    'dados-abertos-tabua-de-risco-safra-2025-2026.csv';

async function download(url: string, dest: string): Promise<void> {
    console.log(`Baixando ${url}`);
    // The portal rejects the default fetch agent — send a browser User-Agent.
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok || !res.body) throw new Error(`Download falhou: HTTP ${res.status}`);
    await pipeline(Readable.fromWeb(res.body as any), createWriteStream(dest));
    console.log(`Salvo em ${dest} (${statSync(dest).size.toLocaleString('pt-BR')} bytes)`);
}

async function main(): Promise<void> {
    const arg = process.argv[2];
    if (!arg) {
        console.error('Uso: import-zarc.ts <caminho-do-csv> | --download');
        process.exit(1);
    }
    if (!process.env.DATABASE_URL) {
        console.error('DATABASE_URL não definida no ambiente.');
        process.exit(1);
    }

    let csvPath = arg;
    if (arg === '--download') {
        csvPath = path.join(os.tmpdir(), 'zarc-tabua-risco.csv');
        await download(ZARC_2025_2026_URL, csvPath);
    } else if (!existsSync(arg)) {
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
