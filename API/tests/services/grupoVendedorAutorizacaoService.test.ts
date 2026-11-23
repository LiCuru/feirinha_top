import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoVendedorAutorizacaoService } from '../../src/services/marketplace/grupoVendedorAutorizacaoService';
import { IdentidadeService } from '../../src/services/user/identidadeService';

// Fila de venda do GRUPO: reverter revogação + histórico de decisões, e o
// solicitante identificado (CPF + identidade aprovada) ao pedir e ao aprovar.
// (Os gates fiscais da fila vivem em fiscalCadastro.test.ts.)

let dono: { id: string };
let admin: { id: string };
let grupoId: string;

/** CPF válido a partir de 9 dígitos aleatórios (dígitos verificadores calculados). */
function cpfValido(): string {
    const d = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
    const dv = (base: number[]) => {
        const soma = base.reduce((acc, n, i) => acc + n * (base.length + 1 - i), 0);
        const r = (soma * 10) % 11;
        return r === 10 ? 0 : r;
    };
    d.push(dv(d)); d.push(dv(d));
    return d.join('');
}

async function novaImagem(userId: string): Promise<string> {
    const img = await prisma.imagem.create({ data: { imagem_url: `documentos/${randomUUID()}.jpg`, uploaded_by: userId }, select: { id: true } });
    return img.id;
}

/** Deixa a pessoa identificada: CPF válido + documento aprovado pela moderação. */
async function identificar(userId: string, moderadorId: string) {
    await prisma.usuario.update({ where: { id: userId }, data: { cpf: cpfValido() } });
    await IdentidadeService.enviar(userId, await novaImagem(userId));
    const ident = await prisma.usuarioIdentidade.findUniqueOrThrow({ where: { usuario_id: userId }, select: { id: true } });
    await IdentidadeService.aprovar(ident.id, moderadorId);
}

beforeAll(async () => {
    dono = await createUserWithPassword({ email: `gva-dono-${randomUUID()}@example.com`, senha: 'Senha123!' });
    admin = await createUserWithPassword({ email: `gva-admin-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await identificar(dono.id, admin.id);
    const g = await GrupoService.create(dono.id, { nome: 'Grupo Reativar' });
    grupoId = g.id;
});

afterAll(async () => {
    await prisma.grupo.deleteMany({ where: { created_by: dono.id } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: dono.id } });
    await prisma.usuario.deleteMany({ where: { id: { in: [dono.id, admin.id] } } });
});

describe('GrupoVendedorAutorizacaoService — solicitante identificado (2026-10-26)', () => {
    let outro: { id: string };
    let grupo2: string;
    beforeAll(async () => {
        outro = await createUserWithPassword({ email: `gva-outro-${randomUUID()}@example.com`, senha: 'Senha123!', cpf: false });
        grupo2 = (await GrupoService.create(outro.id, { nome: 'Grupo Sem Identidade' })).id;
    });
    afterAll(async () => {
        await prisma.grupo.deleteMany({ where: { created_by: outro.id } });
        await prisma.imagem.deleteMany({ where: { uploaded_by: outro.id } });
        await prisma.usuario.deleteMany({ where: { id: outro.id } });
    });

    it('sem CPF não solicita; com CPF mas sem identidade aprovada também não', async () => {
        await expect(GrupoVendedorAutorizacaoService.request(grupo2, outro.id)).rejects.toThrow(/CPF/);
        await prisma.usuario.update({ where: { id: outro.id }, data: { cpf: cpfValido() } });
        await expect(GrupoVendedorAutorizacaoService.request(grupo2, outro.id)).rejects.toThrow(/identidade/i);
        await IdentidadeService.enviar(outro.id, await novaImagem(outro.id));
        await expect(GrupoVendedorAutorizacaoService.request(grupo2, outro.id)).rejects.toThrow(/em análise/i);
        const st = await GrupoVendedorAutorizacaoService.statusDoGrupo(grupo2, outro.id);
        expect(st.requisitos_solicitante).toMatchObject({ cpf_valido: true, identidade: 'pendente' });
    });

    it('identificado: solicita; a fila traz dados fiscais do grupo e de quem pediu; aprovar re-checa a identidade', async () => {
        const ident = await prisma.usuarioIdentidade.findUniqueOrThrow({ where: { usuario_id: outro.id }, select: { id: true } });
        await IdentidadeService.aprovar(ident.id, admin.id);
        const req = await GrupoVendedorAutorizacaoService.request(grupo2, outro.id);
        expect(req.status).toBe('pendente');
        expect(req.grupo_fiscal).toMatchObject({ perfil_fiscal: 'nao_contribuinte' });
        expect(req.solicitante_dados).toMatchObject({
            cpf_valido: true,
            vendedor_aprovado: false,
            identidade: { id: ident.id, status: 'aprovada', arquivo_url: `/auth/moderacao/identidades/${ident.id}/arquivo` },
        });
        expect(req.solicitante_dados!.cpf_mascarado).toMatch(/^\*\*\*\.\d{3}\.\d{3}-\*\*$/);
        expect(req.solicitante?.id).toBe(outro.id);

        // A identidade caiu depois do pedido (reenvio → pendente): a moderação não aprova.
        await prisma.usuarioIdentidade.update({ where: { id: ident.id }, data: { status: 'pendente' } });
        await expect(GrupoVendedorAutorizacaoService.approve(req.id, admin.id)).rejects.toThrow(/identidade/i);
        await prisma.usuarioIdentidade.update({ where: { id: ident.id }, data: { status: 'aprovada' } });
        const ok = await GrupoVendedorAutorizacaoService.approve(req.id, admin.id);
        expect(ok.status).toBe('aprovada');
    });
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
