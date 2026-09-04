import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ChatService } from '../../src/services/marketplace/chatService';
import { PushService } from '../../src/services/infra/pushService';

// Toda mensagem de chat recebida vira web push (além do sino/SSE), com link
// que abre a conversa. O remetente nunca é notificado da própria mensagem.

let a: any; let b: any;

beforeAll(async () => {
    a = await createUserWithPassword({ email: `chatpush-a-${randomUUID()}@example.com`, senha: 'Senha123!' });
    b = await createUserWithPassword({ email: `chatpush-b-${randomUUID()}@example.com`, senha: 'Senha123!' });
});

afterAll(async () => {
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [a.id, b.id] } } });
    await prisma.conversa.deleteMany({ where: { OR: [{ usuario_comprador_id: a.id }, { usuario_vendedor_id: a.id }] } });
    await prisma.usuario.deleteMany({ where: { id: { in: [a.id, b.id] } } });
});

describe('Chat → push a cada mensagem', () => {
    it('envia push ao destinatário com link da conversa; remetente não recebe', async () => {
        const push = jest.spyOn(PushService, 'sendToUser').mockResolvedValue(undefined as any);
        const conv = await ChatService.getOrCreateDirectConversa(a.id, b.id);
        await ChatService.send(conv.id, a.id, 'Oi, ainda tem tomate?');
        await new Promise((r) => setTimeout(r, 50));
        const chamadas = push.mock.calls.filter((c) => c[0] === b.id && (c[1] as any).tipo === 'nova_mensagem');
        expect(chamadas).toHaveLength(1);
        // Chat direto (sem pedido) é pessoal → o deep-link carimba a lente pessoal.
        expect((chamadas[0][1] as any).url).toBe(`/mercado?conversaId=${conv.id}&lente=eu`);
        expect((chamadas[0][1] as any).corpo).toBe('Oi, ainda tem tomate?');
        expect(push.mock.calls.some((c) => c[0] === a.id)).toBe(false);
        // O sino também recebeu (durabilidade offline).
        const n = await prisma.notificacao.findFirst({ where: { usuario_id: b.id, tipo: 'nova_mensagem' } });
        expect(n?.ref_id).toBe(conv.id);
    });
});
