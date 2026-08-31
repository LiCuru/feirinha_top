import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoVendedorAutorizacaoService } from '../../src/services/marketplace/grupoVendedorAutorizacaoService';

// Fila de venda do GRUPO: reverter revogação + histórico de decisões.
// (Os gates fiscais da fila vivem em fiscalCadastro.test.ts.)

let dono: { id: string };
let admin: { id: string };
let grupoId: string;

beforeAll(async () => {
    dono = await createUserWithPassword({ email: `gva-dono-${randomUUID()}@example.com`, senha: 'Senha123!' });
    admin = await createUserWithPassword({ email: `gva-admin-${randomUUID()}@example.com`, senha: 'Senha123!' });
    const g = await GrupoService.create(dono.id, { nome: 'Grupo Reativar' });
    grupoId = g.id;
});

afterAll(async () => {
    await prisma.grupo.deleteMany({ where: { created_by: dono.id } });
    await prisma.usuario.deleteMany({ where: { id: { in: [dono.id, admin.id] } } });
});

describe('GrupoVendedorAutorizacaoService — reativar e histórico', () => {
    it('reactivate reverte a revogação, religa is_vendedor e o histórico guarda cada decisão', async () => {
        const req = await GrupoVendedorAutorizacaoService.request(grupoId, dono.id);
        await expect(GrupoVendedorAutorizacaoService.reactivate(req.id, admin.id, 'x')).rejects.toThrow(/revogada/i);

        await GrupoVendedorAutorizacaoService.approve(req.id, admin.id);
        expect(await GrupoVendedorAutorizacaoService.isApproved(grupoId)).toBe(true);
        await GrupoVendedorAutorizacaoService.revoke(req.id, admin.id, 'Violação dos termos');
        expect(await GrupoVendedorAutorizacaoService.isApproved(grupoId)).toBe(false);
        await expect(GrupoVendedorAutorizacaoService.reactivate(req.id, admin.id, '')).rejects.toThrow(/obrigatório/i);

        const back = await GrupoVendedorAutorizacaoService.reactivate(req.id, admin.id, 'Violação sanada');
        expect(back.status).toBe('aprovada');
        expect(back.rejection_reason).toBeNull();
        expect(await GrupoVendedorAutorizacaoService.isApproved(grupoId)).toBe(true);
        const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { is_vendedor: true } });
        expect(g?.is_vendedor).toBe(true);

        expect(back.historico.map((h: any) => h.acao)).toEqual(['aprovada', 'revogada', 'reativada']);
        expect(back.historico[1].motivo).toBe('Violação dos termos');
        expect(back.historico[2].motivo).toBe('Violação sanada');
        expect(back.historico[2].por?.id).toBe(admin.id);

        // Já aprovada de novo: reverter outra vez não faz sentido.
        await expect(GrupoVendedorAutorizacaoService.reactivate(req.id, admin.id, 'de novo')).rejects.toThrow(/revogada/i);
    });
});
