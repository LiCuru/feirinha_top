// Tudo que encerra um pedido sem entrega: cancelar, recusar o comprovante,
// expirar a reserva, revogação da venda e bloqueio permanente de uma conta.
//
// Parte do serviço de pedidos. O resto do sistema chama tudo por `CompraService`
// (compraService.ts), que é a porta de entrada; não importe este arquivo direto.

import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { NotificacaoService } from './notificacaoService';
import { GrupoRepasseService } from './grupoRepasseService';
import { CompraBloqueioService, LadoVendedor } from './compraBloqueioService';
import { DenunciaService } from '../social/denunciaService';
import { RECUSA_MOTIVOS, RECUSA_ROTULO, CANCELAMENTO_ROTULO } from './compraSerializacao';
import type { RecusaMotivo, CancelamentoMotivo } from './compraSerializacao';
import { transitionCompraProdutoUnits } from './compraEstoque';
import { CompraBase } from './compraBase';
import { CompraConsulta } from './compraConsulta';

export class CompraCancelamento {

    /**
     * O comprador tirou linhas do carrinho (2026-10-26): a reserva aberta que
     * continha qualquer uma delas é cancelada — as unidades voltam a
     * 'disponivel' e o pedido some de vez (ele nunca apareceu para quem vende,
     * ver listSales). `tipoIds = null` = esvaziou o carrinho: todas. Ator = o
     * próprio comprador; sem aviso a ninguém, como na substituição do D55.
     */
    static async cancelarReservasAbertasDoCarrinho(
        userId: string, tipoIds: string[] | null,
        // Gravado na MESMA transação (a retirada da linha do carrinho): antes
        // eram duas gravações soltas, e a linha podia sair com a reserva ficando.
        junto?: (tx: Prisma.TransactionClient) => Promise<void>,
    ): Promise<number> {
        const abertas = await prisma.compra.findMany({
            where: {
                ...CompraBase.reservaAbertaWhere(userId),
                ...(tipoIds ? { itens: { some: { produto_unidade_tipo_id: { in: tipoIds } } } } : {}),
            },
            select: { id: true, grupo_comprador_id: true },
        });
        if (!abertas.length && !junto) return 0;
        await prisma.$transaction(async (tx) => {
            if (junto) await junto(tx);
            for (const c of abertas) {
                // Só cancela se AINDA é reserva aberta: se o comprovante entrou
                // ou o vendedor deu a baixa (outra aba) depois da leitura lá em
                // cima, o pedido fica como está.
                const { count } = await tx.compra.updateMany({ where: { id: c.id, ...CompraBase.reservaAbertaWhere(userId) }, data: { status: 'cancelado' } });
                if (count === 0) continue;
                await CompraBase.logEvento(tx, c.id, 'pending', 'cancelado', 'cancelar', userId, 'Item tirado do carrinho antes do comprovante', null, c.grupo_comprador_id ?? null);
                const itens = await tx.compraProduto.findMany({ where: { compra_id: c.id }, select: { id: true } });
                for (const it of itens) await transitionCompraProdutoUnits(tx, it.id, ['reservado'], 'disponivel');
            }
        });
        return abertas.length;
    }

    /**
     * Cancela os pedidos `pending` de um comprador (unidades voltam), com
     * filtro opcional por lado vendedor e por "tem comprovante recusado".
     * Usado pelo bloqueio permanente da conta (todos) e pelo bloqueio do
     * vendedor (os do par). Devolve quantos cancelou.
     */
    static async cancelarPendentesDoComprador(
        compradorId: string,
        nota: string,
        quem: 'vendedor' | 'sistema',
        opts: { lado?: LadoVendedor; comRecusa?: boolean; atorId?: string | null } = {},
    ): Promise<number> {
        const pendentes = await prisma.compra.findMany({
            where: {
                usuario_comprador_id: compradorId,
                status: 'pending',
                ...(opts.lado
                    ? (opts.lado.grupo_vendedor_id
                        ? { grupo_vendedor_id: opts.lado.grupo_vendedor_id }
                        : { usuario_vendedor_id: opts.lado.usuario_vendedor_id, grupo_vendedor_id: null })
                    : {}),
                ...(opts.comRecusa ? { pagamento: { is: { comprovantes: { some: { rejeitado_em: { not: null } } } } } } : {}),
            },
            select: { id: true, status: true },
        });
        let n = 0;
        for (const c of pendentes) {
            try {
                await CompraCancelamento.executarCancelamento(c.id, c.status, opts.atorId ?? null, 'comprovante_nao_conferido', nota, quem);
                n++;
            } catch (e) {
                console.error(`cancelarPendentesDoComprador: falha na compra ${c.id}`, e);
            }
        }
        return n;
    }

