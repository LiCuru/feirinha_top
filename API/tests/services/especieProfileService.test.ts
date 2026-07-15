import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { EspecieProfileService } from '../../src/services/especie/especieProfileService';

// ── About this suite ─────────────────────────────────────────────────────────
// Covers the crowdsourced contribution flow on EspecieProfileService after the
// July-2026 de-scope: "Dicas de cultivo" is the only categoria left. Exercises
// the Marco Legal taxonomy gate, the dica-shape validation (YouTube link
// and/or texto), the per-user duplicate check, the reviewer hierarchy and the
// sort order (reviewer-confirmed → viewer-region → recency).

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

/** Minimal valid dica payload (texto-only, experiencia_pessoal, attested). */
function dicaPayload(texto: string, extra: Record<string, unknown> = {}) {
    return {
        tipo_conhecimento: 'experiencia_pessoal',
        declaracao_marco_legal: true,
        texto,
        ...extra,
    };
}

describe('EspecieProfileService — Dicas de cultivo contribution flow', () => {
    beforeEach(async () => {
        userIds = [];
        especieIds = [];
    });

    afterEach(async () => {
        // Tear down in FK-safe order: contribution rows → their parent species
        // → users + their related rows.
        if (userIds.length > 0) {
            await prisma.especieDicasCultivo.deleteMany({ where: { created_by: { in: userIds } } }).catch(() => {});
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

    // ── De-scope guard: dicas_cultivo is the only registered categoria ───────

    describe('categoria registry (post de-scope)', () => {
        it('rejects the retired categorias', async () => {
            const userId = await makeUser('descope');
            const especieId = await makeEspecie();
            for (const retired of ['habitat_natural', 'preferencia_solo', 'mes_evento']) {
                await expect(EspecieProfileService.addEntry(
                    retired, especieId, userId, dicaPayload('qualquer'),
                )).rejects.toThrow(/Categoria de dado botânico inválida/);
            }
        });

        it('getProfile returns exactly one categoria: dicas_cultivo', async () => {
            const userId = await makeUser('descope-profile');
            const especieId = await makeEspecie();
            const profile = await EspecieProfileService.getProfile(especieId, undefined, userId) as any;
            expect(profile.categorias.map((c: any) => c.key)).toEqual(['dicas_cultivo']);
        });
    });

    // ── Marco Legal taxonomy gate ─────────────────────────────────────────────

    describe('Marco Legal taxonomy gate', () => {
        it('rejects a contribution without the conformidade declaration', async () => {
            const userId = await makeUser('marco-1');
            const especieId = await makeEspecie();
            await expect(EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, userId,
                dicaPayload('Regar de manhã cedo', { declaracao_marco_legal: false }),
            )).rejects.toThrow(/Lei nº 13\.123/);
        });

        it('rejects fonte_publicada without a ≥10-char citation', async () => {
            const userId = await makeUser('marco-2');
            const especieId = await makeEspecie();
            await expect(EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, userId,
                dicaPayload('Podar após a frutificação', {
                    tipo_conhecimento: 'fonte_publicada',
                    fonte_citacao: 'curta',
                }),
            )).rejects.toThrow(/fonte publicada/);
        });

        it('accepts experiencia_pessoal with the declaration ticked', async () => {
            const userId = await makeUser('marco-3');
            const especieId = await makeEspecie();
            const result = await EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, userId,
                dicaPayload('Cobertura morta segura a umidade no verão'),
            );
            expect(result.id).toBeDefined();
        });

        it('rejects conhecimento_tradicional with the "não suportada" message', async () => {
            // Platform posture (politica_conhecimento_tradicional.md § 1.3):
            // the CTA category is deliberately not accepted by the platform.
            const userId = await makeUser('marco-4');
            const especieId = await makeEspecie();
            await expect(EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, userId,
                dicaPayload('qualquer', { tipo_conhecimento: 'conhecimento_tradicional' }),
            )).rejects.toThrow(/não é suportada/);
        });
    });

    // ── Dica shape: YouTube and/or texto ─────────────────────────────────────

    describe('dica shape validation', () => {
        it('rejects a dica with neither video nor texto', async () => {
            const userId = await makeUser('shape-1');
            const especieId = await makeEspecie();
            await expect(EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, userId,
                dicaPayload('', { texto: '   ' }),
            )).rejects.toThrow(/vídeo do YouTube e\/ou um texto/);
        });

        it('rejects a non-YouTube video link', async () => {
            const userId = await makeUser('shape-2');
            const especieId = await makeEspecie();
            await expect(EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, userId,
                dicaPayload('Tutorial de poda', { video_url: 'https://vimeo.com/12345' }),
            )).rejects.toThrow(/link válido do YouTube/);
        });

        it('accepts a video-only dica with a valid YouTube URL', async () => {
            const userId = await makeUser('shape-3');
            const especieId = await makeEspecie();
            const result = await EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, userId,
                dicaPayload('', { texto: '', video_url: 'https://youtu.be/dQw4w9WgXcQ' }),
            );
            expect(result.id).toBeDefined();
        });
    });

    // ── Per-user duplicate check ──────────────────────────────────────────────

    describe('per-user duplicate check', () => {
        it('lets different users add the same tip text', async () => {
            const u1 = await makeUser('dup-u1', 'SP');
            const u2 = await makeUser('dup-u2', 'MG');
            const especieId = await makeEspecie();

            const r1 = await EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, u1, dicaPayload('Plantar na lua minguante'),
            );
            const r2 = await EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, u2, dicaPayload('Plantar na lua minguante'),
            );
            expect(r1.id).not.toBe(r2.id);
        });

        it('blocks the same user from re-posting an identical dica', async () => {
            const u1 = await makeUser('dup-same');
            const especieId = await makeEspecie();

            await EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, u1, dicaPayload('Adubar com composto a cada 30 dias'),
            );
            await expect(EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, u1, dicaPayload('adubar com composto a cada 30 DIAS'),
            )).rejects.toThrow(/já adicionou/i);
        });
    });

    // ── Reviewer hierarchy ────────────────────────────────────────────────────

    describe('reviewer hierarchy', () => {
        it('confirmEntry stamps revisor + nota and listEntries hydrates the revisor', async () => {
            const contributor = await makeUser('rev-contrib');
            const reviewer = await makeUser('rev-reviewer');
            const viewer = await makeUser('rev-viewer');
            const especieId = await makeEspecie();

            const entry = await EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, contributor, dicaPayload('Tutorar com bambu'),
            );

            const result = await EspecieProfileService.confirmEntry(
                'dicas_cultivo', especieId, entry.id, reviewer, 'Confirmo a dica.',
            );
            expect(result.confirmed).toBe(true);

            const profile = await EspecieProfileService.getProfile(
                especieId, undefined, viewer,
            ) as any;
            const cat = profile.categorias.find((c: any) => c.key === 'dicas_cultivo');
            const confirmedEntry = cat.entries.find((e: any) => e.id === entry.id);
            expect(confirmedEntry.revisor?.id).toBe(reviewer);
            expect(confirmedEntry.revisor_nota).toMatch(/Confirmo/);
            expect(confirmedEntry.consensus.cluster_has_revisor_confirmation).toBe(true);
        });

        it('unconfirmEntry requires a reason and clears the reviewer columns', async () => {
            const contributor = await makeUser('unc-contrib');
            const reviewer = await makeUser('unc-reviewer');
            const especieId = await makeEspecie();

            const entry = await EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, contributor, dicaPayload('Colher antes da chuva'),
            );
            await EspecieProfileService.confirmEntry(
                'dicas_cultivo', especieId, entry.id, reviewer, null,
            );

            await expect(EspecieProfileService.unconfirmEntry(
                'dicas_cultivo', especieId, entry.id, reviewer, 'curto',
            )).rejects.toThrow(/mínimo 10 caracteres/);

            const ok = await EspecieProfileService.unconfirmEntry(
                'dicas_cultivo', especieId, entry.id, reviewer,
                'Nova evidência publicada contradiz o registro.',
            );
            expect(ok.confirmed).toBe(false);

            const row = await prisma.especieDicasCultivo.findUnique({
                where: { id: entry.id },
                select: { revisor_id: true, revisor_validated_at: true },
            });
            expect(row?.revisor_id).toBeNull();
            expect(row?.revisor_validated_at).toBeNull();
        });
    });

    // ── Sort order: reviewer first, then viewer-region, then recency ─────────

    describe('sort order', () => {
        it('a reviewer-confirmed dica sorts above newer unconfirmed ones', async () => {
            const u1 = await makeUser('sort-u1');
            const u2 = await makeUser('sort-u2');
            const reviewer = await makeUser('sort-reviewer');
            const viewer = await makeUser('sort-viewer');
            const especieId = await makeEspecie();

            const confirmedEntry = await EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, u1, dicaPayload('Dica confirmada pelo revisor'),
            );
            // Added later → newer, but stays below the confirmed one.
            await EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, u2, dicaPayload('Dica mais recente, sem revisão'),
            );
            await EspecieProfileService.confirmEntry(
                'dicas_cultivo', especieId, confirmedEntry.id, reviewer, null,
            );

            const profile = await EspecieProfileService.getProfile(
                especieId, undefined, viewer,
            ) as any;
            const cat = profile.categorias.find((c: any) => c.key === 'dicas_cultivo');
            expect(cat.entries[0].id).toBe(confirmedEntry.id);
            expect(cat.entries[0].consensus.cluster_has_revisor_confirmation).toBe(true);
        });

        it('marks viewer-region match on dicas from the viewer\'s UF', async () => {
            const uSp = await makeUser('region-sp', 'SP');
            const viewerSp = await makeUser('region-viewer-sp', 'SP');
            const viewerRs = await makeUser('region-viewer-rs', 'RS');
            const especieId = await makeEspecie();

            await EspecieProfileService.addEntry(
                'dicas_cultivo', especieId, uSp, dicaPayload('Sombrite no verão paulista'),
            );

            const matched = await EspecieProfileService.getProfile(especieId, undefined, viewerSp) as any;
            expect(matched.categorias[0].entries[0].consensus.cluster_viewer_region_match).toBe(true);

            const unmatched = await EspecieProfileService.getProfile(especieId, undefined, viewerRs) as any;
            expect(unmatched.categorias[0].entries[0].consensus.cluster_viewer_region_match).toBe(false);
        });
    });
});
