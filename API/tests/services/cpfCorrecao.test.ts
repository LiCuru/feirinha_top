import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { UserProfileService } from '../../src/services/user/userProfileService';
import { CpfCorrecaoService } from '../../src/services/user/cpfCorrecaoService';
import { UserService } from '../../src/services/user/userService';

// D106 (2026-11-27) — correção de CPF de quem vende passa pela moderação.
// Quem só compra edita livre; com pedido de venda em análise ou aprovado
// (da pessoa ou de um grupo que ela pediu), o PUT recusa e a troca só
// acontece quando a moderação aprova o pedido de correção.

/** CPF válido aleatório (o índice único não deixa repetir entre testes). */
function cpfValido(): string {
    const n = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
    const dv = (base: number[]) => {
        const soma = base.reduce((s, d, i) => s + d * (base.length + 1 - i), 0);
        const r = (soma * 10) % 11;
        return r === 10 ? 0 : r;
    };
    const d1 = dv(n);
    const d2 = dv([...n, d1]);
    const cpf = [...n, d1, d2].join('');
    return /^(\d)\1{10}$/.test(cpf) ? cpfValido() : cpf;
}

let compradora: { id: string };
let vendedora: { id: string };
let donaDeGrupo: { id: string };
let outra: { id: string };
let moderadora: { id: string };
const ids = () => [compradora.id, vendedora.id, donaDeGrupo.id, outra.id, moderadora.id];

const cpfDe = async (id: string) => (await prisma.usuario.findUnique({ where: { id }, select: { cpf: true } }))!.cpf;

beforeAll(async () => {
    const nova = (p: string) => createUserWithPassword({ email: `cpfc-${p}-${randomUUID()}@example.com`, senha: 'Senha123!' });
    [compradora, vendedora, donaDeGrupo, outra, moderadora] = await Promise.all([nova('compra'), nova('vende'), nova('grupo'), nova('outra'), nova('mod')]);
    for (const u of [compradora, vendedora, donaDeGrupo, outra]) {
        await prisma.usuario.update({ where: { id: u.id }, data: { cpf: cpfValido() } });
    }
});

afterAll(async () => {
    await prisma.usuarioCpfCorrecao.deleteMany({ where: { usuario_id: { in: ids() } } });
    await prisma.cadastroFiscalHistorico.deleteMany({ where: { usuario_id: { in: ids() } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids() } } });
    await prisma.usuarioVendedorAutorizacao.deleteMany({ where: { usuario_id: { in: ids() } } });
    await prisma.grupo.deleteMany({ where: { created_by: { in: ids() } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids() } } });
});

describe('D106 — a trava do CPF', () => {
    it('quem só compra troca e apaga o CPF direto; não há o que pedir à moderação', async () => {
        const novo = cpfValido();
        await UserProfileService.updateRecebimento(compradora.id, { cpf: novo });
        expect(await cpfDe(compradora.id)).toBe(novo);
        expect((await CpfCorrecaoService.situacao(compradora.id)).travado).toBe(false);
        await expect(CpfCorrecaoService.pedir(compradora.id, cpfValido())).rejects.toMatchObject({ statusCode: 400 });
        await UserProfileService.updateRecebimento(compradora.id, { cpf: '' });
        expect(await cpfDe(compradora.id)).toBeNull();
    });

    it.each(['pendente', 'aguardando_documento', 'aprovada'])('pedido de venda %s: trocar ou apagar direto dá 409; regravar o mesmo CPF e mexer no Pix passam', async (status) => {
        await prisma.usuarioVendedorAutorizacao.deleteMany({ where: { usuario_id: vendedora.id } });
        await prisma.usuarioVendedorAutorizacao.create({ data: { usuario_id: vendedora.id, status } });
        const atual = (await cpfDe(vendedora.id))!;
        await expect(UserProfileService.updateRecebimento(vendedora.id, { cpf: cpfValido() })).rejects.toMatchObject({ statusCode: 409, code: 'CPF_TRAVADO' });
        await expect(UserProfileService.updateRecebimento(vendedora.id, { cpf: null })).rejects.toMatchObject({ statusCode: 409 });
        await UserProfileService.updateRecebimento(vendedora.id, { cpf: atual });
        expect(await cpfDe(vendedora.id)).toBe(atual);
        expect((await CpfCorrecaoService.situacao(vendedora.id)).travado).toBe(true);
    });

    it.each(['rejeitada', 'revogada'])('pedido de venda %s: o CPF volta a ser livre', async (status) => {
        await prisma.usuarioVendedorAutorizacao.deleteMany({ where: { usuario_id: outra.id } });
        await prisma.usuarioVendedorAutorizacao.create({ data: { usuario_id: outra.id, status } });
        const novo = cpfValido();
        await UserProfileService.updateRecebimento(outra.id, { cpf: novo });
        expect(await cpfDe(outra.id)).toBe(novo);
    });

    it('quem pediu a venda de um GRUPO também fica com o CPF travado', async () => {
        const grupoId = (await GrupoService.create(donaDeGrupo.id, { nome: 'Grupo CPF' })).id;
        await prisma.grupoVendedorAutorizacao.create({ data: { grupo_id: grupoId, requested_by: donaDeGrupo.id, status: 'pendente' } });
        await expect(UserProfileService.updateRecebimento(donaDeGrupo.id, { cpf: cpfValido() })).rejects.toMatchObject({ statusCode: 409 });
    });
});

