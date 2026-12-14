import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { VendedorContatoService } from '../../src/services/marketplace/vendedorContatoService';
import { VendedorAutorizacaoService } from '../../src/services/marketplace/vendedorAutorizacaoService';
import { UserService } from '../../src/services/user/userService';

// D102 (2026-11-25) — conhecer quem vende antes de aprovar: a moderação
// registra a conversa, a chamada de vídeo ou a visita. É registro, não portão:
// não trava a aprovação, e só a moderação lê.

let pessoa: { id: string };
let moderadora: { id: string };
let grupoId: string;

const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

beforeAll(async () => {
    pessoa = await createUserWithPassword({ email: `vc-pessoa-${randomUUID()}@example.com`, senha: 'Senha123!' });
    moderadora = await createUserWithPassword({ email: `vc-mod-${randomUUID()}@example.com`, senha: 'Senha123!' });
    grupoId = (await GrupoService.create(pessoa.id, { nome: 'Grupo Contato' })).id;
});

afterAll(async () => {
    await prisma.vendedorContato.deleteMany({ where: { OR: [{ usuario_id: pessoa.id }, { grupo_id: grupoId }] } });
    await prisma.usuarioVendedorAutorizacao.deleteMany({ where: { usuario_id: pessoa.id } });
    await prisma.grupo.deleteMany({ where: { created_by: pessoa.id } });
    await prisma.usuario.deleteMany({ where: { id: { in: [pessoa.id, moderadora.id] } } });
});

