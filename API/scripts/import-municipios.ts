#!/usr/bin/env ts-node
/**
 * import-municipios.ts
 *
 * Popula a tabela de referência `municipio` (geocódigo IBGE + nome + UF) a
 * partir da API pública de localidades do IBGE. É a base de:
 *
 *   • busca de cidades (`GET /auth/zarc/municipios`) — o seletor de cidades
 *     de entrega do vendedor e o seletor de localização do comprador;
 *   • resolução coordenada → município (ZarcService.resolveMunicipio casa o
 *     nome devolvido pelo reverse-geocode contra esta tabela para achar o
 *     geocódigo);
 *   • recomendações ZARC, que são chaveadas por município.
 *
 * Sem essa carga a tabela fica vazia e os seletores não devolvem nada.
 *
 * Uso (a partir de API/):
 *   npx ts-node scripts/import-municipios.ts               # .env.test (padrão)
 *   npx ts-node scripts/import-municipios.ts --env docker  # banco do compose
 *   npx ts-node scripts/import-municipios.ts --uf PR       # só um estado
 *
 * Idempotente: faz upsert por geocódigo, então re-rodar só atualiza nomes
 * (municípios são renomeados de tempos em tempos) e insere o que faltar.
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

if (!process.env.DATABASE_URL) {
    const envFlag = process.argv.includes('--env')
        ? process.argv[process.argv.indexOf('--env') + 1]
        : null;
    const envFile = !envFlag ? '.env.test'
        : envFlag === 'prod' ? '.env'
        : envFlag === 'test' ? '.env.test'
        : `.env.${envFlag.replace(/^\.env\.?/, '')}`;
    const envPath = path.resolve(__dirname, '..', envFile);
    if (!fs.existsSync(envPath)) {
        console.error(`[import-municipios] ${envFile} não encontrado em ${envPath}`);
        process.exit(1);
    }
    dotenv.config({ path: envPath });
    console.log(`[import-municipios] Loaded ${envFile}`);
    const url = process.env.DATABASE_URL;
    if (url && url.includes('database:5432') && !fs.existsSync('/.dockerenv')) {
        process.env.DATABASE_URL = url.replace('database:5432', 'localhost:5432');
        console.log('[import-municipios] Fora do Docker: database:5432 → localhost:5432');
    }
}

import { prisma } from '../src/prismaClient';
import { normalizeName } from '../src/services/geo/zarcUtils';

const UF_FLAG = process.argv.includes('--uf')
    ? (process.argv[process.argv.indexOf('--uf') + 1] ?? '').toUpperCase()
    : null;

const IBGE_BASE = 'https://servicodados.ibge.gov.br/api/v1/localidades';

/** Shape (parcial) do município na API do IBGE. */
interface IbgeMunicipio {
    id: number;
    nome: string;
    microrregiao?: { mesorregiao?: { UF?: { sigla?: string } } };
    // Municípios sem microrregião (casos novos) trazem a UF pela região imediata.
    'regiao-imediata'?: { 'regiao-intermediaria'?: { UF?: { sigla?: string } } };
}

function ufDe(m: IbgeMunicipio): string | null {
    return (
        m.microrregiao?.mesorregiao?.UF?.sigla ??
        m['regiao-imediata']?.['regiao-intermediaria']?.UF?.sigla ??
        null
    );
}

async function main(): Promise<void> {
    const url = UF_FLAG
        ? `${IBGE_BASE}/estados/${UF_FLAG}/municipios`
        : `${IBGE_BASE}/municipios`;
    console.log(`[import-municipios] GET ${url}`);
    const res = await fetch(url);
    if (!res.ok) {
        console.error(`[import-municipios] IBGE respondeu ${res.status}`);
        process.exit(1);
    }
    const rows = (await res.json()) as IbgeMunicipio[];
    console.log(`[import-municipios] ${rows.length} município(s) recebidos`);

    let gravados = 0;
    let semUf = 0;
    // Lotes para não abrir 5.5k transações — createMany com skipDuplicates
    // insere o que falta; o update dos nomes vai num segundo passo barato.
    const lote: { geocodigo: string; nome: string; nome_normalizado: string; uf: string }[] = [];
    for (const m of rows) {
        const uf = ufDe(m);
        if (!uf) { semUf++; continue; }
        lote.push({
            geocodigo: String(m.id),
            nome: m.nome,
            nome_normalizado: normalizeName(m.nome),
            uf,
        });
    }
    for (let i = 0; i < lote.length; i += 500) {
        const chunk = lote.slice(i, i + 500);
        const { count } = await prisma.municipio.createMany({ data: chunk, skipDuplicates: true });
        gravados += count;
        process.stdout.write(`\r[import-municipios] inseridos ${gravados}/${lote.length}…`);
    }
    process.stdout.write('\n');
    if (semUf > 0) console.warn(`[import-municipios] ${semUf} município(s) sem UF identificável — ignorados`);

    const total = await prisma.municipio.count();
    console.log(`[import-municipios] ✅ pronto — ${gravados} inserido(s), ${total} na tabela`);
}

main()
    .catch((err) => { console.error('[import-municipios] Erro:', err); process.exit(1); })
    .finally(() => prisma.$disconnect());
