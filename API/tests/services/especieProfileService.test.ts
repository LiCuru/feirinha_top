import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { EspecieProfileService } from '../../src/services/especie/especieProfileService';

// ── About this suite ─────────────────────────────────────────────────────────
// Covers the crowdsourced contribution flow on EspecieProfileService, which is
// the Marco Legal taxonomy enforcement (Phase 3), reviewer hierarchy (Phase 4)
// and geographic clustering + viewer-region ranking (Phase 5). Most of the
// observation tables (especie_*) are not modelled in Prisma — the service uses
// $queryRawUnsafe — so this suite cleans up via raw SQL keyed off the test
// users' IDs.

const TEST_EMAIL = (label: string) =>
    `test-profile-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

let userIds: string[] = [];
let especieIds: string[] = [];

async function makeUser(label: string, ufOpt?: string) {
    const u = await prisma.usuario.create({
        data: { email: TEST_EMAIL(label), email_validado: true },
    });
    userIds.push(u.id);
    if (ufOpt) await attachEndereco(u.id, ufOpt);
    return u.id;
}

async function attachEndereco(userId: string, uf: string) {
    const e = await prisma.endereco.create({
        data: {
            cep: '00000-000', uf, estado: uf,
            created_by: userId,
        },
    });
    await prisma.usuarioEndereco.create({
        data: {
            usuario_id: userId, endereco_id: e.id,
            modified_by: userId, modification_type: 'CREATE',
        },
    });
}

async function makeEspecie() {
    const e = await prisma.especie.create({
        data: {
            nome_cientifico: `Test Especie ${randomUUID().slice(0, 8)}`,
            created_by: userIds[0],
        },
    });
    especieIds.push(e.id);
    return e.id;
}

async function getHabitatId(label: string): Promise<string> {
    const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
        `SELECT id FROM habitat_natural WHERE habitat_natural = $1 LIMIT 1`, label,
    );
    if (rows.length === 0) {
        throw new Error(
            `habitat_natural seed row "${label}" missing — ensure the seed block in `
            + `criacao_das_tabelas.sql ran against the test DB.`,
        );
    }
    return rows[0].id;
}

describe('EspecieProfileService — Marco Legal contribution flow', () => {
    beforeEach(async () => {
        userIds = [];
        especieIds = [];
    });

    afterEach(async () => {
        // Tear down in FK-safe order: contribution rows → their parent species
        // → users + their related rows (covered by test-environment cleanup).
        if (userIds.length > 0) {
            await prisma.$executeRawUnsafe(
                `DELETE FROM especie_habitat_natural WHERE created_by = ANY($1::uuid[])`,
                userIds,
            );
            await prisma.$executeRawUnsafe(
                `DELETE FROM especie_preferencia_solo WHERE created_by = ANY($1::uuid[])`,
                userIds,
            );
            await prisma.$executeRawUnsafe(
                `DELETE FROM especie_mes_evento WHERE created_by = ANY($1::uuid[])`,
                userIds,
            );
        }
        if (especieIds.length > 0) {
            await prisma.especie.deleteMany({ where: { id: { in: especieIds } } }).catch(() => {});
        }
        if (userIds.length > 0) {
            await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: userIds } } }).catch(() => {});
            await prisma.endereco.deleteMany({ where: { created_by: { in: userIds } } }).catch(() => {});
            await prisma.usuario.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
        }
    });

    // ── Phase 3: Marco Legal taxonomy ────────────────────────────────────────

    describe('Phase 3 — Marco Legal taxonomy gate', () => {
        it('rejects a contribution without the conformidade declaration', async () => {
            const userId = await makeUser('marco-1');
            const especieId = await makeEspecie();
            await expect(EspecieProfileService.addEntry(
                'preferencia_solo', especieId, userId,
                {
                    tipo_conhecimento: 'experiencia_pessoal',
                    declaracao_marco_legal: false,
                    texto: 'Argiloso',
                },
            )).rejects.toThrow(/Lei nº 13\.123/);
        });

        it('rejects fonte_publicada without a ≥10-char citation', async () => {
            const userId = await makeUser('marco-2');
            const especieId = await makeEspecie();
            await expect(EspecieProfileService.addEntry(
                'preferencia_solo', especieId, userId,
                {
                    tipo_conhecimento: 'fonte_publicada',
                    declaracao_marco_legal: true,
                    fonte_citacao: 'curta',
                    texto: 'Arenoso',
                },
            )).rejects.toThrow(/fonte publicada/);
        });

        it('accepts experiencia_pessoal with the declaration ticked', async () => {
            const userId = await makeUser('marco-3');
            const especieId = await makeEspecie();
            const result = await EspecieProfileService.addEntry(
                'preferencia_solo', especieId, userId,
                {
                    tipo_conhecimento: 'experiencia_pessoal',
                    declaracao_marco_legal: true,
                    texto: 'Latossolo bem drenado',
                },
            );
            expect(result.id).toBeDefined();
        });

        it('rejects conhecimento_tradicional with the "não suportada" message', async () => {
            // Platform posture (politica_conhecimento_tradicional.md § 1.3):
            // the CTA category is deliberately not accepted by the platform.
            const userId = await makeUser('marco-4');
            const especieId = await makeEspecie();
            await expect(EspecieProfileService.addEntry(
                'preferencia_solo', especieId, userId,
                {
                    tipo_conhecimento: 'conhecimento_tradicional',
                    declaracao_marco_legal: true,
                    texto: 'qualquer',
                },
            )).rejects.toThrow(/não é suportada/);
        });
    });

    // ── Phase 5: per-user dup check (consensus signal) ───────────────────────

    describe('Phase 5 — per-user duplicate check', () => {
        it('lets different users add the same ref-option (consensus signal)', async () => {
            const u1 = await makeUser('phase5-u1', 'SP');
            const u2 = await makeUser('phase5-u2', 'MG');
            const especieId = await makeEspecie();
            const habitatId = await getHabitatId('Cultivada');

            const r1 = await EspecieProfileService.addEntry(
                'habitat_natural', especieId, u1,
                {
                    tipo_conhecimento: 'experiencia_pessoal',
                    declaracao_marco_legal: true,
                    ref_id: habitatId,
                },
            );
            const r2 = await EspecieProfileService.addEntry(
                'habitat_natural', especieId, u2,
                {
                    tipo_conhecimento: 'experiencia_pessoal',
                    declaracao_marco_legal: true,
                    ref_id: habitatId,
                },
            );
            expect(r1.id).not.toBe(r2.id);
        });

        it('still blocks the same user from double-adding the same option', async () => {
            const u1 = await makeUser('phase5-dup');
            const especieId = await makeEspecie();
            const habitatId = await getHabitatId('Cultivada');

            await EspecieProfileService.addEntry(
                'habitat_natural', especieId, u1,
                {
                    tipo_conhecimento: 'experiencia_pessoal',
                    declaracao_marco_legal: true,
                    ref_id: habitatId,
                },
            );
            await expect(EspecieProfileService.addEntry(
                'habitat_natural', especieId, u1,
                {
                    tipo_conhecimento: 'experiencia_pessoal',
                    declaracao_marco_legal: true,
                    ref_id: habitatId,
                },
            )).rejects.toThrow(/já adicionou/i);
        });
    });

    // ── Phase 5: consensus rollup + viewer-region boost ──────────────────────

    describe('Phase 5 — consensus rollup', () => {
        it('surfaces contributor count + UFs on entries in the same cluster', async () => {
            const uSp = await makeUser('cons-sp', 'SP');
            const uMg = await makeUser('cons-mg', 'MG');
            const uMg2 = await makeUser('cons-mg2', 'MG');
            const viewer = await makeUser('cons-viewer', 'SP');
            const especieId = await makeEspecie();
            const habitatId = await getHabitatId('Cultivada');

            for (const u of [uSp, uMg, uMg2]) {
                await EspecieProfileService.addEntry(
                    'habitat_natural', especieId, u,
                    {
                        tipo_conhecimento: 'experiencia_pessoal',
                        declaracao_marco_legal: true,
                        ref_id: habitatId,
                    },
                );
            }

            const profile = await EspecieProfileService.getProfile(
                especieId, undefined, viewer,
            ) as any;
            const cat = profile.categorias.find((c: any) => c.key === 'habitat_natural');
            expect(cat).toBeDefined();
            expect(cat.entries.length).toBe(3);

            const consensus = cat.entries[0].consensus;
            expect(consensus.cluster_contributor_count).toBe(3);
            expect(consensus.cluster_regions.sort()).toEqual(['MG', 'SP']);
            expect(consensus.cluster_viewer_region_match).toBe(true);
        });

        it('does not flip viewer_region_match when no contributor shares the UF', async () => {
            const uSp = await makeUser('viewer-mismatch-sp', 'SP');
            const viewer = await makeUser('viewer-mismatch-rs', 'RS');
            const especieId = await makeEspecie();
            const habitatId = await getHabitatId('Cultivada');

            await EspecieProfileService.addEntry(
                'habitat_natural', especieId, uSp,
                {
                    tipo_conhecimento: 'experiencia_pessoal',
                    declaracao_marco_legal: true,
                    ref_id: habitatId,
                },
            );
            const profile = await EspecieProfileService.getProfile(
                especieId, undefined, viewer,
            ) as any;
            const cat = profile.categorias.find((c: any) => c.key === 'habitat_natural');
            expect(cat.entries[0].consensus.cluster_viewer_region_match).toBe(false);
        });
    });

    // ── Phase 4: reviewer hierarchy ──────────────────────────────────────────

    describe('Phase 4 — reviewer hierarchy', () => {
        it('confirmEntry stamps revisor + nota and listEntries hydrates the revisor', async () => {
            const contributor = await makeUser('rev-contrib');
            const reviewer = await makeUser('rev-reviewer');
            const viewer = await makeUser('rev-viewer');
            const especieId = await makeEspecie();
            const habitatId = await getHabitatId('Cultivada');

            const entry = await EspecieProfileService.addEntry(
                'habitat_natural', especieId, contributor,
                {
                    tipo_conhecimento: 'experiencia_pessoal',
                    declaracao_marco_legal: true,
                    ref_id: habitatId,
                },
            );

            const result = await EspecieProfileService.confirmEntry(
                'habitat_natural', especieId, entry.id, reviewer, 'Confirmo a observação.',
            );
            expect(result.confirmed).toBe(true);

            const profile = await EspecieProfileService.getProfile(
                especieId, undefined, viewer,
            ) as any;
            const cat = profile.categorias.find((c: any) => c.key === 'habitat_natural');
            const confirmedEntry = cat.entries.find((e: any) => e.id === entry.id);
            expect(confirmedEntry.revisor?.id).toBe(reviewer);
            expect(confirmedEntry.revisor_nota).toMatch(/Confirmo/);
            expect(confirmedEntry.consensus.cluster_has_revisor_confirmation).toBe(true);
        });

        it('unconfirmEntry requires a reason and clears the reviewer columns', async () => {
            const contributor = await makeUser('unc-contrib');
            const reviewer = await makeUser('unc-reviewer');
            const especieId = await makeEspecie();
            const habitatId = await getHabitatId('Cultivada');

            const entry = await EspecieProfileService.addEntry(
                'habitat_natural', especieId, contributor,
                {
                    tipo_conhecimento: 'experiencia_pessoal',
                    declaracao_marco_legal: true,
                    ref_id: habitatId,
                },
            );
            await EspecieProfileService.confirmEntry(
                'habitat_natural', especieId, entry.id, reviewer, null,
            );

            await expect(EspecieProfileService.unconfirmEntry(
                'habitat_natural', especieId, entry.id, reviewer, 'curto',
            )).rejects.toThrow(/mínimo 10 caracteres/);

            const ok = await EspecieProfileService.unconfirmEntry(
                'habitat_natural', especieId, entry.id, reviewer,
                'Nova evidência publicada contradiz o registro.',
            );
            expect(ok.confirmed).toBe(false);

            const row = await prisma.$queryRawUnsafe<{
                revisor_id: string | null;
                revisor_validated_at: Date | null;
            }[]>(
                `SELECT revisor_id, revisor_validated_at
                 FROM especie_habitat_natural WHERE id = $1::uuid`,
                entry.id,
            );
            expect(row[0].revisor_id).toBeNull();
            expect(row[0].revisor_validated_at).toBeNull();
        });
    });

    // ── Phase 5 sort order: reviewer first, then viewer-region, then count ──

    describe('Phase 5 — sort order', () => {
        it('reviewer-confirmed cluster sorts above an unconfirmed cluster of higher count', async () => {
            const u1 = await makeUser('sort-u1');
            const u2 = await makeUser('sort-u2');
            const u3 = await makeUser('sort-u3');
            const reviewer = await makeUser('sort-reviewer');
            const viewer = await makeUser('sort-viewer');
            const especieId = await makeEspecie();
            const cultivada = await getHabitatId('Cultivada');
            const mata = await getHabitatId('Mata Atlântica');

            // Two contributors on Cultivada — higher count, but unconfirmed.
            for (const u of [u1, u2]) {
                await EspecieProfileService.addEntry(
                    'habitat_natural', especieId, u,
                    {
                        tipo_conhecimento: 'experiencia_pessoal',
                        declaracao_marco_legal: true,
                        ref_id: cultivada,
                    },
                );
            }
            // One contributor on Mata Atlântica, but reviewer-confirmed.
            const confirmedEntry = await EspecieProfileService.addEntry(
                'habitat_natural', especieId, u3,
                {
                    tipo_conhecimento: 'experiencia_pessoal',
                    declaracao_marco_legal: true,
                    ref_id: mata,
                },
            );
            await EspecieProfileService.confirmEntry(
                'habitat_natural', especieId, confirmedEntry.id, reviewer, null,
            );

            const profile = await EspecieProfileService.getProfile(
                especieId, undefined, viewer,
            ) as any;
            const cat = profile.categorias.find((c: any) => c.key === 'habitat_natural');
            // The first entry should belong to the reviewer-confirmed cluster.
            expect(cat.entries[0].consensus.cluster_has_revisor_confirmation).toBe(true);
        });
    });
});
