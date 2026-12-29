// Devolução e reembolso: o pedido de devolução (arrependimento), o reembolso
// total ou parcial, o comprovante dele e a confirmação de quem comprou.
//
// Parte do serviço de pedidos. O resto do sistema chama tudo por `CompraService`
// (compraService.ts), que é a porta de entrada; não importe este arquivo direto.

import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { randomUUID } from 'crypto';
import { decToNum } from './marketplaceUtils';
import { ImageService } from '../content/imageService';
import { toCompra } from './compraSerializacao';
import { transitionCompraProdutoUnits, devolverUnidades } from './compraEstoque';
import { ajustarSplitsPorDevolucao, devolucaoCompletaOPedido, restanteDevolvivel } from './compraDevolucao';
import type { ItemEscolhido, LinhaDevolucao } from './compraDevolucao';
import { CompraBase } from './compraBase';
import { CompraConsulta } from './compraConsulta';
import { BLOQUEIO_PERMANENTE } from '../auth/bloqueioPermanente';
import { avisarModeracao } from '../security/avisoModeracaoService';
import { reais } from '../../utils/dinheiro';

export class CompraReembolso {

    /** Há reembolso neste pedido? O pedido inteiro ('reembolsado', ou
     *  'cancelado' depois de pago) ou uma devolução PARCIAL já aceita (o
     *  pedido segue 'entregue' e `devolvido_valor` guarda quanto voltou). */
    private static temReembolso(c: { status: string; devolvido_valor?: Prisma.Decimal | number | null }): boolean {
        return ['reembolsado', 'cancelado'].includes(c.status) || (decToNum(c.devolvido_valor as any) ?? 0) > 0;
    }

