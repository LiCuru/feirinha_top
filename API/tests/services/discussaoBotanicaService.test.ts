import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { DiscussaoBotanicaService } from '../../src/services/especie/discussaoBotanicaService';

// ── About this suite ─────────────────────────────────────────────────────────
// Phase 6 — threaded discussion per cell. Tests cover validation, cell
// scoping on replies, soft-delete redaction, and the categoria-key guard.
// botanical_discussao is not modelled in Prisma; cleanup is via raw SQL.

let userIds: string[] = [];
let especieIds: string[] = [];

async function makeUser(label: string) {
    const u = await prisma.usuario.create({
        data: {
            email: `test-discuss-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
            email_validado: true,
        },
    });
    userIds.push(u.id);
    return u.id;
}

async function makeEspecie() {
    const e = await prisma.especie.create({
        data: {
            nome_cientifico: `Discuss Especie ${randomUUID().slice(0, 8)}`,
            created_by: userIds[0],
        },
    });
    especieIds.push(e.id);
    return e.id;
}

describe('DiscussaoBotanicaService', () => {
    beforeEach(() => {
        userIds = [];
        especieIds = [];
    });

    afterEach(async () => {
        if (especieIds.length > 0) {
            // Cascade hits botanical_discussao via fk_botanical_discussao_especie_id.
            await prisma.especie.deleteMany({ where: { id: { in: especieIds } } }).catch(() => {});
        }
        if (userIds.length > 0) {
            await prisma.usuario.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
        }
    });

    it('rejects an unknown dimensao_tipo', async () => {
        const u = await makeUser('bad-cat');
        const e = await makeEspecie();
        await expect(DiscussaoBotanicaService.post(
            u, e, 'inexistente', null, 'corpo válido aqui', null,
        )).rejects.toThrow(/inválida/i);
    });

    it('rejects an empty or too-short corpo', async () => {
        const u = await makeUser('empty');
        const e = await makeEspecie();
        await expect(DiscussaoBotanicaService.post(
            u, e, 'dicas_cultivo', null, '', null,
        )).rejects.toThrow(/curta/i);
    });

    it('posts a top-level message and list returns it with the criador hydrated', async () => {
        const u = await makeUser('post-1');
        const e = await makeEspecie();
        const result = await DiscussaoBotanicaService.post(
            u, e, 'dicas_cultivo', null, 'Aqui em SP eu observo …', null,
        );
        expect(result.id).toBeDefined();

        const list = await DiscussaoBotanicaService.list(e, 'dicas_cultivo', null);
        expect(list).toHaveLength(1);
        expect(list[0].id).toBe(result.id);
        expect(list[0].corpo).toMatch(/SP/);
        expect(list[0].criador?.id).toBe(u);
    });

    it('rejects a reply that targets a different cell', async () => {
        const u1 = await makeUser('reply-u1');
        const u2 = await makeUser('reply-u2');
        const e = await makeEspecie();
        const parent = await DiscussaoBotanicaService.post(
            u1, e, 'dicas_cultivo', null, 'mensagem original', null,
        );
        // With dicas_cultivo as the only categoria (July-2026 de-scope), a
        // "different cell" now means a different regiao_chave — the cell key
        // is (especie, dimensao, regiao).
        await expect(DiscussaoBotanicaService.post(
            u2, e, 'dicas_cultivo', 'MG', 'tentativa de cross-cell reply', parent.id,
        )).rejects.toThrow(/fora do contexto/);
    });

    it('replies in the same cell are accepted', async () => {
        const u1 = await makeUser('thread-u1');
        const u2 = await makeUser('thread-u2');
        const e = await makeEspecie();
        const parent = await DiscussaoBotanicaService.post(
            u1, e, 'dicas_cultivo', null, 'mensagem original', null,
        );
        const reply = await DiscussaoBotanicaService.post(
            u2, e, 'dicas_cultivo', null, 'minha resposta', parent.id,
        );
        const list = await DiscussaoBotanicaService.list(e, 'dicas_cultivo', null);
        const replyRow = list.find((m: any) => m.id === reply.id);
        expect(replyRow?.em_resposta_a).toBe(parent.id);
    });

    it('soft-deletes a message and redacts the corpo on subsequent reads', async () => {
        const u = await makeUser('remove-1');
        const e = await makeEspecie();
        const msg = await DiscussaoBotanicaService.post(
            u, e, 'dicas_cultivo', null, 'corpo que será apagado', null,
        );
        await DiscussaoBotanicaService.remove(msg.id, u);

        const list = await DiscussaoBotanicaService.list(e, 'dicas_cultivo', null);
        const row = list.find((m: any) => m.id === msg.id);
        expect(row).toBeDefined();
        expect(row?.removido).toBe(true);
        expect(row?.corpo).toBeNull();
    });

    it('removing a removed message fails (idempotency-via-conflict)', async () => {
        const u = await makeUser('remove-twice');
        const e = await makeEspecie();
        const msg = await DiscussaoBotanicaService.post(
            u, e, 'dicas_cultivo', null, 'mensagem qualquer', null,
        );
        await DiscussaoBotanicaService.remove(msg.id, u);
        await expect(DiscussaoBotanicaService.remove(msg.id, u))
            .rejects.toThrow(/já estava removida/i);
    });

    it('regiao_chave normalization: distinct UF and NULL are separate threads', async () => {
        const u = await makeUser('regiao-1');
        const e = await makeEspecie();
        await DiscussaoBotanicaService.post(
            u, e, 'dicas_cultivo', 'sp', 'thread de SP', null,
        );
        await DiscussaoBotanicaService.post(
            u, e, 'dicas_cultivo', null, 'thread sem região', null,
        );

        const spList = await DiscussaoBotanicaService.list(e, 'dicas_cultivo', 'SP');
        const noneList = await DiscussaoBotanicaService.list(e, 'dicas_cultivo', null);
        expect(spList).toHaveLength(1);
        expect(noneList).toHaveLength(1);
        expect(spList[0].id).not.toBe(noneList[0].id);
    });
});
