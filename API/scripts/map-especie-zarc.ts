#!/usr/bin/env ts-node
/**
 * map-especie-zarc.ts
 *
 * Links seeded espécies to the official ZARC crop catalogue by setting
 * `especie.zarc_crop_code`. The ZARC importer derives each crop code as
 * `slugifyCrop(Nome_cultura)` (e.g. "Milho" -> "milho"), so this script slugifies
 * each espécie's popular/scientific names the same way and, when the slug matches
 * a crop code actually present in `zarc_recomendacao`, records it.
 *
 * Without this, the "Risco ZARC ao longo do ano" graph reports `no_crop_code`
 * for every espécie.
 *
 * Usage (from the API/ directory, ZARC data already imported):
 *   DATABASE_URL="postgresql://..." npx ts-node scripts/map-especie-zarc.ts
 *
 * Idempotent: re-running only updates rows whose code changed. Pass --dry to
 * preview without writing.
 */

import { prisma } from '../src/prismaClient';
import { slugifyCrop } from '../src/services/geo/zarcUtils';

/**
 * Curated aliases for espécies whose common name does not slugify to the ZARC
 * crop code. Key = slug of an espécie name; value = the ZARC crop code to use.
 * Extend this using the "culturas ZARC sem espécie" list the script prints.
 */
const ALIASES: Record<string, string> = {
    'feijao-de-corda': 'feijao-caupi',
    'feijao-fradinho': 'feijao-caupi',
    'milho-verde': 'milho',
    'milho-pipoca': 'milho',
    'amendoim-comum': 'amendoim',
    'mandioca-brava': 'mandioca',
    'mandioca-mansa': 'mandioca',
    'aipim': 'mandioca',
    'macaxeira': 'mandioca',
};

async function main(): Promise<void> {
    if (!process.env.DATABASE_URL) {
        console.error('DATABASE_URL não definida no ambiente.');
        process.exit(1);
    }
    const dryRun = process.argv.includes('--dry');

    // Distinct crop codes present in the imported ZARC data.
    const zarcCrops = await prisma.zarcRecomendacao.findMany({
        distinct: ['zarc_crop_code'],
        select: { zarc_crop_code: true, cultura_nome: true },
        orderBy: { zarc_crop_code: 'asc' },
    });
    if (zarcCrops.length === 0) {
        console.error('Nenhuma cultura em zarc_recomendacao. Importe os dados ZARC primeiro (import-zarc.ts).');
        process.exit(1);
    }
    const cropName = new Map(zarcCrops.map((z) => [z.zarc_crop_code, z.cultura_nome]));
    console.log(`Culturas ZARC disponíveis: ${cropName.size}`);

    const especies = await prisma.especie.findMany({
        where: { unificada_para_id: null },
        select: {
            id: true,
            nome_cientifico: true,
            zarc_crop_code: true,
            nomes_populares: { select: { nome_popular: true } },
        },
    });

    let updated = 0;
    let already = 0;
    const matchedCodes = new Set<string>();

    for (const e of especies) {
        const candidates = [
            ...e.nomes_populares.map((n) => n.nome_popular),
            e.nome_cientifico ?? '',
        ].filter(Boolean);

        let code: string | null = null;
        for (const name of candidates) {
            const slug = slugifyCrop(name);
            if (ALIASES[slug] && cropName.has(ALIASES[slug])) { code = ALIASES[slug]; break; }
            if (cropName.has(slug)) { code = slug; break; }
        }
        if (!code) continue;

        matchedCodes.add(code);
        if (e.zarc_crop_code === code) { already++; continue; }

        const label = e.nomes_populares[0]?.nome_popular ?? e.nome_cientifico ?? e.id;
        console.log(`  ${dryRun ? '[dry] ' : ''}✓ ${label} → ${code}`);
        if (!dryRun) {
            await prisma.especie.update({ where: { id: e.id }, data: { zarc_crop_code: code } });
        }
        updated++;
    }

    console.log(`\n${dryRun ? '(simulação) ' : ''}Atualizadas: ${updated} · já corretas: ${already}`);

    const unmatched = [...cropName.keys()].filter((c) => !matchedCodes.has(c));
    if (unmatched.length > 0) {
        console.log(`\nCulturas ZARC sem espécie correspondente (${unmatched.length}) — adicione um ALIAS se quiser mapeá-las:`);
        for (const c of unmatched) console.log(`  - ${c}  (${cropName.get(c) ?? ''})`);
    }

    await prisma.$disconnect();
}

main().catch((err) => {
    console.error('❌ Erro no mapeamento:', err);
    process.exit(1);
});