    /**
     * Comprovante do REEMBOLSO (transferência feita por fora, modo manual):
     * anexado por quem vende, num pedido já 'reembolsado'. Reenviar substitui
     * e zera a confirmação do comprador. Avisa o comprador (sino + push) para
     * ele conferir e confirmar.
     */
    static async anexarComprovanteReembolso(compraId: string, userId: string, imagemId: string, e2eId: string | null = null) {
        await CompraBase.validarImagemComprovante(imagemId, userId);
        const e2e = await CompraBase.normalizarE2eReembolso(e2eId, compraId);
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, usuario_comprador_id: true, grupo_vendedor_id: true, status: true, devolvido_valor: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await CompraBase.isSellerParty(c, userId))) {
            throw new ForbiddenError('Apenas o vendedor pode anexar o comprovante do reembolso');
        }
        // Cancelado entra: no Pix manual o comprador pode ter pago antes do
        // cancelamento, e a devolução precisa de prova do mesmo jeito.
        if (!CompraReembolso.temReembolso(c)) {
            throw new ValidationError('O comprovante do reembolso só se aplica a pedidos reembolsados ou cancelados');
        }
        const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { mime_type: true } });
        const agora = new Date();
        let linhaId = '';
        await prisma.$transaction(async (tx) => {
            await CompraBase.reservarE2e(tx, e2e, compraId, 'reembolso');
            // Histórico append-only: o anterior fica (errou o arquivo? o certo
            // entra ao lado, e os dois lados veem a história inteira).
            const linha = await tx.compraReembolsoComprovante.create({
                data: { compra_id: compraId, imagem_id: imagemId, enviado_em: agora, enviado_por: userId, e2e_id: e2e },
                select: { id: true },
            });
            linhaId = linha.id;
            await tx.compra.update({
                where: { id: compraId },
                // Ponteiro para o mais recente. Novo comprovante = nova rodada:
                // zera confirmação E contestação (a contestação anterior fica
                // no histórico de eventos).
                data: {
                    reembolso_comprovante_imagem_id: imagemId, reembolso_comprovante_em: agora, reembolso_e2e_id: e2e,
                    reembolso_confirmado_em: null, reembolso_contestado_em: null, reembolso_contestado_nota: null, reembolso_encerrado_auto: false,
                },
            });
        });
        console.log(`[CompraService] Comprovante de reembolso anexado: compra=${compraId} imagem=${imagemId} por=${userId}`);
        await CompraBase.notifyBuyers(
            compraId, userId, 'reembolso_comprovante', 'Comprovante do reembolso',
            'O vendedor anexou o comprovante do seu reembolso. Confira no pedido e confirme quando o dinheiro cair na sua conta.',
        );
        return {
            id: linhaId,
            imagem_url: `/auth/compras/${compraId}/reembolso-comprovantes/${imagemId}/arquivo`,
            enviado_em: agora,
            is_pdf: (img?.mime_type ?? '').toLowerCase() === 'application/pdf',
            e2e_id: e2e,
        };
    }

    /** Serve UM comprovante do histórico do reembolso — comprador ou parte
     *  vendedora. O imagemId tem que pertencer ao histórico DESTA compra. */
    static async getComprovanteReembolsoArquivoPorImagem(compraId: string, imagemId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, usuario_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true, grupo_vendedor_id: true,
                reembolso_comprovante_imagem_id: true,
                reembolso_comprovantes: { select: { imagem_id: true } },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await CompraBase.podeAtuarComoComprador(c, userId, 'visualizar')) && !(await CompraBase.isSellerParty(c, userId))) {
            throw new ForbiddenError('Você não tem acesso a este comprovante');
        }
        const ids = new Set(c.reembolso_comprovantes.map((r) => r.imagem_id));
        if (c.reembolso_comprovante_imagem_id) ids.add(c.reembolso_comprovante_imagem_id);
        if (!ids.has(imagemId)) throw new NotFoundError('Comprovante');
        console.log(`[CompraService] Comprovante de reembolso servido: compra=${compraId} imagem=${imagemId} leitor=${userId}`);
        return ImageService.resolveArquivoPrivado(imagemId);
    }

    /** Serve o comprovante do reembolso — comprador ou parte vendedora. */
    static async getComprovanteReembolsoArquivo(compraId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true, grupo_vendedor_id: true, reembolso_comprovante_imagem_id: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await CompraBase.podeAtuarComoComprador(c, userId, 'visualizar')) && !(await CompraBase.isSellerParty(c, userId))) {
            throw new ForbiddenError('Você não tem acesso a este comprovante');
        }
        if (!c.reembolso_comprovante_imagem_id) throw new NotFoundError('Comprovante');
        console.log(`[CompraService] Comprovante de reembolso servido: compra=${compraId} imagem=${c.reembolso_comprovante_imagem_id} leitor=${userId}`);
        return ImageService.resolveArquivoPrivado(c.reembolso_comprovante_imagem_id);
    }

    /** Comprador confirma que o reembolso caiu na conta. Avisa o vendedor. */
    static async confirmarReembolsoRecebido(compraId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true, grupo_vendedor_id: true, status: true, devolvido_valor: true, reembolso_comprovante_imagem_id: true, reembolso_confirmado_em: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        await CompraBase.assertPodeAtuarComoComprador(c, userId, 'gerenciar');
        if (!CompraReembolso.temReembolso(c)) throw new ValidationError('Este pedido não foi reembolsado');
        if (!c.reembolso_comprovante_imagem_id) throw new ValidationError('Aguarde o vendedor anexar o comprovante do reembolso');
        if (c.reembolso_confirmado_em) throw new ValidationError('Reembolso já confirmado');
        // Confirmar depois de contestar é permitido e encerra a disputa — a
        // contestação fica só no histórico de eventos.
        // Condição no UPDATE: dois toques juntos em "recebi" passavam os dois
        // pela checagem acima e o vendedor recebia o aviso em dobro.
        const { count } = await prisma.compra.updateMany({
            where: { id: compraId, reembolso_confirmado_em: null },
            data: { reembolso_confirmado_em: new Date(), reembolso_contestado_em: null, reembolso_contestado_nota: null },
        });
        if (count === 0) throw new ValidationError('Reembolso já confirmado');
        await CompraBase.notifySellers(
            compraId, c.usuario_vendedor_id, userId,
            'reembolso_confirmado', 'Reembolso confirmado', 'O comprador confirmou que recebeu o reembolso.',
        );
        return CompraConsulta.getById(compraId, userId);
    }

    /**
     * Comprador contesta o reembolso ("não recebi"). Flag SOBRE 'reembolsado'
     * — o status não muda, estoque/repasse/finanças não se movem; igual ao
     * `nao_entregue` sobre 'entregue'. A plataforma não arbitra: registra,
     * avisa a parte vendedora (o grupo enxerga pelo card de Vendas) e trava
     * o encerramento automático até o vendedor reenviar comprovante (nova
     * rodada) ou o comprador confirmar. Silêncio nunca vira contestação.
     */
    static async contestarReembolso(compraId: string, userId: string, nota: string | null = null) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true, grupo_vendedor_id: true, status: true, devolvido_valor: true, reembolso_comprovante_imagem_id: true, reembolso_confirmado_em: true, reembolso_contestado_em: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        await CompraBase.assertPodeAtuarComoComprador(c, userId, 'gerenciar');
        if (!CompraReembolso.temReembolso(c)) throw new ValidationError('Este pedido não foi reembolsado');
        if (!c.reembolso_comprovante_imagem_id) throw new ValidationError('Aguarde o vendedor anexar o comprovante do reembolso');
        if (c.reembolso_confirmado_em) throw new ValidationError('Reembolso já confirmado');
        if (c.reembolso_contestado_em) throw new ValidationError('Reembolso já contestado — aguarde o vendedor reenviar o comprovante');
        const notaLimpa = nota?.trim() || null;
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({
                where: { id: compraId },
                data: { reembolso_contestado_em: new Date(), reembolso_contestado_nota: notaLimpa },
            });
            await tx.compraStatusEvento.create({
                data: { compra_id: compraId, de_status: c.status, para_status: c.status, acao: 'contestar_reembolso', ator_id: userId, ator_grupo_id: c.grupo_comprador_id, nota: notaLimpa },
            });
        });
        console.log(`[CompraService] Reembolso contestado: compra=${compraId} por=${userId}`);
        await CompraBase.notifySellers(
            compraId, c.usuario_vendedor_id, userId,
            'reembolso_contestado', 'Reembolso contestado', 'O comprador informou que o reembolso não caiu na conta. Confira a transferência e reenvie o comprovante.',
        );
        return CompraConsulta.getById(compraId, userId);
    }

    /**
     * Encerramento AUTOMÁTICO de reembolsos silenciosos: comprovante anexado
     * há mais de N dias, sem confirmação e sem contestação → vale como
     * confirmado. Silêncio do comprador nunca prejudica o vendedor; só a
     * contestação ativa segura o ciclo aberto. Chamado pelo relógio em
     * reembolsoEncerramentoService; falha num pedido não derruba a rodada.
     */
    static async encerrarReembolsosSilenciosos(): Promise<{ encerrados: number }> {
        const dias = Number(process.env.MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS ?? 7);
        if (!Number.isFinite(dias) || dias <= 0) return { encerrados: 0 };
        const corte = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
        const pendentes = await prisma.compra.findMany({
            where: {
                // Devolução parcial reembolsada entra também (pedido 'entregue').
                OR: [{ status: { in: ['reembolsado', 'cancelado'] } }, { devolvido_valor: { gt: 0 } }],
                reembolso_comprovante_imagem_id: { not: null },
                reembolso_comprovante_em: { lt: corte },
                reembolso_confirmado_em: null,
                reembolso_contestado_em: null,
            },
            select: { id: true, status: true, usuario_vendedor_id: true, usuario_comprador_id: true },
        });
        let encerrados = 0;
        for (const c of pendentes) {
            try {
                await prisma.$transaction(async (tx) => {
                    await tx.compra.update({
                        where: { id: c.id },
                        data: { reembolso_confirmado_em: new Date(), reembolso_encerrado_auto: true },
                    });
                    await tx.compraStatusEvento.create({
                        data: {
                            compra_id: c.id, de_status: c.status, para_status: c.status, acao: 'encerrar_reembolso', ator_id: null,
                            nota: `Encerrado automaticamente: comprador não contestou em ${dias} dia(s).`,
                        },
                    });
                });
                // Mesmo evento da confirmação manual — fecha o ciclo em Vendas
                // sem modal novo. `createdBy` precisa de usuário real: o
                // comprador, em nome de quem o sistema age.
                await CompraBase.notifySellers(
                    c.id, c.usuario_vendedor_id, c.usuario_comprador_id,
                    'reembolso_confirmado', 'Reembolso encerrado', `O comprador não contestou o reembolso em ${dias} dia(s) — considerado recebido.`,
                );
                encerrados++;
            } catch (e) {
                console.error(`encerrarReembolsosSilenciosos: falha na compra ${c.id} — fica para a próxima rodada`, e);
            }
        }
        return { encerrados };
    }

    /**
     * Refund a paid order. Flips the order to 'reembolsado', the PIX to
     * 'refunded', and marks every owned produto_unidade as 'devolvido'. The
     * units are NOT re-added to disponivel — a devolvido unit is consumed
     * stock; the seller can call ProdutoVendaService.addUnits if they want
     * to re-list it.
     */
    static async refund(compraId: string, userId: string, imagemId: string | null = null, e2eId: string | null = null, aceiteDevolucao = false) {
        const compra = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, usuario_vendedor_id: true, grupo_vendedor_id: true,
                pagamento: { select: { end_to_end_id: true, split_mode: true } },
            },
        });
        if (!compra) throw new NotFoundError('Pedido');
        if (!(await CompraBase.isSellerParty(compra, userId))) {
            throw new ForbiddenError('Apenas o vendedor pode reembolsar');
        }
        // O dinheiro volta por uma transferência feita POR FORA — e o pedido
        // só vira 'reembolsado' (estoque devolvido, comprador avisado) com a
        // prova dessa transferência em mãos. Antes o status mudava no toque e
        // o comprovante era opcional depois: um toque acidental já avisava o
        // comprador de um reembolso que não existia.
        if (!imagemId) {
            throw new ValidationError('Anexe o comprovante da transferência do reembolso para confirmar');
        }
        if (imagemId) await CompraBase.validarImagemComprovante(imagemId, userId);
        const e2e = imagemId ? await CompraBase.normalizarE2eReembolso(e2eId, compraId) : null;
        return CompraReembolso.executarReembolso(
            compraId, userId,
            imagemId
                ? 'Seu pagamento foi reembolsado pelo vendedor. O comprovante da devolução está no pedido — confirme quando o dinheiro cair na sua conta.'
                : 'Seu pagamento foi reembolsado pelo vendedor.',
            imagemId,
            e2e,
            aceiteDevolucao ? null : undefined,
        );
    }

    /**
     * Núcleo do reembolso — compartilhado pelo refund do vendedor e pelo
     * aceite AUTOMÁTICO de devoluções (atorId NULL = sistema, mesmo padrão do
     * webhook em markPaidByTxid). Devolve o pix_amount INTEIRO (CDC: inclusive
     * frete), fecha em 'reembolsado' e marca as unidades como devolvidas.
     */
    private static async executarReembolso(
        compraId: string, atorId: string | null, corpoNotificacao: string, imagemId: string | null = null, e2eId: string | null = null,
        // Quando o reembolso vem de um ACEITE de devolução: a nota do evento
        // 'aceitar_devolucao', gravado na mesma transação (null = sem nota).
        // undefined = não é aceite de devolução.
        aceiteDevolucaoNota?: string | null,
    ) {
        const compra = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true,
                usuario_vendedor_id: true,
                usuario_comprador_id: true,
                status: true,
                devolvido_valor: true,
                pagamento: { select: { id: true, end_to_end_id: true, pix_amount: true, pix_status: true, splits: true, split_mode: true } },
            },
        });
        if (!compra) throw new NotFoundError('Pedido');
        // 'devolucao_solicitada' entra aqui: aceitar a devolução do CDC art. 49
        // desemboca neste mesmo reembolso (aceitarDevolucao chama refund).
        if (!['pago', 'separado', 'conferido', 'devolucao_solicitada'].includes(compra.status)) {
            throw new ValidationError('Só pedidos pagos (não entregues) ou com devolução solicitada podem ser reembolsados');
        }

        const pag = compra.pagamento;
        if (!pag) throw new ValidationError('Pagamento não encontrado');
        if (pag.pix_status === 'refunded') throw new ValidationError('Pedido já reembolsado');

        // Devolução de PARTE do pedido (2026-11-24): só os itens escolhidos
        // voltam; o pedido não fecha em 'reembolsado'.
        const linhasDev = compra.status === 'devolucao_solicitada' ? await CompraReembolso.linhasDevolucao(compraId) : [];
        if (linhasDev.some((l) => l.pendente > 0) && !devolucaoCompletaOPedido(linhasDev)) {
            return CompraReembolso.executarReembolsoParcial(
                { id: compra.id, usuario_vendedor_id: compra.usuario_vendedor_id, usuario_comprador_id: compra.usuario_comprador_id, devolvido_valor: decToNum(compra.devolvido_valor) ?? 0 },
                { id: pag.id, splits: pag.splits },
                linhasDev.filter((l) => l.pendente > 0), atorId, imagemId, e2eId, aceiteDevolucaoNota,
            );
        }
        // O que já voltou em devoluções parciais anteriores não volta de novo:
        // este reembolso fecha o pedido com o que faltava (frete incluído).
        const valor = reais((decToNum(pag.pix_amount) ?? 0) - (decToNum(compra.devolvido_valor) ?? 0));
        // O dinheiro nunca passou pela plataforma: o pedido fecha em
        // 'reembolsado' e a devolução é uma transferência feita pelo vendedor
        // por fora (com o comprovante anexado ao pedido).
        const result = { id: randomUUID().replace(/-/g, ''), status: 'MANUAL' };

        await prisma.$transaction(async (tx) => {
            const agora = new Date();
            // Fecha o pedido SÓ se ele ainda está num estado reembolsável
            // neste instante (a checagem lá em cima foi feita antes da
            // transação). Dois toques simultâneos em "reembolsar" gravavam
            // dois comprovantes e dois eventos; agora o segundo encontra
            // 'reembolsado', 0 linhas, e sai sem gravar.
            const { count } = await tx.compra.updateMany({
                where: { id: compraId, status: { in: ['pago', 'separado', 'conferido', 'devolucao_solicitada'] } },
                data: {
                    status: 'reembolsado',
                    // Comprovante da transferência, quando veio junto (modo
                    // manual): mesma transação que a mudança de status.
                    ...(imagemId ? { reembolso_comprovante_imagem_id: imagemId, reembolso_comprovante_em: agora, reembolso_confirmado_em: null, reembolso_e2e_id: e2eId } : {}),
                },
            });
            if (count === 0) throw new ValidationError('Pedido já reembolsado');
            await CompraBase.reservarE2e(tx, e2eId, compraId, 'reembolso');
            // O aceite da devolução entra no histórico JUNTO com o reembolso:
            // gravado antes e fora daqui, cada tentativa que falhava (sem
            // comprovante, por exemplo) deixava um "devolução aceita" num
            // pedido que continuava aguardando.
            if (aceiteDevolucaoNota !== undefined) {
                await CompraBase.logEvento(tx, compraId, 'devolucao_solicitada', 'devolucao_solicitada', 'aceitar_devolucao', atorId, aceiteDevolucaoNota);
            }
            await tx.pagamentoPix.update({
                where: { id: pag.id },
                data: {
                    pix_status: 'refunded',
                    splits: {
                        ...((pag.splits as Record<string, unknown>) ?? {}),
                        refund: { id: result.id, status: result.status, valor, at: new Date().toISOString() },
                    },
                },
            });
            if (imagemId) {
                await tx.compraReembolsoComprovante.create({
                    data: { compra_id: compraId, imagem_id: imagemId, enviado_em: agora, enviado_por: atorId, e2e_id: e2eId },
                });
            }
            await CompraBase.logEvento(tx, compraId, compra.status, 'reembolsado', 'reembolsar', atorId);
            await tx.compraDevolucaoItem.updateMany({ where: { compra_id: compraId, reembolsada_em: null }, data: { reembolsada_em: agora } });
            const itens = await tx.compraProduto.findMany({ where: { compra_id: compraId }, select: { id: true } });
            for (const it of itens) {
                await transitionCompraProdutoUnits(tx, it.id, ['vendido', 'reservado'], 'devolvido');
            }
        });
        // `createdBy` da notificação precisa de um usuário real; no aceite
        // automático (ator NULL) creditamos ao vendedor — é em nome dele que o
        // sistema age.
        await CompraBase.notifyBuyers(
            compraId,
            atorId ?? compra.usuario_vendedor_id ?? compra.usuario_comprador_id,
            // Comprovante anexado junto com o reembolso (2026-12-22): o aviso é
            // o do comprovante — o toque abre o pedido direto, com a prova à
            // vista, em vez da janela que explica a etapa.
            imagemId ? 'reembolso_comprovante' : 'pedido_reembolsado', 'Pedido reembolsado', corpoNotificacao,
        );
        return CompraConsulta.getById(compraId, compra.usuario_comprador_id);
    }

    /**
     * Reembolso de PARTE do pedido (2026-11-24). Só as unidades escolhidas
     * viram 'devolvido'; o pedido volta para a etapa em que estava (entregue)
     * com `devolvido_valor` somando o que voltou; a divisão do dinheiro
     * (splits) encolhe na parte de quem produziu cada item; o frete fica. O
     * pagamento continua 'paid' — o pedido não foi desfeito.
     */
    private static async executarReembolsoParcial(
        compra: { id: string; usuario_vendedor_id: string | null; usuario_comprador_id: string; devolvido_valor: number },
        pag: { id: string; splits: unknown },
        pendentes: Array<LinhaDevolucao & { titulo: string | null; pendente_valor: number }>,
        atorId: string | null, imagemId: string | null, e2eId: string | null, aceiteDevolucaoNota?: string | null,
    ) {
        const compraId = compra.id;
        const c2 = reais;
        const valor = c2(pendentes.reduce((s, l) => s + l.pendente_valor, 0));
        const brl = valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        const lista = pendentes.map((l) => `${l.pendente}× ${l.titulo ?? 'item'}`).join(', ');
        const ajuste = ajustarSplitsPorDevolucao(pag.splits, pendentes.map((l) => ({ post_id: l.post_id, valor: l.pendente_valor })));
        await prisma.$transaction(async (tx) => {
            const agora = new Date();
            // A etapa de onde a devolução foi pedida — é para lá que o pedido volta.
            const pedido = await tx.compraStatusEvento.findFirst({
                where: { compra_id: compraId, acao: 'solicitar_devolucao' }, orderBy: { criado_em: 'desc' }, select: { de_status: true },
            });
            const voltaPara = pedido?.de_status ?? 'entregue';
            const { count } = await tx.compra.updateMany({
                where: { id: compraId, status: 'devolucao_solicitada' },
                data: {
                    status: voltaPara,
                    devolvido_valor: c2(compra.devolvido_valor + valor),
                    // Rodada nova de reembolso: confirmação e contestação zeram.
                    reembolso_confirmado_em: null, reembolso_contestado_em: null, reembolso_contestado_nota: null, reembolso_encerrado_auto: false,
                    ...(imagemId ? { reembolso_comprovante_imagem_id: imagemId, reembolso_comprovante_em: agora, reembolso_e2e_id: e2eId } : { reembolso_comprovante_imagem_id: null, reembolso_comprovante_em: null, reembolso_e2e_id: null }),
                },
            });
            if (count === 0) throw new ValidationError('Não há devolução solicitada neste pedido');
            await CompraBase.reservarE2e(tx, e2eId, compraId, 'reembolso');
            if (aceiteDevolucaoNota !== undefined) {
                await CompraBase.logEvento(tx, compraId, 'devolucao_solicitada', 'devolucao_solicitada', 'aceitar_devolucao', atorId, aceiteDevolucaoNota);
            }
            const sp: any = ajuste.splits && typeof ajuste.splits === 'object' ? ajuste.splits : {};
            await tx.pagamentoPix.update({
                where: { id: pag.id },
                data: {
                    ...(ajuste.seller_amount != null ? { seller_amount: ajuste.seller_amount } : {}),
                    splits: {
                        ...sp,
                        devolucoes: [
                            ...(Array.isArray(sp.devolucoes) ? sp.devolucoes : []),
                            { valor, at: agora.toISOString(), itens: pendentes.map((l) => ({ compra_produto_id: l.compra_produto_id, quantidade: l.pendente, valor: l.pendente_valor })) },
                        ],
                    },
                },
            });
            if (imagemId) {
                await tx.compraReembolsoComprovante.create({
                    data: { compra_id: compraId, imagem_id: imagemId, enviado_em: agora, enviado_por: atorId, e2e_id: e2eId },
                });
            }
            await CompraBase.logEvento(tx, compraId, 'devolucao_solicitada', voltaPara, 'reembolsar_parcial', atorId, `${brl} — ${lista}`);
            for (const l of pendentes) await devolverUnidades(tx, l.compra_produto_id, l.pendente);
            await tx.compraDevolucaoItem.updateMany({ where: { compra_id: compraId, reembolsada_em: null }, data: { reembolsada_em: agora } });
        });
        await CompraBase.notifyBuyers(
            compraId,
            atorId ?? compra.usuario_vendedor_id ?? compra.usuario_comprador_id,
            imagemId ? 'reembolso_comprovante' : 'pedido_reembolsado', 'Devolução reembolsada',
            imagemId
                ? `Quem vendeu reembolsou ${brl} da sua devolução (${lista}). O comprovante está no pedido — confirme quando o dinheiro cair na sua conta.`
                : `Sua devolução (${lista}) foi aceita. O reembolso de ${brl} está a caminho; o comprovante aparece no pedido quando quem vendeu anexar.`,
        );
        return CompraConsulta.getById(compraId, compra.usuario_comprador_id);
    }

    /**
     * Aceite AUTOMÁTICO de devoluções silenciosas — o "seguro" do art. 49:
     * sem ele, um vendedor que simplesmente ignora a solicitação deixaria o
     * dinheiro do comprador preso para sempre.
     *
     * Varre pedidos em 'devolucao_solicitada' cuja solicitação (evento
     * `solicitar_devolucao` mais recente) tem mais de N dias
     * (MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS, default 3; valor ≤ 0 desliga) e
     * executa o reembolso como SISTEMA (ator NULL no audit, nota explicando).
     * Falha em um pedido não derruba a varredura — fica
     * para a próxima rodada.
     */
    static async autoAceitarDevolucoesSilenciosas(): Promise<{ aceitas: number }> {
        const dias = Number(process.env.MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS ?? 3);
        if (!Number.isFinite(dias) || dias <= 0) return { aceitas: 0 };
        const corte = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);

        const pendentes = await prisma.compra.findMany({
            where: { status: 'devolucao_solicitada' },
            select: {
                id: true,
                usuario_vendedor_id: true,
                grupo_vendedor_id: true,
                usuario_comprador_id: true,
                eventos: {
                    where: { acao: 'solicitar_devolucao' },
                    orderBy: { criado_em: 'desc' },
                    take: 1,
                    select: { criado_em: true },
                },
            },
        });

        let aceitas = 0;
        for (const c of pendentes) {
            const solicitadaEm = c.eventos[0]?.criado_em;
            if (!solicitadaEm || solicitadaEm > corte) continue;
            try {
                // D179: a conta de quem vendeu foi bloqueada para sempre. Ninguém
                // vai fazer esse Pix, então o pedido não vira "reembolsado".
                if (await CompraReembolso.contaDeQuemVendeuBloqueada(c)) {
                    await CompraReembolso.avisarDevolucaoSemConta(c.id, c.usuario_vendedor_id!, c.usuario_comprador_id);
                    continue;
                }
                // Evento de aceite com ator NULL (sistema) + nota — mesmo shape
                // do aceite manual, então o Histórico lê igual.
                await CompraReembolso.executarReembolso(
                    c.id, null,
                    `Devolução aceita automaticamente após ${dias} dia(s) sem resposta do vendedor. Reembolso integral a caminho.`,
                    null, null,
                    `Aceite automático: vendedor não respondeu em ${dias} dia(s) (CDC art. 49).`,
                );
                // O vendedor também fica sabendo que o sistema agiu por ele.
                await CompraBase.notify(
                    c.usuario_vendedor_id, c.usuario_comprador_id,
                    'devolucao_auto_aceita', 'Devolução aceita automaticamente',
                    `A devolução foi aceita pelo sistema após ${dias} dia(s) sem resposta (CDC art. 49) e o pedido foi reembolsado.`,
                    c.id,
                );
                aceitas++;
            } catch (e) {
                console.error(`autoAceitarDevolucoesSilenciosas: falha na compra ${c.id} — fica para a próxima rodada`, e);
            }
        }
        return { aceitas };
    }

    /** Venda pessoal de conta bloqueada para sempre (o grupo tem outras pessoas para responder). */
    private static async contaDeQuemVendeuBloqueada(c: { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null }): Promise<boolean> {
        if (!c.usuario_vendedor_id || c.grupo_vendedor_id) return false;
        return (await prisma.usuarioLockout.count({ where: { usuario_id: c.usuario_vendedor_id, ...BLOQUEIO_PERMANENTE() } })) > 0;
    }

    /** Uma vez por pedido: entra na aba "Vendas em aberto" da Moderação e quem comprou é avisado. */
    private static async avisarDevolucaoSemConta(compraId: string, vendedorId: string, compradorId: string): Promise<void> {
        if (await prisma.compraStatusEvento.count({ where: { compra_id: compraId, acao: 'devolucao_sem_conta' } })) return;
        await prisma.compraStatusEvento.create({
            data: { compra_id: compraId, de_status: 'devolucao_solicitada', para_status: 'devolucao_solicitada', acao: 'devolucao_sem_conta', ator_id: null },
        });
        await CompraBase.notifyBuyers(
            compraId, vendedorId, 'devolucao_sem_conta', 'Sobre a sua devolução',
            'A conta de quem vendeu foi bloqueada e a devolução não foi respondida. A Feirinha Top foi avisada. Guarde o comprovante do Pix.',
        );
        await avisarModeracao({
            tipo: 'moderacao_nao_recebi',
            titulo: 'Devolução de uma conta bloqueada',
            corpo: 'Uma devolução passou do prazo e a conta de quem vendeu está bloqueada. Veja em Vendas em aberto.',
            refTipo: 'compra', refId: compraId, createdBy: compradorId,
        });
    }

    // ── Arrependimento (CDC art. 49) ───────────────────────────────────────────
    //
    // O comprador pode desistir de um pedido ENTREGUE enquanto a janela de
    // arrependimento estiver aberta — exatamente o intervalo em que o repasse
    // ao vendedor fica retido (`liberacao_prevista`, estampada na entrega:
    // perecíveis liberam na hora ⇒ janela zero; qualquer item não perecível ⇒
    // 7 dias corridos do recebimento). Fluxo:
    //
    //   entregue ──solicitar──► devolucao_solicitada ──aceitar──► reembolsado
    //
    // NÃO existe "recusar": o arrependimento do art. 49 é direito potestativo
    // do consumidor — o fornecedor não pode negá-lo. O aceite do vendedor
    // existe só para coordenar a logística (receber o produto de volta; pelo
    // entendimento dominante o retorno é às custas do vendedor), combinada no
    // chat do pedido. Abuso claro (produto consumido, golpe) não bloqueia o
    // reembolso — o vendedor denuncia o comprador (denúncia de usuário) e a
    // moderação decide sobre a conta.
    //
    // Enquanto 'devolucao_solicitada', a compra sai da fila de repasses
    // (RepasseService filtra status 'entregue') — o dinheiro não anda até o
    // reembolso resolver.

    /** Algum item do pedido NÃO é perecível? (só esses têm a janela do art. 49). */
    private static async temItemNaoPerecivel(compraId: string): Promise<boolean> {
        const itens = await prisma.compraProduto.findMany({ where: { compra_id: compraId }, select: { post_id: true } });
        if (!itens.length) return false;
        const n = await prisma.produtoVenda.count({ where: { id: { in: itens.map((i) => i.post_id) }, perecivel: false } });
        return n > 0;
    }

    /**
     * Arrependimento (CDC art. 49) — elegibilidade e motivo de inelegibilidade:
     *   • compra em nome de grupo (CNPJ) → 'empresa' (o art. 49 é do consumidor PF);
     *   • não pago → 'nao_pago';
     *   • só perecíveis → 'perecivel';
     *   • pago/separado/conferido com item não perecível → elegível (a janela
     *     nem começou — desistir antes de receber é sempre dentro do prazo);
     *   • entregue → elegível até liberacao_prevista; depois 'janela_encerrada'.
     */
    private static async arrependimentoDe(c: {
        id: string; status: string; liberacao_prevista: Date | null; grupo_comprador_id: string | null;
        pagamento?: { pix_status: string | null } | null;
    }, naoPerecivelPre?: boolean): Promise<{ elegivel: boolean; ate: Date | null; motivo_inelegivel: 'perecivel' | 'janela_encerrada' | 'empresa' | 'nao_pago' | null; texto: string }> {
        if (c.grupo_comprador_id) {
            return { elegivel: false, ate: null, motivo_inelegivel: 'empresa', texto: 'Compra em nome de empresa não tem direito de arrependimento (CDC art. 49); use devolução por defeito.' };
        }
        if (c.pagamento && c.pagamento.pix_status !== 'paid') {
            return { elegivel: false, ate: null, motivo_inelegivel: 'nao_pago', texto: 'Pedido sem pagamento confirmado.' };
        }
        const naoPerecivel = naoPerecivelPre ?? (await CompraReembolso.temItemNaoPerecivel(c.id));
        if (!naoPerecivel) {
            return { elegivel: false, ate: null, motivo_inelegivel: 'perecivel', texto: 'Itens perecíveis não têm a janela de 7 dias de arrependimento (CDC art. 49).' };
        }
        if (['pago', 'separado', 'conferido'].includes(c.status)) {
            return { elegivel: true, ate: null, motivo_inelegivel: null, texto: 'Você pode desistir da compra a qualquer momento antes de receber (CDC art. 49).' };
        }
        if (c.status === 'entregue' && c.liberacao_prevista && c.liberacao_prevista > new Date()) {
            return { elegivel: true, ate: c.liberacao_prevista, motivo_inelegivel: null, texto: 'Você pode desistir em até 7 dias após receber (CDC art. 49).' };
        }
        if (c.status === 'entregue') {
            return { elegivel: false, ate: c.liberacao_prevista ?? null, motivo_inelegivel: 'janela_encerrada', texto: 'Janela de arrependimento encerrada (7 dias do recebimento — CDC art. 49).' };
        }
        return { elegivel: false, ate: null, motivo_inelegivel: null, texto: '' };
    }

    /** Ponte para o DTO (toCompra é função de módulo). */
    static arrependimentoPublico(c: Parameters<typeof CompraReembolso.arrependimentoDe>[0], naoPerecivelPre?: boolean) {
        return CompraReembolso.arrependimentoDe(c, naoPerecivelPre);
    }

    /** Comprador solicita a devolução dentro da janela. `motivo` é opcional —
     *  o art. 49 não exige justificativa. */
    /**
     * Linhas do pedido para a devolução por item: quanto de cada uma já voltou,
     * quanto está pedido aguardando aceite e se pode voltar (perecível e item
     * não entregue não podem).
     */
    static async linhasDevolucao(compraId: string): Promise<Array<LinhaDevolucao & { titulo: string | null; pendente_valor: number }>> {
        const itens = await prisma.compraProduto.findMany({
            where: { compra_id: compraId },
            select: {
                id: true, post_id: true, quantidade: true, preco_unitario_snapshot: true, nao_entregue: true, titulo_snapshot: true,
                devolucao_itens: { select: { quantidade: true, valor: true, reembolsada_em: true } },
            },
            orderBy: { created_at: 'asc' },
        });
        const posts = itens.length
            ? await prisma.produtoVenda.findMany({ where: { id: { in: itens.map((i) => i.post_id) } }, select: { id: true, perecivel: true } })
            : [];
        const perecivel = new Map(posts.map((p) => [p.id, p.perecivel]));
        return itens.map((i) => ({
            compra_produto_id: i.id,
            post_id: i.post_id,
            titulo: i.titulo_snapshot,
            quantidade: i.quantidade,
            preco_unitario: decToNum(i.preco_unitario_snapshot) ?? 0,
            // Anúncio apagado ou sem a marca: trata como perecível (sem janela),
            // a mesma leitura de `temItemNaoPerecivel`.
            perecivel: perecivel.get(i.post_id) !== false,
            nao_entregue: !!i.nao_entregue,
            devolvido: i.devolucao_itens.filter((d) => d.reembolsada_em).reduce((s, d) => s + d.quantidade, 0),
            pendente: i.devolucao_itens.filter((d) => !d.reembolsada_em).reduce((s, d) => s + d.quantidade, 0),
            pendente_valor: reais(i.devolucao_itens.filter((d) => !d.reembolsada_em).reduce((s, d) => s + (decToNum(d.valor) ?? 0), 0)),
        }));
    }

    /**
     * `itens` (2026-11-24): quais itens, e quantas unidades de cada, voltam.
     * Sem `itens`, volta tudo o que pode voltar. Antes da entrega a
     * desistência é sempre do pedido inteiro. Perecível e item não entregue
     * não entram. Devolução de parte do pedido: o frete fica com quem vendeu
     * (a entrega dos outros itens aconteceu); ele só volta quando o pedido
     * inteiro é devolvido.
     */
    static async solicitarDevolucao(compraId: string, userId: string, motivo: string | null, itens: ItemEscolhido[] | null = null) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, usuario_comprador_id: true, usuario_vendedor_id: true, grupo_comprador_id: true,
                status: true, liberacao_prevista: true,
                pagamento: { select: { pix_status: true } },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (c.usuario_comprador_id !== userId) throw new ForbiddenError('Apenas o comprador pode solicitar a devolução');
        // Compra em nome de grupo (CNPJ): o art. 49 é do consumidor pessoa
        // física — vale só a devolução por vício/defeito (fora deste fluxo).
        if (c.grupo_comprador_id) {
            throw new ValidationError('Compra empresarial não tem direito de arrependimento (CDC art. 49); use devolução por defeito');
        }
        if (c.pagamento?.pix_status !== 'paid') throw new ValidationError('Pedido sem pagamento confirmado');
        const arr = await CompraReembolso.arrependimentoDe(c);
        if (!arr.elegivel) {
            throw new ValidationError(
                arr.motivo_inelegivel === 'perecivel'
                    ? 'Pedido só com itens perecíveis não tem janela de arrependimento (CDC art. 49)'
                    : arr.motivo_inelegivel === 'janela_encerrada'
                        ? 'Janela de arrependimento encerrada (7 dias do recebimento — CDC art. 49)'
                        : 'Este pedido não pode entrar em devolução agora',
            );
        }
        const linhas = await CompraReembolso.linhasDevolucao(compraId);
        const escolha = new Map<string, number>();
        if (c.status !== 'entregue') {
            // Antes de receber: o pedido inteiro, como sempre foi.
            if (itens?.length && !linhas.every((l) => itens.some((x) => x.compra_produto_id === l.compra_produto_id && x.quantidade === l.quantidade))) {
                throw new ValidationError('Antes da entrega a desistência é do pedido inteiro');
            }
            for (const l of linhas) escolha.set(l.compra_produto_id, l.quantidade);
        } else if (itens?.length) {
            for (const x of itens) {
                const l = linhas.find((y) => y.compra_produto_id === x.compra_produto_id);
                if (!l) throw new ValidationError('Item não pertence a este pedido');
                if (!Number.isInteger(x.quantidade) || x.quantidade < 1) throw new ValidationError('Quantidade inválida');
                if (escolha.has(l.compra_produto_id)) throw new ValidationError('Item repetido no pedido de devolução');
                if (l.perecivel) throw new ValidationError(`"${l.titulo ?? 'Item'}" é perecível e não tem os 7 dias de arrependimento (CDC art. 49)`);
                if (l.nao_entregue) throw new ValidationError(`"${l.titulo ?? 'Item'}" não foi entregue — não há o que devolver`);
                if (x.quantidade > restanteDevolvivel(l)) throw new ValidationError(`"${l.titulo ?? 'Item'}": só ${restanteDevolvivel(l)} unidade(s) ainda podem ser devolvidas`);
                escolha.set(l.compra_produto_id, x.quantidade);
            }
        } else {
            for (const l of linhas) if (restanteDevolvivel(l) > 0) escolha.set(l.compra_produto_id, restanteDevolvivel(l));
        }
        if (escolha.size === 0) throw new ValidationError('Não há itens deste pedido que ainda possam ser devolvidos');
        const escolhidas = linhas.filter((l) => escolha.has(l.compra_produto_id)).map((l) => ({ ...l, pedida: escolha.get(l.compra_produto_id)! }));
        const pedidoInteiro = devolucaoCompletaOPedido(linhas.map((l) => ({ ...l, pendente: l.pendente + (escolha.get(l.compra_produto_id) ?? 0) })));
        // Devolução de parte do pedido: a lista do que volta entra na nota do
        // evento, para quem vende ler no histórico.
        const lista = escolhidas.map((l) => `${l.pedida}× ${l.titulo ?? 'item'}`).join(', ');
        const motivoLimpo = (motivo ?? '').trim().slice(0, 1800) || null;
        const nota = pedidoInteiro ? motivoLimpo : [`Itens: ${lista}`, motivoLimpo].filter(Boolean).join(' — ');
        await CompraBase.transicionar(compraId, 'devolucao_solicitada', 'solicitar_devolucao', userId, nota, null, null, async (tx) => {
            await tx.compraDevolucaoItem.createMany({
                data: escolhidas.map((l) => ({
                    compra_id: compraId, compra_produto_id: l.compra_produto_id, quantidade: l.pedida,
                    valor: reais(l.preco_unitario * l.pedida),
                })),
            });
        });
        await CompraBase.notifySellers(
            compraId, c.usuario_vendedor_id, userId, 'devolucao_solicitada', 'Devolução solicitada',
            pedidoInteiro
                ? 'O comprador desistiu da compra (CDC art. 49). Combine a devolução pelo chat e aceite para reembolsar.'
                : `O comprador quer devolver parte do pedido (CDC art. 49): ${lista}. Combine a devolução e aceite para reembolsar só esses itens.`,
        );
        return CompraConsulta.getById(compraId, userId);
    }

    /**
     * O produto de uma devolução VOLTOU para quem vendeu (2026-11-19): o grupo
     * (ou a pessoa) foi buscar, ou quem comprou trouxe/postou de volta. Até
     * aqui a plataforma só registrava o dinheiro voltando (reembolso); nada
     * dizia quem recebeu a mercadoria, quando, nem em que estado.
     *
     * É uma ANOTAÇÃO na história do pedido (como a tentativa de entrega), não
     * uma etapa: o status não muda e o reembolso NÃO depende dela — o
     * arrependimento do art. 49 segue reembolsável antes ou depois da coleta.
     * Foto obrigatória: é a prova do estado em que o produto voltou.
     *
     * `voltaAVenda` é só o registro do que quem recebeu constatou. O estoque
     * NÃO muda sozinho: as unidades do pedido ficam "devolvidas" e, se o
     * produto pode ser vendido de novo, quem vende repõe o estoque no anúncio.
     *
     * Vale para pedido que chegou a ser ENTREGUE e está em devolução
     * solicitada ou já reembolsado; uma vez só por pedido.
     */
    static async registrarDevolucaoRecebida(compraId: string, userId: string, imagemId: string | null, voltaAVenda: boolean, observacao: string | null = null) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, usuario_comprador_id: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await CompraBase.isSellerParty(c, userId))) {
            throw new ForbiddenError('Apenas quem vende pode registrar o recebimento da devolução');
        }
        if (typeof voltaAVenda !== 'boolean') throw new ValidationError('Diga se o produto pode voltar à venda');
        if (!imagemId) throw new ValidationError('Tire uma foto do produto devolvido para registrar');
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(imagemId)) {
            throw new ValidationError('imagem_id inválido');
        }
        // Mesma regra da foto da conferência: imagem do PRÓPRIO autor — anexar
        // a de outra pessoa forjaria a autoria da evidência.
        const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, deleted: true } });
        if (!img || img.deleted || img.uploaded_by !== userId) {
            throw new ValidationError('Foto da devolução inválida — envie a foto pela sua conta e tente de novo');
        }
        const obs = observacao?.trim().slice(0, 500) || null;
        const nota = [voltaAVenda ? 'Produto em condições de voltar à venda' : 'Produto não volta à venda', obs].filter(Boolean).join(' — ');
        await prisma.$transaction(async (tx) => {
            // Trava a linha do pedido: dois toques juntos não gravam duas vezes.
            const [linha] = await tx.$queryRaw<{ status: string; devolvido_valor: unknown }[]>`SELECT status, devolvido_valor FROM compra WHERE id = ${compraId}::uuid FOR UPDATE`;
            if (!linha) throw new NotFoundError('Pedido');
            if (!['devolucao_solicitada', 'reembolsado'].includes(linha.status) && !(Number(linha.devolvido_valor ?? 0) > 0)) {
                throw new ValidationError('Este pedido não está em devolução');
            }
            const eventos = await tx.compraStatusEvento.findMany({
                where: { compra_id: compraId, acao: { in: ['entregar', 'devolucao_recebida'] } },
                select: { acao: true },
            });
            if (!eventos.some((e) => e.acao === 'entregar')) {
                throw new ValidationError('Este pedido não chegou a ser entregue — não há produto para receber de volta');
            }
            if (eventos.some((e) => e.acao === 'devolucao_recebida')) {
                throw new ValidationError('O recebimento desta devolução já foi registrado');
            }
            await CompraBase.logEvento(tx, compraId, linha.status, linha.status, 'devolucao_recebida', userId, nota, imagemId);
        });
        await CompraBase.notifyBuyers(
            compraId, userId, 'devolucao_recebida', 'Produto devolvido recebido',
            'Quem vendeu registrou que recebeu de volta o produto da sua devolução. A foto e a data estão na linha do tempo do pedido.',
        );
        return CompraConsulta.getById(compraId, userId);
    }

    /** Vendedor aceita a devolução → reembolso integral (produtos + frete). */
    static async aceitarDevolucao(compraId: string, userId: string, imagemId: string | null = null) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, status: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await CompraBase.isSellerParty(c, userId))) {
            throw new ForbiddenError('Apenas o vendedor pode aceitar a devolução');
        }
        if (c.status !== 'devolucao_solicitada') throw new ValidationError('Não há devolução solicitada neste pedido');
        // O evento de aceite entra no audit; o refund fecha em 'reembolsado',
        // devolve o pix_amount INTEIRO (CDC: inclusive frete) e marca as
        // unidades como devolvidas.
        return CompraReembolso.refund(compraId, userId, imagemId, null, true);
    }
}