    /**
     * D178 (2026-12-27): a autorização de venda foi revogada (pessoa ou grupo),
     * ou a conta de quem vende foi bloqueada para sempre.
     *
     * Só REVOGADA: cancela os pedidos sem pagamento e sem comprovante à espera
     * de conferência, devolve o estoque e avisa quem comprou, para ninguém
     * fazer Pix a quem perdeu a autorização. Pedido com comprovante enviado ou
     * já pago fica: quem vende continua entrando, confere o Pix e entrega.
     *
     * BLOQUEADA (`contaBloqueada`): ninguém mais vai conferir Pix nem entregar.
     * Cancela tudo o que ainda é cancelável e avisa quem já pagou.
     *
     * A plataforma não devolve valor: o Pix foi direto para a chave de quem
     * vendia. O texto é só o FATO: não promete devolução nem acusa ninguém.
     */
    static async encerrarVendas(
        dono: { usuario_vendedor_id: string; grupo_vendedor_id: null } | { grupo_vendedor_id: string },
        atorId: string | null,
        opts: { contaBloqueada?: boolean } = {},
    ): Promise<{ cancelados: number; avisados: number }> {
        const abertas = await prisma.compra.findMany({
            where: {
                ...dono,
                ...(opts.contaBloqueada
                    ? { status: { notIn: [...CompraBase.STATUS_ENCERRADO] } }
                    : { status: 'pending', NOT: { pagamento: { is: { comprovantes: { some: { rejeitado_em: null } } } } } }),
            },
            select: { id: true, status: true, usuario_comprador_id: true, grupo_comprador_id: true },
        });
        let cancelados = 0;
        let avisados = 0;
        for (const c of abertas) {
            try {
                await CompraCancelamento.executarCancelamento(c.id, c.status, atorId, null,
                    'Quem vendia não tem mais autorização para vender aqui. Se você já pagou, guarde o comprovante do Pix.', 'sistema');
                cancelados++;
            } catch {
                // Deixou de ser cancelável (pagamento confirmado, devolução em curso).
                if (!opts.contaBloqueada) continue;
                await NotificacaoService.emit({
                    usuarioId: c.usuario_comprador_id, tipo: 'vendedor_suspenso',
                    titulo: 'A conta de quem vendeu seu pedido foi bloqueada',
                    corpo: 'A conta de quem vendeu este pedido foi bloqueada. Guarde o comprovante do Pix.',
                    refTipo: 'compra', refId: c.id, createdBy: null, grupoId: c.grupo_comprador_id ?? null,
                });
                avisados++;
            }
        }
        return { cancelados, avisados };
    }

