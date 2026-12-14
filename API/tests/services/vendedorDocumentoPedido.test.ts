import { describe, it, expect, beforeAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { VendedorAutorizacaoService } from '../../src/services/marketplace/vendedorAutorizacaoService';
import { destinosDe } from '../../src/services/marketplace/notificacaoService';

/**
 * D95 — faltou um documento na solicitação de vendedor:
 *  • a moderação pede (qual documento + mensagem) → `aguardando_documento`,
 *    a pessoa é avisada e o tier mostra o pedido;
 *  • a pessoa envia a foto → entra na solicitação com o nome do que foi
 *    pedido, a solicitação volta a `pendente` e a moderação é avisada;
 *  • só a dona responde;
 *  • a moderação ainda pode aprovar ou rejeitar durante a espera.
 */
async function makeUser(label: string, cpf: string | null = null) {
    const u = await prisma.usuario.create({ data: { email: `test-docped-${label}-${randomUUID()}@example.com`, email_validado: true, cpf } });
    await prisma.usuarioNome.create({ data: { usuario_id: u.id, nome: label } });
    return u.id;
}
async function novaImagem(userId: string) {
    return (await prisma.imagem.create({ data: { imagem_url: `https://cdn.example.com/${randomUUID()}.jpg`, uploaded_by: userId }, select: { id: true } })).id;
}
/** Solicitação pendente criada direto (os pré-requisitos do `request` têm suíte própria). */
async function novaSolicitacao(userId: string) {
    const s = await prisma.usuarioVendedorAutorizacao.create({ data: { usuario_id: userId }, select: { id: true } });
    await prisma.vendedorDocumentoImagem.create({ data: { autorizacao_id: s.id, imagem_id: await novaImagem(userId), descricao: 'rg.jpg' } });
    return s.id;
}
const avisos = (usuarioId: string, tipo: string) => prisma.notificacao.findMany({ where: { usuario_id: usuarioId, tipo }, orderBy: { created_at: 'asc' } });

describe('Vendedor — documento pedido pela moderação', () => {
    let moderadoraId: string; let donaId: string; let outraId: string; let solicitacaoId: string;

    beforeAll(async () => {
        [moderadoraId, donaId, outraId] = await Promise.all([makeUser('moderadora'), makeUser('dona'), makeUser('outra')]);
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
        ]);
        await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: moderadoraId, funcionalidade_id: f!.id, acesso_id: a!.id, granted_by: moderadoraId } });
        solicitacaoId = await novaSolicitacao(donaId);
    });

    it('pedir exige dizer qual documento e a mensagem', async () => {
        await expect(VendedorAutorizacaoService.pedirDocumento(solicitacaoId, moderadoraId, '  ', 'falta')).rejects.toThrow(/qual documento/);
        await expect(VendedorAutorizacaoService.pedirDocumento(solicitacaoId, moderadoraId, 'CPF', '')).rejects.toThrow(/mensagem/);
        await expect(VendedorAutorizacaoService.pedirDocumento(solicitacaoId, moderadoraId, 'x'.repeat(121), 'falta')).rejects.toThrow(/muito longo/);
    });

    it('pedido feito: a solicitação espera a pessoa, que é avisada e vê o pedido no "Quero vender"', async () => {
        const r = await VendedorAutorizacaoService.pedirDocumento(solicitacaoId, moderadoraId, 'Foto do CPF', 'O RG enviado não mostra o CPF. Mande uma foto do cartão do CPF.');
        expect(r).toMatchObject({ status: 'aguardando_documento', documento_pedido: 'Foto do CPF', documento_pedido_mensagem: 'O RG enviado não mostra o CPF. Mande uma foto do cartão do CPF.' });
        expect(r.historico.map((h: any) => h.acao)).toEqual(['documento_pedido']);

        const [aviso] = await avisos(donaId, 'vendedor_documento_pedido');
        expect(aviso.titulo).toBe('A moderação pediu um documento: Foto do CPF');
        expect(aviso.corpo).toContain('O RG enviado não mostra o CPF');
        const [destino] = await destinosDe([{ usuario_id: donaId, tipo: aviso.tipo, ref_tipo: aviso.ref_tipo, ref_id: aviso.ref_id, dados: aviso.dados }]);
        expect(destino).toMatchObject({ lente: 'eu', url: '/mercado?vender=1' });

        const tier = await VendedorAutorizacaoService.tierStatus(donaId);
        expect(tier.anunciar.solicitacao).toMatchObject({ id: solicitacaoId, status: 'aguardando_documento', documento_pedido: 'Foto do CPF' });
        expect(tier.anunciar.solicitacao!.documento_pedido_mensagem).toContain('cartão do CPF');
        expect(await VendedorAutorizacaoService.isApproved(donaId)).toBe(false);
        // Saiu da fila de pendentes da moderação.
        expect((await VendedorAutorizacaoService.list({ status: 'pendente', usuarioId: donaId }))).toHaveLength(0);
    });

    it('só a dona responde, e com imagem dela', async () => {
        await expect(VendedorAutorizacaoService.enviarDocumentoPedido(solicitacaoId, outraId, await novaImagem(outraId))).rejects.toThrow(/Solicitação/);
        await expect(VendedorAutorizacaoService.enviarDocumentoPedido(solicitacaoId, donaId, await novaImagem(outraId))).rejects.toThrow(/você mesmo enviou/);
        expect((await prisma.usuarioVendedorAutorizacao.findUnique({ where: { id: solicitacaoId } }))!.status).toBe('aguardando_documento');
    });

    it('pedir de novo enquanto espera troca o pedido; o anterior fica no histórico', async () => {
        const r = await VendedorAutorizacaoService.pedirDocumento(solicitacaoId, moderadoraId, 'CPF (frente)', 'Pode ser a CNH, desde que apareça o CPF.');
        expect(r).toMatchObject({ status: 'aguardando_documento', documento_pedido: 'CPF (frente)' });
        expect(r.historico.map((h: any) => h.acao)).toEqual(['documento_pedido', 'documento_pedido']);
    });

    it('a pessoa envia: o documento entra com o nome do que foi pedido, a solicitação volta para a fila e a moderação é avisada', async () => {
        const img = await novaImagem(donaId);
        const r = await VendedorAutorizacaoService.enviarDocumentoPedido(solicitacaoId, donaId, img);
        expect(r).toMatchObject({ status: 'pendente', documento_pedido: null, documento_pedido_mensagem: null });
        expect(r.documentos.map((d: any) => d.descricao)).toEqual(expect.arrayContaining(['rg.jpg', 'CPF (frente)']));
        expect(r.historico.map((h: any) => h.acao)).toEqual(['documento_pedido', 'documento_pedido', 'documento_enviado']);
        expect((await VendedorAutorizacaoService.list({ status: 'pendente', usuarioId: donaId }))).toHaveLength(1);

        const [aviso] = await avisos(moderadoraId, 'vendedor_documento_enviado');
        expect(aviso.corpo).toContain('dona enviou "CPF (frente)"');
        const [destino] = await destinosDe([{ usuario_id: moderadoraId, tipo: aviso.tipo, ref_tipo: aviso.ref_tipo, ref_id: aviso.ref_id, dados: aviso.dados }]);
        expect(destino.url).toBe('/moderacao?aba=vendedores');

        // Não dá para enviar de novo: ninguém está esperando documento.
        await expect(VendedorAutorizacaoService.enviarDocumentoPedido(solicitacaoId, donaId, await novaImagem(donaId))).rejects.toThrow(/não está esperando documento/);
        expect((await prisma.vendedorDocumentoImagem.count({ where: { autorizacao_id: solicitacaoId } }))).toBe(2);
    });

    it('durante a espera a moderação ainda decide: aprovar dispensa o documento, rejeitar encerra', async () => {
        await VendedorAutorizacaoService.pedirDocumento(solicitacaoId, moderadoraId, 'Comprovante de endereço', 'Só para conferir a cidade.');
        await prisma.vendedorContato.create({ data: { usuario_id: donaId, tipo: 'conversa', feito_em: new Date('2026-12-01T00:00:00.000Z'), registrado_por: moderadoraId } }); // D132: sem conversa registrada não aprova
        const aprovada = await VendedorAutorizacaoService.approve(solicitacaoId, moderadoraId);
        expect(aprovada).toMatchObject({ status: 'aprovada', documento_pedido: null });
        expect(await VendedorAutorizacaoService.isApproved(donaId)).toBe(true);
        // Já decidida: não se pede mais documento.
        await expect(VendedorAutorizacaoService.pedirDocumento(solicitacaoId, moderadoraId, 'CPF', 'de novo')).rejects.toThrow(/já está aprovada/);

        const s2 = await novaSolicitacao(outraId);
        await VendedorAutorizacaoService.pedirDocumento(s2, moderadoraId, 'RG', 'Foto ilegível.');
        const rejeitada = await VendedorAutorizacaoService.reject(s2, moderadoraId, 'Não respondeu ao pedido.');
        expect(rejeitada).toMatchObject({ status: 'rejeitada', documento_pedido: null, rejection_reason: 'Não respondeu ao pedido.' });
    });
});
