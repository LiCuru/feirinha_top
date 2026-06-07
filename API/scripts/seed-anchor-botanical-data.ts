#!/usr/bin/env ts-node
/**
 * seed-anchor-botanical-data.ts
 *
 * Phase 2 anchor seed for the crowdsourced botanical data tables.
 *
 *  WHY THIS EXISTS — STRATEGY CONTEXT
 *  ──────────────────────────────────
 *  The single highest-impact predictor of citizen-science platform survival is
 *  that a first-time user lands on a page with reasonable data already present
 *  instead of an empty form (per iNaturalist / eBird post-mortems). This script
 *  populates `especie_mes_evento` with hand-curated planting / flowering /
 *  fruiting calendars for the platform's target crops, sourced from published
 *  agronomic references (EMBRAPA Hortaliças' Calendário de Plantio is the main
 *  one for hortaliças; per-product EMBRAPA Sistemas de Produção documents for
 *  the rest).
 *
 *  Every row inserted carries:
 *    - tipo_conhecimento     = 'fonte_publicada'
 *    - fonte_citacao         = '<EMBRAPA / MAPA / etc. — title and year>'
 *    - declaracao_marco_legal = TRUE   (the import is from public, traceable sources)
 *    - attestation_at         = NOW()
 *
 *  The two CTA-pipeline FK columns (comunidade_id, consentimento_doc_id) stay
 *  NULL — anchor data is by definition not traditional knowledge of an
 *  identifiable community.
 *
 *  SHIPPED SCOPE (v1):
 *    - Self-bootstrapping of espécie rows (idempotent on nome_cientifico).
 *    - Idempotent on the (especie, tipo_evento, mes) uniqueness already in
 *      the table's UNIQUE constraint.
 *    - Hand-curated data for 3 hortaliças as a proof-of-concept:
 *        - Tomate (Solanum lycopersicum)
 *        - Alface (Lactuca sativa)
 *        - Cenoura (Daucus carota)
 *
 *  DEFERRED to a future session:
 *    - The remaining 7 anchor crops (manjericão, café, banana, mandioca, milho,
 *      feijão, abacaxi). Add them inline in the ANCHOR_DATA constant below;
 *      no other code change required.
 *    - A bridge from ZARC (already imported into `zarc_recomendacao`) to
 *      `especie_mes_evento`. ZARC's decêndio resolution + per-município risk
 *      grid doesn't map 1:1 to "month + region", so this needs a deliberate
 *      aggregation pass.
 *
 *  Usage (from API/):
 *    npx ts-node scripts/seed-anchor-botanical-data.ts             # uses .env.test (default)
 *    npx ts-node scripts/seed-anchor-botanical-data.ts --env prod  # uses .env
 *    DATABASE_URL="postgresql://..." npx ts-node scripts/seed-anchor-botanical-data.ts
 *
 *  Idempotent: re-running creates only what's missing. Drops nothing.
 */

import * as dotenv from 'dotenv';
import * as path from 'path';

if (!process.env.DATABASE_URL) {
    const envFlag = process.argv.includes('--env')
        ? process.argv[process.argv.indexOf('--env') + 1]
        : null;
    const envFile = envFlag === 'prod' ? '.env' : '.env.test';
    dotenv.config({ path: path.resolve(__dirname, '..', envFile) });
    console.log(`[seed-anchor] Loaded ${envFile}`);
} else {
    console.log('[seed-anchor] Using DATABASE_URL from environment');
}

import { prisma } from '../src/prismaClient';

/**
 * The seed needs a `created_by` for every row (the column is NOT NULL on every
 * contribution table). For published-source anchor data we use the well-known
 * system user that the rest of the seeds also rely on (see the seed block in
 * criacao_das_tabelas.sql that inserts this id with email system@feirinha.local).
 */
const SYSTEM_USUARIO_ID = '00000000-0000-0000-0000-000000000001';

/**
 * Anchor-data shape: one entry per (species, dimension, value) tuple. Dimensions
 * implemented in v1 are limited to `mes_evento` (planting / flowering /
 * fruiting months) because that's the cell users hit first; other dimensions
 * (medicinal_property, agroecological_property, dias_plantio_colheita, etc.)
 * can be added with the same pattern in subsequent sessions.
 */
