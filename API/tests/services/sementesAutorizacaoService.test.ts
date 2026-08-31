import { describe, it, expect, beforeAll, beforeEach, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { SementesAutorizacaoService } from '../../src/services/marketplace/sementesAutorizacaoService';

// Fila de sementes crioulas (Lei 10.711/2003): request → approve/reject →
// revoke → reactivate, e o histórico append-only que o card da moderação
// lista. Mesmo desenho da fila de vendedor (vendedorAutorizacaoService.test).

let vendedor: any;
let moderador: any;

async function novaImagem(userId: string): Promise<string> {
    const img = await prisma.imagem.create({
        data: { imagem_url: `https://cdn.example.com/${randomUUID()}.jpg`, uploaded_by: userId },
        select: { id: true },
    });
    return img.id;
}

async function limpar(ids: string[]): Promise<void> {
    await prisma.usuarioSementesAutorizacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
}

async function pedir(userId: string) {
    const doc = await novaImagem(userId);
    return SementesAutorizacaoService.request(userId, { categoria: 'assentado', documentos: [{ imagem_id: doc, descricao: 'DAP' }] });
}

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `saut-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    moderador = await createUserWithPassword({ email: `saut-mod-${randomUUID()}@example.com`, senha: 'Senha123!' });
});

afterAll(async () => {
    await limpar([vendedor.id, moderador.id]);
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedor.id, moderador.id] } } });
});

beforeEach(async () => {
    await limpar([vendedor.id, moderador.id]);
});

describe('SementesAutorizacaoService — revogação, reativação e histórico', () => {
    it('approve → revoke → reactivate na mesma linha; histórico guarda cada decisão', async () => {
        const req = await pedir(vendedor.id);
        expect(req.historico).toEqual([]);
        // Só revogada pode ser reativada.
        await expect(SementesAutorizacaoService.reactivate(req.id, moderador.id, 'x')).rejects.toThrow(/revogada/i);

        await SementesAutorizacaoService.approve(req.id, moderador.id);
        expect(await SementesAutorizacaoService.isAuthorized(vendedor.id)).toBe(true);

        await SementesAutorizacaoService.revoke(req.id, moderador.id, 'Sementes sem origem comprovada');
        expect(await SementesAutorizacaoService.isAuthorized(vendedor.id)).toBe(false);

        await expect(SementesAutorizacaoService.reactivate(req.id, moderador.id, '')).rejects.toThrow(/obrigatório/i);
        const back = await SementesAutorizacaoService.reactivate(req.id, moderador.id, 'Origem comprovada depois');
        expect(back.status).toBe('aprovada');
        expect(back.rejection_reason).toBeNull();
        expect(back.reviewer?.id).toBe(moderador.id);
        expect(await SementesAutorizacaoService.isAuthorized(vendedor.id)).toBe(true);

        expect(back.historico.map((h: any) => h.acao)).toEqual(['aprovada', 'revogada', 'reativada']);
        expect(back.historico[0].motivo).toBeNull();
        expect(back.historico[1].motivo).toBe('Sementes sem origem comprovada');
        expect(back.historico[2].motivo).toBe('Origem comprovada depois');
        expect(back.historico[2].por?.id).toBe(moderador.id);

        const notif = await prisma.notificacao.findFirst({
            where: { usuario_id: vendedor.id, tipo: 'sementes_autorizado', titulo: { contains: 'restabelecida' } },
        });
        expect(notif).not.toBeNull();
    });

    it('rejeição também entra no histórico', async () => {
        const req = await pedir(vendedor.id);
        const rej = await SementesAutorizacaoService.reject(req.id, moderador.id, 'Documento ilegível');
        expect(rej.historico.map((h: any) => [h.acao, h.motivo])).toEqual([['rejeitada', 'Documento ilegível']]);
    });

    it('não reativa uma revogada quando há solicitação mais recente da mesma pessoa', async () => {
        const antiga = await pedir(vendedor.id);
        await SementesAutorizacaoService.approve(antiga.id, moderador.id);
        await SementesAutorizacaoService.revoke(antiga.id, moderador.id, 'Violação');
        // Pessoa pediu de novo depois da revogação — a linha nova manda.
        await pedir(vendedor.id);
        await expect(SementesAutorizacaoService.reactivate(antiga.id, moderador.id, 'ok')).rejects.toThrow(/mais recente/i);
        expect(await SementesAutorizacaoService.isAuthorized(vendedor.id)).toBe(false);
    });
});