    /**
     * Cancel an unpaid order. Releases the reserved units back to disponivel
     * so other buyers can claim them immediately.
     */
    static async cancelar(id: string, userId: string, motivo: CancelamentoMotivo | null = null, nota: string | null = null) {
        const c = await prisma.compra.findUnique({
            where: { id },
            select: { usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, status: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (
            !(await CompraBase.podeAtuarComoComprador(c, userId, 'gerenciar')) &&
            !(await CompraBase.isSellerParty({ id, usuario_vendedor_id: c.usuario_vendedor_id, grupo_vendedor_id: c.grupo_vendedor_id }, userId))
        ) {
            throw new ForbiddenError('Você não tem acesso a este pedido');
        }
        if ((CompraBase.STATUS_NAO_CANCELAVEL as readonly string[]).includes(c.status)) {
            throw new ValidationError('Pedido não pode mais ser cancelado');
        }
        // A regra de verdade é o DINHEIRO, não o rótulo da etapa: pedido com
        // pagamento confirmado nunca é cancelado (sai por reembolso/devolução).
        // A lista acima deixava passar 'separado'/'conferido' — o vendedor
        // recebia o Pix, marcava "separado" e cancelava, e o comprador ficava
        // sem reembolso, sem devolução e sem "não recebi".
        const pagamento = await prisma.pagamentoPix.findUnique({ where: { compra_id: id }, select: { pix_status: true } });
        if (pagamento?.pix_status === 'paid') {
            throw new ValidationError('Pedido com pagamento confirmado não pode ser cancelado — use o reembolso');
        }
        if (motivo === 'outro' && !nota?.trim()) throw new ValidationError('Explique o motivo do cancelamento');
        // Lado comprador = dono pessoal OU gestor de compras do grupo comprador.
        const ladoComprador = await CompraBase.podeAtuarComoComprador(c, userId, 'gerenciar');
        const quem = ladoComprador ? 'comprador' : 'vendedor';
        await CompraCancelamento.executarCancelamento(id, c.status, userId, motivo, nota, quem, ladoComprador ? c.grupo_comprador_id : null);
        return CompraConsulta.getById(id, userId);
    }

    /**
     * Núcleo do cancelamento — compartilhado por `cancelar` (gesto humano) e
     * pelo encerramento automático de comprovante recusado (atorId NULL =
     * sistema). O motivo vai no evento (nota legível) e no corpo da
     * notificação: o "Pedido cancelado" seco acabou (D37).
     */
    private static async executarCancelamento(
        id: string, statusAtual: string, atorId: string | null,
        motivo: CancelamentoMotivo | null, nota: string | null, quem: 'comprador' | 'vendedor' | 'sistema',
        atorGrupoId: string | null = null,
    ) {
        const notaLimpa = nota?.trim() || null;
        const rotulo = motivo ? CANCELAMENTO_ROTULO[motivo] : null;
        const notaEvento = [rotulo, notaLimpa].filter(Boolean).join(' — ') || null;
        const c = await prisma.compra.findUnique({ where: { id }, select: { usuario_comprador_id: true, usuario_vendedor_id: true, grupo_comprador_id: true } });
        if (!c) throw new NotFoundError('Pedido');
        await prisma.$transaction(async (tx) => {
            // Cancela SÓ se, neste instante, o pedido ainda é cancelável. O
            // status que chegou aqui foi lido antes (nas rotinas automáticas,
            // segundos antes): se nesse meio-tempo o vendedor deu a baixa no
            // Pix, um UPDATE sem condição deixava o pedido 'cancelado' com o
            // pagamento confirmado. A condição vai no próprio UPDATE, que é
            // quem o banco executa de uma vez só; 0 linhas = alguém chegou antes.
            const { count } = await tx.compra.updateMany({
                where: {
                    id,
                    status: { notIn: [...CompraBase.STATUS_NAO_CANCELAVEL] },
                    NOT: { pagamento: { is: { pix_status: 'paid' } } },
                },
                data: { status: 'cancelado' },
            });
            if (count === 0) throw new ValidationError('Pedido não pode mais ser cancelado');
            await tx.compraStatusEvento.create({
                data: { compra_id: id, de_status: statusAtual, para_status: 'cancelado', acao: 'cancelar', ator_id: atorId, ator_grupo_id: atorGrupoId, nota: notaEvento },
            });
            const itens = await tx.compraProduto.findMany({ where: { compra_id: id }, select: { id: true } });
            for (const it of itens) {
                await transitionCompraProdutoUnits(tx, it.id, ['reservado'], 'disponivel');
            }
        });
        // Sem motivo de lista mas com nota (cancelamento pelo sistema, F9): a
        // nota vai inteira no aviso — antes ela se perdia.
        const porque = rotulo ? ` Motivo: ${rotulo.toLowerCase()}${notaLimpa ? ` (${notaLimpa})` : ''}.` : (notaLimpa ? ` ${notaLimpa}` : '');
        if (quem === 'comprador') {
            await CompraBase.notifySellers(id, c.usuario_vendedor_id, atorId ?? c.usuario_comprador_id, 'pedido_cancelado', 'Pedido cancelado', `O comprador cancelou o pedido.${porque}`);
        } else if (quem === 'vendedor') {
            await CompraBase.notifyBuyers(id, atorId ?? c.usuario_comprador_id, 'pedido_cancelado', 'Pedido cancelado', `O vendedor cancelou o pedido.${porque}`);
        } else {
            // Sistema: avisa os dois lados. O comprador recebe com createdBy
            // NULL (emitir em nome dele mesmo seria suprimido como auto-aviso);
            // os vendedores, em nome do comprador, como no encerramento do
            // reembolso.
            await NotificacaoService.emit({
                usuarioId: c.usuario_comprador_id, tipo: 'pedido_cancelado', titulo: 'Pedido cancelado',
                corpo: `Pedido cancelado automaticamente.${porque} Se ainda quiser, faça um pedido novo.`,
                refTipo: 'compra', refId: id, createdBy: null, grupoId: c.grupo_comprador_id ?? null,
            });
            await CompraBase.notifySellers(id, c.usuario_vendedor_id, c.usuario_comprador_id, 'pedido_cancelado', 'Pedido cancelado', `Pedido cancelado automaticamente.${porque}`);
        }
    }

    /**
     * Vendedor marca um comprovante do comprador como "não confere" (D37):
     * não achou no extrato, valor/favorecido diferente, ilegível. Só seller
     * party, só modo manual, só enquanto o pedido aguarda pagamento (se já
     * deu baixa, o caminho é desfazer a baixa). O pedido NÃO muda de status —
     * a recusa é sobre o comprovante, que fica no histórico marcado; o
     * comprador é avisado e reenvia (linha nova). Espelho de
     * GrupoRepasseService.rejeitarComprovante. Ver docs/COMPROVANTE_PIX_RECUSA.md.
     */
    static async recusarComprovantePix(
        compraId: string, comprovanteId: string, userId: string, motivo: RecusaMotivo, nota: string | null = null,
        opts: { denunciar?: boolean; bloquear?: boolean } = {},
    ) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, status: true,
                pagamento: { select: { id: true, split_mode: true, pix_status: true } },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        await CompraBase.assertPodeMexerNaBaixa({ id: compraId, usuario_vendedor_id: c.usuario_vendedor_id, grupo_vendedor_id: c.grupo_vendedor_id }, userId);
        if (c.pagamento?.split_mode !== 'manual') throw new ValidationError('Este pedido não usa pagamento manual');
        if (c.status !== 'pending' || c.pagamento.pix_status === 'paid') {
            throw new ValidationError('O pedido já teve a baixa — para voltar atrás, desfaça a confirmação do pagamento');
        }
        if (!RECUSA_MOTIVOS.includes(motivo)) throw new ValidationError('Motivo inválido');
        const notaLimpa = nota?.trim() || null;
        if (motivo === 'outro' && !notaLimpa) throw new ValidationError('Explique o que não confere');
        const comp = await prisma.pagamentoPixComprovante.findFirst({
            where: { id: comprovanteId, pagamento_pix_id: c.pagamento.id },
            select: { id: true, rejeitado_em: true },
        });
        if (!comp) throw new NotFoundError('Comprovante');
        if (comp.rejeitado_em) throw new ValidationError('Este comprovante já foi recusado');

        const rotulo = RECUSA_ROTULO[motivo];
        await prisma.$transaction(async (tx) => {
            // Condição no UPDATE: dois toques juntos em "recusar" gravavam dois
            // eventos e dois avisos (e contavam duas recusas para o corte).
            const { count } = await tx.pagamentoPixComprovante.updateMany({
                where: { id: comp.id, rejeitado_em: null },
                data: { rejeitado_em: new Date(), rejeitado_por: userId, motivo, nota: notaLimpa },
            });
            if (count === 0) throw new ValidationError('Este comprovante já foi recusado');
            await tx.compraStatusEvento.create({
                data: {
                    compra_id: compraId, de_status: 'pending', para_status: 'pending', acao: 'recusar_comprovante', ator_id: userId,
                    nota: [rotulo, notaLimpa].filter(Boolean).join(' — '),
                },
            });
        });
        console.log(`[CompraService] Comprovante recusado: compra=${compraId} comprovante=${comp.id} por=${userId} motivo=${motivo}`);

        // ── D56: o que a recusa dispara além de marcar o comprovante ─────────
        const lado: LadoVendedor = { usuario_vendedor_id: c.usuario_vendedor_id, grupo_vendedor_id: c.grupo_vendedor_id };
        const comprador = c.usuario_comprador_id;
        let pedidoCancelado = false;

        // (a) Bloqueio pelo vendedor: quem olhou o extrato tem o fato, não o
        //     indício — age na hora. Bloqueia o par, cancela TODOS os pedidos
        //     pendentes dele com este lado (este incluso; unidades voltam) e
        //     abre a denúncia. Nunca alcança pedido pago (só `pending`).
        if (opts.bloquear) {
            await CompraBloqueioService.bloquear({ compradorId: comprador, lado, criadoPor: userId, compraId, motivo: `Comprovante não confere — ${rotulo}` });
            const nome = await CompraBloqueioService.nomeDoLado(lado);
            const n = await CompraCancelamento.cancelarPendentesDoComprador(comprador, `${nome} não aceita mais pedidos seus.`, 'vendedor', { lado, atorId: userId });
            pedidoCancelado = n > 0;
            console.log(`[CompraService] Comprador bloqueado pelo vendedor: comprador=${comprador} por=${userId} cancelados=${n}`);
        }
        // (b) Denúncia ligada ao pedido — a moderação abre pedido e
        //     comprovantes direto da fila. Bloquear implica denunciar. Um
        //     vendedor só denuncia o mesmo comprador uma vez (índice único):
        //     a segunda vez é silenciosa.
        if (opts.denunciar || opts.bloquear) {
            try {
                await DenunciaService.file(userId, 'usuario', comprador, {
                    motivo: 'golpe',
                    detalhe: `[Pedido ${compraId.slice(0, 8)}] Comprovante de Pix não confere: ${rotulo.toLowerCase()}${notaLimpa ? ` — ${notaLimpa}` : ''}.${opts.bloquear ? ' Comprador bloqueado pelo vendedor.' : ''}`,
                    compraId,
                });
            } catch (e) {
                if (!(e instanceof ValidationError)) throw e;
            }
        }
        // (c) Terceira recusa cancela: sem isto o reenvio zerava o relógio das
        //     48h (encerrarPedidosComComprovanteRecusado) e uma conta só
        //     mantinha o estoque preso para sempre, alternando recusa e reenvio.
        //     Env MARKETPLACE_MAX_RECUSAS_COMPROVANTE (padrão 3; ≤ 0 desliga).
        const maxRecusas = Number(process.env.MARKETPLACE_MAX_RECUSAS_COMPROVANTE ?? 3);
        if (!pedidoCancelado && Number.isFinite(maxRecusas) && maxRecusas > 0) {
            const recusas = await prisma.pagamentoPixComprovante.count({ where: { pagamento_pix_id: c.pagamento.id, rejeitado_em: { not: null } } });
            if (recusas >= maxRecusas) {
                // A recusa já está gravada. Se o pedido deixou de ser cancelável
                // neste meio-tempo (outra pessoa do grupo deu a baixa), ele fica
                // como está: a recusa não vira erro para quem recusou.
                try {
                    await CompraCancelamento.executarCancelamento(compraId, 'pending', null, 'comprovante_nao_conferido', `${recusas} comprovantes recusados pelo vendedor.`, 'sistema');
                    pedidoCancelado = true;
                } catch (e) {
                    if (!(e instanceof ValidationError)) throw e;
                }
            }
        }
        // Tom: motivo objetivo, sem acusação — a maioria das recusas honestas
        // é chave errada ou valor trocado. Nunca "falso". Com o pedido já
        // cancelado acima o aviso de cancelamento (com motivo) basta.
        if (!pedidoCancelado) {
            await CompraBase.notifyBuyers(
                compraId, userId, 'comprovante_recusado', 'Comprovante não confere',
                `O vendedor não encontrou esse pagamento no extrato (${rotulo.toLowerCase()}${notaLimpa ? `: ${notaLimpa}` : ''}). Confira os dados do Pix e envie um comprovante novo.`,
            );
        }
        return CompraConsulta.getById(compraId, userId);
    }

    /**
     * Encerramento AUTOMÁTICO do estoque refém (D37): pedido pending, modo
     * manual, cujo comprovante MAIS RECENTE foi recusado há mais de N horas
     * sem nenhum comprovante posterior → cancela (ator = sistema), libera as
     * unidades reservadas, avisa os dois lados com o motivo. Pedido sem
     * comprovante nenhum fica com a expiração da cobrança, não com isto.
     * Chamado pelo relógio em comprovanteRecusadoService.
     */
    static async encerrarPedidosComComprovanteRecusado(): Promise<{ encerrados: number }> {
        const horas = Number(process.env.MARKETPLACE_COMPROVANTE_RECUSADO_HORAS ?? 48);
        if (!Number.isFinite(horas) || horas <= 0) return { encerrados: 0 };
        const corte = new Date(Date.now() - horas * 60 * 60 * 1000);
        const candidatos = await prisma.compra.findMany({
            where: {
                status: 'pending',
                pagamento: { is: { split_mode: 'manual', pix_status: 'pending', comprovantes: { some: { rejeitado_em: { lt: corte } } } } },
            },
            select: {
                id: true, status: true,
                pagamento: { select: { comprovantes: { select: { rejeitado_em: true }, orderBy: { enviado_em: 'desc' as const }, take: 1 } } },
            },
        });
        let encerrados = 0;
        for (const c of candidatos) {
            const ultimo = c.pagamento?.comprovantes[0];
            if (!ultimo?.rejeitado_em || ultimo.rejeitado_em >= corte) continue;
            try {
                await CompraCancelamento.executarCancelamento(
                    c.id, c.status, null, 'comprovante_nao_conferido',
                    `Sem comprovante novo em ${horas}h após a recusa.`, 'sistema',
                );
                encerrados++;
            } catch (e) {
                console.error(`encerrarPedidosComComprovanteRecusado: falha na compra ${c.id} — fica para a próxima rodada`, e);
            }
        }
        return { encerrados };
    }

    /**
     * Expiração do pedido NÃO PAGO: sem isto, um pedido `pending` segurava o
     * estoque para sempre — qualquer conta reservava o estoque inteiro de uma
     * banca sem pagar e as unidades só voltavam se o vendedor cancelasse um
     * por um.
     *
     * Cancela (ator = sistema) o pedido `pending` cuja cobrança venceu há mais
     * que a tolerância e que não tem NENHUM comprovante anexado; as unidades
     * voltam por `executarCancelamento`, o mesmo caminho do cancelamento
     * humano. Nunca solta só as unidades deixando o pedido de pé: um pagamento
     * tardio encontraria o estoque já revendido.
     *
     * Prazo (D157, 2026-12-20, decisão dela): 24 horas para pagar. A cobrança
     * vence 24 h depois do pedido, e a tolerância depois do vencimento caiu de
     * 72 h para 1 h — env MARKETPLACE_PEDIDO_NAO_PAGO_HORAS (≤ 0 desliga). A
     * hora de folga é a mesma que a confirmação pelo banco dá (ver
     * `vencida` em compraPagamento): um Pix feito no último minuto ainda é
     * reconhecido antes de o pedido cair. Eram 4 dias com o estoque preso por
     * um pedido que quase sempre era desistência. Pedido com comprovante
     * anexado não entra: recusado fica com
     * encerrarPedidosComComprovanteRecusado, pendente de conferência espera
     * o vendedor.
     */
    static async expirarPedidosNaoPagos(agora: Date = new Date()): Promise<{ expirados: number }> {
        const horas = Number(process.env.MARKETPLACE_PEDIDO_NAO_PAGO_HORAS ?? 1);
        if (!Number.isFinite(horas) || horas <= 0) return { expirados: 0 };
        const corte = new Date(agora.getTime() - horas * 60 * 60 * 1000);
        const candidatos = await prisma.compra.findMany({
            where: {
                status: 'pending',
                pagamento: {
                    is: {
                        pix_status: 'pending',
                        expires_at: { lt: corte },
                        comprovantes: { none: {} },
                    },
                },
            },
            select: { id: true, status: true },
            take: 200,
        });
        let expirados = 0;
        for (const c of candidatos) {
            try {
                await CompraCancelamento.executarCancelamento(c.id, c.status, null, null, 'Pagamento não realizado dentro do prazo.', 'sistema');
                expirados++;
            } catch (e) {
                console.error(`expirarPedidosNaoPagos: falha na compra ${c.id} — fica para a próxima rodada`, e);
            }
        }
        return { expirados };
    }
}