type EventoTipo = 'plantio' | 'floracao' | 'frutificacao';

interface AnchorCrop {
    /** Scientific name — primary key for the idempotency check on `especie`. */
    nomeCientifico: string;
    /** Popular Brazilian name — seeded into `especie_nome_popular` for search. */
    nomePopular: string;
    /** Optional ZARC crop code if this species has a ZARC zoning entry. */
    zarcCropCode?: string;
    /** Phenological events sourced from public agronomic references. */
    eventos: Array<{
        tipo: EventoTipo;
        meses: number[];
        /** Citation block: '<source short label> — <full reference>' */
        citacao: string;
    }>;
}

/**
 * Hand-curated calendars from public sources. Months are 1-indexed (1=January).
 * Add new crops to this array; no other code changes required.
 *
 * Citations point at EMBRAPA Hortaliças' canonical *Calendário de Plantio de
 * Hortaliças* document and the specific Sistema de Produção for each crop.
 * Where multiple Brazilian regions have very different windows the conservative
 * default below is the "south-southeast — sown directly in field" window; finer
 * regional resolution is a Phase 4 reviewer-confirmation refinement, not Phase 2.
 */
const ANCHOR_DATA: AnchorCrop[] = [
    {
        nomeCientifico: 'Solanum lycopersicum',
        nomePopular: 'Tomate',
        eventos: [
            {
                tipo: 'plantio',
                // EMBRAPA Hortaliças: julho a setembro (sudeste, sem proteção);
                // outras janelas em outras regiões.
                meses: [7, 8, 9],
                citacao: 'EMBRAPA Hortaliças — Sistema de Produção do Tomate Industrial (Sistemas de Produção, Embrapa).',
            },
            {
                tipo: 'floracao',
                meses: [10, 11, 12],
                citacao: 'EMBRAPA Hortaliças — Sistema de Produção do Tomate Industrial (Sistemas de Produção, Embrapa).',
            },
            {
                tipo: 'frutificacao',
                meses: [12, 1, 2],
                citacao: 'EMBRAPA Hortaliças — Sistema de Produção do Tomate Industrial (Sistemas de Produção, Embrapa).',
            },
        ],
    },
    {
        nomeCientifico: 'Lactuca sativa',
        nomePopular: 'Alface',
        eventos: [
            {
                tipo: 'plantio',
                // Cultura de ciclo curto, plantio quase o ano todo no sudeste,
                // com pico mais favorável em meses amenos.
                meses: [3, 4, 5, 6, 7, 8, 9],
                citacao: 'EMBRAPA Hortaliças — Calendário de Plantio de Hortaliças (Comunicado Técnico, Embrapa Hortaliças).',
            },
            {
                tipo: 'frutificacao',
                // Para alface "frutificação" = florescimento + emissão de
                // semente (pendoamento), no sudeste tipicamente verão.
                meses: [11, 12, 1, 2],
                citacao: 'EMBRAPA Hortaliças — Calendário de Plantio de Hortaliças (Comunicado Técnico, Embrapa Hortaliças).',
            },
        ],
    },
    {
        nomeCientifico: 'Daucus carota',
        nomePopular: 'Cenoura',
        eventos: [
            {
                tipo: 'plantio',
                // Cenoura tem duas janelas no sudeste: outono-inverno (cv.
                // verão) e final do inverno / primavera (cv. inverno).
                meses: [3, 4, 5, 8, 9, 10],
                citacao: 'EMBRAPA Hortaliças — Sistema de Produção da Cenoura (Sistemas de Produção, Embrapa Hortaliças).',
            },
            {
                tipo: 'frutificacao',
                // Colheita ~80–100 dias após plantio; janela de colheita
                // segue ~3 meses após plantio.
                meses: [6, 7, 8, 11, 12, 1],
                citacao: 'EMBRAPA Hortaliças — Sistema de Produção da Cenoura (Sistemas de Produção, Embrapa Hortaliças).',
            },
        ],
    },
];