describe('D102 — registro de conversa e visita com quem vende', () => {
    it('registra conversa e visita de uma pessoa e devolve do mais recente para o mais antigo', async () => {
        await VendedorContatoService.registrar({ usuario_id: pessoa.id }, { tipo: 'conversa', feito_em: '2026-11-20', nota: '  Falamos por áudio.  ' }, moderadora.id);
        await VendedorContatoService.registrar({ usuario_id: pessoa.id }, { tipo: 'visita', feito_em: hoje(), nota: 'Visita na banca.' }, moderadora.id);
        const lista = await VendedorContatoService.doAlvo({ usuario_id: pessoa.id });
        expect(lista.map((c) => c.tipo)).toEqual(['visita', 'conversa']);
        expect(lista[1]).toMatchObject({ feito_em: '2026-11-20', nota: 'Falamos por áudio.' });
        expect(lista[0]!.nota).toBe('Visita na banca.');
        // Quem registrou aparece pelo nome — nunca pelo e-mail.
        expect(JSON.stringify(lista)).not.toContain('@example.com');
    });

    it('grupo tem o seu próprio registro, separado do da pessoa', async () => {
        await VendedorContatoService.registrar({ grupo_id: grupoId }, { tipo: 'video', feito_em: '2026-11-21', nota: 'Vídeo com a coordenadora.' }, moderadora.id);
        expect((await VendedorContatoService.doAlvo({ grupo_id: grupoId })).map((c) => c.tipo)).toEqual(['video']);
        expect(await VendedorContatoService.doAlvo({ usuario_id: pessoa.id })).toHaveLength(2);
    });

    it('recusa data no futuro, data torta, tipo desconhecido, alvo duplo ou ausente e alvo que não existe', async () => {
        const ok = { tipo: 'conversa', feito_em: '2026-11-20', nota: 'Conversa.' };
        await expect(VendedorContatoService.registrar({ usuario_id: pessoa.id }, { tipo: 'conversa', feito_em: '2999-01-01' }, moderadora.id)).rejects.toThrow(/futuro/);
        await expect(VendedorContatoService.registrar({ usuario_id: pessoa.id }, { tipo: 'conversa', feito_em: '2026-02-30' }, moderadora.id)).rejects.toThrow(/data/);
        await expect(VendedorContatoService.registrar({ usuario_id: pessoa.id }, { tipo: 'conversa', feito_em: '20/11/2026' }, moderadora.id)).rejects.toThrow(/data/);
        await expect(VendedorContatoService.registrar({ usuario_id: pessoa.id }, { tipo: 'telefonema', feito_em: '2026-11-20' }, moderadora.id)).rejects.toThrow(/Tipo inválido/);
        // 2026-12-13: sem anotação (ausente, vazia ou só espaços) não registra.
        for (const nota of [undefined, null, '', '   \n ']) {
            await expect(VendedorContatoService.registrar({ usuario_id: pessoa.id }, { tipo: 'conversa', feito_em: '2026-11-20', nota }, moderadora.id)).rejects.toThrow(/Escreva na anotação/);
        }
        await expect(VendedorContatoService.registrar({ usuario_id: pessoa.id, grupo_id: grupoId }, ok, moderadora.id)).rejects.toThrow(/um dos dois/);
        await expect(VendedorContatoService.registrar({}, ok, moderadora.id)).rejects.toThrow(/um dos dois/);
        await expect(VendedorContatoService.registrar({ usuario_id: randomUUID() }, ok, moderadora.id)).rejects.toThrow();
        await expect(VendedorContatoService.registrar({ grupo_id: randomUUID() }, ok, moderadora.id)).rejects.toThrow();
        await expect(VendedorContatoService.registrar({ usuario_id: pessoa.id }, { ...ok, nota: 'x'.repeat(1001) }, moderadora.id)).rejects.toThrow(/muito longa/);
    });

    it('tirar um registro o esconde, mas a linha fica com quem tirou; tirar de novo dá não encontrado', async () => {
        const { id } = await VendedorContatoService.registrar({ usuario_id: pessoa.id }, { tipo: 'conversa', feito_em: '2026-11-22', nota: 'engano' }, moderadora.id);
        expect(await VendedorContatoService.doAlvo({ usuario_id: pessoa.id })).toHaveLength(3);
        await VendedorContatoService.remover(id, moderadora.id);
        expect(await VendedorContatoService.doAlvo({ usuario_id: pessoa.id })).toHaveLength(2);
        const linha = await prisma.vendedorContato.findUnique({ where: { id }, select: { removido_em: true, removido_por: true } });
        expect(linha?.removido_em).not.toBeNull();
        expect(linha?.removido_por).toBe(moderadora.id);
        await expect(VendedorContatoService.remover(id, moderadora.id)).rejects.toThrow();
    });

    it('a fila da moderação recebe os contatos; a lista da própria pessoa, não', async () => {
        // Linha direta: o pedido de verdade exige documento, que não é o assunto aqui.
        await prisma.usuarioVendedorAutorizacao.create({ data: { usuario_id: pessoa.id, status: 'pendente' } });
        const fila = await VendedorContatoService.anexarAFila(await VendedorAutorizacaoService.list({ usuarioId: pessoa.id }), 'usuario_id', (a: any) => a.usuario?.id);
        expect(fila).toHaveLength(1);
        expect(fila[0]!.contatos.map((c) => c.tipo)).toEqual(['visita', 'conversa']);
        // O que a dona do pedido recebe (list sem anexar) não tem o campo.
        const minha = await VendedorAutorizacaoService.list({ usuarioId: pessoa.id });
        expect(minha[0]).not.toHaveProperty('contatos');
        // Sem registro nenhum, a fila traz lista vazia (não undefined).
        const semNada = await VendedorContatoService.anexarAFila([{ grupo: { id: randomUUID() } }], 'grupo_id', (a: any) => a.grupo?.id);
        expect(semNada[0]!.contatos).toEqual([]);
    });

    it('apagar a conta apaga a anotação e mantém o tipo e o dia (Política 5.7 c)', async () => {
        const outra = await createUserWithPassword({ email: `vc-apaga-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await VendedorContatoService.registrar({ usuario_id: outra.id }, { tipo: 'visita', feito_em: '2026-11-20', nota: 'Vi a horta nos fundos da casa.' }, moderadora.id);
            await UserService.deleteUser(outra.id);
            const depois = await VendedorContatoService.doAlvo({ usuario_id: outra.id });
            expect(depois).toHaveLength(1);
            expect(depois[0]).toMatchObject({ tipo: 'visita', feito_em: '2026-11-20', nota: null });
        } finally {
            await prisma.vendedorContato.deleteMany({ where: { usuario_id: outra.id } });
            await prisma.contaExclusaoHistorico.deleteMany({ where: { usuario_id: outra.id } }).catch(() => undefined);
            await prisma.usuario.deleteMany({ where: { id: outra.id } }).catch(() => undefined);
        }
    });
});
