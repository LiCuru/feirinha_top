// Tudo que encerra um pedido sem entrega: cancelar, recusar o comprovante,
// expirar a reserva, suspensão de quem vende e quarentena de quem compra.
//
// Parte do serviço de pedidos. O resto do sistema chama tudo por `CompraService`
// (compraService.ts), que é a porta de entrada; não importe este arquivo direto.

import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { NotificacaoService } from './notificacaoService';
import { GrupoRepasseService } from './grupoRepasseService';
import { CompraBloqueioService, LadoVendedor } from './compraBloqueioService';
import { CompraQuarentenaService } from './compraQuarentenaService';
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
     * Usado pela suspensão (todos), pela quarentena (os com recusa) e pelo
     * bloqueio do vendedor (os do par). Devolve quantos cancelou.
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
     * F9 (2026-11-25): a conta VENDEDORA foi suspensa pela moderação. As
     * vendas pessoais dela (venda de grupo é do grupo, não entra) não podem
     * seguir: ninguém mais vai conferir Pix nem entregar.
     *   - pedido ainda cancelável (sem pagamento confirmado): cancela, devolve
     *     o estoque e avisa quem comprou — que pode já ter feito o Pix e só
     *     não teve a baixa;
     *   - pedido com pagamento confirmado e não encerrado: não se cancela (a
     *     regra do dinheiro), mas quem comprou é avisado.
     * A plataforma não devolve valor: o Pix foi direto para a chave de quem
     * vendia. O aviso é só o FATO, sem conselho: não promete devolução (o
     * banco só devolve Pix em caso de fraude, nunca por desacordo comercial)
     * e não fala em golpe nem em boletim de ocorrência — a suspensão pode ter
     * outro motivo, e um aviso automático não acusa ninguém. A orientação a
     * cada pessoa, quando a fraude se confirma, é da operadora, caso a caso.
     * Também não diz "a plataforma não se responsabiliza": num momento em que
     * a pessoa pode ter perdido dinheiro, isso soa como lavar as mãos.
     */
    static async encerrarVendasDoVendedorSuspenso(vendedorId: string, atorId: string | null): Promise<{ cancelados: number; avisados: number }> {
        return CompraCancelamento.encerrarVendasSuspensas({ usuario_vendedor_id: vendedorId, grupo_vendedor_id: null }, atorId, {
            notaCancelamento: 'A conta de quem vendia foi suspensa pela moderação, que está verificando o caso. Se você já pagou, guarde o comprovante do Pix.',
            tituloAviso: 'A conta de quem vendeu seu pedido foi suspensa',
            corpoAviso: 'A moderação suspendeu a conta de quem vendeu este pedido e está verificando o caso. Guarde o comprovante do Pix.',
        });
    }

    /**
     * D103 (2026-11-26): o mesmo, para as vendas feitas por um GRUPO que a
     * moderação suspendeu.
     */
    static async encerrarVendasDoGrupoSuspenso(grupoId: string, atorId: string | null): Promise<{ cancelados: number; avisados: number }> {
        return CompraCancelamento.encerrarVendasSuspensas({ grupo_vendedor_id: grupoId }, atorId, {
            notaCancelamento: 'O grupo que vendia foi suspenso pela moderação, que está verificando o caso. Se você já pagou, guarde o comprovante do Pix.',
            tituloAviso: 'O grupo que vendeu seu pedido foi suspenso',
            corpoAviso: 'A moderação suspendeu o grupo que vendeu este pedido e está verificando o caso. Guarde o comprovante do Pix.',
        });
    }

    private static async encerrarVendasSuspensas(
        dono: { usuario_vendedor_id: string; grupo_vendedor_id: null } | { grupo_vendedor_id: string },
        atorId: string | null,
        txt: { notaCancelamento: string; tituloAviso: string; corpoAviso: string },
    ): Promise<{ cancelados: number; avisados: number }> {
        const abertas = await prisma.compra.findMany({
            where: { ...dono, status: { notIn: [...CompraBase.STATUS_ENCERRADO] } },
            select: { id: true, status: true, usuario_comprador_id: true, grupo_comprador_id: true },
        });
        let cancelados = 0;
        let avisados = 0;
        for (const c of abertas) {
            try {
                await CompraCancelamento.executarCancelamento(c.id, c.status, atorId, null, txt.notaCancelamento, 'sistema');
                cancelados++;
            } catch {
                // Não cancelável (pagamento confirmado, devolução em curso): o
                // pedido fica como está e quem comprou é avisado.
                try {
                    await NotificacaoService.emit({
                        usuarioId: c.usuario_comprador_id, tipo: 'vendedor_suspenso',
                        titulo: txt.tituloAviso,
                        corpo: txt.corpoAviso,
                        refTipo: 'compra', refId: c.id, createdBy: null, grupoId: c.grupo_comprador_id ?? null,
                    });
                    avisados++;
                } catch (e) {
                    console.error(`encerrarVendasSuspensas: falha ao avisar a compra ${c.id}`, e);
                }
            }
        }
        return { cancelados, avisados };
    }

    /**
     * Coloca a conta em quarentena de compra e cancela os pedidos pendentes
     * dela que já têm comprovante recusado (os presos). `por` NULL = sistema.
     */
    static async colocarEmQuarentena(userId: string, motivo: string, por: string | null, ip?: string | null): Promise<{ colocado: boolean; cancelados: number }> {
        const colocado = await CompraQuarentenaService.colocar(userId, motivo, por, ip);
        const cancelados = await CompraCancelamento.cancelarPendentesDoComprador(userId, 'Compras suspensas temporariamente pela moderação.', 'sistema', { comRecusa: true });
        return { colocado, cancelados };
    }

    /**
     * Gatilho AUTOMÁTICO da quarentena: comprovantes deste comprador recusados
     * por N vendedores DISTINTOS na janela (padrão 2 em 30 dias) — o padrão do
     * comprovante reciclado. Um vendedor só pode ser engano de chave/valor;
     * dois não. Env MARKETPLACE_QUARENTENA_VENDEDORES_DISTINTOS (≤ 0 desliga)
     * e MARKETPLACE_QUARENTENA_JANELA_DIAS.
     */
    private static async avaliarQuarentenaAutomatica(compradorId: string): Promise<void> {
        const minimo = Number(process.env.MARKETPLACE_QUARENTENA_VENDEDORES_DISTINTOS ?? 2);
        if (!Number.isFinite(minimo) || minimo <= 0) return;
        const dias = Number(process.env.MARKETPLACE_QUARENTENA_JANELA_DIAS ?? 30);
        const corte = new Date(Date.now() - (Number.isFinite(dias) && dias > 0 ? dias : 30) * 24 * 60 * 60 * 1000);
        const recusas = await prisma.pagamentoPixComprovante.findMany({
            where: { rejeitado_em: { gte: corte }, pagamento: { compra: { usuario_comprador_id: compradorId } } },
            select: { pagamento: { select: { compra: { select: { usuario_vendedor_id: true, grupo_vendedor_id: true } } } } },
        });
        const lados = new Set(recusas.map((r) => {
            const c = r.pagamento.compra;
            return c.grupo_vendedor_id ? `g:${c.grupo_vendedor_id}` : `u:${c.usuario_vendedor_id ?? ''}`;
        }));
        if (lados.size < minimo) return;
        if (await CompraQuarentenaService.estaEmQuarentena(compradorId)) return;
        await CompraCancelamento.colocarEmQuarentena(
            compradorId,
            `Comprovantes de Pix seus foram recusados por ${lados.size} vendedores diferentes nos últimos ${dias} dias.`,
            null,
        );
        console.log(`[CompraService] Quarentena de compra automática: comprador=${compradorId} vendedores_distintos=${lados.size}`);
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
        // (d) Quarentena automática (2+ vendedores distintos na janela).
        await CompraCancelamento.avaliarQuarentenaAutomatica(comprador);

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