const counters = {
    especies_criadas: 0,
    especies_encontradas: 0,
    nomes_populares_criados: 0,
    eventos_inseridos: 0,
    eventos_ja_existiam: 0,
};

async function ensureEspecie(crop: AnchorCrop): Promise<string> {
    const existing = await prisma.especie.findFirst({
        where: { nome_cientifico: crop.nomeCientifico },
        select: { id: true },
    });
    if (existing) {
        counters.especies_encontradas++;
        return existing.id;
    }
    // Use the same `genero` extraction logic as seed-especies.ts to keep
    // future merges/dedup simple — first word of the binomen.
    const genero = crop.nomeCientifico.split(/\s+/)[0] ?? null;
    const created = await prisma.especie.create({
        data: {
            nome_cientifico: crop.nomeCientifico,
            genero,
            zarc_crop_code: crop.zarcCropCode ?? null,
            created_by: SYSTEM_USUARIO_ID,
        },
        select: { id: true },
    });
    // Attach the popular name so the espécie picker in MinhasPlantas/Mercado
    // finds it by common search terms.
    const popularExists = await prisma.especieNomePopular.findFirst({
        where: { especie_id: created.id, nome_popular: crop.nomePopular },
        select: { id: true },
    });
    if (!popularExists) {
        await prisma.especieNomePopular.create({
            data: {
                especie_id: created.id,
                nome_popular: crop.nomePopular,
                created_by: SYSTEM_USUARIO_ID,
            },
        });
        counters.nomes_populares_criados++;
    }
    counters.especies_criadas++;
    return created.id;
}

async function seedMesEventos(especieId: string, crop: AnchorCrop): Promise<void> {
    for (const evento of crop.eventos) {
        for (const mes of evento.meses) {
            // The table's UNIQUE (especie_id, variedade_id, tipo_evento, mes)
            // handles idempotency; we do a pre-check to keep the counter honest.
            const existing = await prisma.$queryRawUnsafe<{ id: string }[]>(
                `SELECT id FROM especie_mes_evento
                  WHERE especie_id = $1::uuid
                    AND variedade_id IS NULL
                    AND tipo_evento = $2
                    AND mes = $3
                  LIMIT 1`,
                especieId, evento.tipo, mes,
            );
            if (existing.length > 0) {
                counters.eventos_ja_existiam++;
                continue;
            }
            await prisma.$executeRawUnsafe(
                `INSERT INTO especie_mes_evento
                   (especie_id, tipo_evento, mes, created_by,
                    tipo_conhecimento, fonte_citacao, declaracao_marco_legal, attestation_at)
                 VALUES ($1::uuid, $2, $3::int, $4::uuid,
                         'fonte_publicada', $5, TRUE, NOW())`,
                especieId, evento.tipo, mes, SYSTEM_USUARIO_ID, evento.citacao,
            );
            counters.eventos_inseridos++;
        }
    }
}

async function main(): Promise<void> {
    console.log(`[seed-anchor] Seeding ${ANCHOR_DATA.length} anchor crops…`);
    for (const crop of ANCHOR_DATA) {
        const especieId = await ensureEspecie(crop);
        await seedMesEventos(especieId, crop);
        console.log(`  ✓ ${crop.nomePopular.padEnd(20)} (${crop.nomeCientifico})`);
    }

    console.log('\n✅  Anchor data semeada:');
    console.log(`    espécies criadas        : ${counters.especies_criadas}`);
    console.log(`    espécies já existiam    : ${counters.especies_encontradas}`);
    console.log(`    nomes populares novos   : ${counters.nomes_populares_criados}`);
    console.log(`    eventos inseridos       : ${counters.eventos_inseridos}`);
    console.log(`    eventos pulados (dup)   : ${counters.eventos_ja_existiam}`);
    console.log('');
    console.log('    Todos os eventos inseridos carregam:');
    console.log('      tipo_conhecimento      = fonte_publicada');
    console.log('      declaracao_marco_legal = TRUE');
    console.log('      attestation_at         = NOW()');
    console.log('      fonte_citacao          = EMBRAPA Hortaliças (per crop)');
    console.log('');
}

main()
    .catch((err) => {
        console.error('[seed-anchor] Fatal error:', err);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
