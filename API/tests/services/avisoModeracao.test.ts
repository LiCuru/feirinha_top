import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoWhatsappService } from '../../src/services/grupo/grupoWhatsappService';
import { GrupoVendedorAutorizacaoService } from '../../src/services/marketplace/grupoVendedorAutorizacaoService';
import { SementesAutorizacaoService } from '../../src/services/marketplace/sementesAutorizacaoService';
import { IdentidadeService } from '../../src/services/user/identidadeService';
import { DenunciaService } from '../../src/services/social/denunciaService';
import { destinosDe } from '../../src/services/marketplace/notificacaoService';
import { RealtimeBus } from '../../src/services/marketplace/realtimeBus';

/**
 * D143 (2026-12-15) — a moderação é avisada de tudo o que chega para
 * conferir: documento de identidade, pedido de venda do grupo, pedido de
 * sementes e denúncia. (O pedido de venda da PESSOA tem o aviso conferido em
 * vendedorAutorizacaoService.test.ts, junto dos pré-requisitos dele.)
 *
 * Cada aviso abre a aba da fila dele, na lente pessoal, e chega pelo canal
 * em tempo real: é ele que faz a tela da Moderação aberta se atualizar.
 */
const cpfValido = (): string => {
    const d = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
    const dv = (base: number[]) => { const r = (base.reduce((acc, n, i) => acc + n * (base.length + 1 - i), 0) * 10) % 11; return r === 10 ? 0 : r; };
    d.push(dv(d)); d.push(dv(d));
    return d.join('');
};
const novaImagem = async (userId: string) =>
    (await prisma.imagem.create({ data: { imagem_url: `documentos/${randomUUID()}.jpg`, uploaded_by: userId }, select: { id: true } })).id;
const avisos = (usuarioId: string, tipo: string) => prisma.notificacao.findMany({ where: { usuario_id: usuarioId, tipo }, orderBy: { created_at: 'asc' } });
async function destinoDe(aviso: { usuario_id: string; tipo: string; ref_tipo: string | null; ref_id: string | null; dados: unknown }) {
    const [d] = await destinosDe([{ usuario_id: aviso.usuario_id, tipo: aviso.tipo, ref_tipo: aviso.ref_tipo, ref_id: aviso.ref_id, dados: aviso.dados as any }]);
    return d;
}

describe('Aviso à moderação do que chega para conferir (D143)', () => {
    let moderadora: { id: string }; let pessoa: { id: string }; let outra: { id: string };
    let grupoId: string;
    const recebidos: string[] = [];
    let parar: () => void;

    beforeAll(async () => {
        moderadora = await createUserWithPassword({ email: `aviso-mod-${randomUUID()}@example.com`, senha: 'Senha123!' });
        pessoa = await createUserWithPassword({ email: `aviso-pessoa-${randomUUID()}@example.com`, senha: 'Senha123!', cpf: false });
        outra = await createUserWithPassword({ email: `aviso-outra-${randomUUID()}@example.com`, senha: 'Senha123!' });
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
        ]);
        await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: moderadora.id, funcionalidade_id: f!.id, acesso_id: a!.id, granted_by: moderadora.id } });
        await prisma.usuario.update({ where: { id: pessoa.id }, data: { cpf: cpfValido() } });
        grupoId = (await GrupoService.create(pessoa.id, { nome: 'Grupo do Aviso' })).id;
        await GrupoWhatsappService.add(pessoa.id, grupoId, '13999990000', true);
        // O que a tela da Moderação aberta receberia pelo canal em tempo real.
        parar = RealtimeBus.subscribe(moderadora.id, (p) => { recebidos.push((p.data as any)?.tipo); });
    });

    afterAll(async () => {
        parar();
        await prisma.denuncia.deleteMany({ where: { denunciante_id: outra.id } });
        await prisma.grupo.deleteMany({ where: { created_by: pessoa.id } });
        await prisma.imagem.deleteMany({ where: { uploaded_by: pessoa.id } });
        await prisma.usuario.deleteMany({ where: { id: { in: [moderadora.id, pessoa.id, outra.id] } } });
    });

    it('documento de identidade enviado: aviso com o nome de quem enviou, que abre a aba Identidades', async () => {
        await IdentidadeService.enviar(pessoa.id, await novaImagem(pessoa.id));
        const [aviso] = await avisos(moderadora.id, 'moderacao_identidade_enviada');
        expect(aviso.titulo).toBe('Documento de identidade para conferir');
        expect(aviso.corpo).toContain('Pessoa de Teste enviou o documento de identidade');
        // D160: o endereço leva o id do pedido, e a tela abre o cartão dele.
        expect((await destinoDe(aviso)).url).toBe(`/moderacao?aba=identidades&pedido=${aviso.ref_id}`);
        // Quem enviou não recebe aviso do próprio envio.
        expect(await avisos(pessoa.id, 'moderacao_identidade_enviada')).toHaveLength(0);
    });

    it('pedido de venda do grupo: aviso com o nome do grupo, aba Grupos, na lente PESSOAL de quem modera', async () => {
        const req = await GrupoVendedorAutorizacaoService.request(grupoId, pessoa.id);
        const [aviso] = await avisos(moderadora.id, 'moderacao_grupo_pedido');
        expect(aviso.corpo).toContain('O grupo Grupo do Aviso pediu para vender');
        expect(aviso.ref_id).toBe(req.id);
        const destino = await destinoDe(aviso);
        expect(destino.url).toBe(`/moderacao?aba=grupos&pedido=${req.id}`);
        // A referência é de um grupo, mas a Moderação não existe sob a lente dele.
        expect(destino.lente).toBe('eu');
        expect(destino.grupo).toBeNull();
    });

    it('pedido de sementes: aviso que abre a aba Autorizações', async () => {
        await SementesAutorizacaoService.request(pessoa.id, { categoria: 'outro', documentos: [{ imagem_id: await novaImagem(pessoa.id) }] } as any);
        const [aviso] = await avisos(moderadora.id, 'moderacao_sementes_pedido');
        expect((await destinoDe(aviso)).url).toBe('/moderacao?aba=autorizacoes');
    });

    it('denúncia de uma conta: aviso sem dizer quem denunciou, quem foi denunciado nem o motivo', async () => {
        await DenunciaService.file(outra.id, 'usuario', pessoa.id, { motivo: 'golpe', detalhe: 'não entregou o pedido' });
        const [aviso] = await avisos(moderadora.id, 'moderacao_denuncia_usuario');
        expect(aviso.corpo).toBe('Chegou uma denúncia de uma conta. Ela está na fila de Usuários.');
        expect(`${aviso.titulo} ${aviso.corpo}`).not.toMatch(/golpe|entregou|Pessoa de Teste/);
        expect((await destinoDe(aviso)).url).toBe('/moderacao?aba=usuarios');
    });

    it('cada aviso chegou pelo canal em tempo real, que é o que atualiza a tela da Moderação aberta', () => {
        expect(recebidos).toEqual(['moderacao_identidade_enviada', 'moderacao_grupo_pedido', 'moderacao_sementes_pedido', 'moderacao_denuncia_usuario']);
    });
});
