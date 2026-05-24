import { describe, it, expect, beforeEach, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { ZarcService } from '../../src/services/geo/zarcService';

// ── About this suite ─────────────────────────────────────────────────────────
// Runs against the real test database. We seed an isolated município + a couple
// of zarc_recomendacao rows + an espécie carrying a ZARC crop code, all under
// distinctive test keys so real reference data is never touched. Location is
// passed as an explicit IBGE code, so no reverse-geocoding (LocationIQ) happens.

const GEO = '9990001';            // fake 7-digit IBGE geocódigo
const CROP = 'test-milho';        // fake zarc_crop_code
const SAFRA = '2099/2100';        // future safra so it is picked as the latest

async function cleanZarc(): Promise<void> {
    await prisma.zarcRecomendacao.deleteMany({ where: { zarc_crop_code: { startsWith: 'test-' } } });
    await prisma.especie.deleteMany({ where: { zarc_crop_code: { startsWith: 'test-' } } });
    await prisma.municipio.deleteMany({ where: { geocodigo: { in: [GEO] } } });
    await prisma.municipioLookupCache.deleteMany({ where: { municipio_ibge: GEO } });
}

/** Seed the município + one espécie (with crop code) + two risk windows. */
async function seed(cropCode = CROP) {
    await prisma.municipio.create({
        data: { geocodigo: GEO, nome: 'Vila Teste', nome_normalizado: 'vila teste', uf: 'SP' },
    });
    const especie = await prisma.especie.create({
        data: { nome_cientifico: 'Zea mays (test)', zarc_crop_code: cropCode },
    });
    // Médio soil (solo_tipo 2), sequeiro, safe at risk 20% in decêndios 28–30.
    await prisma.zarcRecomendacao.create({
        data: {
            zarc_crop_code: cropCode, cultura_nome: 'Milho (test)', municipio_ibge: GEO, uf: 'SP',
            solo_tipo: 2, ciclo_grupo: 'todos', manejo: 'sequeiro', safra: SAFRA, risco_pct: 20,
            decendios: [28, 29, 30],
        },
    });
    // Argiloso soil (solo_tipo 3), irrigado, safe at 30% in decêndio 28.
    await prisma.zarcRecomendacao.create({
        data: {
            zarc_crop_code: cropCode, cultura_nome: 'Milho (test)', municipio_ibge: GEO, uf: 'SP',
            solo_tipo: 3, ciclo_grupo: 'todos', manejo: 'irrigado', safra: SAFRA, risco_pct: 30,
            decendios: [28],
        },
    });
    return especie;
}

beforeEach(cleanZarc);
afterAll(cleanZarc);

describe('ZarcService.searchMunicipios', () => {
    it('finds a município by accent-tolerant name', async () => {
        await seed();
        const rows = await ZarcService.searchMunicipios('vila teste');
        expect(rows.some((m) => m.geocodigo === GEO)).toBe(true);
    });

    it('returns nothing for a too-short query', async () => {
        await seed();
        expect(await ZarcService.searchMunicipios('v')).toEqual([]);
    });
});

describe('ZarcService.riskOverYear', () => {
    it('returns one curve per soil×manejo combo with the lowest risk per decêndio', async () => {
        const especie = await seed();
        const res = await ZarcService.riskOverYear({ especieId: especie.id, municipioIbge: GEO });

        expect(res.reason).toBe('ok');
        expect(res.safra).toBe(SAFRA);
        expect(res.municipio_ibge).toBe(GEO);

        const medioSeq = res.combos.find((c) => c.combo_key === '2-sequeiro');
        const argIrr = res.combos.find((c) => c.combo_key === '3-irrigado');
        expect(medioSeq).toBeDefined();
        expect(argIrr).toBeDefined();

        // decêndio 28 -> serie index 27
        expect(medioSeq!.serie[27].risco_pct).toBe(20);
        expect(medioSeq!.serie[29].risco_pct).toBe(20); // decêndio 30
        expect(medioSeq!.serie[0].risco_pct).toBeNull(); // no window in January
        expect(argIrr!.serie[27].risco_pct).toBe(30);
    });

    it('reports no_crop_code when the espécie has no ZARC crop mapping', async () => {
        await seed();
        const especie = await prisma.especie.create({
            data: { nome_cientifico: 'Sem ZARC (test)', zarc_crop_code: null },
        });
        const res = await ZarcService.riskOverYear({ especieId: especie.id, municipioIbge: GEO });
        expect(res.reason).toBe('no_crop_code');
        expect(res.combos).toEqual([]);
        await prisma.especie.delete({ where: { id: especie.id } });
    });

    it('reports no_municipio for an unknown IBGE code', async () => {
        const especie = await seed();
        const res = await ZarcService.riskOverYear({ especieId: especie.id, municipioIbge: '0000000' });
        expect(res.reason).toBe('no_municipio');
    });

    it('reports no_data when the crop has no windows in that município', async () => {
        await seed();
        const especie = await prisma.especie.create({
            data: { nome_cientifico: 'Outra (test)', zarc_crop_code: 'test-sem-dados' },
        });
        const res = await ZarcService.riskOverYear({ especieId: especie.id, municipioIbge: GEO });
        expect(res.reason).toBe('no_data');
    });
});

describe('ZarcService.recommendCrops', () => {
    it('lists crops whose window is open on the given date (by município code)', async () => {
        await seed();
        // 2099-10-05 (UTC) -> month 9, day 5 -> decêndio 28; deriveSafra -> 2099/2100.
        const res = await ZarcService.recommendCrops({
            municipioIbge: GEO,
            dataPlantio: new Date('2099-10-05T12:00:00Z'),
        });
        expect(res.reason).toBe('ok');
        expect(res.culturas.some((c) => c.zarc_crop_code === CROP)).toBe(true);
    });

    it('returns no_date when no date is supplied', async () => {
        await seed();
        const res = await ZarcService.recommendCrops({ municipioIbge: GEO, dataPlantio: null });
        expect(res.reason).toBe('no_date');
    });
});