describe('D106 — o pedido de correção', () => {
    beforeAll(async () => {
        await prisma.usuarioVendedorAutorizacao.deleteMany({ where: { usuario_id: vendedora.id } });
        await prisma.usuarioVendedorAutorizacao.create({ data: { usuario_id: vendedora.id, status: 'aprovada' } });
    });

    it('valida: dígitos errados, o próprio CPF, CPF de outra conta', async () => {
        await expect(CpfCorrecaoService.pedir(vendedora.id, '12345678900')).rejects.toMatchObject({ statusCode: 400 });
        await expect(CpfCorrecaoService.pedir(vendedora.id, await cpfDe(vendedora.id))).rejects.toMatchObject({ statusCode: 400 });
        await expect(CpfCorrecaoService.pedir(vendedora.id, await cpfDe(donaDeGrupo.id))).rejects.toThrow(/outra conta/);
    });

    it('pedir, não repetir, desistir; a moderação vê na fila com o CPF atual e o novo', async () => {
        const novo = cpfValido();
        const p = await CpfCorrecaoService.pedir(vendedora.id, novo, '  digitei errado  ');
        expect(p).toMatchObject({ status: 'pendente', motivo: 'digitei errado' });
        expect(p.cpf_novo).toMatch(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/);
        await expect(CpfCorrecaoService.pedir(vendedora.id, cpfValido())).rejects.toThrow(/já tem um pedido/);
        const fila = await CpfCorrecaoService.listar();
        const linha = fila.find((f) => f.id === p.id)!;
        expect(linha.usuario.id).toBe(vendedora.id);
        expect(linha.cpf_atual).toBe(linha.cpf_anterior);
        expect((await CpfCorrecaoService.situacao(vendedora.id)).pendente?.id).toBe(p.id);
        await CpfCorrecaoService.cancelar(vendedora.id);
        expect((await CpfCorrecaoService.situacao(vendedora.id)).pendente).toBeNull();
        await expect(CpfCorrecaoService.cancelar(vendedora.id)).rejects.toMatchObject({ statusCode: 404 });
        expect(await cpfDe(vendedora.id)).not.toBe(novo); // desistir não troca nada
    });

    it('recusar exige motivo, não troca o CPF e avisa a pessoa', async () => {
        const antes = await cpfDe(vendedora.id);
        const p = await CpfCorrecaoService.pedir(vendedora.id, cpfValido());
        await expect(CpfCorrecaoService.recusar(p.id, moderadora.id, '  ')).rejects.toMatchObject({ statusCode: 400 });
        await CpfCorrecaoService.recusar(p.id, moderadora.id, 'O documento enviado mostra o CPF antigo');
        expect(await cpfDe(vendedora.id)).toBe(antes);
        const s = await CpfCorrecaoService.situacao(vendedora.id);
        expect(s.pendente).toBeNull();
        expect(s.ultima).toMatchObject({ status: 'recusada', motivo_recusa: 'O documento enviado mostra o CPF antigo' });
        await expect(CpfCorrecaoService.aprovar(p.id, moderadora.id)).rejects.toThrow(/já está recusada/);
        const aviso = await prisma.notificacao.findFirst({ where: { usuario_id: vendedora.id, tipo: 'cpf_correcao_recusada', ref_id: p.id } });
        expect(aviso?.corpo).toContain('O documento enviado mostra o CPF antigo');
    });

    it('aprovar troca o CPF, grava a troca no histórico fiscal e avisa a pessoa', async () => {
        const antes = (await cpfDe(vendedora.id))!;
        const novo = cpfValido();
        const p = await CpfCorrecaoService.pedir(vendedora.id, novo);
        await CpfCorrecaoService.aprovar(p.id, moderadora.id, '10.0.0.1');
        expect(await cpfDe(vendedora.id)).toBe(novo);
        const hist = await prisma.cadastroFiscalHistorico.findFirst({ where: { usuario_id: vendedora.id }, orderBy: { criado_em: 'desc' } });
        expect(hist?.snapshot).toMatchObject({ motivo: 'correcao_de_cpf', cpf: novo, cpf_anterior: antes, correcao_id: p.id });
        expect(hist?.alterado_por).toBe(moderadora.id);
        expect(await prisma.notificacao.count({ where: { usuario_id: vendedora.id, tipo: 'cpf_correcao_aprovada', ref_id: p.id } })).toBe(1);
        await expect(CpfCorrecaoService.aprovar(p.id, moderadora.id)).rejects.toMatchObject({ statusCode: 400 });
        const decididas = await CpfCorrecaoService.listar({ status: 'decididas' });
        expect(decididas.find((d) => d.id === p.id)).toMatchObject({ status: 'aprovada' });
    });

    it('se o CPF novo foi parar em outra conta enquanto esperava, aprovar recusa e nada muda', async () => {
        const antes = await cpfDe(vendedora.id);
        const novo = cpfValido();
        const p = await CpfCorrecaoService.pedir(vendedora.id, novo);
        await prisma.usuario.update({ where: { id: compradora.id }, data: { cpf: novo } });
        await expect(CpfCorrecaoService.aprovar(p.id, moderadora.id)).rejects.toThrow(/outra conta/);
        expect(await cpfDe(vendedora.id)).toBe(antes);
        expect((await CpfCorrecaoService.situacao(vendedora.id)).pendente?.id).toBe(p.id);
    });

    it('apagar a conta leva os pedidos de correção junto', async () => {
        expect(await prisma.usuarioCpfCorrecao.count({ where: { usuario_id: vendedora.id } })).toBeGreaterThan(0);
        await UserService.deleteUser(vendedora.id);
        expect(await prisma.usuarioCpfCorrecao.count({ where: { usuario_id: vendedora.id } })).toBe(0);
    });
});
