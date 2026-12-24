import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { MelhorEnvioService } from '../../src/services/marketplace/melhorEnvioService';

import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { GrupoRepasseService } from '../../src/services/marketplace/grupoRepasseService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';

process.env.IDENTIDADE_EXIGIR = 'false';

/**
 * Reembolso da postagem nos Correios numa venda de GRUPO (2026-10-12):
 *  • a baixa da postagem pergunta quem pagou no balcão — 'membro' (do bolso)
 *    ou 'grupo' (caixa do grupo); sem resposta a baixa é recusada; venda
 *    pessoal não pergunta;
 *  • 'membro' vira pendência em Repasses do grupo (papel 'entrega', tipo
 *    'postagem', valor = frete_custo_real, favorecido = quem deu a baixa);
 *    'grupo' não gera nada;
 *  • pagar() aceita a postagem do bolso e recusa a paga pelo grupo.
 * As compras são fabricadas direto no banco (conferidas, pagas), como nas
 * suítes vizinhas — o checkout completo tem suítes próprias.
 */
const EMAIL = (l: string) => `test-rpost-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

async function makeUser(label: string, nome: string, pix: string | null = null) {
    const u = await prisma.usuario.create({ data: { email: EMAIL(label), email_validado: true, pix_key: pix } });
    await prisma.usuarioNome.create({ data: { usuario_id: u.id, nome } });
    return u.id;
}

describe('Reembolso da postagem nos Correios (venda de grupo)', () => {
    let gestoraId: string; let pedroId: string; let grupoId: string;
    let anuncio: any; let tipoId: string;
    const compras: string[] = [];

    /** Compra do grupo paga e CONFERIDA, método correios, com o recibo anexado. */
    async function compraConferida(opts: { grupo: boolean } = { grupo: true }) {
        const antes = new Date(Date.now() - 2 * 24 * 3600 * 1000);
        const recibo = await prisma.imagem.create({ data: { imagem_url: 'data:image/png;base64,iVBORw0KGgo=', mime_type: 'image/png', uploaded_by: gestoraId }, select: { id: true } });
        const c = await prisma.compra.create({
            data: {
                usuario_comprador_id: pedroId, grupo_vendedor_id: opts.grupo ? grupoId : null, usuario_vendedor_id: gestoraId,
                status: 'conferido', total_amount: 30, paid_at: antes, timestamp: antes,
                frete_metodo: 'correios', frete_valor: 25, frete_comprovante_imagem_id: recibo.id, frete_comprovante_em: antes,
                // 2026-12-20: sem etiqueta do Melhor Envio não há despacho.
                frete_me_ordem_id: randomUUID(),
            },
            select: { id: true },
        });
        await prisma.pagamentoPix.create({
            data: { compra_id: c.id, pix_amount: 30, pix_status: 'paid', paid_at: antes, split_mode: 'manual',
                splits: { grupo_commission_pct: 0, subtotal_produtos: 5, produtor: { id: gestoraId, pix_key: 'maria@pix', amount: 5 }, produtores: [{ id: gestoraId, pessoa_id: null, pix_key: 'maria@pix', subtotal: 5, amount: 5 }], grupo: opts.grupo ? { id: grupoId, pix_key: 'grupo@pix', amount: 0 } : null } },
        });
        await prisma.compraProduto.create({
            data: { compra_id: c.id, post_id: anuncio.id, produto_unidade_tipo_id: tipoId, quantidade: 1, preco_unitario_snapshot: 5, quantidade_por_unidade_snapshot: 1, titulo_snapshot: 'Mel' },
        });
        for (const [de, para, acao] of [['pending', 'pago', 'pagar'], ['pago', 'separado', 'separar'], ['separado', 'conferido', 'conferir']] as const) {
            await prisma.compraStatusEvento.create({ data: { compra_id: c.id, de_status: de, para_status: para, acao, ator_id: gestoraId, criado_em: antes } });
        }
        compras.push(c.id);
        return c.id;
    }

    /** Postagem liberada agora: o relógio do CDC já venceu (teste não espera 7 dias). */
    async function liberarJa(compraId: string) {
        await prisma.compra.update({ where: { id: compraId }, data: { liberacao_prevista: new Date(Date.now() - 1000) } });
    }

    beforeAll(async () => {
        jest.spyOn(MelhorEnvioService, 'rastrear').mockResolvedValue({ status: 'posted', rastreio: 'ME26ABC12DE' });
        gestoraId = await makeUser('gestora', 'Maria Gestora', 'maria@pix');
        pedroId = await makeUser('pedro', 'Pedro Comprador');
        grupoId = (await GrupoService.create(gestoraId, { nome: 'Associação Postagem', repasse_ciclo: 'semanal', repasse_dia: 5 })).id;
        await prisma.grupo.update({ where: { id: grupoId }, data: { pix_key: 'grupo@pix', pix_key_type: 'email', envio_correios: true } });
        const end = await prisma.endereco.create({ data: { cep: '01310-100', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: gestoraId }, select: { id: true } });
        await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: end.id, principal: true, created_by: gestoraId } });
        anuncio = await ProdutoVendaService.create(gestoraId, {
            titulo: 'Mel do grupo', unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 9 }],
            enviavel_correios: true, perecivel: false, peso_gramas: 500,
        } as any, grupoId);
        tipoId = (await prisma.produtoUnidadeTipo.findFirst({ where: { produto_id: anuncio.id }, select: { id: true } }))!.id;
    });

    afterAll(async () => {
        const ids = [gestoraId, pedroId];
        await prisma.repasse.deleteMany({ where: { compra_id: { in: compras } } }).catch(() => {});
        await prisma.grupoRepasseLote.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.compraStatusEvento.deleteMany({ where: { compra_id: { in: compras } } }).catch(() => {});
        await prisma.compraProduto.deleteMany({ where: { compra_id: { in: compras } } }).catch(() => {});
        await prisma.pagamentoPix.deleteMany({ where: { compra_id: { in: compras } } }).catch(() => {});
        await prisma.compra.deleteMany({ where: { id: { in: compras } } }).catch(() => {});
        await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } }).catch(() => {});
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.produtoVenda.deleteMany({ where: { grupo_vendedor_id: grupoId } }).catch(() => {});
        await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.grupoPessoa.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoEndereco.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoNome.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
        await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
    });

    // A08-1 (revisão de 2026-12-21): com etiqueta do Melhor Envio — hoje todo
    // despacho tem — o custo e quem pagou vêm da COMPRA da etiqueta. O que a
    // pessoa manda na baixa é ignorado: antes ela escrevia "R$ 4.800, do meu
    // bolso" e isso virava dívida do grupo com ela.
    it('a baixa de um pedido com etiqueta ignora valor e "quem pagou" vindos do pedido; valor fora de grupo/membro ainda é recusado', async () => {
        const id = await compraConferida();
        await prisma.compra.update({ where: { id }, data: { frete_custo_real: 18.5, frete_custo_pago_por: 'grupo' } }); // como a compra da etiqueta grava
        await expect(CompraService.marcarEntregue(id, gestoraId, 'AA123456789BR', 18.5, 'outro')).rejects.toThrow(/grupo.*membro/i);
        const r: any = await CompraService.marcarEntregue(id, gestoraId, 'AA123456789BR', 4800, 'membro');
        expect(r.status).toBe('entregue');
        expect(r.frete.custo_real).toBe(18.5);
        expect(r.frete.custo_pago_por).toBe('grupo');
        await liberarJa(id);
        const pend = await GrupoRepasseService.pendencias(grupoId, gestoraId);
        expect(pend.some((p) => p.papel === 'entrega' && p.compras.some((c) => c.compra_id === id))).toBe(false);
    });

    it('linha adulterada (com etiqueta, "do bolso") não vira pendência nem é paga', async () => {
        const id = await compraConferida();
        await CompraService.marcarEntregue(id, gestoraId, 'DD123456789BR');
        await prisma.compra.update({ where: { id }, data: { frete_custo_real: 4800, frete_custo_pago_por: 'membro' } });
        await liberarJa(id);
        const pend = await GrupoRepasseService.pendencias(grupoId, gestoraId);
        expect(pend.some((p) => p.papel === 'entrega' && p.compras.some((c) => c.compra_id === id))).toBe(false);
        await expect(GrupoRepasseService.pagar(grupoId, gestoraId, { produtor_id: gestoraId, compra_ids: [id], papel: 'entrega' })).rejects.toThrow();
    });

    it('venda pessoal não pergunta e ignora a resposta', async () => {
        const id = await compraConferida({ grupo: false });
        const r: any = await CompraService.marcarEntregue(id, gestoraId, 'AA123456789BR', 12, 'membro');
        expect(r.status).toBe('entregue');
        expect(r.frete.custo_pago_por).toBeNull();
    });

    it('postagem do bolso vira pendência de reembolso (papel entrega, valor pago no balcão); com dinheiro do grupo não', async () => {
        // Postagem de balcão é coisa de pedido ANTIGO (sem etiqueta): as duas
        // linhas ficam como aqueles pedidos ficaram no banco.
        const bolso = await compraConferida();
        await CompraService.marcarEntregue(bolso, gestoraId, 'BB123456789BR');
        await prisma.compra.update({ where: { id: bolso }, data: { frete_me_ordem_id: null, frete_custo_real: 20, frete_custo_pago_por: 'membro' } });
        const caixa = await compraConferida();
        await CompraService.marcarEntregue(caixa, gestoraId, 'CC123456789BR');
        await prisma.compra.update({ where: { id: caixa }, data: { frete_me_ordem_id: null, frete_custo_real: 20, frete_custo_pago_por: 'grupo' } });
        await liberarJa(bolso); await liberarJa(caixa);

        const pend = await GrupoRepasseService.pendencias(grupoId, gestoraId);
        const entrega = pend.find((p) => p.papel === 'entrega' && p.produtor_id === gestoraId);
        expect(entrega).toBeDefined();
        const linhaBolso = entrega!.compras.find((c) => c.compra_id === bolso);
        expect(linhaBolso).toMatchObject({ valor: 20, tipo: 'postagem' });
        expect(entrega!.compras.some((c) => c.compra_id === caixa)).toBe(false);

        // Pagar o reembolso: entra no ledger como repasse de entrega; o
        // mesmo pedido não paga duas vezes; a postagem do grupo é recusada.
        const lote = await GrupoRepasseService.pagar(grupoId, gestoraId, { produtor_id: gestoraId, compra_ids: [bolso], papel: 'entrega' });
        expect(Number(lote.valor)).toBe(20);
        const linha = await prisma.repasse.findFirst({ where: { compra_id: bolso, papel: 'entrega' }, select: { valor: true, usuario_id: true } });
        expect(Number(linha?.valor)).toBe(20);
        expect(linha?.usuario_id).toBe(gestoraId);
        await expect(GrupoRepasseService.pagar(grupoId, gestoraId, { produtor_id: gestoraId, compra_ids: [bolso], papel: 'entrega' })).rejects.toThrow(/já tem repasse de entrega/);
        await expect(GrupoRepasseService.pagar(grupoId, gestoraId, { produtor_id: gestoraId, compra_ids: [caixa], papel: 'entrega' })).rejects.toThrow(/dinheiro do grupo/);

        const depois = await GrupoRepasseService.pendencias(grupoId, gestoraId);
        expect(depois.find((p) => p.papel === 'entrega')?.compras.some((c) => c.compra_id === bolso) ?? false).toBe(false);
    });
});
