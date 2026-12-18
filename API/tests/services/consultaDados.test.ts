import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ConsultaDadosService } from '../../src/services/security/consultaDadosService';
import { ModeracaoEventoService } from '../../src/services/security/moderacaoEventoService';

// D139/D140 (2026-12-14): registro das consultas a dados pessoais pela
// moderação, POR PESSOA: a fila só leva nome e @, e a rota de detalhe grava
// de quem foram os dados vistos. A mesma consulta conta uma vez a cada 5
// minutos; documento aberto conta sempre (D138, em identidadeService.test.ts).

let mod: any; let outra: any; let cliente: any;

beforeAll(async () => {
    const mk = (tag: string) => createUserWithPassword({ email: `consulta-${tag}-${randomUUID()}@example.com`, senha: 'Senha123!' });
    [mod, outra, cliente] = await Promise.all([mk('mod'), mk('outra'), mk('cliente')]);
});

afterAll(async () => {
    const ids = [mod.id, outra.id, cliente.id];
    await prisma.moderacaoEvento.deleteMany({ where: { registrado_por: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

describe('ConsultaDadosService', () => {
    it('por pessoa: registra de quem foram os dados, não repete dentro da janela, conta de novo para outra pessoa ou outro moderador', async () => {
        const conta = (por: string) => prisma.moderacaoEvento.count({ where: { acao: 'dados_consultados', registrado_por: por } });
        await ConsultaDadosService.registrarPessoa(mod.id, cliente.id, 'Pedido de venda');
        await ConsultaDadosService.registrarPessoa(mod.id, cliente.id, 'Pedido de venda');
        expect(await conta(mod.id)).toBe(1);
        await ConsultaDadosService.registrarPessoa(mod.id, cliente.id, 'Identidade');
        await ConsultaDadosService.registrarPessoa(mod.id, outra.id, 'Pedido de venda');
        expect(await conta(mod.id)).toBe(3);
        await ConsultaDadosService.registrarPessoa(outra.id, cliente.id, 'Pedido de venda');
        expect(await conta(outra.id)).toBe(1);

        const linha = await prisma.moderacaoEvento.findFirstOrThrow({ where: { acao: 'dados_consultados', registrado_por: outra.id } });
        expect(linha.usuario_id).toBe(cliente.id);

        // passada a janela, conta de novo
        await prisma.moderacaoEvento.updateMany({ where: { registrado_por: mod.id }, data: { registrado_em: new Date(Date.now() - 6 * 60 * 1000) } });
        await ConsultaDadosService.registrarPessoa(mod.id, cliente.id, 'Pedido de venda');
        expect(await conta(mod.id)).toBe(4);
    });

    it('a consulta aparece na linha do tempo da conta consultada, e não na de quem consultou', async () => {
        const doCliente = await ModeracaoEventoService.linhaDoTempo('usuario', cliente.id);
        expect(doCliente.some((l) => l.acao === 'dados_consultados' && l.rotulo === 'Dados pessoais consultados pela moderação')).toBe(true);
        // `outra` teve os dados vistos por `mod`, mas as consultas que ELA fez não entram na linha dela
        const daOutra = await ModeracaoEventoService.linhaDoTempo('usuario', outra.id);
        expect(daOutra.filter((l) => l.acao === 'dados_consultados')).toHaveLength(1);
    });

    it('D141: os dados de uma conta do registro saem com e-mail, CPF e acessos, e a leitura fica registrada', async () => {
        await prisma.usuario.update({ where: { id: cliente.id }, data: { cpf: '52998224725' } });
        const antes = await prisma.moderacaoEvento.count({ where: { acao: 'dados_consultados', registrado_por: outra.id, usuario_id: cliente.id } });
        const d = await ConsultaDadosService.pessoa(outra.id, cliente.id);
        expect(d.usuario.id).toBe(cliente.id);
        expect(d.email).toContain('consulta-cliente-');
        expect(d.cpf).toBe('52998224725');
        expect(d.identidade).toBe('nenhum');
        expect(Array.isArray(d.acessos)).toBe(true);
        expect(await prisma.moderacaoEvento.count({ where: { acao: 'dados_consultados', registrado_por: outra.id, usuario_id: cliente.id } })).toBe(antes + 1);
        await expect(ConsultaDadosService.pessoa(outra.id, randomUUID())).rejects.toThrow();
    });

    it('lista: junta documento aberto e fila, filtra por quem consultou e diz de quem era', async () => {
        await ModeracaoEventoService.registrar({ alvoTipo: 'identidade', alvoId: randomUUID(), acao: 'documento_consultado', usuarioId: cliente.id, por: outra.id, motivo: 'Documento de identidade' });
        // decisão comum da moderação não é consulta e fica de fora
        await ModeracaoEventoService.registrar({ alvoTipo: 'usuario', alvoId: cliente.id, acao: 'usuario_avisado', usuarioId: cliente.id, por: outra.id });

        const daOutra = await ConsultaDadosService.listar({ por: outra.id });
        expect([...new Set(daOutra.consultas.map((c) => c.tipo))].sort()).toEqual(['dados', 'documento']);
        expect(daOutra.consultas.filter((c) => c.tipo === 'documento')).toHaveLength(1);
        const doc = daOutra.consultas.find((c) => c.tipo === 'documento')!;
        expect(doc.de_quem?.id).toBe(cliente.id);
        expect(doc.por?.id).toBe(outra.id);
        expect(doc.o_que).toBe('Documento de identidade');
        expect(daOutra.consultas.every((c) => c.por?.id === outra.id)).toBe(true);

        const todas = await ConsultaDadosService.listar({});
        const quem = todas.quem_consultou.map((p: any) => p.id);
        expect(quem).toEqual(expect.arrayContaining([mod.id, outra.id]));
        expect(todas.consultas[0].em.getTime()).toBeGreaterThanOrEqual(todas.consultas[todas.consultas.length - 1].em.getTime());
    });
});
