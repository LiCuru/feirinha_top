import QRCode from 'qrcode';
import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError, ConflictError } from '../../middleware/errorHandler';
import { compraPorGrupoAtiva, COMPRA_POR_GRUPO_DESLIGADA } from './recursos';
import { randomUUID } from 'crypto';
import { fetchUserProfiles, fetchGrupoRefs, decToNum } from './marketplaceUtils';
import { FiscalService, MotivoNota } from '../fiscal/fiscalService';
import { parseChaveNFe, somenteDigitos, formatarCnpj, formatarCpf, documentoExibicao } from '../fiscal/documentos';
import { AccessGrantService } from '../security/accessGrantService';
import { PixManualService } from './pixManualService';
import { PixBancoService } from './pixBanco/pixBancoService';
import { PixQrArquivoService } from './pixQrArquivoService';
import { NotificacaoService } from './notificacaoService';
import { UsuarioSuspensaoService } from '../user/usuarioSuspensaoService';
import { GrupoSuspensaoService } from '../grupo/grupoSuspensaoService';
import { FreteService, FreteEscolha, FreteMetodo } from './freteService';
import { MelhorEnvioService, DonoConta, PessoaEtiqueta, valorSegurado } from './melhorEnvioService';
import { seguroForaDaCotacao } from './pacoteFrete';
import { RotaService } from './rotaService';
import { novoNonce, refDaCorrida, lerRef, refConfere, whatsappBr } from './motoboyService';
import { IdentidadeService } from '../user/identidadeService';
import { PESO_DEFAULT_GRAMAS, DIM_MINIMA } from './pacoteFrete';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { GrupoRepasseService } from './grupoRepasseService';
import { MensalidadeService } from './mensalidadeService';
import { SpacesService } from '../infra/spacesService';
import { ImageService } from '../content/imageService';
import { CompraBloqueioService, LadoVendedor } from './compraBloqueioService';
import { CompraQuarentenaService } from './compraQuarentenaService';
import { DenunciaService } from '../social/denunciaService';
import { AdminActionLogService } from '../security/adminActionLogService';

// ── About this service ──────────────────────────────────────────────────────
// Phase A multi-variant marketplace. The buyer transacts on a variant
// (produto_unidade_tipo), not on the listing. Stock is claimed per variant
// via SELECT … FOR UPDATE SKIP LOCKED on produto_unidade, which makes
// concurrent buyers race-safe without per-listing serialization.
//
// State machine on each pack (produto_unidade):
//   disponivel ──claim──► reservado ──paid──► vendido ──refund──► devolvido
//                            │
//                            ├──unpaid order expires──► disponivel (expirarPedidosNaoPagos)
//                            └──cancel/refund-while-reservado──► disponivel

import { compraSelect, reembolsoAplicavel, whatsappDoVendedorParaPedido, whatsappDoComprador, whatsappPublicoDoVendedor, RECUSA_MOTIVOS, RECUSA_ROTULO, CANCELAMENTO_MOTIVOS, CANCELAMENTO_ROTULO, comprovantesReembolso, comprovanteFrete, comprovantesPix, compradorGrupoDto, notaFiscalDto, zapComMemoria, buildCompraCtx, toCompra } from './compraSerializacao';
import type { RecusaMotivo, CancelamentoMotivo, ComprovantePixItem, ComprovanteReembolsoItem, CompraCtx } from './compraSerializacao';
import { assertCompradorTemNome, assertCompradorTemWhatsapp, cpfDoCompradorExigido, assertEnderecoOwned, claimUnits, linkUnitsToCompraProduto, transitionCompraProdutoUnits, devolverUnidades } from './compraEstoque';
import { ajustarSplitsPorDevolucao, devolucaoCompletaOPedido, restanteDevolvivel } from './compraDevolucao';
import type { ItemEscolhido, LinhaDevolucao } from './compraDevolucao';
export { RECUSA_MOTIVOS, CANCELAMENTO_MOTIVOS };
export type { RecusaMotivo, CancelamentoMotivo };

/** Sinal interno: outro checkout do mesmo comprador terminou enquanto este montava o plano. */
class CheckoutSimultaneo extends Error {}

// Por que uma entrega não foi feita (2026-11-13). O rótulo vai para a história
// do pedido e para o aviso de quem comprou.
export const ENTREGA_NAO_REALIZADA_MOTIVOS = ['ausente', 'endereco_nao_encontrado', 'recusou', 'remarcar', 'nao_retirou', 'nao_postado', 'outro'] as const;
export type EntregaNaoRealizadaMotivo = typeof ENTREGA_NAO_REALIZADA_MOTIVOS[number];
const ENTREGA_NAO_REALIZADA_ROTULO: Record<EntregaNaoRealizadaMotivo, string> = {
    ausente: 'Ninguém para receber',
    endereco_nao_encontrado: 'Endereço não encontrado',
    recusou: 'A pessoa recusou o pedido',
    remarcar: 'Quem comprou pediu para remarcar',
    nao_retirou: 'Quem comprou não veio buscar',
    nao_postado: 'Não foi possível postar nos Correios',
    outro: 'Outro motivo',
};

export class CompraService {
    /** Teto por linha do pedido — o mesmo do carrinho (`setCarrinhoItemBody`). */
    static readonly QUANTIDADE_MAX_POR_ITEM = 9999;
    /** Dentro desta janela, a mesma tentativa de entrega (pessoa + texto) é o mesmo toque repetido. */
    static readonly TENTATIVA_REPETIDA_MS = 5_000;

    /**
     * D55 — no modo manual o CARRINHO segura o pedido até o comprovante.
     * "Reserva aberta" é o pedido `pending` de Pix manual sem nenhum
     * comprovante: para o comprador ele ainda é carrinho (as linhas ficam lá),
     * e é ele que "Finalizar com PIX" reaproveita (linhas iguais) ou substitui
     * (linhas mudaram). As unidades continuam reservadas — é o que impede
     * outro comprador de levar o estoque enquanto este paga.
     */
    private static reservaAbertaWhere(userId: string): Prisma.CompraWhereInput {
        return { usuario_comprador_id: userId, ...this.reservaAbertaSemCompradorWhere() };
    }
    /** A mesma reserva aberta, de qualquer comprador (para as listas de quem vende). */
    private static reservaAbertaSemCompradorWhere(): Prisma.CompraWhereInput {
        return {
            status: 'pending',
            pagamento: { is: { split_mode: 'manual', pix_status: 'pending', comprovantes: { none: {} } } },
        };
    }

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
                ...this.reservaAbertaWhere(userId),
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
                const { count } = await tx.compra.updateMany({ where: { id: c.id, ...this.reservaAbertaWhere(userId) }, data: { status: 'cancelado' } });
                if (count === 0) continue;
                await this.logEvento(tx, c.id, 'pending', 'cancelado', 'cancelar', userId, 'Item tirado do carrinho antes do comprovante', null, c.grupo_comprador_id ?? null);
                const itens = await tx.compraProduto.findMany({ where: { compra_id: c.id }, select: { id: true } });
                for (const it of itens) await transitionCompraProdutoUnits(tx, it.id, ['reservado'], 'disponivel');
            }
        });
        return abertas.length;
    }

    /**
     * Tira do carrinho do comprador as linhas que viraram pedido de verdade.
     * No modo PSP isso acontece na transação do checkout; no manual (D55) só
     * quando o comprovante entra ou o vendedor dá a baixa — antes disso o
     * pedido "mora" no carrinho.
     */
    private static async tirarDoCarrinho(
        db: { carrinhoItem: { deleteMany: (args: any) => Promise<unknown> } },
        compradorId: string,
        tipoIds: string[],
    ): Promise<void> {
        if (tipoIds.length === 0) return;
        await db.carrinhoItem.deleteMany({
            where: { usuario_id: compradorId, produto_unidade_tipo_id: { in: tipoIds } },
        });
    }

    // ── D56: freios contra comprovante falso que trava estoque ──────────────

    /** Quarentena de compra (CompraQuarentenaService): não fecha pedido novo. */
    private static async assertCompradorPodeComprar(userId: string): Promise<void> {
        if (await CompraQuarentenaService.estaEmQuarentena(userId)) {
            throw new ForbiddenError('Suas compras estão suspensas temporariamente pela moderação. Se achar que houve engano, responda pelo canal de atendimento.');
        }
    }

    /** Vendedor/grupo que bloqueou este comprador não recebe pedido dele. */
    private static async assertNaoBloqueado(compradorId: string, lado: LadoVendedor): Promise<void> {
        if (await CompraBloqueioService.estaBloqueado(compradorId, lado)) {
            const nome = await CompraBloqueioService.nomeDoLado(lado);
            throw new ForbiddenError(`${nome} não aceita mais pedidos seus.`);
        }
    }

    /**
     * Moderação (moderacao/gerenciar) ou segurança (seguranca/gerenciar|
     * visualizar) — os únicos terceiros que abrem o comprovante de um pedido
     * alheio, com registro em admin_action_log (finalidade: analisar
     * denúncia). Resolve os ids por nome, como adminAuth.
     */
    // Os ids do catálogo (funcionalidade, acesso) não mudam com o servidor de
    // pé: lidos uma vez, em vez de quatro consultas a cada download de
    // comprovante. Se a leitura falhar, a próxima chamada tenta de novo.
    private static idsModeracaoSeguranca: Promise<Array<{ id: string } | null>> | null = null;
    private static async ehModeracaoOuSeguranca(userId: string): Promise<boolean> {
        this.idsModeracaoSeguranca ??= Promise.all([
            prisma.funcionalidade.findUnique({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
            prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' }, select: { id: true } }),
            prisma.acesso.findUnique({ where: { acesso: 'gerenciar' }, select: { id: true } }),
            prisma.acesso.findUnique({ where: { acesso: 'visualizar' }, select: { id: true } }),
        ]).catch((e) => { this.idsModeracaoSeguranca = null; throw e; });
        const [moderacao, seguranca, gerenciar, visualizar] = await this.idsModeracaoSeguranca;
        const pares: Array<[{ id: string } | null, { id: string } | null]> = [[moderacao, gerenciar], [seguranca, gerenciar], [seguranca, visualizar]];
        for (const [f, a] of pares) {
            if (f && a && (await AccessGrantService.userHasAccess(userId, f.id, a.id))) return true;
        }
        return false;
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
                await this.executarCancelamento(c.id, c.status, opts.atorId ?? null, 'comprovante_nao_conferido', nota, quem);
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
        return this.encerrarVendasSuspensas({ usuario_vendedor_id: vendedorId, grupo_vendedor_id: null }, atorId, {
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
        return this.encerrarVendasSuspensas({ grupo_vendedor_id: grupoId }, atorId, {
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
            where: { ...dono, status: { notIn: [...CompraService.STATUS_ENCERRADO] } },
            select: { id: true, status: true, usuario_comprador_id: true, grupo_comprador_id: true },
        });
        let cancelados = 0;
        let avisados = 0;
        for (const c of abertas) {
            try {
                await this.executarCancelamento(c.id, c.status, atorId, null, txt.notaCancelamento, 'sistema');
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
        const cancelados = await this.cancelarPendentesDoComprador(userId, 'Compras suspensas temporariamente pela moderação.', 'sistema', { comRecusa: true });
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
        await this.colocarEmQuarentena(
            compradorId,
            `Comprovantes de Pix seus foram recusados por ${lados.size} vendedores diferentes nos últimos ${dias} dias.`,
            null,
        );
        console.log(`[CompraService] Quarentena de compra automática: comprador=${compradorId} vendedores_distintos=${lados.size}`);
    }

    /**
     * Teto de pedidos NÃO PAGOS por conta. Fazer um pedido não custa nada e
     * reserva estoque na hora; sem teto, uma conta só reservava a feira
     * inteira e as unidades ficavam presas até a expiração
     * (`expirarPedidosNaoPagos`).
     *
     * Conta TODO pedido `pending` — com ou sem comprovante (D56). A versão
     * anterior excluía quem já tinha anexado comprovante ("fez a parte
     * dele"), e isso era a porta do golpe: anexar qualquer imagem tirava o
     * pedido da conta e o teto deixava de existir. Quem compra de boa fé
     * raramente passa de um punhado de pedidos aguardando conferência.
     *
     * Env MARKETPLACE_MAX_PEDIDOS_PENDENTES (padrão 10; ≤ 0 desliga). Um
     * carrinho fechado por quem não deve nada passa inteiro, mesmo com mais
     * vendedores que o teto: o limite é contra acumular, não contra a compra
     * grande de uma vez (o carrinho já é limitado a 50 linhas).
     */
    private static async assertLimitePedidosPendentes(userId: string, novos: number, ignorar: string[] = [], db: Prisma.TransactionClient = prisma): Promise<void> {
        const limite = Number(process.env.MARKETPLACE_MAX_PEDIDOS_PENDENTES ?? 10);
        if (!Number.isFinite(limite) || limite <= 0) return;
        const abertos = await db.compra.count({
            where: {
                usuario_comprador_id: userId,
                status: 'pending',
                // Reservas que este mesmo checkout vai cancelar (D55) não contam
                // contra quem só está refazendo o Pix do carrinho.
                ...(ignorar.length ? { id: { notIn: ignorar } } : {}),
            },
        });
        if (abertos > 0 && abertos + novos > limite) {
            // Quem já anexou comprovante (não recusado) pode ter pago: a
            // pendência é a confirmação pelo vendedor, não o pagamento. Dizer
            // "aguardando pagamento" para essa pessoa estaria errado.
            const emConferencia = await db.compra.count({
                where: {
                    usuario_comprador_id: userId,
                    status: 'pending',
                    ...(ignorar.length ? { id: { notIn: ignorar } } : {}),
                    pagamento: { is: { comprovantes: { some: { rejeitado_em: null } } } },
                },
            });
            const semPagamento = abertos - emConferencia;
            const n = (q: number, s: string, p: string) => `${q} ${q === 1 ? s : p}`;
            let msg: string;
            if (semPagamento === 0) {
                msg = `Você tem ${n(emConferencia, 'pedido', 'pedidos')} com pagamento pendente de confirmação pelo vendedor. `
                    + 'Aguarde a confirmação ou cancele os pedidos em aberto antes de fazer um novo.';
            } else if (emConferencia === 0) {
                msg = `Você tem ${n(semPagamento, 'pedido aguardando', 'pedidos aguardando')} pagamento. `
                    + 'Pague ou cancele os pedidos em aberto antes de fazer um novo.';
            } else {
                msg = `Você tem ${n(abertos, 'pedido em aberto', 'pedidos em aberto')}: `
                    + `${semPagamento} aguardando pagamento e ${emConferencia} com pagamento pendente de confirmação pelo vendedor. `
                    + 'Pague, aguarde a confirmação ou cancele os pedidos em aberto antes de fazer um novo.';
            }
            // Código próprio: o frontend mostra este aviso num modal (a pessoa
            // precisa parar e ler), não num toast que some sozinho.
            const err = new ValidationError(msg);
            err.code = 'LIMITE_PEDIDOS_PENDENTES';
            throw err;
        }
    }

    /**
     * Um checkout por comprador de cada vez. Trava a linha da pessoa até o fim
     * da transação: dois "Finalizar com Pix" simultâneos (duas abas, toque
     * duplo) passam a entrar em fila, e o segundo enxerga o que o primeiro
     * gravou. NO KEY UPDATE (e não UPDATE) para não segurar quem só está
     * gravando uma linha que aponta para esta pessoa (aviso, registro de
     * atividade).
     */
    private static async travarComprador(tx: Prisma.TransactionClient, userId: string): Promise<void> {
        await tx.$queryRaw`SELECT id FROM usuario WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
    }

    /**
     * Place an order for a single variant.
     *   1. Validate the variant + the buyer isn't the seller + endereço.
     *   2. Gera o BR Code Pix estático para a chave do vendedor/grupo.
     *   3. In one transaction: SKIP LOCKED claim N units → create compra +
     *      compra_produto + pagamento_pix → link the claimed units to the
     *      line. If the claim returns < N, throw to roll back.
     */
    static async create(userId: string, input: {
        produto_unidade_tipo_id: string;
        quantidade?: number | null;
        endereco_id?: string | null;
        frete_metodo?: FreteMetodo | null;
    }) {
        const tipo = await prisma.produtoUnidadeTipo.findUnique({
            where: { id: input.produto_unidade_tipo_id },
            select: {
                id: true,
                ativo: true,
                deleted_at: true,
                quantidade_por_unidade: true,
                rotulo: true,
                produto: {
                    select: {
                        id: true,
                        ativo: true,
                        aprovado_em: true,
                        usuario_vendedor_id: true,
                        grupo_vendedor_id: true,
                        responsavel_pessoa_id: true,
                        do_grupo: true,
                        enviavel_correios: true,
                        peso_gramas: true,
                        altura_cm: true,
                        largura_cm: true,
                        comprimento_cm: true,
                        titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                        descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
                    },
                },
                unidade: { select: { unidade: true } },
                precos: { orderBy: { created_at: 'desc' }, take: 1, select: { preco_unitario: true } },
            },
        });
        if (!tipo || tipo.deleted_at || !tipo.ativo) throw new NotFoundError('Variante');
        if (!tipo.produto.ativo) throw new ValidationError('Produto indisponível');
        // Anúncio de grupo editado volta à fila de aprovação e some das
        // vitrines — mas quem já o tinha no carrinho (ou monta o POST à mão)
        // chegava aqui e fechava a compra mesmo assim. A venda só vale com o
        // endosso do grupo em pé.
        if (tipo.produto.grupo_vendedor_id && !tipo.produto.aprovado_em) {
            throw new ValidationError('Este anúncio aguarda a aprovação do grupo e não está à venda no momento');
        }
        // D48: grupo com repasse atrasado não vende. A vitrine já o esconde;
        // aqui é o link direto / carrinho antigo. Sem valores: a dívida do
        // grupo é assunto de quem gere o grupo, não do comprador.
        if (tipo.produto.grupo_vendedor_id && (await GrupoRepasseService.emAtraso(tipo.produto.grupo_vendedor_id))) {
            throw new ValidationError('Este anúncio está suspenso no momento: o grupo vendedor tem repasses pendentes com quem produziu');
        }
        // D93: dono da venda com a mensalidade suspensa não recebe pedido
        // novo. Sem detalhe: a conta de quem vende não é assunto do comprador.
        if (await MensalidadeService.vendaSuspensa(tipo.produto)) {
            throw new ValidationError('Este anúncio não está recebendo pedidos no momento');
        }
        // F9 (2026-11-25): vendedor suspenso pela moderação não recebe pedido
        // novo — a vitrine já escondia, o link direto e o carrinho antigo não.
        if (await UsuarioSuspensaoService.estaSuspenso(tipo.produto.usuario_vendedor_id)) {
            throw new ValidationError('Este anúncio não está recebendo pedidos no momento');
        }
        // D103: o mesmo para o GRUPO suspenso pela moderação.
        if (await GrupoSuspensaoService.estaSuspenso(tipo.produto.grupo_vendedor_id)) {
            throw new ValidationError('Este anúncio não está recebendo pedidos no momento');
        }
        if (tipo.produto.usuario_vendedor_id === userId) {
            throw new ValidationError('Você não pode comprar seu próprio produto');
        }
        // D56: quarentena de compra e bloqueio pelo vendedor barram o pedido.
        await this.assertCompradorPodeComprar(userId);
        await this.assertNaoBloqueado(userId, { usuario_vendedor_id: tipo.produto.usuario_vendedor_id, grupo_vendedor_id: tipo.produto.grupo_vendedor_id });
        const quantidade = input.quantidade ?? 1;
        if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > CompraService.QUANTIDADE_MAX_POR_ITEM) {
            throw new ValidationError('Quantidade inválida');
        }
        if (input.endereco_id) await assertEnderecoOwned(userId, input.endereco_id);
        await assertCompradorTemNome(userId);
        await assertCompradorTemWhatsapp(userId);
        const cpfComprador = await cpfDoCompradorExigido(userId);
        await this.assertLimitePedidosPendentes(userId, 1);

        const preco = decToNum(tipo.precos?.[0]?.preco_unitario);
        if (preco == null || preco <= 0) throw new ValidationError('Variante sem preço definido');
        const titulo = tipo.produto.titulos?.[0]?.titulo ?? 'Produto';
        const subtotal = Math.round(preco * quantidade * 100) / 100;

        // Entrega — sempre resolvida no servidor, nunca pelo cliente. Sem
        // `frete_metodo` o pedido é a RETIRADA combinada com o vendedor, e
        // retirada é tão regional quanto a entrega local: as duas valem só na
        // área que o vendedor atende (município de origem + cidades
        // declaradas). Por isso ela também passa pelo FreteService — antes
        // "sem método" pulava a checagem inteira, e era por essa porta que um
        // comprador de outra cidade fechava uma compra que o vendedor não tem
        // como cumprir. Endereço é obrigatório: sem destino não há como
        // afirmar cobertura.
        const metodo: FreteMetodo = input.frete_metodo ?? 'retirada';
        if (!input.endereco_id) {
            throw new ValidationError(
                input.frete_metodo
                    ? 'Escolha um endereço de entrega para calcular o frete'
                    : 'Escolha um endereço para conferirmos se o vendedor atende sua região',
            );
        }
        const destino = await FreteService.destinoDoComprador(userId, input.endereco_id);
        const frete = await FreteService.resolverEscolha(
            tipo.produto.usuario_vendedor_id,
            tipo.produto.grupo_vendedor_id,
            [FreteService.itemAvaliado({ id: tipo.id, quantidade, titulo, preco: Number(preco), produto: tipo.produto })],
            destino,
            metodo,
        );

        const split = await this.computeSplit(
            [{ sellerId: tipo.produto.usuario_vendedor_id, pessoaId: tipo.produto.responsavel_pessoa_id, subtotal, doGrupo: tipo.produto.do_grupo, postId: tipo.produto.id }],
            tipo.produto.grupo_vendedor_id,
            frete?.valor ?? 0,
        );

        const { charge, pix_key } = await this.criarCobrancaPix(split, tipo.produto.grupo_vendedor_id);
        // Snapshot do emitente esperado (perfil/documento/UF da venda).
        const emitente = await FiscalService.snapshotEmitente(tipo.produto.usuario_vendedor_id, tipo.produto.grupo_vendedor_id);

        const compra = await prisma.$transaction(async (tx) => {
            // 0. Fila por comprador + teto de pendentes contado AQUI dentro: a
            //    contagem feita lá em cima, fora da transação, deixava N
            //    pedidos paralelos passarem todos.
            await this.travarComprador(tx, userId);
            await this.assertLimitePedidosPendentes(userId, 1, [], tx);
            // 1. SKIP LOCKED claim. If we can't get all N, abort → the rest
            //    of the transaction never runs.
            const unitIds = await claimUnits(tx, tipo.id, quantidade, userId);
            if (unitIds.length < quantidade) {
                throw new ConflictError('Quantidade indisponível em estoque');
            }
            const c = await tx.compra.create({
                data: {
                    usuario_comprador_id: userId,
                    usuario_vendedor_id: tipo.produto.usuario_vendedor_id,
                    grupo_vendedor_id: tipo.produto.grupo_vendedor_id,
                    status: 'pending',
                    payment_method: 'pix',
                    total_amount: split.total,
                    endereco_id: input.endereco_id || null,
                    frete_metodo: frete?.metodo ?? null,
                    frete_valor: frete?.valor ?? null,
                    frete_servico: frete?.servico ?? null,
                    frete_prazo_dias: frete?.prazo_dias ?? null,
                    frete_me_servico_id: frete?.me_servico_id ?? null,
                    frete_coleta: frete?.coleta ?? null,
                    frete_seguro: frete?.metodo === 'correios' ? (frete.seguro ?? null) : null,
                    frete_distancia_km: frete?.distancia_km ?? null,
                    ...emitente,
                    comprador_documento: cpfComprador,
                },
                select: { id: true },
            });
            await this.logEvento(tx, c.id, null, 'pending', 'criar', userId);
            const cp = await tx.compraProduto.create({
                data: {
                    compra_id: c.id,
                    post_id: tipo.produto.id,
                    produto_unidade_tipo_id: tipo.id,
                    quantidade,
                    preco_unitario_snapshot: preco,
                    quantidade_por_unidade_snapshot: tipo.quantidade_por_unidade,
                    titulo_snapshot: titulo,
                    descricao_snapshot: tipo.produto.descricoes?.[0]?.descricao ?? null,
                    unidade_snapshot: tipo.unidade?.unidade ?? null,
                    rotulo_snapshot: tipo.rotulo,
                },
                select: { id: true },
            });
            await linkUnitsToCompraProduto(tx, unitIds, cp.id);
            await tx.pagamentoPix.create({
                data: {
                    compra_id: c.id,
                    pix_key,
                    pix_amount: split.total,
                    pix_status: 'pending',
                    txid: charge.txid,
                    cobranca_banco: charge.banco ?? null,
                    qr_code_text: charge.pixCopiaCola,
                    expires_at: new Date(Date.now() + charge.expiracaoSegundos * 1000),
                    seller_amount: split.seller_amount,
                    splits: split.splits,
                    split_mode: 'manual',
                },
            });
            return c;
        });
        // Fora da transação: I/O de rede não segura lock, e falha de bucket
        // não desfaz a compra (best-effort, logado).
        await this.arquivarQrCobranca(compra.id, charge.pixCopiaCola);
        return this.getById(compra.id, userId);
    }

    /**
     * Arquiva o PNG do QR da cobrança no bucket privado e grava a KEY em
     * pagamento_pix.qr_code_image_url — o QR exatamente como o comprador viu,
     * congelado para auditoria. Best-effort: null/erro viram só log.
     */
    private static async arquivarQrCobranca(compraId: string, copiaCola: string | null | undefined): Promise<void> {
        if (!copiaCola) return;
        const key = await PixQrArquivoService.arquivar({ pasta: 'pagamentos', id: compraId, copiaCola });
        if (!key) return;
        await prisma.pagamentoPix
            .update({ where: { compra_id: compraId }, data: { qr_code_image_url: key } })
            .catch((err: any) => console.error(`[CompraService] QR arquivado mas pointer não gravado (compra=${compraId}): ${err?.message}`));
    }

    /**
     * Freeze the payment split for one compra at purchase time.
     *
     * `produtoresInput` = um par (produtor, subtotal) por produtor da compra.
     * Vendas pessoais têm exatamente um; uma compra grupo-branded pode juntar
     * itens de VÁRIOS produtores do mesmo grupo (um pagamento só).
     *
     * Division of the subtotal (produtos, SEM frete) — a feirinha não fica
     * com nada (D40: sem comissão; D78: sem mensalidade):
     *   grupo      : latest grupo_commission.commission_percent — only for
     *                group-branded listings (grupoId set); the percent is set
     *                by the grupo's managers on the grupo profile
     *   produtores : o restante, rateado na proporção do subtotal de cada um
     *                (residual no último, para as partes somarem exatamente)
     *
     * `freteValor` fica FORA da base de comissão: soma no total e é creditado
     * 100% a quem organiza a entrega — o GRUPO numa venda grupo-branded,
     * senão o produtor único.
     *
     * Tier 1 gate: every produtor must have a Pix key before buyers can order
     * (and the grupo too when its cut is > 0) — otherwise there is no way to
     * pay the repasse. Skippable in dev via MARKETPLACE_EXIGIR_PIX_VENDEDOR=false.
     */
    static async computeSplit(
        produtoresInput: Array<{ sellerId: string | null; pessoaId?: string | null; subtotal: number; doGrupo?: boolean | null; postId?: string | null }>,
        grupoId: string | null = null,
        freteValor = 0,
    ) {
        // D42: o quinhão é da PESSOA responsável do anúncio quando há uma
        // (com ou sem conta); sem responsável vale quem publicou. Merge por
        // favorecido (dois itens da mesma pessoa na mesma compra).
        // 2026-10-20: item de anúncio DO GRUPO não tem produtor — o subtotal
        // dele vai inteiro para o grupo (`grupo.proprios`), fora do rateio e
        // da porcentagem; nada dele entra em Repasses.
        const proprios: { post_id: string | null; subtotal: number }[] = [];
        // `postIds`: os anúncios que compõem cada favorecido (2026-10-20) — o
        // comprovante do lote marca "meu" por aqui, não pela dona atual.
        const porProdutor = new Map<string, { sellerId: string | null; pessoaId: string | null; subtotal: number; postIds: string[] }>();
        for (const p of produtoresInput) {
            if (grupoId && p.doGrupo) {
                const cur = proprios.find((x) => x.post_id === (p.postId ?? null));
                if (cur) cur.subtotal = Math.round((cur.subtotal + p.subtotal) * 100) / 100;
                else proprios.push({ post_id: p.postId ?? null, subtotal: Math.round(p.subtotal * 100) / 100 });
                continue;
            }
            const pessoaId = grupoId ? (p.pessoaId ?? null) : null;
            const key = pessoaId ? `p:${pessoaId}` : `u:${p.sellerId ?? ''}`;
            const cur = porProdutor.get(key) ?? { sellerId: p.sellerId, pessoaId, subtotal: 0, postIds: [] };
            cur.subtotal += p.subtotal;
            if (p.postId && !cur.postIds.includes(p.postId)) cur.postIds.push(p.postId);
            porProdutor.set(key, cur);
        }
        const pessoaIds = [...porProdutor.values()].map((e) => e.pessoaId).filter((x): x is string => !!x);
        const pessoas = pessoaIds.length
            ? await prisma.grupoPessoa.findMany({
                  where: { id: { in: pessoaIds } },
                  select: { id: true, nome: true, pix_key: true, usuario_id: true, usuario: { select: { pix_key: true, cpf: true, usuario_nomes: { orderBy: { timestamp: 'desc' as const }, take: 1, select: { nome: true } } } } },
              })
            : [];
        const pessoaById = new Map(pessoas.map((p) => [p.id, p]));
        const entradas = [...porProdutor.values()].map((e) => {
            const pessoa = e.pessoaId ? pessoaById.get(e.pessoaId) ?? null : null;
            return {
                // Com pessoa, o "id" (conta) é a conta VINCULADA à pessoa — nunca
                // quem publicou; sem conta fica null e o repasse é por pessoa_id.
                sellerId: pessoa ? pessoa.usuario_id : e.sellerId,
                pessoaId: pessoa ? pessoa.id : null,
                pessoa,
                subtotal: Math.round(e.subtotal * 100) / 100,
                postIds: e.postIds,
            };
        });
        // `subtotal` = o dos PRODUTORES (base da porcentagem e do rateio);
        // `proprio` = o dos anúncios do grupo; `subtotal_produtos` = a soma.
        const subtotal = Math.round(entradas.reduce((s, e) => s + e.subtotal, 0) * 100) / 100;
        const proprio = Math.round(proprios.reduce((s, e) => s + e.subtotal, 0) * 100) / 100;
        const subtotalProdutos = Math.round((subtotal + proprio) * 100) / 100;

        const [vendedoresConta, grupo] = await Promise.all([
            Promise.all(entradas.map((e) =>
                e.sellerId && !e.pessoa
                    ? prisma.usuario.findUnique({
                          where: { id: e.sellerId },
                          select: { pix_key: true, cpf: true },
                      })
                    : Promise.resolve(null),
            )),
            grupoId
                ? prisma.grupo.findUnique({
                      where: { id: grupoId },
                      select: {
                          pix_key: true,
                          cnpj: true,
                          grupo_commissions: {
                              orderBy: { created_at: 'desc' as const },
                              take: 1,
                              select: { commission_percent: true },
                          },
                      },
                  })
                : Promise.resolve(null),
        ]);

        // Chave/conta de cada favorecido: da pessoa (a própria chave, senão a
        // da conta vinculada) ou da conta de quem publicou.
        const vendedores = entradas.map((e, i) => e.pessoa
            ? {
                  pix_key: e.pessoa.pix_key ?? e.pessoa.usuario?.pix_key ?? null,
                  cpf: e.pessoa.usuario?.cpf ?? null,
              }
            : vendedoresConta[i]);

        const exigirPix = process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR !== 'false';
        // Venda do GRUPO: o dinheiro entra na conta do grupo e o repasse ao
        // produtor é interno (D42) — a chave dele não bloqueia a venda. Venda
        // pessoal: quem vende precisa de onde receber.
        for (let i = 0; i < entradas.length; i++) {
            if (exigirPix && !grupoId && entradas[i].sellerId && !vendedores[i]?.pix_key) {
                throw new ValidationError(
                    'Um dos vendedores ainda não configurou o recebimento (chave Pix). Avise-o para completar o cadastro.',
                );
            }
        }

        const grupoPct = grupo
            ? Math.min(Math.max(decToNum(grupo.grupo_commissions[0]?.commission_percent) ?? 0, 0), 100)
            : 0;
        // O grupo recebe dinheiro quando tem comissão OU quando há frete numa
        // venda grupo-branded (o frete é dele) — nos dois casos precisa de Pix.
        if (exigirPix && grupo && !grupo.pix_key && (grupoPct > 0 || proprio > 0 || (freteValor || 0) > 0)) {
            throw new ValidationError(
                'O grupo deste anúncio ainda não configurou a chave Pix para receber sua parte.',
            );
        }

        const frete = Math.round((freteValor || 0) * 100) / 100;
        const total = Math.round((subtotalProdutos + frete) * 100) / 100;
        // O frete vai para quem organiza a entrega: o GRUPO numa venda
        // grupo-branded, senão o produtor (único, nesse caso).
        const freteDoGrupo = Boolean(grupoId);
        // A comissão do grupo incide só sobre o SUBTOTAL dos produtos.
        const grupo_amount = Math.round((subtotal * (grupoPct / 100) + proprio + (freteDoGrupo ? frete : 0)) * 100) / 100;
        // O bolo dos produtores é o residual — as partes sempre somam o total.
        const produtores_total = Math.round((total - grupo_amount) * 100) / 100;
        // Rateio proporcional ao subtotal de cada produtor; o último leva o
        // residual de arredondamento para fechar o centavo.
        const produtor_amounts: number[] = [];
        let acumulado = 0;
        for (let i = 0; i < entradas.length; i++) {
            const amount = i === entradas.length - 1
                ? Math.round((produtores_total - acumulado) * 100) / 100
                : Math.round(produtores_total * (subtotal > 0 ? entradas[i].subtotal / subtotal : 1 / entradas.length) * 100) / 100;
            produtor_amounts.push(amount);
            acumulado = Math.round((acumulado + amount) * 100) / 100;
        }
        const produtor_amount = produtores_total;
        // seller_amount: tudo que quem vende recebe (produtores + grupo) — é o
        // total, porque a feirinha não fica com nada.
        const seller_amount = Math.round((produtores_total + grupo_amount) * 100) / 100;

        // Estimativa INFORMATIVA de impostos (MARKETPLACE_IMPOSTOS_PCT, default
        // 0): nada é retido — vendedores da feirinha são em geral produtores
        // rurais PF não contribuintes. Quando > 0, o valor é exibido como
        // "incluído na parte do produtor/grupo", nunca subtraído do total.
        const impostosPct = Math.min(Math.max(Number(process.env.MARKETPLACE_IMPOSTOS_PCT ?? 0) || 0, 0), 100);
        const impostos_amount = Math.round(subtotalProdutos * (impostosPct / 100) * 100) / 100;

        const unico = entradas.length === 1 ? entradas[0] : null;
        return {
            total,
            seller_amount,
            splits: {
                grupo_commission_pct: grupoPct,
                subtotal_produtos: subtotalProdutos,
                frete: frete > 0 ? { valor: frete, para: freteDoGrupo ? 'grupo' : 'produtor' } : null,
                // Informativo — nada é retido; estimativa incluída nos repasses.
                impostos: { pct: impostosPct, valor: impostos_amount, retido: false },
                // `produtor` mantido para consumidores antigos: presente só
                // quando há UM produtor; a forma canônica agora é `produtores`.
                produtor: unico
                    ? { id: unico.sellerId, pix_key: vendedores[0]?.pix_key ?? null, amount: produtor_amount }
                    : null,
                produtores: entradas.map((e, i) => ({
                    id: e.sellerId,
                    // D42: pessoa do grupo favorecida (com ou sem conta) + nome
                    // congelado, para o repasse saber a quem pagar mesmo sem conta.
                    pessoa_id: e.pessoaId,
                    nome: e.pessoa ? (e.pessoa.usuario?.usuario_nomes?.[0]?.nome ?? e.pessoa.nome) : null,
                    pix_key: vendedores[i]?.pix_key ?? null,
                    subtotal: e.subtotal,
                    amount: produtor_amounts[i],
                    // Anúncios deste favorecido na compra (2026-10-20): o destaque
                    // "meu" do comprovante do lote lê daqui, congelado — trocar a
                    // dona do anúncio depois não mexe no que já foi vendido.
                    post_ids: e.postIds,
                })),
                grupo: grupoId
                    // `proprio`/`proprios` (2026-10-20): o que veio de anúncios do
                    // grupo — sem produtor, sem repasse; por anúncio, para a
                    // visão Comissão não ratear isso como quinhão.
                    ? { id: grupoId, pix_key: grupo?.pix_key ?? null, amount: grupo_amount, proprio, proprios }
                    : null,
            },
        };
    }

    /**
     * A cobrança Pix de uma compra: BR Code estático direto para a chave de
     * quem organiza a venda — o GRUPO numa venda grupo-branded (é dele o
     * frete e o rateio interno), senão o produtor único. A plataforma nunca
     * recebe o dinheiro, então não há split executável: split_mode 'manual'
     * registra a divisão congelada em `splits` como informativa.
     *
     * Devolve também a pix_key a gravar no pagamento — a chave do favorecido
     * (o comprador paga NELA).
     */
    private static async criarCobrancaPix(
        split: Awaited<ReturnType<typeof CompraService.computeSplit>>,
        grupoId: string | null,
    ): Promise<{
        charge: { txid: string; pixCopiaCola: string; expiracaoSegundos: number; banco?: string | null };
        pix_key: string | null;
    }> {
        const chave = grupoId ? split.splits.grupo?.pix_key : split.splits.produtor?.pix_key;
        if (!chave) {
            // O gate do computeSplit não exige a chave do grupo quando a
            // comissão e o frete são zero — aqui ela é sempre necessária:
            // é para ela que o comprador vai transferir.
            throw new ValidationError(
                grupoId
                    ? 'O grupo deste anúncio ainda não configurou a chave Pix para receber pagamentos.'
                    : 'O vendedor ainda não configurou a chave Pix para receber pagamentos.',
            );
        }
        let nome: string | null = null;
        if (grupoId) {
            nome = (await fetchGrupoRefs([grupoId])).get(grupoId)?.nome ?? null;
        } else if (split.splits.produtor?.id) {
            const perfil = (await fetchUserProfiles([split.splits.produtor.id])).get(split.splits.produtor.id);
            nome = perfil?.nome ?? perfil?.username_slug ?? null;
        }
        // D123/D124 (2026-12-09): quem vende (grupo, ou pessoa em nome
        // próprio) tem a conta ligada por PIX_BANCO_* por quem fez o deploy —
        // a cobrança nasce no banco DELE (QR dinâmico) e a varredura confere
        // o pagamento sozinha. Se o banco não responder, `criarCobranca`
        // devolve null e o pedido cai no Pix estático abaixo: a venda não
        // para por causa do banco.
        const conta = PixBancoService.contaDe({ grupoId, usuarioId: grupoId ? null : split.splits.produtor?.id });
        if (conta) {
            const txid = PixManualService.newTxid();
            const expiracaoSegundos = 24 * 3600;
            const noBanco = await PixBancoService.criarCobranca(conta, {
                txid, valorCentavos: Math.round(split.total * 100), expiracaoSegundos,
                descricao: nome ? `Pedido na Feirinha - ${nome}` : 'Pedido na Feirinha',
            });
            if (noBanco) {
                return {
                    charge: { txid, pixCopiaCola: noBanco.pixCopiaCola, expiracaoSegundos, banco: 'bacen' },
                    pix_key: conta.chave,
                };
            }
        }
        // BR Code estático na chave do favorecido: o comprador paga no app do
        // banco dele e anexa o comprovante; quem vende confere e dá a baixa.
        const charge = PixManualService.criarCobranca({
            valorCentavos: Math.round(split.total * 100),
            chave,
            nome,
        });
        return { charge, pix_key: chave };
    }

    /**
     * Checkout a multi-variant cart. Items are grouped by seller (one compra
     * per seller). Within each seller-group, each cart line corresponds to
     * one variant, claimed atomically.
     */
    static async createFromCart(
        userId: string,
        cart: { produto_unidade_tipo_id: string; quantidade?: number | null }[],
        enderecoId?: string | null,
        fretes: FreteEscolha[] = [],
        grupoCompradorId: string | null = null,
        // Uso interno: segunda passada depois de um checkout simultâneo.
        retentativa = false,
    ): Promise<Awaited<ReturnType<typeof CompraService.getById>>[]> {
        if (!Array.isArray(cart) || cart.length === 0) throw new ValidationError('Carrinho vazio');
        // Compra EM NOME DO GRUPO (CNPJ): ato explícito — o id vem do body,
        // nunca do header de lente. Quem clica precisa de compras/gerenciar
        // no grupo; o grupo precisa de CNPJ; o endereço é do grupo.
        const grupoComprador = grupoCompradorId ? await this.resolverGrupoComprador(userId, grupoCompradorId) : null;
        // Endereço obrigatório: mesmo sem escolha de frete a compra é uma
        // retirada combinada, e retirada só vale na área que o vendedor
        // atende — sem destino não dá para conferir isso (ver `create`).
        if (!enderecoId) {
            throw new ValidationError(
                fretes.length > 0
                    ? 'Escolha um endereço de entrega para calcular o frete'
                    : 'Escolha um endereço para conferirmos se os vendedores atendem sua região',
            );
        }
        if (!grupoComprador) await assertEnderecoOwned(userId, enderecoId);
        // Mesmo em compra pelo grupo: quem clica é quem o vendedor vai chamar.
        await assertCompradorTemNome(userId);
        await assertCompradorTemWhatsapp(userId);
        // CPF só na compra pessoal: em nome do grupo o documento é o CNPJ.
        const cpfComprador = grupoComprador ? null : await cpfDoCompradorExigido(userId);

        // Merge duplicate cart lines for the same variant by summing quantities.
        const merged = new Map<string, number>();
        for (const it of cart) {
            const qty = it.quantidade ?? 1;
            if (!Number.isInteger(qty) || qty < 1) throw new ValidationError('Quantidade inválida');
            merged.set(it.produto_unidade_tipo_id, (merged.get(it.produto_unidade_tipo_id) ?? 0) + qty);
        }
        for (const total of merged.values()) {
            if (total > CompraService.QUANTIDADE_MAX_POR_ITEM) throw new ValidationError('Quantidade inválida');
        }
        const tipoIds = [...merged.keys()];
        const tipos = await prisma.produtoUnidadeTipo.findMany({
            where: { id: { in: tipoIds } },
            select: {
                id: true,
                ativo: true,
                deleted_at: true,
                quantidade_por_unidade: true,
                rotulo: true,
                produto: {
                    select: {
                        id: true,
                        ativo: true,
                        aprovado_em: true,
                        usuario_vendedor_id: true,
                        grupo_vendedor_id: true,
                        responsavel_pessoa_id: true,
                        do_grupo: true,
                        enviavel_correios: true,
                        peso_gramas: true,
                        altura_cm: true,
                        largura_cm: true,
                        comprimento_cm: true,
                        titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                        descricoes: { orderBy: { created_at: 'desc' }, take: 1, select: { descricao: true } },
                    },
                },
                unidade: { select: { unidade: true } },
                precos: { orderBy: { created_at: 'desc' }, take: 1, select: { preco_unitario: true } },
            },
        });
        const byId = new Map(tipos.map((t) => [t.id, t]));

        for (const id of tipoIds) {
            const t = byId.get(id);
            if (!t || t.deleted_at || !t.ativo) throw new NotFoundError('Variante');
            if (!t.produto.ativo) throw new ValidationError('Produto indisponível');
            // Mesma regra da compra avulsa: anúncio de grupo de volta à fila
            // de aprovação não fecha compra, mesmo já estando no carrinho.
            if (t.produto.grupo_vendedor_id && !t.produto.aprovado_em) {
                const titulo = t.produto.titulos?.[0]?.titulo ?? 'Produto';
                throw new ValidationError(`“${titulo}” aguarda a aprovação do grupo e não está à venda no momento`);
            }
            // D48: mesma trava da compra avulsa — grupo em atraso não vende.
            if (t.produto.grupo_vendedor_id && (await GrupoRepasseService.emAtraso(t.produto.grupo_vendedor_id))) {
                const titulo = t.produto.titulos?.[0]?.titulo ?? 'Produto';
                throw new ValidationError(`“${titulo}” está suspenso no momento: o grupo vendedor tem repasses pendentes com quem produziu`);
            }
            // D93: mesma trava da compra avulsa — mensalidade suspensa não recebe pedido novo.
            if (await MensalidadeService.vendaSuspensa(t.produto)) {
                const titulo = t.produto.titulos?.[0]?.titulo ?? 'Produto';
                throw new ValidationError(`“${titulo}” não está recebendo pedidos no momento`);
            }
            // F9: mesma trava da compra avulsa — vendedor suspenso pela moderação.
            if (await UsuarioSuspensaoService.estaSuspenso(t.produto.usuario_vendedor_id)
                || await GrupoSuspensaoService.estaSuspenso(t.produto.grupo_vendedor_id)) {
                const titulo = t.produto.titulos?.[0]?.titulo ?? 'Produto';
                throw new ValidationError(`“${titulo}” não está recebendo pedidos no momento`);
            }
            if (t.produto.usuario_vendedor_id === userId) {
                throw new ValidationError('Você não pode comprar seu próprio produto');
            }
            const preco = decToNum(t.precos?.[0]?.preco_unitario);
            if (preco == null || preco <= 0) throw new ValidationError('Variante sem preço definido');
        }
        // D56: quarentena de compra (conta) e bloqueio pelo vendedor (por lado).
        await this.assertCompradorPodeComprar(userId);
        // Uma checagem por VENDEDOR distinto, não por linha do carrinho.
        const ladosVistos = new Set<string>();
        for (const id of tipoIds) {
            const pr = byId.get(id)!.produto;
            const lado = `${pr.usuario_vendedor_id ?? ''}|${pr.grupo_vendedor_id ?? ''}`;
            if (ladosVistos.has(lado)) continue;
            ladosVistos.add(lado);
            await this.assertNaoBloqueado(userId, { usuario_vendedor_id: pr.usuario_vendedor_id, grupo_vendedor_id: pr.grupo_vendedor_id });
        }
        if (grupoComprador) {
            await this.assertItensCompraveisPeloGrupo(
                grupoComprador.id,
                tipoIds.map((id) => {
                    const p = byId.get(id)!.produto;
                    return { usuario_vendedor_id: p.usuario_vendedor_id, grupo_vendedor_id: p.grupo_vendedor_id, titulo: p.titulos?.[0]?.titulo ?? 'Produto' };
                }),
            );
        }

        // Partition: anúncios grupo-branded agrupam pelo GRUPO — itens de
        // produtores diferentes do mesmo grupo fecham numa compra só (um
        // pagamento, um frete: a entrega é do grupo), com o split
        // discriminando a parte de cada produtor. Anúncios pessoais agrupam
        // pelo vendedor, e nunca compartilham cobrança com os do grupo.
        const groups = new Map<string, { grupoId: string | null; ids: string[] }>();
        for (const id of tipoIds) {
            const p = byId.get(id)!.produto;
            const key = p.grupo_vendedor_id ? `g:${p.grupo_vendedor_id}` : `u:${p.usuario_vendedor_id ?? ''}`;
            const g = groups.get(key) ?? { grupoId: p.grupo_vendedor_id, ids: [] };
            g.ids.push(id);
            groups.set(key, g);
        }
        // Venda grupo-branded casa só pelo grupo (o usuario do aval é NULL);
        // venda pessoal casa pelo vendedor.
        const escolhaDe = (sellerId: string | null, grupoId: string | null) =>
            fretes.find((f) =>
                grupoId
                    ? (f.grupo_vendedor_id ?? null) === grupoId
                    : (f.grupo_vendedor_id ?? null) === null &&
                      (f.usuario_vendedor_id ?? null) === (sellerId ?? null),
            ) ?? null;

        // D55 — modo manual: "Finalizar com PIX" de novo para as MESMAS linhas
        // (mesmo endereço, mesmo frete, mesma lente) devolve a reserva aberta
        // que já existe, com o mesmo Pix — a pessoa só fechou o modal e voltou.
        // Se as linhas mudaram (quantidade, item a mais ou a menos), a reserva
        // antiga é cancelada na transação abaixo (unidades voltam) e nasce uma
        // nova. Sem isso, cada reabertura do carrinho geraria um Pix e uma
        // reserva a mais do mesmo pedido.
        const reutilizadas: string[] = [];
        const substituidas: string[] = [];
        const gruposParaCriar = [...groups.entries()].map(([key, g]) => ({
            grupoId: g.grupoId,
            ids: g.ids,
            sellerKeyId: key.startsWith('u:') ? key.slice(2) || null : null,
        }));
        {
            const abertas = await prisma.compra.findMany({
                where: { ...this.reservaAbertaWhere(userId), itens: { some: { produto_unidade_tipo_id: { in: tipoIds } } } },
                select: {
                    id: true, endereco_id: true, grupo_comprador_id: true, frete_metodo: true,
                    pagamento: { select: { expires_at: true } },
                    itens: { select: { produto_unidade_tipo_id: true, quantidade: true } },
                },
            });
            const agora = Date.now();
            for (const aberta of abertas) {
                const linhas = new Map(aberta.itens.map((i) => [i.produto_unidade_tipo_id, i.quantidade]));
                const idx = gruposParaCriar.findIndex((g) => g.ids.some((id) => linhas.has(id)));
                const g = idx >= 0 ? gruposParaCriar[idx] : null;
                const metodoPedido = g ? (escolhaDe(g.grupoId ? null : g.sellerKeyId, g.grupoId)?.metodo ?? 'retirada') : null;
                const igual = !!g
                    && g.ids.length === linhas.size
                    && g.ids.every((id) => linhas.get(id) === merged.get(id))
                    && (aberta.endereco_id ?? null) === (enderecoId ?? null)
                    && (aberta.grupo_comprador_id ?? null) === (grupoComprador?.id ?? null)
                    && (aberta.frete_metodo ?? 'retirada') === metodoPedido
                    && !!aberta.pagamento?.expires_at && aberta.pagamento.expires_at.getTime() > agora;
                if (igual) {
                    reutilizadas.push(aberta.id);
                    gruposParaCriar.splice(idx, 1);
                } else {
                    substituidas.push(aberta.id);
                }
            }
        }
        // Um pedido por grupo de venda: é isso que este checkout vai abrir.
        await this.assertLimitePedidosPendentes(userId, gruposParaCriar.length, substituidas);
        if (gruposParaCriar.length === 0 && substituidas.length === 0) {
            return Promise.all(reutilizadas.map((id) => this.getById(id, userId)));
        }

        // Destino resolvido uma vez — vale para TODOS os grupos de venda, com
        // ou sem escolha de frete (o default é retirada, que também é aferida
        // contra a área atendida).
        const destino = await FreteService.destinoDoComprador(userId, enderecoId, grupoComprador?.id ?? null);

        const plans: Array<{
            sellerId: string | null;
            grupoId: string | null;
            total: number;
            frete: { metodo: string; valor: number; servico: string; prazo_dias: number | null; me_servico_id?: number | null; coleta?: boolean | null; distancia_km?: number | null; seguro?: boolean | null } | null;
            itens: {
                tipo: typeof tipos[number];
                quantidade: number;
                preco: number;
            }[];
            split: Awaited<ReturnType<typeof CompraService.computeSplit>>;
            charge: { txid: string; pixCopiaCola: string; expiracaoSegundos: number; banco?: string | null };
            pix_key: string | null;
            emitente: Awaited<ReturnType<typeof FiscalService.snapshotEmitente>>;
        }> = [];
        for (const { grupoId, ids: groupIds } of gruposParaCriar) {
            const itens = groupIds.map((id) => {
                const t = byId.get(id)!;
                const preco = decToNum(t.precos[0].preco_unitario)!;
                return { tipo: t, quantidade: merged.get(id)!, preco };
            });

            // Subtotal por PRODUTOR — alimenta o split discriminado. Numa
            // compra de grupo pode haver vários; em compra pessoal, um só.
            const produtores = itens.map((i) => ({
                sellerId: i.tipo.produto.usuario_vendedor_id,
                pessoaId: i.tipo.produto.responsavel_pessoa_id,
                subtotal: Math.round(i.preco * i.quantidade * 100) / 100,
                // 2026-10-20: anúncio do grupo — sem produtor no split.
                doGrupo: i.tipo.produto.do_grupo,
                postId: i.tipo.produto.id,
            }));
            // usuario_vendedor_id da compra: o produtor quando é um só; NULL
            // numa compra de grupo multi-produtor (o "vendedor" é o grupo).
            const distintos = [...new Set(produtores.map((p) => p.sellerId).filter(Boolean))];
            const sellerId = distintos.length === 1 ? (distintos[0] as string) : null;

            // Frete deste grupo de venda. Sem escolha explícita o pedido é a
            // retirada combinada com o vendedor — resolvida do mesmo jeito,
            // para que a área atendida seja conferida também aí. Grupos de
            // venda grupo-branded casam a escolha pelo grupoId (o FreteService
            // avalia com usuario_vendedor_id NULL nesses casos).
            const escolha = escolhaDe(grupoId ? null : sellerId, grupoId);
            const frete: typeof plans[number]['frete'] = await FreteService.resolverEscolha(
                grupoId ? null : sellerId, grupoId,
                itens.map((i) => FreteService.itemAvaliado({
                    id: i.tipo.id,
                    quantidade: i.quantidade,
                    titulo: i.tipo.produto.titulos?.[0]?.titulo ?? null,
                    preco: Number(i.preco),
                    produto: i.tipo.produto,
                })),
                destino,
                escolha?.metodo ?? 'retirada',
            );

            const split = await this.computeSplit(produtores, grupoId, frete?.valor ?? 0);
            const { charge, pix_key } = await this.criarCobrancaPix(split, grupoId);
            // Snapshot do emitente esperado: o grupo (grupo-branded) ou o produtor.
            const emitente = await FiscalService.snapshotEmitente(grupoId ? null : sellerId, grupoId);
            plans.push({ sellerId, grupoId, total: split.total, frete, itens, split, charge, pix_key, emitente });
        }

        const planejadas = new Set([...reutilizadas, ...substituidas]);
        let createdIds: string[];
        try {
        createdIds = await prisma.$transaction(async (tx) => {
            const out: string[] = [];
            // Fila por comprador. Todo o plano acima (o que reaproveitar, o
            // que substituir, o que criar) foi montado com uma leitura feita
            // FORA da transação. Com a linha travada, relemos as reservas
            // abertas: se não são as mesmas, outro checkout desta pessoa
            // terminou no meio do caminho e o plano está velho. Desfaz e
            // refaz do começo (a segunda passada encontra a reserva do
            // primeiro e a reaproveita, em vez de abrir um Pix a mais).
            await this.travarComprador(tx, userId);
            const agoraAbertas = await tx.compra.findMany({
                where: { ...this.reservaAbertaWhere(userId), itens: { some: { produto_unidade_tipo_id: { in: tipoIds } } } },
                select: { id: true },
            });
            if (agoraAbertas.length !== planejadas.size || agoraAbertas.some((a) => !planejadas.has(a.id))) {
                throw new CheckoutSimultaneo();
            }
            await this.assertLimitePedidosPendentes(userId, plans.length, substituidas, tx);
            // D55: reservas abertas cujas linhas mudaram saem primeiro, para as
            // unidades voltarem a 'disponivel' antes do claim das novas. Ator =
            // o próprio comprador (foi o carrinho dele que mudou); sem aviso a
            // ninguém — o vendedor não tinha nada a fazer com uma reserva sem
            // comprovante.
            for (const id of substituidas) {
                // Mesma regra de cancelarReservasAbertasDoCarrinho: só sai a
                // reserva que continua aberta neste instante.
                const { count } = await tx.compra.updateMany({ where: { id, ...this.reservaAbertaWhere(userId) }, data: { status: 'cancelado' } });
                if (count === 0) continue;
                await this.logEvento(tx, id, 'pending', 'cancelado', 'cancelar', userId, 'Pix refeito a partir do carrinho — as linhas do pedido mudaram', null, grupoComprador?.id ?? null);
                const antigos = await tx.compraProduto.findMany({ where: { compra_id: id }, select: { id: true } });
                for (const it of antigos) {
                    await transitionCompraProdutoUnits(tx, it.id, ['reservado'], 'disponivel');
                }
            }
            for (const plan of plans) {
                const c = await tx.compra.create({
                    data: {
                        usuario_comprador_id: userId,
                        usuario_vendedor_id: plan.sellerId,
                        grupo_vendedor_id: plan.grupoId,
                        status: 'pending',
                        payment_method: 'pix',
                        total_amount: plan.total,
                        endereco_id: enderecoId || null,
                        frete_metodo: plan.frete?.metodo ?? null,
                        frete_valor: plan.frete?.valor ?? null,
                        frete_servico: plan.frete?.servico ?? null,
                        frete_prazo_dias: plan.frete?.prazo_dias ?? null,
                        frete_me_servico_id: plan.frete?.me_servico_id ?? null,
                        frete_coleta: plan.frete?.coleta ?? null,
                        frete_seguro: plan.frete?.metodo === 'correios' ? (plan.frete.seguro ?? null) : null,
                        frete_distancia_km: plan.frete?.distancia_km ?? null,
                        ...plan.emitente,
                        // Comprador de registro em compra de grupo: snapshot do
                        // destinatário da nota (CNPJ + razão social).
                        ...(grupoComprador ? {
                            grupo_comprador_id: grupoComprador.id,
                            comprador_documento: grupoComprador.cnpj,
                            comprador_razao_social: grupoComprador.razao_social,
                        } : { comprador_documento: cpfComprador }),
                    },
                    select: { id: true },
                });
                await this.logEvento(tx, c.id, null, 'pending', 'criar', userId, null, null, grupoComprador?.id ?? null);
                for (const item of plan.itens) {
                    const unitIds = await claimUnits(tx, item.tipo.id, item.quantidade, userId);
                    if (unitIds.length < item.quantidade) {
                        throw new ConflictError('Quantidade indisponível em estoque');
                    }
                    const cp = await tx.compraProduto.create({
                        data: {
                            compra_id: c.id,
                            post_id: item.tipo.produto.id,
                            produto_unidade_tipo_id: item.tipo.id,
                            quantidade: item.quantidade,
                            preco_unitario_snapshot: item.preco,
                            quantidade_por_unidade_snapshot: item.tipo.quantidade_por_unidade,
                            titulo_snapshot: item.tipo.produto.titulos?.[0]?.titulo ?? 'Produto',
                            descricao_snapshot: item.tipo.produto.descricoes?.[0]?.descricao ?? null,
                            unidade_snapshot: item.tipo.unidade?.unidade ?? null,
                            rotulo_snapshot: item.tipo.rotulo,
                        },
                        select: { id: true },
                    });
                    await linkUnitsToCompraProduto(tx, unitIds, cp.id);
                }
                await tx.pagamentoPix.create({
                    data: {
                        compra_id: c.id,
                        pix_key: plan.pix_key,
                        pix_amount: plan.total,
                        pix_status: 'pending',
                        txid: plan.charge.txid,
                        cobranca_banco: plan.charge.banco ?? null,
                        qr_code_text: plan.charge.pixCopiaCola,
                        expires_at: new Date(Date.now() + plan.charge.expiracaoSegundos * 1000),
                        seller_amount: plan.split.seller_amount,
                        splits: plan.split.splits,
                        split_mode: 'manual',
                    },
                });
                out.push(c.id);
            }
            // Pedido fechado (PSP): as linhas que viraram compra saem do
            // carrinho (D55): as linhas FICAM — o pedido ainda é carrinho até
            // o comprovante entrar (anexarComprovante) ou o vendedor dar a
            // baixa (markPaidByTxid) — e a reserva aberta é reaproveitada ou
            // substituída acima, então não há segundo Pix do mesmo pedido.
            return out;
        });
        } catch (e) {
            if (!(e instanceof CheckoutSimultaneo)) throw e;
            if (retentativa) throw new ConflictError('Seu carrinho mudou agora há pouco — confira e finalize de novo');
            return this.createFromCart(userId, cart, enderecoId, fretes, grupoCompradorId, true);
        }

        // createdIds segue a ordem de `plans` (um push por plano, na mesma
        // iteração). Fora da transação, best-effort — ver arquivarQrCobranca.
        await Promise.all(createdIds.map((id, i) => this.arquivarQrCobranca(id, plans[i]?.charge.pixCopiaCola)));
        return Promise.all([...createdIds, ...reutilizadas].map((id) => this.getById(id, userId)));
    }

    static async getById(id: string, userId: string) {
        const c = await prisma.compra.findUnique({ where: { id }, select: compraSelect });
        if (!c) throw new NotFoundError('Pedido');
        // `podeEntregar` (not `isSellerParty`) so a member holding only the
        // `entrega_<metodo> / entregar` grant can read the order they just
        // checked out — marcarEntregue returns this very payload.
        if (
            !(await this.podeAtuarComoComprador(c, userId, 'visualizar')) &&
            !(await this.podeEntregar(
                { id: c.id, usuario_vendedor_id: c.usuario_vendedor_id, grupo_vendedor_id: c.grupo_vendedor_id, frete_metodo: c.frete_metodo },
                userId,
            )) &&
            // ALT-5 (2026-12-12): quem cuida do financeiro do grupo dá a baixa
            // do Pix, então precisa conseguir abrir o pedido que confirmou.
            !(c.grupo_vendedor_id && (await GrupoAuthService.hasGrupoGrant(userId, c.grupo_vendedor_id, 'financeiro', 'gerenciar')))
        ) {
            throw new ForbiddenError('Você não tem acesso a este pedido');
        }
        // Lado comprador puro (não é parte vendedora): numa venda de grupo a
        // história sai com o grupo como ator — ver toCompra.
        const ladoComprador = !(await this.isSellerParty(c, userId)) && (await this.podeAtuarComoComprador(c, userId, 'visualizar'));
        return toCompra(c, undefined, { ladoComprador });
    }

    /**
     * Minhas compras (sem lente): só as compras PESSOAIS de quem pede —
     * `grupo_comprador_id IS NULL`. Sob a lente (`grupoId`, já autorizado por
     * compras/visualizar no controller): só as compras EM NOME daquele grupo.
     * Nunca união — a compra do grupo não aparece na lista pessoal de quem
     * clicou.
     */
    static async listMine(userId: string, grupoId: string | null = null) {
        const rows = await prisma.compra.findMany({
            where: grupoId ? { grupo_comprador_id: grupoId } : { usuario_comprador_id: userId, grupo_comprador_id: null },
            orderBy: { timestamp: 'desc' },
            select: compraSelect,
        });
        const ctx = await buildCompraCtx(rows);
        return Promise.all(rows.map((r) => toCompra(r, ctx, { ladoComprador: true })));
    }

    /** Pedido ENCERRADO: não muda mais sozinho nem pede ação de ninguém. */
    private static readonly STATUS_ENCERRADO = ['entregue', 'cancelado', 'reembolsado'];

    /**
     * Recorte de uma lista de pedidos por período, para a tela não baixar o
     * histórico inteiro a cada abertura. Entram:
     *   • os pedidos feitos a partir de `desde`;
     *   • TODO pedido ainda em andamento, de qualquer data (pede ação de
     *     alguém: pagar, conferir, entregar, devolver);
     *   • o pedido `incluir`, se houver (o que um aviso mandou abrir).
     * `mais_antigos` diz quantos encerrados ficaram de fora — a tela usa para
     * oferecer "Tudo" em vez de abrir num vazio.
     */
    private static recorteWhere(base: Prisma.CompraWhereInput, desde: Date, incluir: string | null): { dentro: Prisma.CompraWhereInput; fora: Prisma.CompraWhereInput } {
        const dentroDoRecorte: Prisma.CompraWhereInput[] = [
            { timestamp: { gte: desde } },
            { status: { notIn: CompraService.STATUS_ENCERRADO } },
            ...(incluir ? [{ id: incluir }] : []),
        ];
        return {
            dentro: { AND: [base, { OR: dentroDoRecorte }] },
            fora: { AND: [base, { NOT: { OR: dentroDoRecorte } }] },
        };
    }

    /**
     * "Compras feitas" por período (ver recorteWhere). Além dos pedidos do
     * recorte, devolve `produtos_comprados`: os anúncios que a pessoa já
     * comprou em QUALQUER data (pedido não cancelado) — é o que libera a nota
     * no card do produto, e não pode depender do período carregado.
     */
    static async listMineRecorte(userId: string, grupoId: string | null, desde: Date, incluir: string | null = null) {
        const base: Prisma.CompraWhereInput = grupoId ? { grupo_comprador_id: grupoId } : { usuario_comprador_id: userId, grupo_comprador_id: null };
        const { dentro, fora } = this.recorteWhere(base, desde, incluir);
        const [rows, mais_antigos, comprados] = await Promise.all([
            prisma.compra.findMany({ where: dentro, orderBy: { timestamp: 'desc' }, select: compraSelect }),
            prisma.compra.count({ where: fora }),
            prisma.compraProduto.findMany({ where: { compra: { AND: [base, { status: { not: 'cancelado' } }] } }, distinct: ['post_id'], select: { post_id: true } }),
        ]);
        const ctx = await buildCompraCtx(rows);
        return {
            itens: await Promise.all(rows.map((r) => toCompra(r, ctx, { ladoComprador: true }))),
            mais_antigos,
            produtos_comprados: comprados.map((c) => c.post_id),
        };
    }

    // ── Compra em nome do grupo ─────────────────────────────────────────────

    /**
     * Resolve o grupo comprador do checkout: grant `compras/gerenciar` de quem
     * clica (403), grupo existente com CNPJ válido (422). Devolve o snapshot
     * do destinatário da nota.
     */
    private static async resolverGrupoComprador(userId: string, grupoId: string): Promise<{ id: string; cnpj: string; razao_social: string }> {
        // Desligada para o lançamento (2026-11-28) — ver ./recursos.ts.
        if (!compraPorGrupoAtiva()) throw new ForbiddenError(COMPRA_POR_GRUPO_DESLIGADA);
        const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true, cnpj: true, razao_social: true, grupo_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } });
        if (!g) throw new NotFoundError('Grupo');
        if (!(await GrupoAuthService.hasGrupoGrant(userId, grupoId, 'compras', 'gerenciar'))) {
            throw new ForbiddenError('Você não tem permissão para comprar em nome deste grupo (compras / gerenciar)');
        }
        const cnpj = somenteDigitos(g.cnpj);
        if (cnpj.length !== 14) throw new ValidationError('Este grupo não tem CNPJ cadastrado — a compra em nome do grupo exige CNPJ (cadastro fiscal do grupo)');
        return { id: g.id, cnpj, razao_social: (g.razao_social ?? g.grupo_nomes?.[0]?.nome ?? '').slice(0, 120) };
    }

    /**
     * Regras dos itens numa compra em nome do grupo:
     *   • AUTO-COMPRA: nenhum anúncio do próprio grupo, e nenhum produtor que
     *     seja membro do grupo vendendo pessoalmente — "um grupo não compra de
     *     si mesmo" (a nota seria do grupo para o grupo);
     *   • vendedor INFORMAL (nao_contribuinte) não emite nota — comprador CNPJ
     *     precisa de nota, então o item é recusado com a lista.
     */
    private static async assertItensCompraveisPeloGrupo(
        grupoId: string,
        itens: { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null; titulo: string }[],
    ): Promise<void> {
        if (itens.some((i) => i.grupo_vendedor_id === grupoId)) {
            throw new ValidationError('Um grupo não pode comprar de si mesmo');
        }
        const produtores = [...new Set(itens.map((i) => i.usuario_vendedor_id).filter((x): x is string => !!x))];
        for (const p of produtores) {
            if (await GrupoAuthService.isMembro(p, grupoId)) {
                throw new ValidationError('Um grupo não pode comprar de si mesmo — um dos produtos é de um membro do grupo');
            }
        }
        const perfis = await FiscalService.fetchIdentidadesPublicas(produtores, itens.map((i) => i.grupo_vendedor_id));
        const informais = itens.filter((i) => {
            const perfil = i.grupo_vendedor_id
                ? perfis.grupos.get(i.grupo_vendedor_id)?.perfil_fiscal
                : perfis.usuarios.get(i.usuario_vendedor_id ?? '')?.perfil_fiscal;
            return (perfil ?? 'nao_contribuinte') === 'nao_contribuinte';
        });
        if (informais.length) {
            const lista = [...new Set(informais.map((i) => i.titulo))].join(', ');
            throw new ValidationError(`Compra em nome do grupo precisa de nota fiscal, e estes itens são de vendedor que não emite nota: ${lista}. Remova-os ou compre como pessoa.`);
        }
    }

    /**
     * Minhas Vendas, lente pessoal (2026-11-19): as vendas de grupo NÃO entram
     * na lista pessoal (ver a partição em listSales), então quem produz para
     * um grupo não via, fora da lente, que tinha o que colher para ele. Isto
     * devolve, por grupo em que a pessoa vê as vendas (`produtos / visualizar`),
     * quantos pedidos têm item DELA esperando: `colher` = pago e ainda não
     * separado; `aguardando` = comprovante enviado, baixa ainda não dada.
     * "Dela" = a produtora congelada no item; pedido antigo sem esse dado cai
     * em quem publicou — a mesma regra da lista "Para colher e separar".
     * Só grupos com algo pendente voltam.
     */
    static async pendenciasColheitaPorGrupo(userId: string): Promise<Array<{ grupo_id: string; nome: string; colher: number; aguardando: number }>> {
        const grupos = await prisma.grupo.findMany({
            where: {
                OR: [
                    { created_by: userId },
                    { grupo_funcionalidades: { some: { usuario_id: userId, deleted_at: null, accepted_at: { not: null } } } },
                ],
            },
            select: { id: true },
        });
        const out: Array<{ grupo_id: string; nome: string; colher: number; aguardando: number }> = [];
        for (const g of grupos) {
            if (!(await GrupoAuthService.hasGrupoGrant(userId, g.id, 'produtos', 'visualizar'))) continue;
            // Mesma partição de listSales sob a lente: pedidos com anúncio do grupo.
            const postIds = (await prisma.produtoVenda.findMany({ where: { grupo_vendedor_id: g.id }, select: { id: true } })).map((p) => p.id);
            if (!postIds.length) continue;
            const rows = await prisma.compra.findMany({
                where: {
                    status: { in: ['pago', 'pending'] },
                    itens: { some: { post_id: { in: postIds } } },
                    NOT: this.reservaAbertaSemCompradorWhere(),
                },
                select: compraSelect,
            });
            if (!rows.length) continue;
            const ctx = await buildCompraCtx(rows);
            const vendas = await Promise.all(rows.map((r) => toCompra(r, ctx)));
            let colher = 0;
            let aguardando = 0;
            for (const v of vendas) {
                const fase = v.status === 'pago' ? 'colher' : (v.status === 'pending' && v.pix?.comprovante ? 'aguardando' : null);
                if (!fase) continue;
                const meu = (v.itens as Array<{ produtora?: { usuario_id: string | null } | null; vendedor?: { id: string } | null }>)
                    .some((i) => (i.produtora ? i.produtora.usuario_id === userId : i.vendedor?.id === userId));
                if (!meu) continue;
                if (fase === 'colher') colher += 1; else aguardando += 1;
            }
            if (colher || aguardando) out.push({ grupo_id: g.id, nome: vendas.find((v) => v.grupo_vendedor?.nome)?.grupo_vendedor?.nome ?? 'Grupo', colher, aguardando });
        }
        return out.sort((a, b) => b.colher - a.colher || a.nome.localeCompare(b.nome, 'pt-BR'));
    }

    static async listSales(userId: string, grupoId?: string | null): Promise<Awaited<ReturnType<typeof toCompra>>[]>;
    static async listSales(userId: string, grupoId: string | null, recorte: { desde: Date; incluir?: string | null }): Promise<{ itens: Awaited<ReturnType<typeof toCompra>>[]; mais_antigos: number; primeira_em: Date | null }>;
    static async listSales(userId: string, grupoId: string | null = null, recorte?: { desde: Date; incluir?: string | null }) {
        // Lens partition (mirrors the finance resumo): grupo context lists
        // only sales that include the grupo's listings; personal context lists
        // the user's sales EXCLUDING those — a member's individual products
        // never appear in the grupo's "Vendas feitas" and vice-versa.
        const partition = await this.particaoDeVendas(userId, grupoId);
        // 2026-10-26: uma reserva aberta (pedido pendente sem comprovante)
        // ainda é CARRINHO do comprador (D55) — ele pode tirar o item e
        // nunca pagar. Só vira "venda" para quem vende quando o comprovante
        // entra (ou o vendedor dá a baixa). Antes aparecia em Vendas feitas
        // como "aguardando comprovante" e confundia: a venda não existia.
        const base: Prisma.CompraWhereInput = { ...partition, NOT: this.reservaAbertaSemCompradorWhere() };
        if (!recorte) {
            const rows = await prisma.compra.findMany({ where: base, orderBy: { timestamp: 'desc' }, select: compraSelect });
            const ctx = await buildCompraCtx(rows);
            return Promise.all(rows.map((r) => toCompra(r, ctx)));
        }
        // Por período (ver recorteWhere). `primeira_em` é a data da venda mais
        // antiga de todas: o CSV "desde o começo" precisa dela mesmo quando a
        // tela só carregou os últimos dias.
        const { dentro, fora } = this.recorteWhere(base, recorte.desde, recorte.incluir ?? null);
        const [rows, mais_antigos, primeira] = await Promise.all([
            prisma.compra.findMany({ where: dentro, orderBy: { timestamp: 'desc' }, select: compraSelect }),
            prisma.compra.count({ where: fora }),
            prisma.compra.aggregate({ where: base, _min: { timestamp: true } }),
        ]);
        const ctx = await buildCompraCtx(rows);
        return {
            itens: await Promise.all(rows.map((r) => toCompra(r, ctx))),
            mais_antigos,
            primeira_em: primeira._min.timestamp,
        };
    }

    /**
     * De quem são as vendas: sob a lente, as que têm anúncio do grupo; no
     * contexto pessoal, as da pessoa SEM anúncio de grupo. Mesma partição de
     * Vendas feitas (listSales).
     */
    private static async particaoDeVendas(userId: string, grupoId: string | null): Promise<Prisma.CompraWhereInput> {
        const grupoPosts = await prisma.produtoVenda.findMany({
            where: grupoId
                ? { grupo_vendedor_id: grupoId }
                : { usuario_vendedor_id: userId, grupo_vendedor_id: { not: null } },
            select: { id: true },
        });
        const grupoPostIds = grupoPosts.map((p) => p.id);
        return grupoId
            ? { itens: { some: { post_id: { in: grupoPostIds } } } }
            : {
                usuario_vendedor_id: userId,
                ...(grupoPostIds.length
                    ? { itens: { none: { post_id: { in: grupoPostIds } } } }
                    : {}),
            };
    }

    /**
     * Há venda esperando alguma ação de quem vende? (2026-12-07) Comprovante
     * a conferir, pedido pago a separar, conferir ou entregar, devolução
     * pedida. Reserva aberta sem comprovante não conta: ainda é carrinho de
     * quem compra. Usado para decidir em que tela o aplicativo abre.
     */
    static async temVendaPendente(userId: string, grupoId: string | null): Promise<boolean> {
        const n = await prisma.compra.count({
            where: {
                ...(await this.particaoDeVendas(userId, grupoId)),
                status: { in: ['pending', ...CompraService.AGUARDANDO_ENTREGA, 'devolucao_solicitada'] },
                NOT: this.reservaAbertaSemCompradorWhere(),
            },
            take: 1,
        });
        return n > 0;
    }

    /** Paid orders still awaiting their hand-off to the buyer. */
    private static readonly AGUARDANDO_ENTREGA = ['pago', 'separado', 'conferido'];

    /**
     * De quais estados cada etapa do workflow do vendedor pode partir. Tudo
     * exige pedido PAGO; nada parte de 'entregue' (a entrega não se desfaz nem
     * se repete) nem de 'pending'. Conferida por `transicionar`.
     */
    private static readonly ORIGENS_DA_ETAPA: Record<string, readonly string[]> = {
        separar:  ['pago'],
        conferir: ['pago', 'separado'],
        entregar: ['pago', 'separado', 'conferido'],
        reverter: ['separado', 'conferido'],
    };

    /** Funcionalidade que autoriza o hand-off de cada método de entrega. */
    static readonly ENTREGA_FUNCIONALIDADE: Record<FreteMetodo, string> = {
        local: 'entrega_local',
        correios: 'entrega_correios',
        retirada: 'entrega_retirada',
    };

    /** The compra→partition where-clause shared by the entrega queries (same
     *  lens rule as listSales: grupo context = the grupo's listings only,
     *  personal context = the user's sales excluding those). */
    private static async entregasPartition(userId: string, grupoId: string | null) {
        const grupoPosts = await prisma.produtoVenda.findMany({
            where: grupoId
                ? { grupo_vendedor_id: grupoId }
                : { usuario_vendedor_id: userId, grupo_vendedor_id: { not: null } },
            select: { id: true },
        });
        const grupoPostIds = grupoPosts.map((p) => p.id);
        return grupoId
            ? { itens: { some: { post_id: { in: grupoPostIds } } } }
            : {
                usuario_vendedor_id: userId,
                ...(grupoPostIds.length ? { itens: { none: { post_id: { in: grupoPostIds } } } } : {}),
            };
    }

    /**
     * A fila de hand-off da aba Entregas: compras pagas ainda não entregues,
     * mais antigas primeiro, enxutas de propósito — quem entrega precisa do
     * comprador, do endereço e do método, não do pix/split/auditoria.
     * O filtro por método é opcional (`?metodo=local|correios|retirada`).
     */
    static async listEntregas(userId: string, grupoId: string | null = null, metodo: FreteMetodo | null = null) {
        const partition = await this.entregasPartition(userId, grupoId);
        const rows = await prisma.compra.findMany({
            where: {
                status: { in: this.AGUARDANDO_ENTREGA },
                frete_metodo: metodo ?? { not: null },
                ...partition,
            },
            orderBy: { timestamp: 'asc' },
            select: {
                id: true,
                usuario_comprador_id: true,
                status: true,
                timestamp: true,
                total_amount: true,
                frete_metodo: true,
                frete_valor: true,
                frete_comprovante_imagem_id: true,
                frete_servico: true,
                frete_coleta: true,
                frete_rastreio: true,
                frete_me_ordem_id: true, frete_me_servico_id: true, frete_seguro: true, grupo_comprador_id: true,
                frete_distancia_km: true, frete_motoboy_nonce: true, frete_motoboy_chamado_em: true,
                frete_motoboy_nome: true, frete_motoboy_whatsapp: true, frete_motoboy_aceito_em: true, frete_motoboy_valor: true,
                frete_motoboy_avisou_em: true, frete_motoboy_usuario_id: true, frete_motoboy_pedido_em: true,
                usuario_vendedor_id: true, grupo_vendedor_id: true,
                vendedor_perfil_fiscal: true, comprador_documento: true, nota_fiscal_solicitada_em: true,
                nota_fiscal_chave: true, nota_fiscal_modelo: true, nota_fiscal_imagem_id: true, nota_fiscal_anexada_em: true,
                endereco: { select: { id: true, cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true, nome: true } },
                _count: { select: { itens: true } },
                // O que vai na sacola (2026-11-19): nome e quantidade, sem
                // preço — quem entrega confere o pedido, o dinheiro mora em
                // Vendas feitas. Mesmo recorte do histórico de entregas.
                itens: { select: { id: true, post_id: true, titulo_snapshot: true, quantidade: true, unidade_snapshot: true, quantidade_por_unidade_snapshot: true, rotulo_snapshot: true } },
                // Tentativas de entrega que não deram certo e a conferência
                // (pela foto do pedido), mais recente primeiro.
                eventos: {
                    where: { acao: { in: ['tentativa_entrega', 'conferir'] } },
                    orderBy: { criado_em: 'desc' },
                    select: { acao: true, nota: true, criado_em: true, ator_id: true, imagem: { select: { imagem_url: true } } },
                },
            },
        });
        await FiscalService.preencherSnapshotEmitente(rows);
        const perfis = await fetchUserProfiles([
            ...rows.map((r) => r.usuario_comprador_id),
            ...rows.flatMap((r) => r.eventos.map((e) => e.ator_id)),
        ]);
        // WhatsApp de quem comprou, para o "Conversar com o cliente" do card da
        // fila (quem entrega combina horário/ponto de encontro por lá). Num
        // lote só: o primeiro número vivo de cada comprador, como no card de
        // venda (whatsappDoComprador).
        const compradorIds = [...new Set(rows.map((r) => r.usuario_comprador_id))];
        const whatsapps = compradorIds.length
            ? await prisma.usuarioWhatsapp.findMany({
                  where: { usuario_id: { in: compradorIds }, deleted_at: null },
                  orderBy: { added_at: 'asc' },
                  select: { usuario_id: true, whatsapp_number: true },
              })
            : [];
        const whatsappPorComprador = new Map<string, string>();
        for (const w of whatsapps) if (!whatsappPorComprador.has(w.usuario_id)) whatsappPorComprador.set(w.usuario_id, w.whatsapp_number);
        // Melhor Envio: quem responde por cada pedido de despacho tem a conta
        // conectada? (decide se a fila oferece "Gerar etiqueta")
        const contaConectada = new Map<string, boolean>();
        for (const r of rows) {
            if (r.frete_metodo !== 'correios') continue;
            const dono = CompraService.donoMelhorEnvio(r);
            const chave = r.grupo_vendedor_id ?? r.usuario_vendedor_id ?? '';
            if (!dono || contaConectada.has(chave)) continue;
            contaConectada.set(chave, !!(await MelhorEnvioService.conectada(dono).catch(() => null)));
        }
        return rows.map((r) => ({
            id: r.id,
            // Nota fiscal: a baixa (entregue/postado) exige quando `exigida`.
            nota_fiscal: notaFiscalDto(r),
            status: r.status,
            criado_em: r.timestamp,
            total: decToNum(r.total_amount),
            comprador: perfis.get(r.usuario_comprador_id) ?? null,
            contato_whatsapp_comprador: whatsappPorComprador.get(r.usuario_comprador_id) ?? null,
            endereco: r.endereco
                ? {
                      id: r.endereco.id,
                      resumo: [r.endereco.logradouro, r.endereco.complemento, r.endereco.bairro, r.endereco.localidade, r.endereco.uf]
                          .filter(Boolean)
                          .join(', '),
                      cep: r.endereco.cep,
                      nome: r.endereco.nome,
                  }
                : null,
            frete_metodo: r.frete_metodo,
            frete_valor: decToNum(r.frete_valor),
            // Correios: o recibo da postagem já está no pedido? (a baixa exige)
            comprovante_postagem: !!r.frete_comprovante_imagem_id,
            // Melhor Envio: a conta de quem vende está conectada, a etiqueta
            // já foi comprada, e a transportadora cotada (com ou sem coleta).
            melhor_envio: contaConectada.get(r.grupo_vendedor_id ?? r.usuario_vendedor_id ?? '') ?? false,
            etiqueta: !!r.frete_me_ordem_id,
            // D117: a postagem digitada só vale para pedido antigo (cotado
            // antes da etiqueta obrigatória) ou compra em nome de grupo.
            balcao: CompraService.postagemDeBalcaoPermitida(r),
            // Delivery: km de rota medidos e o motoboy chamado pelo WhatsApp
            // (null = ninguém chamado; `aceito_em` null = aguardando aceite).
            frete_distancia_km: decToNum(r.frete_distancia_km),
            motoboy: r.frete_metodo === 'local' ? CompraService.motoboyDto(r) : null,
            frete_servico: r.frete_servico ?? null,
            frete_coleta: r.frete_coleta ?? null,
            // Código de rastreio já guardado (2026-12-13): o card mostra com o link para acompanhar.
            frete_rastreio: r.frete_rastreio ?? null,
            // Nota anexada num pedido cotado SEM seguro: a etiqueta vai sair
            // com seguro (exigência do Melhor Envio) e custar mais que o frete.
            seguro_fora_da_cotacao: seguroForaDaCotacao(r),
            // null = pedido anterior ao seguro (o aviso muda de texto).
            frete_seguro: r.frete_seguro ?? null,
            itens_count: r._count.itens,
            // `quantidade` é o nº de embalagens; o tamanho de cada uma vai junto
            // (sem ele a tela lia "1 g" num pacote de 500 g).
            itens: r.itens.map((i) => ({ id: i.id, post_id: i.post_id, titulo: i.titulo_snapshot, quantidade: i.quantidade, unidade: i.unidade_snapshot, quantidade_por_unidade: decToNum(i.quantidade_por_unidade_snapshot), rotulo: i.rotulo_snapshot })),
            // Foto do pedido na conferência: só enquanto o pedido ESTÁ
            // conferido (conferência desfeita não deixa foto valendo), e a
            // da conferência mais recente.
            conferencia_foto: (() => {
                if (r.status !== 'conferido') return null;
                const e = r.eventos.find((ev) => ev.acao === 'conferir');
                return e?.imagem?.imagem_url ? { imagem_url: e.imagem.imagem_url, em: e.criado_em, por: e.ator_id ? perfis.get(e.ator_id) ?? null : null } : null;
            })(),
            // Tentativas que não deram certo: quem vai entregar de novo vê o
            // que já aconteceu (e quantas vezes).
            tentativas: r.eventos.filter((e) => e.acao === 'tentativa_entrega').map((e) => ({ em: e.criado_em, motivo: e.nota, por: e.ator_id ? perfis.get(e.ator_id) ?? null : null })),
        }));
    }

    /**
     * Histórico da aba Entregas: pedidos entregues, quem entregou cada um (o
     * ator do último evento `entregar` — a única fonte de "quem entregou" que
     * existe) e o resumo por entregador. O valor "a receber" de um entregador
     * soma só o frete das entregas na cidade: retirada não tem frete e o
     * frete de Correios paga a postagem, não a pessoa.
     */
    static async historicoEntregas(userId: string, grupoId: string | null = null, metodo: FreteMetodo | null = null, desde: Date | null = null) {
        const partition = await this.entregasPartition(userId, grupoId);
        const base: Prisma.CompraWhereInput = { status: 'entregue', frete_metodo: metodo ?? { not: null }, ...partition };
        // `desde` (2026-11-13): só as entregas FEITAS a partir desse instante
        // (a data é a do evento 'entregar', a mesma que a tela usa no filtro
        // de período). `mais_antigas` diz quantas ficaram de fora.
        const where: Prisma.CompraWhereInput = desde
            ? { AND: [base, { eventos: { some: { acao: 'entregar', criado_em: { gte: desde } } } }] }
            : base;
        const mais_antigas = desde ? (await prisma.compra.count({ where: base })) - (await prisma.compra.count({ where })) : 0;
        const rows = await prisma.compra.findMany({
            where,
            orderBy: { timestamp: 'desc' },
            select: {
                id: true,
                usuario_comprador_id: true,
                frete_metodo: true,
                frete_valor: true,
                frete_rastreio: true,
                frete_custo_real: true,
                frete_custo_pago_por: true,
                frete_comprovante_imagem_id: true,
                frete_comprovante_em: true,
                frete_motoboy_nome: true, frete_motoboy_aceito_em: true,
                endereco: { select: { id: true, cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true, nome: true } },
                itens: { select: { id: true, post_id: true, titulo_snapshot: true, quantidade: true, unidade_snapshot: true, quantidade_por_unidade_snapshot: true, rotulo_snapshot: true } },
                // Todos os passos do workflow, não só a baixa: o histórico
                // mostra quem separou / conferiu / entregou cada pedido.
                eventos: {
                    where: { acao: { in: ['separar', 'conferir', 'entregar'] } },
                    orderBy: { criado_em: 'asc' },
                    select: { acao: true, ator_id: true, criado_em: true },
                },
            },
        });
        const perfis = await fetchUserProfiles([
            ...rows.map((r) => r.usuario_comprador_id),
            ...rows.flatMap((r) => r.eventos.map((e) => e.ator_id)),
        ]);
        // Comprovantes da postagem: só o mime importa aqui (imagem × PDF muda
        // como o cliente exibe); o arquivo em si sai pelo proxy autenticado.
        const comprovanteIds = rows.map((r) => r.frete_comprovante_imagem_id).filter((v): v is string => !!v);
        const comprovantes = comprovanteIds.length
            ? await prisma.imagem.findMany({ where: { id: { in: comprovanteIds }, deleted: false }, select: { id: true, mime_type: true } })
            : [];
        const mimePorImagem = new Map(comprovantes.map((i) => [i.id, i.mime_type ?? '']));
        const entregas = rows.map((r) => {
            // Último evento de cada ação — mesmo critério do workflow de
            // Vendas feitas: um re-avanço depois de um reverter mostra o
            // ator atual, não o da primeira tentativa.
            const ultimo = (acao: string) => {
                for (let i = r.eventos.length - 1; i >= 0; i--) if (r.eventos[i].acao === acao) return r.eventos[i];
                return null;
            };
            const passo = (acao: string) => {
                const e = ultimo(acao);
                return e ? { em: e.criado_em, por: e.ator_id ? (perfis.get(e.ator_id) ?? null) : null } : null;
            };
            const entregue = ultimo('entregar');
            return {
                id: r.id,
                comprador: perfis.get(r.usuario_comprador_id) ?? null,
                endereco: r.endereco
                    ? {
                          id: r.endereco.id,
                          resumo: [r.endereco.logradouro, r.endereco.complemento, r.endereco.bairro, r.endereco.localidade, r.endereco.uf]
                              .filter(Boolean)
                              .join(', '),
                          cep: r.endereco.cep,
                          nome: r.endereco.nome,
                      }
                    : null,
                frete_metodo: r.frete_metodo,
                frete_valor: decToNum(r.frete_valor),
                frete_rastreio: r.frete_rastreio,
                // O que foi pago no balcão dos Correios ao postar (método
                // correios) e o recibo anexado. Numa venda de grupo,
                // `frete_custo_pago_por` diz se saiu do bolso do membro
                // ('membro' — o grupo reembolsa pela tela Repasses) ou do
                // caixa do grupo ('grupo').
                frete_custo_real: decToNum(r.frete_custo_real),
                frete_custo_pago_por: r.frete_custo_pago_por ?? null,
                // Levado por motoboy chamado pelo WhatsApp (nome de quem aceitou).
                motoboy: r.frete_motoboy_aceito_em ? r.frete_motoboy_nome : null,
                frete_comprovante: r.frete_comprovante_imagem_id && mimePorImagem.has(r.frete_comprovante_imagem_id)
                    ? {
                          imagem_url: `/auth/compras/${r.id}/frete-comprovante/arquivo`,
                          enviado_em: r.frete_comprovante_em ?? entregue?.criado_em ?? new Date(0),
                          is_pdf: mimePorImagem.get(r.frete_comprovante_imagem_id)!.toLowerCase() === 'application/pdf',
                      }
                    : null,
                itens: r.itens.map((i) => ({
                    id: i.id, titulo: i.titulo_snapshot, quantidade: i.quantidade, unidade: i.unidade_snapshot,
                    quantidade_por_unidade: decToNum(i.quantidade_por_unidade_snapshot), rotulo: i.rotulo_snapshot,
                })),
                entregue_em: entregue?.criado_em ?? null,
                entregador: entregue?.ator_id ? (perfis.get(entregue.ator_id) ?? null) : null,
                workflow: {
                    separado: passo('separar'),
                    conferido: passo('conferir'),
                    entregue: passo('entregar'),
                },
            };
        });
        // Resumo por entregador. Chave 'sistema' agrupa entregas estampadas
        // sem ator (eventos de sistema/webhook) para o total ainda fechar.
        const porEntregador = new Map<string, {
            entregador: unknown | null;
            total: number;
            por_metodo: Record<string, number>;
            a_receber: number;
        }>();
        for (const e of entregas) {
            const key = (e.entregador as { id?: string } | null)?.id ?? 'sistema';
            const atual = porEntregador.get(key) ?? {
                entregador: e.entregador,
                total: 0,
                por_metodo: { local: 0, correios: 0, retirada: 0 },
                a_receber: 0,
            };
            atual.total += 1;
            if (e.frete_metodo) atual.por_metodo[e.frete_metodo] = (atual.por_metodo[e.frete_metodo] ?? 0) + 1;
            if (e.frete_metodo === 'local') {
                atual.a_receber = Math.round((atual.a_receber + (e.frete_valor ?? 0)) * 100) / 100;
            }
            porEntregador.set(key, atual);
        }
        return {
            entregas,
            entregadores: [...porEntregador.values()].sort((a, b) => b.total - a.total),
            mais_antigas,
        };
    }

    /**
     * Append one row to compra_status_evento. Takes a Prisma client OR a
     * transaction client (structural type) so callers can log inside the same
     * tx that mutates the order. `atorId` NULL = a system/webhook event.
     */
    private static async logEvento(
        db: { compraStatusEvento: { create: (args: any) => Promise<unknown> } },
        compraId: string, deStatus: string | null, paraStatus: string,
        acao: string, atorId: string | null, nota: string | null = null,
        imagemId: string | null = null, atorGrupoId: string | null = null,
    ): Promise<void> {
        await db.compraStatusEvento.create({
            data: { compra_id: compraId, de_status: deStatus, para_status: paraStatus, acao, ator_id: atorId, ator_grupo_id: atorGrupoId, nota, imagem_id: imagemId },
        });
    }

    /**
     * Update compra.status (the cache) and append the matching audit event in one
     * transaction. Reads the current status inside the tx so the event's
     * de_status is accurate. Used by the simple status transitions.
     */
    private static async transicionar(
        id: string, paraStatus: string, acao: string, atorId: string | null, nota: string | null = null,
        imagemId: string | null = null, atorGrupoId: string | null = null,
        // O que precisa ser gravado JUNTO com a etapa: ou tudo entra, ou nada.
        junto?: (tx: Prisma.TransactionClient) => Promise<void>,
    ): Promise<void> {
        await prisma.$transaction(async (tx) => {
            const cur = await tx.compra.findUnique({ where: { id }, select: { status: true } });
            if (!cur) throw new NotFoundError('Pedido');
            // Estados terminais/disputa não aceitam os passos do workflow do
            // vendedor: marcarEntregue num pedido com devolução solicitada
            // apagaria a solicitação silenciosamente.
            const TRAVADOS = ['cancelado', 'reembolsado', 'devolucao_solicitada'];
            const ACOES_DE_DEVOLUCAO = ['solicitar_devolucao', 'aceitar_devolucao'];
            if (TRAVADOS.includes(cur.status) && !ACOES_DE_DEVOLUCAO.includes(acao)) {
                throw new ValidationError(`Pedido está "${cur.status}" — etapa não pode ser alterada`);
            }
            // Cada passo do vendedor só parte dos estados de onde faz sentido
            // (lido AQUI, dentro da transação). Sem esta tabela qualquer salto
            // era aceito: "separar" um pedido já entregue o tirava de
            // 'entregue' e abria o cancelamento de um pedido pago; "entregar"
            // de novo trocava quem recebe o repasse do frete; "entregar" um
            // pedido não pago o dava por entregue.
            const origens = CompraService.ORIGENS_DA_ETAPA[acao];
            if (origens && !origens.includes(cur.status)) {
                throw new ValidationError(`Pedido está "${cur.status}" — esta etapa não se aplica`);
            }
            // Só grava se o pedido AINDA está no status que acabamos de ler.
            // Sem a condição, dois toques simultâneos em "marcar entregue"
            // gravavam duas vezes, e uma etapa lida antes de um reembolso
            // escrevia por cima de 'reembolsado'.
            const { count } = await tx.compra.updateMany({ where: { id, status: cur.status }, data: { status: paraStatus } });
            if (count === 0) throw new ValidationError('O pedido mudou de etapa agora há pouco — atualize a tela e confira');
            await this.logEvento(tx, id, cur.status, paraStatus, acao, atorId, nota, imagemId, atorGrupoId);
            if (junto) await junto(tx);
        });
    }

    static async marcarSeparado(id: string, userId: string) {
        await this.assertSeller(id, userId);
        await this.transicionar(id, 'separado', 'separar', userId);
        const res = await this.getById(id, userId);
        await this.notifyBuyers(id, userId, 'pedido_separado', 'Pedido separado', 'Seu pedido foi separado pelo vendedor.');
        return res;
    }
    static async marcarConferido(id: string, userId: string, imagemId: string | null = null) {
        await this.assertSeller(id, userId);
        // Foto opcional da conferência: registro do estado da mercadoria antes
        // de sair para entrega (evidência contra fotos adulteradas por IA em
        // disputas). Precisa ser uma imagem do PRÓPRIO vendedor — anexar a
        // imagem de outra pessoa forjaria a autoria da evidência.
        if (imagemId != null) {
            if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(imagemId)) {
                throw new ValidationError('imagem_id inválido');
            }
            const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, deleted: true } });
            if (!img || img.deleted || img.uploaded_by !== userId) {
                throw new ValidationError('Imagem da conferência inválida — envie a foto pela sua conta e tente de novo');
            }
        }
        await this.transicionar(id, 'conferido', 'conferir', userId, null, imagemId);
        const res = await this.getById(id, userId);
        await this.notifyBuyers(id, userId, 'pedido_conferido', 'Pedido conferido', 'Seu pedido foi conferido e está pronto.');
        return res;
    }
    static async marcarEntregue(id: string, userId: string, rastreio: string | null = null, custoFrete: number | null = null, custoPagoPor: string | null = null) {
        // Código de rastreio (método correios, onde a baixa = postado).
        // Obrigatório no Correios (junto com o valor pago e o recibo — ver
        // abaixo); o formato é validado ANTES da transição: código inválido
        // não pode deixar o pedido marcado entregue com o erro voltando pro
        // cliente.
        const codigo = (rastreio ?? '').trim().toUpperCase();
        if (codigo && (codigo.length > 30 || !/^[A-Z0-9]+$/.test(codigo))) {
            throw new ValidationError('Código de rastreio inválido — use só letras e números (ex.: AA123456789BR)');
        }
        // Quanto o vendedor pagou no balcão dos Correios — alimenta o card de
        // Frete do Gastos. Mesma regra do rastreio: validado antes da
        // transição, gravado depois dela.
        let custo: number | null = null;
        if (custoFrete != null) {
            custo = Number(custoFrete);
            if (!Number.isFinite(custo) || custo < 0 || custo > 100_000) {
                throw new ValidationError('Valor pago nos Correios inválido');
            }
            custo = Math.round(custo * 100) / 100;
        }
        // Venda de GRUPO pelos Correios: quem pagou a postagem. 'membro' (do
        // próprio bolso) vira pendência de reembolso em Repasses do grupo;
        // 'grupo' (caixa do grupo) não gera nada. Validado antes da transição.
        const pagoPor = (custoPagoPor ?? '').trim().toLowerCase() || null;
        if (pagoPor && pagoPor !== 'grupo' && pagoPor !== 'membro') {
            throw new ValidationError("Quem pagou a postagem: informe 'grupo' ou 'membro'");
        }
        await this.assertPodeEntregar(id, userId);
        // Correios: a baixa é a POSTAGEM, e a postagem só fecha com a conta
        // completa — o código de rastreio (a resposta ao comprador para "cadê
        // meu pedido?"), o valor pago no balcão (agora ou já gravado) e o
        // recibo anexado ao pedido (POST /frete-comprovante/arquivo, antes
        // desta chamada). Sem os três, o Histórico ficaria com uma postagem
        // sem rastro nem prova do que saiu do caixa. Validado ANTES da
        // transição.
        const atual = await prisma.compra.findUnique({
            where: { id },
            select: {
                id: true, usuario_vendedor_id: true, grupo_vendedor_id: true,
                frete_metodo: true, frete_rastreio: true, frete_custo_real: true, frete_custo_pago_por: true, frete_comprovante_imagem_id: true,
                frete_me_ordem_id: true, frete_me_servico_id: true, grupo_comprador_id: true,
                vendedor_perfil_fiscal: true, comprador_documento: true, nota_fiscal_solicitada_em: true,
                nota_fiscal_chave: true, nota_fiscal_imagem_id: true,
            },
        });
        if (!atual) throw new NotFoundError('Pedido');
        await FiscalService.preencherSnapshotEmitente([atual]);
        // Etiqueta comprada pelo pedido (Melhor Envio): o valor pago e quem
        // pagou já foram gravados na compra da etiqueta, e a própria etiqueta
        // é a prova do que saiu do caixa — não há recibo de balcão a anexar.
        // O rastreio vem de lá; pode demorar até um dia útil depois da
        // postagem, então a baixa não espera por ele (entra depois, sozinho,
        // quando alguém abre a etiqueta).
        const comEtiqueta = !!atual.frete_me_ordem_id;
        let codigoDaEtiqueta: string | null = null;
        if (comEtiqueta && !codigo && !atual.frete_rastreio) {
            const dono = CompraService.donoMelhorEnvio(atual);
            if (dono) codigoDaEtiqueta = (await MelhorEnvioService.rastrear(dono, atual.frete_me_ordem_id as string).catch(() => null))?.rastreio ?? null;
        }
        // Nota fiscal: AVISO SEM TRAVA (2026-09-26). A obrigação segue o
        // perfil do emitente na venda, Correios, comprador CNPJ ou pedido do
        // comprador — mas a plataforma é intermediária: informa e registra que
        // informou, não bloqueia a baixa (a entrega/postagem já aconteceu no
        // mundo físico; travar só prendia o pedido). O evento
        // `entregue_sem_nota` é a evidência de diligência: a vendedora foi
        // avisada e seguiu; a nota continua anexável depois.
        const motivoNotaAusente = (() => {
            const motivo = FiscalService.motivoNota({
                vendedorPerfil: atual.vendedor_perfil_fiscal,
                freteMetodo: atual.frete_metodo,
                compradorCnpj: !!atual.comprador_documento && somenteDigitos(atual.comprador_documento).length === 14,
                solicitada: !!atual.nota_fiscal_solicitada_em,
            });
            return motivo && !atual.nota_fiscal_chave && !atual.nota_fiscal_imagem_id ? motivo : null;
        })();
        // D117 (2026-12-05): despacho só com etiqueta do Melhor Envio. A
        // postagem "de balcão" (rastreio + valor + recibo digitados) fica só
        // para o que não tem como ganhar etiqueta: pedido antigo, cotado pela
        // estimativa que existia antes (sem serviço do Melhor Envio gravado),
        // e compra em nome de grupo (a etiqueta ainda não a suporta). Desligar
        // um caminho não pode prender pedido que já estava nele.
        const balcaoPermitido = CompraService.postagemDeBalcaoPermitida(atual);
        if (atual?.frete_metodo === 'correios' && !comEtiqueta && !balcaoPermitido) {
            throw new ValidationError('Gere a etiqueta pelo Melhor Envio antes de registrar o despacho deste pedido');
        }
        if (atual?.frete_metodo === 'correios' && !comEtiqueta) {
            if (!codigo && !atual.frete_rastreio) {
                throw new ValidationError('Informe o código de rastreio dos Correios para registrar a postagem');
            }
            if (custo == null && atual.frete_custo_real == null) {
                throw new ValidationError('Informe quanto você pagou nos Correios para registrar a postagem');
            }
            if (!atual.frete_comprovante_imagem_id) {
                throw new ValidationError('Anexe o comprovante dos Correios (recibo da postagem) para registrar a postagem');
            }
            // Só numa venda de grupo existe alguém a reembolsar: na venda
            // pessoal o frete entrou na conta de quem postou.
            if (atual.grupo_vendedor_id && !pagoPor && !atual.frete_custo_pago_por) {
                throw new ValidationError('Informe quem pagou a postagem: do seu bolso ou com dinheiro do grupo');
            }
        }
        // `pagoPor` só faz sentido numa venda de grupo pelos Correios — fora
        // disso é ignorado, para a coluna nunca dizer algo sobre um frete que
        // não existe.
        const gravarPagoPor = pagoPor && atual.grupo_vendedor_id && atual.frete_metodo === 'correios' ? pagoPor : null;
        // Uma transação só: a etapa 'entregue', o aviso de nota ausente, os
        // dados da postagem e a data de liberação do repasse. Eram quatro
        // gravações soltas; se o servidor caísse antes da última, o pedido
        // ficava 'entregue' sem `liberacao_prevista` e nunca entrava na fila
        // de repasse (e 'entregue' não se desfaz nem se repete).
        await this.transicionar(id, 'entregue', 'entregar', userId, null, null, null, async (tx) => {
            if (motivoNotaAusente) {
                await this.logEvento(tx, id, 'entregue', 'entregue', 'entregue_sem_nota', userId, `aviso: ${motivoNotaAusente} — ${FiscalService.mensagemNota(motivoNotaAusente)}`);
            }
            if (codigo || codigoDaEtiqueta || custo != null || gravarPagoPor) {
                await tx.compra.update({
                    where: { id },
                    data: {
                        ...(codigo || codigoDaEtiqueta ? { frete_rastreio: codigo || codigoDaEtiqueta } : {}),
                        ...(custo != null ? { frete_custo_real: custo } : {}),
                        ...(gravarPagoPor ? { frete_custo_pago_por: gravarPagoPor } : {}),
                    },
                });
            }
            await this.estamparLiberacao(id, tx);
        });
        const res = await this.getById(id, userId);
        // Despacho por transportadora (2026-12-13): quem vende entregou o
        // pacote à transportadora, não a quem comprou. O aviso diz "postado"
        // e leva o código de rastreio, quando há. O tipo do aviso e o status
        // gravado continuam os mesmos ('pedido_entregue' / 'entregue').
        if (atual?.frete_metodo === 'correios') {
            const rastreio = codigo || codigoDaEtiqueta || atual.frete_rastreio || null;
            await this.notifyBuyers(id, userId, 'pedido_entregue', 'Pedido postado',
                `Seu pedido foi postado na transportadora e está a caminho.${rastreio ? ` Código de rastreio: ${rastreio}. Acompanhe em ${CompraService.linkDeRastreio(rastreio)}` : ''}`);
        } else {
            await this.notifyBuyers(id, userId, 'pedido_entregue', 'Pedido entregue', 'Seu pedido foi marcado como entregue.');
        }
        return res;
    }

    // ── Nota fiscal do pedido ────────────────────────────────────────────────

    /**
     * Anexa a nota fiscal ao pedido: chave de acesso (44 dígitos) e/ou o
     * arquivo (PDF/foto no bucket privado). Quem pode: o mesmo gate de
     * marcarEntregue (seller party ou titular de `entregar` no grupo). A
     * chave é conferida offline — DV, UF = UF do emitente na venda, documento
     * do emitente = documento da venda (CNPJ 14 dígitos; CPF: 11 últimos —
     * TODO [contador] layout do emitente na NFP-e), modelo 55/65 (comprador
     * CNPJ exige 55), competência ≤ mês atual. Reenviar substitui. Evento
     * `anexar_nota` com de_status = para_status; comprador é notificado.
     */
    static async anexarNotaFiscal(compraId: string, userId: string, input: { chave?: string | null; imagemId?: string | null }) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, status: true, usuario_vendedor_id: true, grupo_vendedor_id: true, usuario_comprador_id: true, frete_metodo: true,
                vendedor_documento: true, vendedor_uf: true, comprador_documento: true,
                nota_fiscal_chave: true, nota_fiscal_imagem_id: true, nota_fiscal_modelo: true,
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeEntregar(c, userId))) {
            throw new ForbiddenError('Você não tem permissão para anexar a nota fiscal deste pedido');
        }
        if (['pending', 'cancelado', 'reembolsado'].includes(c.status)) {
            throw new ValidationError('A nota fiscal só pode ser anexada a um pedido pago');
        }
        const chaveRaw = (input.chave ?? '').trim();
        const imagemId = input.imagemId ?? null;
        if (!chaveRaw && !imagemId) throw new ValidationError('Informe a chave de acesso da nota ou anexe o arquivo');

        let chave: string | null = null;
        let modelo: string | null = null;
        if (chaveRaw) {
            const parsed = parseChaveNFe(chaveRaw);
            if (!parsed) throw new ValidationError('Chave de acesso inválida — são 44 dígitos (estão no DANFE/cupom e no PDF da nota)');
            if (!parsed.dvValido) throw new ValidationError('Chave de acesso inválida — dígito verificador não confere; confira os 44 dígitos');
            if (c.vendedor_uf && parsed.uf && parsed.uf !== c.vendedor_uf) {
                throw new ValidationError(`A chave é de uma nota emitida em ${parsed.uf}, mas o vendedor deste pedido é de ${c.vendedor_uf}`);
            }
            const docVenda = somenteDigitos(c.vendedor_documento);
            if (docVenda) {
                const emitenteOk = docVenda.length === 14
                    ? parsed.emitente === docVenda
                    // CPF (NFP-e): o campo do emitente tem 14 posições; compara os 11 últimos dígitos. TODO [contador] confirmar layout.
                    : parsed.emitente.slice(-11) === docVenda;
                if (!emitenteOk) throw new ValidationError('O emitente da chave não é o documento cadastrado do vendedor deste pedido');
            }
            if (parsed.modelo !== '55' && parsed.modelo !== '65') {
                throw new ValidationError('A chave precisa ser de NF-e (modelo 55) ou NFC-e (modelo 65)');
            }
            const compradorCnpj = !!c.comprador_documento && somenteDigitos(c.comprador_documento).length === 14;
            const exigido = FiscalService.modeloExigido(compradorCnpj);
            if (exigido && parsed.modelo !== exigido) {
                throw new ValidationError('Compra em nome de empresa exige NF-e (modelo 55) — NFC-e (65) é só para consumidor final');
            }
            // AAMM ≤ mês atual (nota do futuro é chave digitada errada).
            const agora = new Date();
            const atualAAMM = `${String(agora.getFullYear()).slice(2)}${String(agora.getMonth() + 1).padStart(2, '0')}`;
            if (parsed.anoMes > atualAAMM) throw new ValidationError('A competência (ano/mês) da chave está no futuro — confira os dígitos');
            chave = parsed.chave;
            modelo = parsed.modelo;
        }
        if (imagemId) {
            const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, deleted: true } });
            if (!img || img.deleted || img.uploaded_by !== userId) {
                throw new ValidationError('Arquivo inválido — envie a nota pela sua conta e tente de novo');
            }
        }
        const agora = new Date();
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({
                where: { id: compraId },
                data: {
                    ...(chave ? { nota_fiscal_chave: chave, nota_fiscal_modelo: modelo } : {}),
                    ...(imagemId ? { nota_fiscal_imagem_id: imagemId } : {}),
                    nota_fiscal_anexada_em: agora,
                    nota_fiscal_anexada_por: userId,
                },
            });
            await this.logEvento(tx, compraId, c.status, c.status, 'anexar_nota', userId, chave ? `chave ${chave}` : 'arquivo');
        });
        console.log(`[CompraService] Nota fiscal anexada: compra=${compraId} chave=${chave ?? '-'} imagem=${imagemId ?? '-'} por=${userId}`);
        await this.notifyBuyers(compraId, userId, 'nota_anexada', 'Nota fiscal anexada', 'O vendedor anexou a nota fiscal do seu pedido.');
        return this.getById(compraId, userId);
    }

    /**
     * Serve o arquivo da nota (bucket privado). Quem vê: comprador (ou membro
     * `compras/visualizar` do grupo comprador), seller party / quem vê a
     * entrega, e operador (`moderacao/gerenciar`).
     */
    static async getNotaFiscalArquivo(compraId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, frete_metodo: true, nota_fiscal_imagem_id: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        const pode = (await this.podeAtuarComoComprador(c, userId, 'visualizar'))
            || (await this.podeVerEntrega(c, userId))
            || (await this.isOperador(userId));
        if (!pode) throw new ForbiddenError('Você não tem acesso a esta nota fiscal');
        if (!c.nota_fiscal_imagem_id) throw new NotFoundError('Nota fiscal');
        console.log(`[CompraService] Nota fiscal servida: compra=${compraId} imagem=${c.nota_fiscal_imagem_id} leitor=${userId}`);
        return ImageService.resolveArquivoPrivado(c.nota_fiscal_imagem_id);
    }

    /**
     * Comprador PEDE nota fiscal (direito dele) — só faz sentido para o
     * emitente dispensado (MEI; produtor com IE quando a dispensa estadual
     * está confirmada): a partir daqui a nota vira obrigatória antes de
     * 'entregue'. Idempotente; sem efeito com nota já anexada.
     */
    static async solicitarNotaFiscal(compraId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, status: true, usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, vendedor_perfil_fiscal: true, comprador_documento: true, nota_fiscal_chave: true, nota_fiscal_imagem_id: true, nota_fiscal_solicitada_em: true },
        });
        if (c) await FiscalService.preencherSnapshotEmitente([c]);
        if (!c) throw new NotFoundError('Pedido');
        await this.assertPodeAtuarComoComprador(c, userId, 'gerenciar');
        if (c.nota_fiscal_solicitada_em) return this.getById(compraId, userId);
        if (c.nota_fiscal_chave || c.nota_fiscal_imagem_id) throw new ValidationError('Este pedido já tem nota fiscal anexada');
        if (!FiscalService.podeSolicitarNota(c.vendedor_perfil_fiscal)) {
            throw new ValidationError(
                c.vendedor_perfil_fiscal === 'nao_contribuinte'
                    ? 'Este vendedor não emite nota fiscal (venda informal, só CPF)'
                    : 'Este vendedor já é obrigado a emitir nota neste pedido — ela será anexada antes da entrega',
            );
        }
        if (!['pago', 'separado', 'conferido'].includes(c.status)) {
            throw new ValidationError('A nota só pode ser pedida em um pedido pago e ainda não entregue');
        }
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({ where: { id: compraId }, data: { nota_fiscal_solicitada_em: new Date() } });
            await this.logEvento(tx, compraId, c.status, c.status, 'solicitar_nota', userId, null, null, c.grupo_comprador_id);
        });
        await this.notifySellers(compraId, c.usuario_vendedor_id, userId, 'nota_solicitada', 'Comprador pediu nota fiscal', 'O comprador pediu a nota fiscal deste pedido — anexe a chave ou o arquivo ao pedido.');
        return this.getById(compraId, userId);
    }

    /** Operador da plataforma (grant moderacao/gerenciar). */
    private static async isOperador(userId: string): Promise<boolean> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
        ]);
        if (!f || !a) return false;
        return AccessGrantService.userHasAccess(userId, f.id, a.id);
    }

    /**
     * Quem age como COMPRADOR de um pedido: a pessoa que comprou, ou — em
     * compra em nome de grupo — membro com `compras/<nivel>` no grupo
     * comprador (`visualizar` lê; `gerenciar` age).
     */
    private static async podeAtuarComoComprador(
        c: { usuario_comprador_id: string; grupo_comprador_id: string | null },
        userId: string,
        nivel: 'visualizar' | 'gerenciar',
    ): Promise<boolean> {
        if (c.usuario_comprador_id === userId && !c.grupo_comprador_id) return true;
        if (c.grupo_comprador_id) {
            if (await GrupoAuthService.hasGrupoGrant(userId, c.grupo_comprador_id, 'compras', nivel)) return true;
            // Quem clicou sempre pode LER a própria compra.
            if (nivel === 'visualizar' && c.usuario_comprador_id === userId) return true;
        }
        return false;
    }

    private static async assertPodeAtuarComoComprador(
        c: { usuario_comprador_id: string; grupo_comprador_id: string | null },
        userId: string,
        nivel: 'visualizar' | 'gerenciar',
    ): Promise<void> {
        if (!(await this.podeAtuarComoComprador(c, userId, nivel))) {
            throw new ForbiddenError(
                c.grupo_comprador_id
                    ? (nivel === 'gerenciar' ? 'Você não tem permissão para agir nas compras deste grupo' : 'Você não tem acesso às compras deste grupo')
                    : 'Apenas o comprador pode fazer isso',
            );
        }
    }

    /**
     * Notifica o lado COMPRADOR: a pessoa que comprou e, em compra em nome de
     * grupo, os membros com `compras/gerenciar` (dedupe).
     */
    private static async notifyBuyers(compraId: string, actorId: string, tipo: string, titulo: string, corpo: string): Promise<void> {
        const c = await prisma.compra.findUnique({ where: { id: compraId }, select: { usuario_comprador_id: true, grupo_comprador_id: true } });
        if (!c) return;
        const alvos = new Set<string>([c.usuario_comprador_id]);
        if (c.grupo_comprador_id) {
            for (const id of await GrupoAuthService.usuariosComGrant(c.grupo_comprador_id, 'compras', 'gerenciar')) alvos.add(id);
        }
        // Compra em nome de grupo: o aviso é sobre a compra do grupo — rotula
        // todos os destinatários (inclusive quem clicou) com o grupo.
        for (const alvo of alvos) await this.notify(alvo, actorId, tipo, titulo, corpo, compraId, c.grupo_comprador_id ?? null);
    }

    /**
     * Linhas do CSV fiscal do operador (plano B.5): uma por pedido pago no
     * período — vendedor (perfil, documento), comprador (CNPJ do grupo ou,
     * desde 2026-11-22, o CPF gravado no pedido na hora da compra),
     * valores, datas, chave/modelo/arquivo da nota.
     */
    static async linhasCsvFiscal(de: Date, ate: Date) {
        return this.csvFiscalLinhas({ paid_at: { gte: de, lte: ate } });
    }

    /**
     * Mesmas colunas do CSV do operador, restritas às vendas de quem exporta:
     * sob a lente, as vendas do grupo; fora dela, as pessoais (mesma partição
     * de listSales/entregas, para o arquivo bater com a tela "Vendas feitas").
     * Pedido pago no período — é o que o contador precisa.
     */
    static async linhasCsvVendas(userId: string, grupoId: string | null, de: Date, ate: Date) {
        const partition = await this.entregasPartition(userId, grupoId);
        return this.csvFiscalLinhas({ ...partition, paid_at: { gte: de, lte: ate } });
    }

    /**
     * Resumo do ano para a declaração de quem vende (2026-11-22): o que entrou
     * mês a mês e no ano, pela data do PAGAMENTO (regime de caixa — é como a
     * Receita pede a atividade rural e o carnê-leão mês a mês, e o MEI o total
     * do ano). Mesma partição do CSV: sob a lente, as vendas do grupo.
     * Pedido pago e depois reembolsado ou cancelado entra em "devolvido", no
     * mês em que foi pago, e sai do líquido. O mês é o do horário de Brasília.
     */
    static async resumoFiscalVendas(userId: string, grupoId: string | null, ano: number) {
        const partition = await this.entregasPartition(userId, grupoId);
        // Brasília = UTC-3 o ano inteiro (sem horário de verão desde 2019).
        const FUSO_MS = 3 * 60 * 60 * 1000;
        const de = new Date(Date.UTC(ano, 0, 1) + FUSO_MS);
        const ate = new Date(Date.UTC(ano + 1, 0, 1) + FUSO_MS);
        const rows = await prisma.compra.findMany({
            where: { ...partition, paid_at: { gte: de, lt: ate } },
            select: { status: true, paid_at: true, total_amount: true, frete_valor: true, devolvido_valor: true },
        });
        const vazio = () => ({ vendas: 0, produtos: 0, frete: 0, recebido: 0, devolvidas: 0, devolvido: 0, liquido: 0 });
        const meses = Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, ...vazio() }));
        const DEVOLVIDO = new Set(['reembolsado', 'cancelado', 'devolvido']);
        for (const r of rows) {
            if (!r.paid_at) continue;
            const m = meses[new Date(r.paid_at.getTime() - FUSO_MS).getUTCMonth()];
            const total = decToNum(r.total_amount) ?? 0;
            const frete = decToNum(r.frete_valor) ?? 0;
            m.vendas += 1;
            m.produtos += total - frete;
            m.frete += frete;
            m.recebido += total;
            if (DEVOLVIDO.has(r.status)) { m.devolvidas += 1; m.devolvido += total; }
            // Devolução PARCIAL: o pedido segue vendido; só o valor dos itens
            // que voltaram entra em "devolvido".
            else if ((decToNum(r.devolvido_valor) ?? 0) > 0) { m.devolvidas += 1; m.devolvido += decToNum(r.devolvido_valor) ?? 0; }
        }
        const c2 = (n: number) => Math.round(n * 100) / 100;
        const totalAno = vazio();
        for (const m of meses) {
            m.produtos = c2(m.produtos); m.frete = c2(m.frete); m.recebido = c2(m.recebido); m.devolvido = c2(m.devolvido);
            m.liquido = c2(m.recebido - m.devolvido);
            totalAno.vendas += m.vendas; totalAno.devolvidas += m.devolvidas;
            totalAno.produtos += m.produtos; totalAno.frete += m.frete; totalAno.recebido += m.recebido; totalAno.devolvido += m.devolvido;
        }
        totalAno.produtos = c2(totalAno.produtos); totalAno.frete = c2(totalAno.frete);
        totalAno.recebido = c2(totalAno.recebido); totalAno.devolvido = c2(totalAno.devolvido);
        totalAno.liquido = c2(totalAno.recebido - totalAno.devolvido);
        return { ano, de_grupo: !!grupoId, meses, total: totalAno };
    }

    private static async csvFiscalLinhas(where: Record<string, unknown>) {
        const rows = await prisma.compra.findMany({
            where,
            orderBy: { paid_at: 'asc' },
            select: {
                id: true, status: true, paid_at: true, total_amount: true, frete_metodo: true, frete_valor: true,
                usuario_vendedor_id: true, grupo_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true,
                vendedor_perfil_fiscal: true, vendedor_documento: true, vendedor_uf: true,
                comprador_documento: true, comprador_razao_social: true,
                nota_fiscal_chave: true, nota_fiscal_modelo: true, nota_fiscal_imagem_id: true, nota_fiscal_anexada_em: true, nota_fiscal_solicitada_em: true,
                eventos: { where: { para_status: 'entregue', acao: 'entregar' }, orderBy: { criado_em: 'desc' as const }, take: 1, select: { criado_em: true } },
            },
        });
        const [perfis, grupos] = await Promise.all([
            fetchUserProfiles(rows.flatMap((r) => [r.usuario_vendedor_id, r.usuario_comprador_id])),
            fetchGrupoRefs(rows.flatMap((r) => [r.grupo_vendedor_id, r.grupo_comprador_id])),
        ]);
        const doc = (d: string | null) => { const x = somenteDigitos(d); return x.length === 14 ? formatarCnpj(x) : x.length === 11 ? formatarCpf(x) : x; };
        return rows.map((r) => ({
            pedido_id: r.id,
            status: r.status,
            pago_em: r.paid_at?.toISOString() ?? '',
            entregue_em: r.eventos[0]?.criado_em?.toISOString() ?? '',
            vendedor: r.grupo_vendedor_id ? (grupos.get(r.grupo_vendedor_id)?.nome ?? '') : (perfis.get(r.usuario_vendedor_id ?? '')?.nome ?? ''),
            vendedor_tipo: r.grupo_vendedor_id ? 'grupo' : 'pessoa',
            vendedor_perfil_fiscal: r.vendedor_perfil_fiscal ?? '',
            vendedor_documento: doc(r.vendedor_documento),
            vendedor_uf: r.vendedor_uf ?? '',
            comprador: r.grupo_comprador_id ? (r.comprador_razao_social ?? grupos.get(r.grupo_comprador_id)?.nome ?? '') : (perfis.get(r.usuario_comprador_id)?.nome ?? ''),
            comprador_tipo: r.grupo_comprador_id ? 'grupo' : 'pessoa',
            comprador_documento: doc(r.comprador_documento),
            total: decToNum(r.total_amount) ?? 0,
            frete_metodo: r.frete_metodo ?? '',
            frete_valor: decToNum(r.frete_valor) ?? 0,
            nota_chave: r.nota_fiscal_chave ?? '',
            nota_modelo: r.nota_fiscal_modelo ?? '',
            nota_arquivo: r.nota_fiscal_imagem_id ? 'sim' : 'nao',
            nota_anexada_em: r.nota_fiscal_anexada_em?.toISOString() ?? '',
            nota_solicitada_em: r.nota_fiscal_solicitada_em?.toISOString() ?? '',
        }));
    }

    /**
     * Anexa o recibo da postagem nos Correios ao pedido (método correios).
     * Quem pode: quem pode dar a baixa deste pedido (seller party ou titular
     * de `entrega_correios / entregar` no grupo) — o mesmo gate de
     * marcarEntregue, porque o comprovante nasce no mesmo gesto (o valor pago
     * no balcão). Aceito antes E depois da baixa: quem esqueceu de anexar na
     * hora acrescenta pelo Histórico de entregas. Um por pedido — reenviar
     * substitui o ponteiro (o arquivo anterior fica órfão no bucket privado).
     * A imagem tem que ser upload do PRÓPRIO usuário (mesma regra da foto de
     * conferência): anexar o arquivo de outra pessoa forjaria a autoria.
     */
    /**
     * Desfaz uma confirmação MANUAL de pagamento (vendedor marcou "recebi" por
     * engano): pedido volta a 'pending', cobrança a 'pending', unidades de
     * 'vendido' para 'reservado'. Tudo numa transação, com evento 'reverter'.
     */
    private static async desfazerPagamentoManual(id: string, userId: string): Promise<void> {
        await prisma.$transaction(async (tx) => {
            const pag = await tx.pagamentoPix.findUnique({
                where: { compra_id: id },
                select: { id: true, pix_status: true, last_webhook_type: true },
            });
            if (!pag || pag.pix_status !== 'paid') throw new ValidationError('Este pedido não tem pagamento confirmado');
            if (pag.last_webhook_type !== 'manual') {
                throw new ValidationError('Este pagamento foi confirmado pelo banco e não pode ser desfeito por aqui');
            }
            await tx.pagamentoPix.update({
                where: { id: pag.id },
                data: { pix_status: 'pending', paid_at: null, last_webhook_type: 'manual_desfeito', last_webhook_at: new Date() },
            });
            await tx.compra.update({ where: { id }, data: { status: 'pending', paid_at: null } });
            await this.logEvento(tx, id, 'pago', 'pending', 'reverter', userId);
            const itens = await tx.compraProduto.findMany({ where: { compra_id: id }, select: { id: true } });
            for (const item of itens) {
                await transitionCompraProdutoUnits(tx, item.id, ['vendido'], 'reservado');
            }
        });
    }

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
        await this.validarImagemComprovante(imagemId, userId);
        const e2e = await this.normalizarE2eReembolso(e2eId, compraId);
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, usuario_comprador_id: true, grupo_vendedor_id: true, status: true, devolvido_valor: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.isSellerParty(c, userId))) {
            throw new ForbiddenError('Apenas o vendedor pode anexar o comprovante do reembolso');
        }
        // Cancelado entra: no Pix manual o comprador pode ter pago antes do
        // cancelamento, e a devolução precisa de prova do mesmo jeito.
        if (!this.temReembolso(c)) {
            throw new ValidationError('O comprovante do reembolso só se aplica a pedidos reembolsados ou cancelados');
        }
        const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { mime_type: true } });
        const agora = new Date();
        let linhaId = '';
        await prisma.$transaction(async (tx) => {
            await this.reservarE2e(tx, e2e, compraId, 'reembolso');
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
        await this.notifyBuyers(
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
        if (!(await this.podeAtuarComoComprador(c, userId, 'visualizar')) && !(await this.isSellerParty(c, userId))) {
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
        if (!(await this.podeAtuarComoComprador(c, userId, 'visualizar')) && !(await this.isSellerParty(c, userId))) {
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
        await this.assertPodeAtuarComoComprador(c, userId, 'gerenciar');
        if (!this.temReembolso(c)) throw new ValidationError('Este pedido não foi reembolsado');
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
        await this.notifySellers(
            compraId, c.usuario_vendedor_id, userId,
            'reembolso_confirmado', 'Reembolso confirmado', 'O comprador confirmou que recebeu o reembolso.',
        );
        return this.getById(compraId, userId);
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
        await this.assertPodeAtuarComoComprador(c, userId, 'gerenciar');
        if (!this.temReembolso(c)) throw new ValidationError('Este pedido não foi reembolsado');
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
        await this.notifySellers(
            compraId, c.usuario_vendedor_id, userId,
            'reembolso_contestado', 'Reembolso contestado', 'O comprador informou que o reembolso não caiu na conta. Confira a transferência e reenvie o comprovante.',
        );
        return this.getById(compraId, userId);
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
                await this.notifySellers(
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

    static async anexarComprovanteFrete(compraId: string, userId: string, imagemId: string) {
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(imagemId)) {
            throw new ValidationError('imagem_id inválido');
        }
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, frete_metodo: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeEntregar(c, userId))) {
            throw new ForbiddenError('Você não tem permissão para anexar o comprovante desta postagem');
        }
        if (c.frete_metodo !== 'correios') {
            throw new ValidationError('O comprovante da postagem só se aplica a pedidos enviados pelos Correios');
        }
        const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, deleted: true, mime_type: true } });
        if (!img || img.deleted || img.uploaded_by !== userId) {
            throw new ValidationError('Comprovante inválido — envie o arquivo pela sua conta e tente de novo');
        }
        const agora = new Date();
        await prisma.compra.update({
            where: { id: compraId },
            data: { frete_comprovante_imagem_id: imagemId, frete_comprovante_em: agora },
        });
        console.log(`[CompraService] Comprovante de postagem anexado: compra=${compraId} imagem=${imagemId} por=${userId}`);
        return {
            imagem_url: `/auth/compras/${compraId}/frete-comprovante/arquivo`,
            enviado_em: agora,
            is_pdf: (img.mime_type ?? '').toLowerCase() === 'application/pdf',
        };
    }

    /**
     * Serve o recibo da postagem (imagem ou PDF) — objeto do bucket privado,
     * sem URL pública. Quem vê: quem vê a entrega no Histórico (quem pode dar
     * baixa neste pedido, ou quem tem `gerenciar` em algum tipo de entrega do
     * grupo vendedor), a parte vendedora e, desde 2026-10-12, o comprador —
     * o recibo aparece no card de Minhas Compras (é a prova de que o pedido
     * foi postado, a resposta para "cadê meu pedido?").
     */
    static async getComprovanteFreteArquivo(compraId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true, grupo_vendedor_id: true, frete_metodo: true, frete_comprovante_imagem_id: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (
            !(await this.podeVerEntrega(c, userId))
            && !(await this.podeAtuarComoComprador(c, userId, 'visualizar'))
            && !(await this.isSellerParty(c, userId))
        ) {
            throw new ForbiddenError('Você não tem acesso a este comprovante');
        }
        if (!c.frete_comprovante_imagem_id) throw new NotFoundError('Comprovante');
        console.log(`[CompraService] Comprovante de postagem servido: compra=${compraId} imagem=${c.frete_comprovante_imagem_id} leitor=${userId}`);
        return ImageService.resolveArquivoPrivado(c.frete_comprovante_imagem_id);
    }

    /**
     * Estampa `liberacao_prevista` na confirmação de entrega — o gatilho do
     * repasse ao vendedor/grupo:
     *
     *   • pedido só com itens PERECÍVEIS (produto_venda.perecivel em todos)
     *     → libera imediatamente: o direito de arrependimento do CDC art. 49
     *     não alcança perecíveis;
     *   • QUALQUER item não perecível no pedido → entrega + 7 dias corridos
     *     (a janela de arrependimento conta do RECEBIMENTO do produto, não do
     *     pagamento — por isso o relógio só começa aqui).
     *
     * Um reembolso dentro da janela simplesmente tira a compra da fila de
     * repasses (o RepasseService filtra por status) — o dinheiro nunca saiu.
     */
    private static async estamparLiberacao(compraId: string, db: Prisma.TransactionClient = prisma): Promise<void> {
        const itens = await db.compraProduto.findMany({
            where: { compra_id: compraId },
            select: { post_id: true },
        });
        const produtos = await db.produtoVenda.findMany({
            where: { id: { in: itens.map((i) => i.post_id) } },
            select: { perecivel: true },
        });
        const temNaoPerecivel = produtos.some((p) => !p.perecivel);
        const base = new Date();
        const liberacao = temNaoPerecivel
            ? new Date(base.getTime() + 7 * 24 * 60 * 60 * 1000)
            : base;
        await db.compra.update({ where: { id: compraId }, data: { liberacao_prevista: liberacao } });
    }

    /**
     * Undo the last seller workflow step (entregue→conferido→separado→pago) so a
     * seller can correct a mis-tick. `pago` is the floor — it's owned by the PIX
     * webhook and never reverted here. The undo is recorded as a `reverter` event
     * (not a column wipe), so the audit timeline keeps the full history.
     * Buyer-reported `nao_entregue` flags are left untouched: reverting a
     * delivery mark shouldn't erase what the buyer reported.
     */
    static async reverterStatus(id: string, userId: string) {
        const c = await prisma.compra.findUnique({ where: { id }, select: { id: true, status: true, usuario_vendedor_id: true, grupo_vendedor_id: true } });
        if (!c) throw new NotFoundError('Pedido');
        // ALT-5: desfazer a BAIXA ('pago' → 'pending') é mexer no caixa, e é de
        // quem cuida do financeiro; as outras etapas continuam de quem vende.
        if (c.status === 'pago') await this.assertPodeMexerNaBaixa(c, userId);
        else await this.assertSeller(id, userId);
        // 'entregue' NÃO se desfaz: a entrega é o gatilho do repasse e do
        // relógio do arrependimento — voltar atrás reabriria dinheiro já em
        // movimento. Erro na entrega vira disputa (não recebi / devolução).
        // 'pago' só se desfaz quando a baixa foi MANUAL (o vendedor confirmou
        // por engano); pago por webhook pertence ao PSP.
        const PREV: Record<string, string> = { pago: 'pending', separado: 'pago', conferido: 'separado' };
        const prev = PREV[c.status];
        if (!prev) {
            throw new ValidationError(c.status === 'entregue'
                ? 'A entrega não pode ser desfeita — se houve erro, trate pela devolução ou pelo "não recebi" do comprador'
                : 'Esta etapa não pode ser desfeita');
        }
        if (c.status === 'pago') {
            await this.desfazerPagamentoManual(id, userId);
        } else {
            await this.transicionar(id, prev, 'reverter', userId);
        }
        const res = await this.getById(id, userId);
        // O comprador já foi avisado da etapa que acabou de ser desfeita —
        // sem este aviso ele ficaria com a informação errada.
        const ROTULO: Record<string, string> = { pago: 'pagamento confirmado', separado: 'separado', conferido: 'conferido' };
        await this.notifyBuyers(
            id, userId, 'pedido_revertido', 'Etapa do pedido desfeita',
            `O vendedor desfez a última etapa — seu pedido voltou para "${ROTULO[prev] ?? prev}".`,
        );
        return res;
    }

    /** Estados de onde o pedido não se cancela mais (sai por reembolso/devolução, ou já acabou). */
    private static readonly STATUS_NAO_CANCELAVEL = ['pago', 'paid', 'entregue', 'cancelado', 'reembolsado', 'devolucao_solicitada'] as const;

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
            !(await this.podeAtuarComoComprador(c, userId, 'gerenciar')) &&
            !(await this.isSellerParty({ id, usuario_vendedor_id: c.usuario_vendedor_id, grupo_vendedor_id: c.grupo_vendedor_id }, userId))
        ) {
            throw new ForbiddenError('Você não tem acesso a este pedido');
        }
        if ((CompraService.STATUS_NAO_CANCELAVEL as readonly string[]).includes(c.status)) {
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
        const ladoComprador = await this.podeAtuarComoComprador(c, userId, 'gerenciar');
        const quem = ladoComprador ? 'comprador' : 'vendedor';
        await this.executarCancelamento(id, c.status, userId, motivo, nota, quem, ladoComprador ? c.grupo_comprador_id : null);
        return this.getById(id, userId);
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
                    status: { notIn: [...CompraService.STATUS_NAO_CANCELAVEL] },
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
            await this.notifySellers(id, c.usuario_vendedor_id, atorId ?? c.usuario_comprador_id, 'pedido_cancelado', 'Pedido cancelado', `O comprador cancelou o pedido.${porque}`);
        } else if (quem === 'vendedor') {
            await this.notifyBuyers(id, atorId ?? c.usuario_comprador_id, 'pedido_cancelado', 'Pedido cancelado', `O vendedor cancelou o pedido.${porque}`);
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
            await this.notifySellers(id, c.usuario_vendedor_id, c.usuario_comprador_id, 'pedido_cancelado', 'Pedido cancelado', `Pedido cancelado automaticamente.${porque}`);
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
        await this.assertPodeMexerNaBaixa({ id: compraId, usuario_vendedor_id: c.usuario_vendedor_id, grupo_vendedor_id: c.grupo_vendedor_id }, userId);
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
            const n = await this.cancelarPendentesDoComprador(comprador, `${nome} não aceita mais pedidos seus.`, 'vendedor', { lado, atorId: userId });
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
                    await this.executarCancelamento(compraId, 'pending', null, 'comprovante_nao_conferido', `${recusas} comprovantes recusados pelo vendedor.`, 'sistema');
                    pedidoCancelado = true;
                } catch (e) {
                    if (!(e instanceof ValidationError)) throw e;
                }
            }
        }
        // (d) Quarentena automática (2+ vendedores distintos na janela).
        await this.avaliarQuarentenaAutomatica(comprador);

        // Tom: motivo objetivo, sem acusação — a maioria das recusas honestas
        // é chave errada ou valor trocado. Nunca "falso". Com o pedido já
        // cancelado acima o aviso de cancelamento (com motivo) basta.
        if (!pedidoCancelado) {
            await this.notifyBuyers(
                compraId, userId, 'comprovante_recusado', 'Comprovante não confere',
                `O vendedor não encontrou esse pagamento no extrato (${rotulo.toLowerCase()}${notaLimpa ? `: ${notaLimpa}` : ''}). Confira os dados do Pix e envie um comprovante novo.`,
            );
        }
        return this.getById(compraId, userId);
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
                await this.executarCancelamento(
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
     * Quem foi entregar NÃO conseguiu (2026-11-13): registra a tentativa, com o
     * motivo. O pedido continua aguardando entrega, no mesmo status: é uma
     * anotação na história do pedido, não uma etapa. Quem comprou é avisado
     * (com o motivo), e quem vende também, quando não foi ele mesmo que
     * tentou. Pode haver várias tentativas; cada uma vira uma linha.
     *
     * Não confundir com `reportarNaoEntregue`, que é o "não recebi" de quem
     * COMPROU, sobre um pedido já marcado como entregue.
     */
    static async registrarEntregaNaoRealizada(id: string, userId: string, motivo: EntregaNaoRealizadaMotivo, nota: string | null = null) {
        if (!ENTREGA_NAO_REALIZADA_MOTIVOS.includes(motivo)) throw new ValidationError('Motivo inválido');
        const notaLimpa = nota?.trim().slice(0, 500) || null;
        if (motivo === 'outro' && !notaLimpa) throw new ValidationError('Conte o que aconteceu');
        await this.assertPodeEntregar(id, userId);
        const rotulo = ENTREGA_NAO_REALIZADA_ROTULO[motivo];
        const notaEvento = [rotulo, notaLimpa].filter(Boolean).join(' — ');
        const gravou = await prisma.$transaction(async (tx) => {
            // Trava a linha do pedido: a checagem do status e a gravação da
            // tentativa acontecem sem que uma baixa de entrega (ou um
            // reembolso) entre no meio.
            const [linha] = await tx.$queryRaw<{ status: string }[]>`SELECT status FROM compra WHERE id = ${id}::uuid FOR UPDATE`;
            if (!linha) throw new NotFoundError('Pedido');
            if (!CompraService.AGUARDANDO_ENTREGA.includes(linha.status)) {
                throw new ValidationError('Este pedido não está aguardando entrega');
            }
            // Toque duplo: a mesma pessoa, o mesmo texto, nos últimos segundos.
            // A janela é curta de propósito (era 1 minuto até 2026-11-19): com
            // um motivo só na lista (Correios) e sem detalhe, a segunda
            // tentativa de verdade tem o mesmo texto da primeira, e a janela
            // longa a engolia em silêncio. Pode haver quantas tentativas forem
            // necessárias; isto só segura o envio repetido do mesmo toque.
            const repetida = await tx.compraStatusEvento.findFirst({
                where: { compra_id: id, acao: 'tentativa_entrega', ator_id: userId, nota: notaEvento, criado_em: { gte: new Date(Date.now() - CompraService.TENTATIVA_REPETIDA_MS) } },
                select: { id: true },
            });
            if (repetida) return false;
            await this.logEvento(tx, id, linha.status, linha.status, 'tentativa_entrega', userId, notaEvento);
            return true;
        });
        if (gravou) {
            const c = await prisma.compra.findUnique({ where: { id }, select: { usuario_vendedor_id: true } });
            const detalhe = `${rotulo}${notaLimpa ? ` (${notaLimpa})` : ''}`;
            await this.notifyBuyers(
                id, userId, 'pedido_entrega_falhou', 'Entrega não realizada',
                `Não foi possível entregar o seu pedido: ${detalhe.charAt(0).toLowerCase()}${detalhe.slice(1)}. Combine uma nova entrega com quem vende.`,
            );
            // Quem vende fica sabendo quando foi outra pessoa que tentou (o
            // aviso a si mesmo é descartado pelo próprio serviço de avisos).
            await this.notifySellers(
                id, c?.usuario_vendedor_id, userId, 'entrega_nao_realizada', 'Entrega não realizada',
                `A entrega de um pedido não foi feita: ${detalhe.charAt(0).toLowerCase()}${detalhe.slice(1)}. O pedido continua aguardando entrega.`,
                true,
            );
        }
        return { ok: true, registrado: gravou };
    }

    static async reportarNaoEntregue(compraId: string, itemId: string, userId: string, note: string | null) {
        const compra = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, status: true },
        });
        if (!compra) throw new NotFoundError('Pedido');
        await this.assertPodeAtuarComoComprador(compra, userId, 'gerenciar');
        if (compra.status !== 'entregue') throw new ValidationError('Só é possível reportar após a entrega');

        const item = await prisma.compraProduto.findFirst({
            where: { id: itemId, compra_id: compraId },
            select: { id: true },
        });
        if (!item) throw new NotFoundError('Item do pedido');

        await prisma.compraProduto.update({
            where: { id: item.id },
            data: {
                nao_entregue: true,
                nao_entregue_informado_por: userId,
                nao_entregue_informado_at: new Date(),
                nao_entregue_note: note?.trim() || null,
            },
        });
        await this.notifySellers(compraId, compra.usuario_vendedor_id, userId, 'pedido_nao_entregue', 'Item não recebido', 'O comprador reportou um item como não entregue.');
        return this.getById(compraId, userId);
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
        if (!(await this.isSellerParty(compra, userId))) {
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
        if (imagemId) await this.validarImagemComprovante(imagemId, userId);
        const e2e = imagemId ? await this.normalizarE2eReembolso(e2eId, compraId) : null;
        return this.executarReembolso(
            compraId, userId,
            imagemId
                ? 'Seu pagamento foi reembolsado pelo vendedor. O comprovante da devolução está no pedido — confirme quando o dinheiro cair na sua conta.'
                : 'Seu pagamento foi reembolsado pelo vendedor.',
            imagemId,
            e2e,
            aceiteDevolucao ? null : undefined,
        );
    }

    /** Comprovante (imagem/PDF privado) precisa existir e ser de quem anexa. */
    private static async validarImagemComprovante(imagemId: string, userId: string) {
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(imagemId)) {
            throw new ValidationError('imagem_id inválido');
        }
        const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, deleted: true } });
        if (!img || img.deleted || img.uploaded_by !== userId) {
            throw new ValidationError('Comprovante inválido — envie o arquivo pela sua conta e tente de novo');
        }
    }

    /** Identificador Pix (E2E): E + ISPB(8) + AAAAMMDDhhmm(12) + 11 alfanuméricos. */
    private static readonly E2E_RE = /^E\d{8}\d{12}[A-Za-z0-9]{11}$/;

    /**
     * E2E informado junto com o comprovante do reembolso. Opcional (parte do
     * público não acha o E2E no app do banco — exigir travaria reembolsos
     * honestos); quando vem, precisa ter formato de Pix e ser inédito: o
     * mesmo identificador reaproveitado em outro pedido — como reembolso ou
     * como pagamento original — é o sinal barato de comprovante reciclado.
     * O servidor não verifica a transferência; é o comprador quem confere
     * o E2E no extrato.
     */
    /**
     * Reserva o E2E no registro único (pix_e2e_usado), dentro da transação que
     * grava o comprovante. A busca de "inédito" em normalizarE2e é feita antes
     * e fora da transação: duas requisições juntas passavam as duas. Aqui a
     * chave primária decide. O mesmo pedido reenviando o próprio E2E na mesma
     * perna passa; qualquer outro uso é recusado.
     */
    private static async reservarE2e(tx: Prisma.TransactionClient, e2e: string | null, compraId: string, perna: 'pagamento' | 'reembolso'): Promise<void> {
        if (!e2e) return;
        await tx.$executeRaw`INSERT INTO pix_e2e_usado (e2e_id, compra_id, perna) VALUES (${e2e}, ${compraId}::uuid, ${perna}) ON CONFLICT (e2e_id) DO NOTHING`;
        const [dono] = await tx.$queryRaw<{ compra_id: string; perna: string }[]>`SELECT compra_id::text AS compra_id, perna FROM pix_e2e_usado WHERE e2e_id = ${e2e}`;
        if (!dono || dono.compra_id !== compraId || dono.perna !== perna) {
            throw new ValidationError('Este identificador Pix já foi usado em outro pedido');
        }
    }

    private static async normalizarE2eReembolso(raw: string | null | undefined, compraId: string): Promise<string | null> {
        return this.normalizarE2e(raw, { compraId, reembolsoDe: compraId });
    }

    /**
     * Régua única do E2E nas duas pernas (pagamento do comprador, D37, e
     * reembolso do vendedor, D36): formato de Pix e inédito em QUALQUER
     * lugar — comprovante de pagamento de qualquer pedido, reembolso de outro
     * pedido, ou end_to_end_id de cobrança via PSP. `reembolsoDe` isenta o
     * próprio pedido no reembolso (reenvio com o mesmo E2E é legítimo).
     */
    private static async normalizarE2e(raw: string | null | undefined, ctx: { compraId: string; reembolsoDe?: string }): Promise<string | null> {
        const e2e = (raw ?? '').trim().toUpperCase();
        if (!e2e) return null;
        if (!this.E2E_RE.test(e2e)) throw new ValidationError('Identificador Pix (E2E) inválido — confira no comprovante: começa com E e tem 32 caracteres');
        const [reembolso, pagamento, comprovante] = await Promise.all([
            prisma.compra.findFirst({ where: { reembolso_e2e_id: e2e, ...(ctx.reembolsoDe ? { id: { not: ctx.reembolsoDe } } : {}) }, select: { id: true } }),
            prisma.pagamentoPix.findFirst({ where: { end_to_end_id: e2e }, select: { id: true } }),
            prisma.pagamentoPixComprovante.findFirst({ where: { e2e_id: e2e }, select: { id: true } }),
        ]);
        if (reembolso || pagamento || comprovante) throw new ValidationError('Este identificador Pix já foi usado em outro pedido');
        return e2e;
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
        const linhasDev = compra.status === 'devolucao_solicitada' ? await this.linhasDevolucao(compraId) : [];
        if (linhasDev.some((l) => l.pendente > 0) && !devolucaoCompletaOPedido(linhasDev)) {
            return this.executarReembolsoParcial(
                { id: compra.id, usuario_vendedor_id: compra.usuario_vendedor_id, usuario_comprador_id: compra.usuario_comprador_id, devolvido_valor: decToNum(compra.devolvido_valor) ?? 0 },
                { id: pag.id, splits: pag.splits },
                linhasDev.filter((l) => l.pendente > 0), atorId, imagemId, e2eId, aceiteDevolucaoNota,
            );
        }
        // O que já voltou em devoluções parciais anteriores não volta de novo:
        // este reembolso fecha o pedido com o que faltava (frete incluído).
        const valor = Math.round(((decToNum(pag.pix_amount) ?? 0) - (decToNum(compra.devolvido_valor) ?? 0)) * 100) / 100;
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
            await this.reservarE2e(tx, e2eId, compraId, 'reembolso');
            // O aceite da devolução entra no histórico JUNTO com o reembolso:
            // gravado antes e fora daqui, cada tentativa que falhava (sem
            // comprovante, por exemplo) deixava um "devolução aceita" num
            // pedido que continuava aguardando.
            if (aceiteDevolucaoNota !== undefined) {
                await this.logEvento(tx, compraId, 'devolucao_solicitada', 'devolucao_solicitada', 'aceitar_devolucao', atorId, aceiteDevolucaoNota);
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
            await this.logEvento(tx, compraId, compra.status, 'reembolsado', 'reembolsar', atorId);
            await tx.compraDevolucaoItem.updateMany({ where: { compra_id: compraId, reembolsada_em: null }, data: { reembolsada_em: agora } });
            const itens = await tx.compraProduto.findMany({ where: { compra_id: compraId }, select: { id: true } });
            for (const it of itens) {
                await transitionCompraProdutoUnits(tx, it.id, ['vendido', 'reservado'], 'devolvido');
            }
        });
        // `createdBy` da notificação precisa de um usuário real; no aceite
        // automático (ator NULL) creditamos ao vendedor — é em nome dele que o
        // sistema age.
        await this.notifyBuyers(
            compraId,
            atorId ?? compra.usuario_vendedor_id ?? compra.usuario_comprador_id,
            'pedido_reembolsado', 'Pedido reembolsado', corpoNotificacao,
        );
        return this.getById(compraId, compra.usuario_comprador_id);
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
        const c2 = (n: number) => Math.round(n * 100) / 100;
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
            await this.reservarE2e(tx, e2eId, compraId, 'reembolso');
            if (aceiteDevolucaoNota !== undefined) {
                await this.logEvento(tx, compraId, 'devolucao_solicitada', 'devolucao_solicitada', 'aceitar_devolucao', atorId, aceiteDevolucaoNota);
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
            await this.logEvento(tx, compraId, 'devolucao_solicitada', voltaPara, 'reembolsar_parcial', atorId, `${brl} — ${lista}`);
            for (const l of pendentes) await devolverUnidades(tx, l.compra_produto_id, l.pendente);
            await tx.compraDevolucaoItem.updateMany({ where: { compra_id: compraId, reembolsada_em: null }, data: { reembolsada_em: agora } });
        });
        await this.notifyBuyers(
            compraId,
            atorId ?? compra.usuario_vendedor_id ?? compra.usuario_comprador_id,
            'pedido_reembolsado', 'Devolução reembolsada',
            imagemId
                ? `Quem vendeu reembolsou ${brl} da sua devolução (${lista}). O comprovante está no pedido — confirme quando o dinheiro cair na sua conta.`
                : `Sua devolução (${lista}) foi aceita. O reembolso de ${brl} está a caminho; o comprovante aparece no pedido quando quem vendeu anexar.`,
        );
        return this.getById(compraId, compra.usuario_comprador_id);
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
                // Evento de aceite com ator NULL (sistema) + nota — mesmo shape
                // do aceite manual, então o Histórico lê igual.
                await this.executarReembolso(
                    c.id, null,
                    `Devolução aceita automaticamente após ${dias} dia(s) sem resposta do vendedor. Reembolso integral a caminho.`,
                    null, null,
                    `Aceite automático: vendedor não respondeu em ${dias} dia(s) (CDC art. 49).`,
                );
                // O vendedor também fica sabendo que o sistema agiu por ele.
                await this.notify(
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
        const naoPerecivel = naoPerecivelPre ?? (await this.temItemNaoPerecivel(c.id));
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
    static arrependimentoPublico(c: Parameters<typeof CompraService.arrependimentoDe>[0], naoPerecivelPre?: boolean) {
        return this.arrependimentoDe(c, naoPerecivelPre);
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
            pendente_valor: Math.round(i.devolucao_itens.filter((d) => !d.reembolsada_em).reduce((s, d) => s + (decToNum(d.valor) ?? 0), 0) * 100) / 100,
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
        const arr = await this.arrependimentoDe(c);
        if (!arr.elegivel) {
            throw new ValidationError(
                arr.motivo_inelegivel === 'perecivel'
                    ? 'Pedido só com itens perecíveis não tem janela de arrependimento (CDC art. 49)'
                    : arr.motivo_inelegivel === 'janela_encerrada'
                        ? 'Janela de arrependimento encerrada (7 dias do recebimento — CDC art. 49)'
                        : 'Este pedido não pode entrar em devolução agora',
            );
        }
        const linhas = await this.linhasDevolucao(compraId);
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
        await this.transicionar(compraId, 'devolucao_solicitada', 'solicitar_devolucao', userId, nota, null, null, async (tx) => {
            await tx.compraDevolucaoItem.createMany({
                data: escolhidas.map((l) => ({
                    compra_id: compraId, compra_produto_id: l.compra_produto_id, quantidade: l.pedida,
                    valor: Math.round(l.preco_unitario * l.pedida * 100) / 100,
                })),
            });
        });
        await this.notifySellers(
            compraId, c.usuario_vendedor_id, userId, 'devolucao_solicitada', 'Devolução solicitada',
            pedidoInteiro
                ? 'O comprador desistiu da compra (CDC art. 49). Combine a devolução pelo chat e aceite para reembolsar.'
                : `O comprador quer devolver parte do pedido (CDC art. 49): ${lista}. Combine a devolução e aceite para reembolsar só esses itens.`,
        );
        return this.getById(compraId, userId);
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
        if (!(await this.isSellerParty(c, userId))) {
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
            await this.logEvento(tx, compraId, linha.status, linha.status, 'devolucao_recebida', userId, nota, imagemId);
        });
        await this.notifyBuyers(
            compraId, userId, 'devolucao_recebida', 'Produto devolvido recebido',
            'Quem vendeu registrou que recebeu de volta o produto da sua devolução. A foto e a data estão na linha do tempo do pedido.',
        );
        return this.getById(compraId, userId);
    }

    /** Vendedor aceita a devolução → reembolso integral (produtos + frete). */
    static async aceitarDevolucao(compraId: string, userId: string, imagemId: string | null = null) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, status: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.isSellerParty(c, userId))) {
            throw new ForbiddenError('Apenas o vendedor pode aceitar a devolução');
        }
        if (c.status !== 'devolucao_solicitada') throw new ValidationError('Não há devolução solicitada neste pedido');
        // O evento de aceite entra no audit; o refund fecha em 'reembolsado',
        // devolve o pix_amount INTEIRO (CDC: inclusive frete) e marca as
        // unidades como devolvidas.
        return this.refund(compraId, userId, imagemId, null, true);
    }


    private static async notify(
        recipientId: string | null | undefined,
        actorId: string | null,
        tipo: string,
        titulo: string,
        corpo: string,
        compraId: string,
        grupoId: string | null = null,
    ): Promise<void> {
        if (!recipientId) return;
        await NotificacaoService.emit({
            usuarioId: recipientId, tipo, titulo, corpo, refTipo: 'compra', refId: compraId, createdBy: actorId, grupoId,
        });
    }

    /**
     * Quem age como "vendedor" de um pedido:
     *   • o vendedor de registro (usuario_vendedor_id) — vendas pessoais e
     *     vendas de grupo com um único produtor;
     *   • numa venda GRUPO-BRANDED (grupo_vendedor_id set — inclusive as
     *     multi-produtor, onde usuario_vendedor_id é NULL): qualquer produtor
     *     de um item do pedido, ou qualquer membro com o grant
     *     `produtos / gerenciar` no grupo (é o grupo quem organiza a entrega).
     */
    private static async isSellerParty(
        c: { id: string; usuario_vendedor_id: string | null; grupo_vendedor_id: string | null },
        userId: string,
    ): Promise<boolean> {
        if (c.usuario_vendedor_id === userId) return true;
        if (!c.grupo_vendedor_id) return false;
        if (await GrupoAuthService.hasGrupoGrant(userId, c.grupo_vendedor_id, 'produtos', 'gerenciar')) return true;
        const item = await prisma.compraProduto.findFirst({
            where: { compra_id: c.id, tipo: { produto: { usuario_vendedor_id: userId } } },
            select: { id: true },
        });
        return !!item;
    }

    /**
     * ALT-5 (decidida em 2026-12-12): quem mexe na BAIXA do Pix manual —
     * confirmar que o dinheiro chegou, dizer que o comprovante não confere,
     * desfazer uma baixa.
     *   • venda PESSOAL: quem vende (a conta é dela);
     *   • venda de GRUPO: só quem tem `financeiro / gerenciar` no grupo —
     *     quem cuida do caixa e vê o extrato da conta do grupo. Antes
     *     bastava `produtos / gerenciar` (quem cadastra anúncio), e quem
     *     cadastra produto não é necessariamente quem vê a conta: "duas
     *     pessoas para mexer com dinheiro". Ser a produtora de um item
     *     também não basta. Criadora do grupo e `perfil / gerenciar` passam,
     *     como em todo grant (GrupoAuthService.hasGrupoGrant).
     * A trava "quem comprou não confirma o próprio pagamento" continua em
     * confirmarPagamento e vale para qualquer pessoa, com ou sem o grant.
     */
    private static async assertPodeMexerNaBaixa(
        c: { id: string; usuario_vendedor_id: string | null; grupo_vendedor_id: string | null },
        userId: string,
    ): Promise<void> {
        if (!c.grupo_vendedor_id) {
            if (!(await this.isSellerParty(c, userId))) throw new ForbiddenError('Só quem vende (o vendedor do pedido) pode confirmar ou recusar o pagamento');
            return;
        }
        if (!(await GrupoAuthService.hasGrupoGrant(userId, c.grupo_vendedor_id, 'financeiro', 'gerenciar'))) {
            throw new ForbiddenError('Numa venda do grupo, quem confirma ou recusa o Pix é quem cuida do financeiro do grupo');
        }
    }

    private static async assertSeller(id: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.isSellerParty(c, userId))) {
            throw new ForbiddenError('Apenas o vendedor pode atualizar o pedido');
        }
    }

    /**
     * Quem pode dar o hand-off (marcar entregue) de um pedido: qualquer
     * seller party, ou — numa venda de grupo — o titular do grant
     * `entrega_<metodo> / entregar` correspondente ao frete da compra
     * (gerenciar implica entregar; ver GrupoAuthService.hasGrupoGrant).
     * Os demais passos do workflow (separar/conferir/reverter) continuam
     * exclusivos do vendedor — entregar é a única responsabilidade delegada.
     */
    private static async podeEntregar(
        c: { id: string; usuario_vendedor_id: string | null; grupo_vendedor_id: string | null; frete_metodo: string | null },
        userId: string,
    ): Promise<boolean> {
        if (await this.isSellerParty(c, userId)) return true;
        if (!c.grupo_vendedor_id || !c.frete_metodo) return false;
        const func = this.ENTREGA_FUNCIONALIDADE[c.frete_metodo as FreteMetodo];
        if (!func) return false;
        return GrupoAuthService.hasGrupoGrant(userId, c.grupo_vendedor_id, func, 'entregar');
    }

    /**
     * Quem vê os detalhes de uma entrega (ex.: o recibo da postagem): quem
     * pode dar a baixa dela, ou — numa venda de grupo — quem tem `gerenciar`
     * em qualquer tipo de entrega, o mesmo gate do Histórico de entregas
     * (gerenciar entrega na cidade mostra o histórico dos Correios também).
     */
    private static async podeVerEntrega(
        c: { id: string; usuario_vendedor_id: string | null; grupo_vendedor_id: string | null; frete_metodo: string | null },
        userId: string,
    ): Promise<boolean> {
        if (await this.podeEntregar(c, userId)) return true;
        if (!c.grupo_vendedor_id) return false;
        for (const func of Object.values(this.ENTREGA_FUNCIONALIDADE)) {
            if (await GrupoAuthService.hasGrupoGrant(userId, c.grupo_vendedor_id, func, 'gerenciar')) return true;
        }
        return false;
    }

    // ── Etiqueta do Melhor Envio (2026-11-29) ────────────────────────────────
    //
    // Pedido com despacho por transportadora (`frete_metodo = 'correios'`) de
    // um vendedor/grupo com a conta do Melhor Envio conectada: quem pode dar a
    // baixa compra a etiqueta pelo pedido. Sai do saldo da conta conectada (a
    // do grupo, numa venda de grupo); o valor vira o `frete_custo_real`.

    /** A conta do Melhor Envio que responde por um pedido: a do grupo (venda de grupo) ou a de quem vende. */
    static donoMelhorEnvio(c: { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null }): DonoConta | null {
        if (c.grupo_vendedor_id) return { grupoId: c.grupo_vendedor_id };
        if (c.usuario_vendedor_id) return { usuarioId: c.usuario_vendedor_id };
        return null;
    }

    /** Trava de compra em andamento esquecida (servidor caiu no meio): liberada depois disto. */
    private static readonly ETIQUETA_TRAVA_MS = 5 * 60_000;

    private static pessoaEtiqueta(
        quem: string,
        base: { nome: string | null; telefone: string | null; cpf: string | null; cnpj: string | null; inscricaoEstadual: string | null },
        e: { cep: string; logradouro: string | null; complemento: string | null; bairro: string | null; localidade: string | null; uf: string | null } | null,
    ): PessoaEtiqueta {
        if (!base.nome) throw new ValidationError(`Falta o nome ${quem} para a etiqueta`);
        if (!base.cpf && !base.cnpj) {
            throw new ValidationError(`Falta o CPF ${quem} — a transportadora exige o documento de quem envia e de quem recebe`);
        }
        if (!e?.cep || !e.localidade || !e.uf) throw new ValidationError(`Falta o endereço ${quem} para a etiqueta`);
        // O cadastro de endereço do site não tem campo de número: a pessoa
        // escreve número e apartamento no complemento. A etiqueta leva "S/N"
        // no número e o complemento inteiro logo ao lado.
        const logradouro = (e.logradouro ?? '').trim() || (e.complemento ?? '').trim();
        if (!logradouro) throw new ValidationError(`O endereço ${quem} não tem rua nem complemento — complete o endereço antes de gerar a etiqueta`);
        return {
            ...base,
            nome: base.nome,
            logradouro: logradouro.slice(0, 120),
            numero: 'S/N',
            complemento: (e.complemento ?? '').trim().slice(0, 120) || null,
            bairro: (e.bairro ?? '').trim() || 'Não informado',
            cidade: e.localidade,
            uf: e.uf,
            cep: e.cep,
        };
    }

    /** Quem vende (grupo ou pessoa): nome, contato, documento e o endereço de onde o pedido sai. */
    private static async dadosDeQuemVende(c: { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null }) {
        const sel = { cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true } as const;
        if (c.grupo_vendedor_id) {
            const grupoId = c.grupo_vendedor_id;
            const [g, nome, zap, ends] = await Promise.all([
                prisma.grupo.findUnique({ where: { id: grupoId }, select: { cnpj: true, razao_social: true, inscricao_estadual: true } }),
                prisma.grupoNome.findFirst({ where: { grupo_id: grupoId }, orderBy: { created_at: 'desc' }, select: { nome: true } }),
                prisma.grupoWhatsapp.findFirst({ where: { grupo_id: grupoId, deleted_at: null }, orderBy: { added_at: 'desc' }, select: { whatsapp_number: true } }),
                prisma.grupoEndereco.findMany({ where: { grupo_id: grupoId, deleted: false }, orderBy: [{ principal: 'desc' }, { created_at: 'desc' }], take: 1, include: { endereco: { select: sel } } }),
            ]);
            return {
                quem: 'do grupo', grupo: true,
                base: {
                    nome: g?.razao_social ?? nome?.nome ?? null, telefone: zap?.whatsapp_number ?? null,
                    cpf: null as string | null, cnpj: somenteDigitos(g?.cnpj ?? '') || null, inscricaoEstadual: g?.inscricao_estadual ?? null,
                },
                // Na rua, o nome que o motoboy procura é o do grupo, não a razão social.
                nomeDeBalcao: nome?.nome ?? g?.razao_social ?? null,
                endereco: ends[0]?.endereco ?? null,
            };
        }
        const usuarioId = c.usuario_vendedor_id as string;
        const [u, nome, zap, eventos] = await Promise.all([
            prisma.usuario.findUnique({ where: { id: usuarioId }, select: { cpf: true, cnpj: true, razao_social: true, inscricao_estadual: true } }),
            prisma.usuarioNome.findFirst({ where: { usuario_id: usuarioId }, orderBy: { timestamp: 'desc' }, select: { nome: true } }),
            prisma.usuarioWhatsapp.findFirst({ where: { usuario_id: usuarioId, deleted_at: null }, orderBy: { added_at: 'desc' }, select: { whatsapp_number: true } }),
            prisma.usuarioEndereco.findMany({ where: { usuario_id: usuarioId }, orderBy: { timestamp: 'desc' }, include: { endereco: { select: sel } } }),
        ]);
        // Mesmo critério do FreteService: o endereço atual é o do evento mais
        // recente que não é DELETE.
        const vistos = new Set<string>();
        let origem: (typeof eventos)[number]['endereco'] | null = null;
        for (const ev of eventos) {
            if (vistos.has(ev.endereco_id)) continue;
            vistos.add(ev.endereco_id);
            if (ev.modification_type !== 'DELETE') { origem = ev.endereco; break; }
        }
        const cnpj = somenteDigitos(u?.cnpj ?? '');
        return {
            quem: 'de quem vende', grupo: false,
            base: {
                nome: (cnpj ? u?.razao_social : null) ?? nome?.nome ?? null, telefone: zap?.whatsapp_number ?? null,
                cpf: cnpj ? null : somenteDigitos(u?.cpf ?? '') || null, cnpj: cnpj || null, inscricaoEstadual: u?.inscricao_estadual ?? null,
            },
            nomeDeBalcao: nome?.nome ?? null,
            endereco: origem,
        };
    }

    /** Remetente: o grupo (venda de grupo) ou a pessoa que vende, com o endereço de onde o pacote sai. */
    private static async remetenteEtiqueta(c: { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null }): Promise<PessoaEtiqueta> {
        const d = await this.dadosDeQuemVende(c);
        if (d.grupo && !d.base.cnpj) throw new ValidationError('O grupo precisa ter CNPJ cadastrado para despachar com etiqueta — a transportadora exige o documento de quem envia');
        return this.pessoaEtiqueta(d.quem, d.base, d.endereco);
    }

    /**
     * Compra a etiqueta do pedido no Melhor Envio. Quem pode: quem pode dar a
     * baixa da entrega. O pedido precisa estar pago e ainda não despachado.
     * Uma etiqueta por pedido: tocar de novo devolve a que já existe.
     */
    /**
     * Onde acompanhar um código de rastreio (2026-12-13): código no formato
     * dos Correios abre o rastreamento deles; qualquer outro vai ao Melhor
     * Rastreio, o site de rastreio do Melhor Envio (aceita o código sem login).
     * A mesma regra do link ao lado do código, na tela.
     */
    static linkDeRastreio(codigo: string): string {
        const c = codigo.trim().toUpperCase();
        return /^[A-Z]{2}\d{9}[A-Z]{2}$/.test(c)
            ? `https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(c)}`
            : `https://www.melhorrastreio.com.br/rastreio/${encodeURIComponent(c)}`;
    }

    /** Postagem digitada (sem etiqueta) ainda vale para este pedido? Ver a baixa da entrega. */
    static postagemDeBalcaoPermitida(c: { frete_metodo?: string | null; frete_me_servico_id?: number | null; grupo_comprador_id?: string | null }): boolean {
        return c.frete_metodo === 'correios' && (c.frete_me_servico_id == null || !!c.grupo_comprador_id);
    }

    static async gerarEtiqueta(id: string, userId: string) {
        if (!MelhorEnvioService.isConfigured()) throw new ValidationError('A etiqueta pelo Melhor Envio não está disponível neste servidor');
        await this.assertPodeEntregar(id, userId);
        const c = await prisma.compra.findUnique({
            where: { id },
            select: {
                id: true, status: true, frete_metodo: true, usuario_vendedor_id: true, grupo_vendedor_id: true,
                usuario_comprador_id: true, grupo_comprador_id: true, comprador_documento: true, nota_fiscal_chave: true,
                frete_me_servico_id: true, frete_me_ordem_id: true, frete_seguro: true,
                endereco: { select: { cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true } },
                itens: {
                    select: {
                        quantidade: true, preco_unitario_snapshot: true, titulo_snapshot: true, nao_entregue: true,
                        tipo: { select: { produto: { select: { peso_gramas: true, altura_cm: true, largura_cm: true, comprimento_cm: true } } } },
                    },
                },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (c.frete_me_ordem_id) return this.getById(id, userId);
        if (c.frete_metodo !== 'correios') throw new ValidationError('Este pedido não é de despacho por transportadora');
        if (!CompraService.AGUARDANDO_ENTREGA.includes(c.status)) throw new ValidationError('Só dá para gerar a etiqueta de um pedido pago que ainda não foi despachado');
        if (c.grupo_comprador_id) throw new ValidationError('Etiqueta para compra em nome de grupo ainda não é suportada: registre a postagem à mão, com rastreio, valor e recibo');
        const dono = CompraService.donoMelhorEnvio(c);
        if (!dono || !(await MelhorEnvioService.conectada(dono))) {
            throw new ValidationError('Conecte a conta do Melhor Envio em Configurações para gerar a etiqueta');
        }

        // Dados de quem envia e de quem recebe — conferidos ANTES de qualquer
        // chamada que custe dinheiro.
        const de = await this.remetenteEtiqueta(c);
        const [nomeComprador, zapComprador] = await Promise.all([
            prisma.usuarioNome.findFirst({ where: { usuario_id: c.usuario_comprador_id }, orderBy: { timestamp: 'desc' }, select: { nome: true } }),
            prisma.usuarioWhatsapp.findFirst({ where: { usuario_id: c.usuario_comprador_id, deleted_at: null }, orderBy: { added_at: 'desc' }, select: { whatsapp_number: true } }),
        ]);
        const docComprador = somenteDigitos(c.comprador_documento ?? '');
        const para = this.pessoaEtiqueta('de quem comprou', {
            nome: nomeComprador?.nome ?? null, telefone: zapComprador?.whatsapp_number ?? null,
            cpf: docComprador.length === 11 ? docComprador : null, cnpj: docComprador.length === 14 ? docComprador : null, inscricaoEstadual: null,
        }, c.endereco);
        const itens = c.itens.filter((i) => !i.nao_entregue);
        if (itens.length === 0) throw new ValidationError('O pedido não tem itens a despachar');
        // Um volume só, como na cotação: peso somado, maior medida por eixo.
        const pacote = {
            pesoGramas: itens.reduce((s, i) => s + (i.tipo.produto.peso_gramas ?? PESO_DEFAULT_GRAMAS) * i.quantidade, 0),
            alturaCm: Math.max(...itens.map((i) => i.tipo.produto.altura_cm ?? DIM_MINIMA.alturaCm)),
            larguraCm: Math.max(...itens.map((i) => i.tipo.produto.largura_cm ?? DIM_MINIMA.larguraCm)),
            comprimentoCm: Math.max(...itens.map((i) => i.tipo.produto.comprimento_cm ?? DIM_MINIMA.comprimentoCm)),
        };
        // Os produtos da etiqueta: lista de conteúdo e base do valor segurado.
        const produtosEtiqueta = itens.map((i) => ({
            nome: i.titulo_snapshot ?? 'Produto',
            quantidade: i.quantidade,
            valorUnitario: decToNum(i.preco_unitario_snapshot) ?? 0,
        }));
        // Pedido cotado pela estimativa (a conta foi conectada depois da
        // compra): escolhe o serviço agora, pela mesma regra do checkout.
        let servicoId = c.frete_me_servico_id;
        if (servicoId == null) {
            const s = MelhorEnvioService.escolher(
                await MelhorEnvioService.cotar(dono, de.cep, para.cep, pacote, c.frete_seguro === true || c.nota_fiscal_chave ? valorSegurado(produtosEtiqueta) : 0).catch(() => []),
            );
            if (!s) throw new ValidationError('O Melhor Envio não tem serviço para este trecho agora. Este pedido é anterior à etiqueta obrigatória: registre a postagem à mão, com rastreio, valor e recibo');
            servicoId = s.id;
        }

        // Trava: dois toques (ou duas pessoas do grupo) não compram duas
        // etiquetas. A trava esquecida por uma queda do servidor vence sozinha.
        const agora = new Date();
        const travou = await prisma.compra.updateMany({
            where: {
                id, frete_me_ordem_id: null, status: { in: [...CompraService.AGUARDANDO_ENTREGA] },
                OR: [
                    { frete_me_status: null },
                    { frete_me_status: 'comprando', frete_me_etiqueta_em: { lt: new Date(agora.getTime() - CompraService.ETIQUETA_TRAVA_MS) } },
                ],
            },
            data: { frete_me_status: 'comprando', frete_me_etiqueta_em: agora },
        });
        if (travou.count === 0) throw new ConflictError('A etiqueta deste pedido já está sendo gerada — aguarde um instante');
        let etiqueta;
        try {
            etiqueta = await MelhorEnvioService.comprarEtiqueta(dono, {
                servicoId,
                de,
                para,
                produtos: produtosEtiqueta,
                pacote,
                notaFiscalChave: c.nota_fiscal_chave ?? null,
                // Igual à cotação. Pedido anterior ao seguro (NULL) foi cotado sem.
                comSeguro: c.frete_seguro === true,
            });
        } catch (e) {
            await prisma.compra.updateMany({ where: { id, frete_me_status: 'comprando', frete_me_ordem_id: null }, data: { frete_me_status: null, frete_me_etiqueta_em: null } });
            throw e;
        }
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({
                where: { id },
                data: {
                    frete_me_servico_id: servicoId,
                    frete_me_ordem_id: etiqueta.ordemId,
                    frete_me_protocolo: etiqueta.protocolo,
                    frete_me_status: 'generated',
                    frete_me_etiqueta_em: new Date(),
                    frete_coleta: etiqueta.coleta,
                    frete_custo_real: etiqueta.valor,
                    // Venda de grupo: saiu da carteira do Melhor Envio DO GRUPO —
                    // ninguém a reembolsar.
                    ...(c.grupo_vendedor_id ? { frete_custo_pago_por: 'grupo' } : {}),
                },
            });
            await this.logEvento(tx, id, c.status, c.status, 'gerar_etiqueta', userId, `Melhor Envio ${etiqueta.protocolo ?? ''} — R$ ${etiqueta.valor.toFixed(2)}`.trim());
        });
        return this.getById(id, userId);
    }

    private static async etiquetaDoPedido(id: string, userId: string) {
        await this.assertPodeEntregar(id, userId);
        const c = await prisma.compra.findUnique({
            where: { id },
            select: { id: true, status: true, usuario_vendedor_id: true, grupo_vendedor_id: true, frete_me_ordem_id: true, frete_me_status: true, frete_rastreio: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        const dono = CompraService.donoMelhorEnvio(c);
        if (!c.frete_me_ordem_id || !dono) throw new NotFoundError('Etiqueta');
        return { c, dono, ordemId: c.frete_me_ordem_id };
    }

    /**
     * Link de impressão da etiqueta (privado: abre para quem está logado na
     * conta do Melhor Envio que a comprou). Aproveita a visita para trazer o
     * status e o código de rastreio, que só existem depois da postagem.
     */
    static async imprimirEtiqueta(id: string, userId: string): Promise<{ url: string; status: string | null; rastreio: string | null }> {
        const { c, dono, ordemId } = await this.etiquetaDoPedido(id, userId);
        const url = await MelhorEnvioService.linkDeImpressao(dono, ordemId);
        const r = await MelhorEnvioService.rastrear(dono, ordemId).catch(() => null);
        if (r && (r.status !== c.frete_me_status || (r.rastreio && !c.frete_rastreio))) {
            await prisma.compra.update({
                where: { id },
                data: {
                    ...(r.status ? { frete_me_status: r.status } : {}),
                    ...(r.rastreio && !c.frete_rastreio ? { frete_rastreio: r.rastreio } : {}),
                },
            });
        }
        return { url, status: r?.status ?? c.frete_me_status, rastreio: c.frete_rastreio ?? r?.rastreio ?? null };
    }

    /** Cancela a etiqueta de um pedido ainda não despachado; o pedido volta ao que era antes dela. */
    static async cancelarEtiqueta(id: string, userId: string) {
        const { c, dono, ordemId } = await this.etiquetaDoPedido(id, userId);
        if (!CompraService.AGUARDANDO_ENTREGA.includes(c.status)) throw new ValidationError('O pedido já foi despachado — a etiqueta não pode mais ser cancelada por aqui');
        await MelhorEnvioService.cancelar(dono, ordemId);
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({
                where: { id },
                data: {
                    frete_me_ordem_id: null, frete_me_protocolo: null, frete_me_status: null, frete_me_etiqueta_em: null,
                    frete_custo_real: null, frete_custo_pago_por: null,
                },
            });
            await this.logEvento(tx, id, c.status, c.status, 'cancelar_etiqueta', userId, 'Melhor Envio');
        });
        return this.getById(id, userId);
    }

    // ── Motoboy chamado pelo WhatsApp (2026-11-30, D114) ─────────────────────
    //
    // Pedido de Delivery (`frete_metodo = 'local'`) pago e ainda não entregue:
    // quem pode dar a baixa "chama o motoboy". O site devolve o link da
    // corrida e os dados da mensagem; a pessoa envia ao grupo de WhatsApp dos
    // motoboys pelo WhatsApp dela (o site não manda mensagem nenhuma). O
    // primeiro que aceitar pelo link leva. O pagamento do motoboy é por fora,
    // de quem vende para ele; a baixa do pedido continua manual. Ver
    // motoboyService.ts (assinaturas do link) e docs/FRETE_E_POSTAGEM.md §8.

    private static readonly MOTOBOY_SELECT = {
        id: true, status: true, frete_metodo: true, frete_valor: true, frete_distancia_km: true,
        usuario_vendedor_id: true, grupo_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true,
        frete_motoboy_nonce: true, frete_motoboy_chamado_em: true, frete_motoboy_valor: true,
        frete_motoboy_nome: true, frete_motoboy_whatsapp: true, frete_motoboy_aceito_em: true, frete_motoboy_avisou_em: true,
        frete_motoboy_usuario_id: true, frete_motoboy_pedido_em: true,
        endereco: { select: { cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true } },
        itens: { select: { titulo_snapshot: true, quantidade: true, nao_entregue: true } },
    } as const;

    /**
     * O estado da chamada para quem vende (fila de Entregas).
     *   pedido_em sem aceito_em : um entregador pediu e espera a confirmação
     *                             (nome e WhatsApp já aparecem, para decidir);
     *   aceito_em               : quem vende confirmou; os endereços abriram.
     */
    private static motoboyDto(c: {
        frete_motoboy_nonce: string | null; frete_motoboy_chamado_em: Date | null; frete_motoboy_valor: unknown;
        frete_motoboy_nome: string | null; frete_motoboy_whatsapp: string | null; frete_motoboy_aceito_em: Date | null;
        frete_motoboy_avisou_em: Date | null; frete_motoboy_usuario_id: string | null; frete_motoboy_pedido_em: Date | null;
    }) {
        if (!c.frete_motoboy_nonce) return null;
        const alguem = !!(c.frete_motoboy_pedido_em || c.frete_motoboy_aceito_em);
        return {
            chamado_em: c.frete_motoboy_chamado_em,
            valor: decToNum(c.frete_motoboy_valor as any),
            pedido_em: c.frete_motoboy_pedido_em,
            aceito_em: c.frete_motoboy_aceito_em,
            nome: alguem ? c.frete_motoboy_nome : null,
            whatsapp: alguem ? c.frete_motoboy_whatsapp : null,
            // O entregador avisou que entregou. Não é a baixa: falta "Registrar entrega".
            avisou_entrega_em: c.frete_motoboy_aceito_em ? c.frete_motoboy_avisou_em : null,
            // Tem conta com documento de identidade aprovado pela moderação
            // (falso só com IDENTIDADE_EXIGIR=false, em desenvolvimento).
            identificado: alguem && !!c.frete_motoboy_usuario_id && IdentidadeService.exigida(),
        };
    }

    private static pontoResumo(e: { bairro: string | null; localidade: string | null; uf: string | null } | null) {
        return { bairro: (e?.bairro ?? '').trim() || null, cidade: e?.localidade ?? null, uf: e?.uf ?? null };
    }

    private static enderecoCompleto(e: { cep: string; logradouro: string | null; complemento: string | null; bairro: string | null; localidade: string | null; uf: string | null }) {
        return {
            logradouro: (e.logradouro ?? '').trim() || null,
            complemento: (e.complemento ?? '').trim() || null,
            bairro: (e.bairro ?? '').trim() || null,
            cidade: e.localidade, uf: e.uf, cep: e.cep,
        };
    }

    /** O que o grupo de motoboys pode ler antes de aceitar: bairros, distância e valor. Nada de rua, nome de quem compra ou telefone. */
    private static async resumoDaCorrida(c: Prisma.CompraGetPayload<{ select: typeof CompraService.MOTOBOY_SELECT }>) {
        const v = await this.dadosDeQuemVende(c);
        return {
            loja: v.nomeDeBalcao ?? v.base.nome,
            retirada: this.pontoResumo(v.endereco),
            entrega: this.pontoResumo(c.endereco),
            distancia_km: decToNum(c.frete_distancia_km),
            valor: decToNum(c.frete_motoboy_valor) ?? decToNum(c.frete_valor) ?? 0,
            volumes: c.itens.filter((i) => !i.nao_entregue).reduce((s, i) => s + i.quantidade, 0),
        };
    }

    /**
     * Chama o motoboy (ou devolve a chamada que já existe, para enviar de
     * novo). `valor` = quanto quem vende oferece pela corrida; sem ele, vale
     * a taxa de Delivery que o comprador pagou. Só muda enquanto ninguém aceitou.
     */
    static async chamarMotoboy(id: string, userId: string, valor: number | null = null) {
        await this.assertPodeEntregar(id, userId);
        const c = await prisma.compra.findUnique({ where: { id }, select: CompraService.MOTOBOY_SELECT });
        if (!c) throw new NotFoundError('Pedido');
        if (c.frete_metodo !== 'local') throw new ValidationError('Este pedido não é de Delivery');
        if (!CompraService.AGUARDANDO_ENTREGA.includes(c.status)) throw new ValidationError('Só dá para chamar o motoboy de um pedido pago que ainda não foi entregue');
        if (c.grupo_comprador_id) throw new ValidationError('Motoboy para compra em nome de grupo ainda não é suportado — entregue por conta própria');
        if (valor != null && (!Number.isFinite(valor) || valor < 0 || valor > 9999)) throw new ValidationError('Valor da corrida inválido');

        // Confere, antes de chamar, o que o motoboy vai precisar ao aceitar.
        const v = await this.dadosDeQuemVende(c);
        if (!v.endereco?.localidade) throw new ValidationError(`Falta o endereço ${v.quem} — é de lá que o motoboy retira o pedido`);
        if (!v.base.telefone) throw new ValidationError(`Falta o WhatsApp ${v.quem} — o motoboy precisa de um contato na retirada`);
        if (!c.endereco) throw new ValidationError('O pedido não tem endereço de entrega');

        let nonce = c.frete_motoboy_nonce;
        if (!nonce) {
            // Taxa fixa (ou mapa fora do ar no checkout): mede a rota agora,
            // se der, para a mensagem dizer a distância.
            let km = decToNum(c.frete_distancia_km);
            if (km == null) km = await RotaService.distanciaKm(v.endereco, c.endereco);
            nonce = novoNonce();
            const oferta = Math.round((valor ?? decToNum(c.frete_valor) ?? 0) * 100) / 100;
            const travou = await prisma.compra.updateMany({
                where: { id, frete_motoboy_nonce: null, status: { in: [...CompraService.AGUARDANDO_ENTREGA] } },
                data: { frete_motoboy_nonce: nonce, frete_motoboy_chamado_em: new Date(), frete_motoboy_valor: oferta, ...(km != null ? { frete_distancia_km: km } : {}) },
            });
            if (travou.count === 0) {
                // Outra pessoa do grupo chamou no mesmo instante: vale a dela.
                const atual = await prisma.compra.findUnique({ where: { id }, select: { frete_motoboy_nonce: true } });
                if (!atual?.frete_motoboy_nonce) throw new ConflictError('O pedido mudou de estado — atualize a tela');
                nonce = atual.frete_motoboy_nonce;
            } else {
                await this.logEvento(prisma, id, c.status, c.status, 'chamar_motoboy', userId, `R$ ${oferta.toFixed(2)}`);
            }
        } else if (valor != null && !c.frete_motoboy_aceito_em && !c.frete_motoboy_pedido_em) {
            // O valor só muda enquanto ninguém pediu a corrida.
            await prisma.compra.updateMany({
                where: { id, frete_motoboy_nonce: nonce, frete_motoboy_aceito_em: null, frete_motoboy_pedido_em: null },
                data: { frete_motoboy_valor: Math.round(valor * 100) / 100 },
            });
        }
        const fresco = await prisma.compra.findUniqueOrThrow({ where: { id }, select: CompraService.MOTOBOY_SELECT });
        return {
            ref: refDaCorrida(id, fresco.frete_motoboy_nonce as string),
            motoboy: this.motoboyDto(fresco),
            resumo: await this.resumoDaCorrida(fresco),
        };
    }

    /**
     * Desfaz a chamada: o link deixa de valer e, se alguém já tinha aceitado,
     * perde o acesso aos endereços. Serve para trocar de motoboy ou para
     * entregar por conta própria.
     */
    static async cancelarMotoboy(id: string, userId: string) {
        await this.assertPodeEntregar(id, userId);
        const c = await prisma.compra.findUnique({ where: { id }, select: { status: true, frete_motoboy_nonce: true, frete_motoboy_nome: true, frete_motoboy_usuario_id: true, frete_motoboy_aceito_em: true } });
        if (!c) throw new NotFoundError('Pedido');
        if (!c.frete_motoboy_nonce) return { motoboy: null };
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({ where: { id }, data: CompraService.MOTOBOY_LIMPO });
            const nota = !c.frete_motoboy_nome ? 'Ninguém tinha pedido' : c.frete_motoboy_aceito_em ? `Estava com: ${c.frete_motoboy_nome}` : `Tinha pedido: ${c.frete_motoboy_nome}`;
            await this.logEvento(tx, id, c.status, c.status, 'cancelar_motoboy', userId, nota);
        });
        // O entregador tem conta: fica sabendo que a corrida não é mais dele.
        await this.notify(c.frete_motoboy_usuario_id, userId, 'corrida_cancelada', 'Corrida cancelada', 'Quem vende cancelou a chamada desta entrega. Você não precisa mais ir.', id);
        return { motoboy: null };
    }

    private static readonly MOTOBOY_LIMPO = {
        frete_motoboy_nonce: null, frete_motoboy_chamado_em: null, frete_motoboy_valor: null,
        frete_motoboy_nome: null, frete_motoboy_whatsapp: null, frete_motoboy_aceito_em: null,
        frete_motoboy_avisou_em: null, frete_motoboy_usuario_id: null, frete_motoboy_pedido_em: null,
    } as const;

    /** O pedido do link, se o link ainda vale. Link errado, cancelado ou de outro pedido: "não existe". */
    private static async corridaPorRef(ref: unknown) {
        const lido = lerRef(ref);
        const c = lido ? await prisma.compra.findUnique({ where: { id: lido.compraId }, select: CompraService.MOTOBOY_SELECT }) : null;
        if (!lido || !c || !refConfere(c.id, c.frete_motoboy_nonce, lido.assinatura)) {
            throw new NotFoundError('Corrida');
        }
        return c;
    }

    /** Endereços completos e contatos: só para o entregador que quem vende confirmou, enquanto o pedido aguarda entrega. */
    private static async detalhesDaCorrida(c: Prisma.CompraGetPayload<{ select: typeof CompraService.MOTOBOY_SELECT }>) {
        const v = await this.dadosDeQuemVende(c);
        const [nomeComprador, zapComprador] = await Promise.all([
            prisma.usuarioNome.findFirst({ where: { usuario_id: c.usuario_comprador_id }, orderBy: { timestamp: 'desc' }, select: { nome: true } }),
            prisma.usuarioWhatsapp.findFirst({ where: { usuario_id: c.usuario_comprador_id, deleted_at: null }, orderBy: { added_at: 'asc' }, select: { whatsapp_number: true } }),
        ]);
        return {
            retirada: { nome: v.nomeDeBalcao ?? v.base.nome, whatsapp: v.base.telefone, endereco: v.endereco ? this.enderecoCompleto(v.endereco) : null },
            entrega: { nome: nomeComprador?.nome ?? null, whatsapp: zapComprador?.whatsapp_number ?? null, endereco: c.endereco ? this.enderecoCompleto(c.endereco) : null },
            itens: c.itens.filter((i) => !i.nao_entregue).map((i) => ({ titulo: i.titulo_snapshot, quantidade: i.quantidade })),
        };
    }

    /** Quem está logado é o entregador que pediu (ou levou) esta corrida? */
    private static corridaEhDe(c: { frete_motoboy_usuario_id: string | null }, userId: string | null): boolean {
        return !!userId && c.frete_motoboy_usuario_id === userId;
    }

    /**
     * O que a página da corrida e a de cadastro mostram a quem está logado:
     * nome, CPF e WhatsApp da conta e o estado do documento de identidade.
     * `pode` = já pode pedir corridas (nome, CPF e identidade aprovada). O
     * CPF é o da própria pessoa; ninguém mais recebe este retorno.
     */
    static async situacaoDoEntregador(userId: string) {
        const [nome, conta, zap, identidade] = await Promise.all([
            prisma.usuarioNome.findFirst({ where: { usuario_id: userId }, orderBy: { timestamp: 'desc' }, select: { nome: true } }),
            prisma.usuario.findUnique({ where: { id: userId }, select: { cpf: true } }),
            prisma.usuarioWhatsapp.findFirst({ where: { usuario_id: userId, deleted_at: null }, orderBy: { added_at: 'asc' }, select: { whatsapp_number: true } }),
            IdentidadeService.status(userId),
        ]);
        const nomeDaConta = (nome?.nome ?? '').replace(/\s+/g, ' ').trim() || null;
        const identidadeOk = identidade.status === 'aprovada' || !IdentidadeService.exigida();
        const cpf = conta?.cpf ?? null;
        return {
            nome: nomeDaConta,
            cpf,
            whatsapp: zap?.whatsapp_number ?? null,
            identidade: identidade.status,
            identidade_motivo: identidade.motivo,
            pode: identidadeOk && !!nomeDaConta && !!cpf,
        };
    }

    /**
     * A página da corrida. Abrir é público (o login é opcional): quem só tem
     * o link vê bairros, distância e valor. `userId` = quem está logado.
     *   aberta     : ninguém pediu — resumo; logado, também `voce`.
     *   aguardando : quem pede é o entregador que pediu e espera quem vende.
     *   reservada  : outro entregador pediu e espera — nenhum dado.
     *   sua        : quem vende confirmou você — resumo + endereços e contatos.
     *   aceita     : quem vende confirmou outro — nenhum dado.
     *   encerrada  : o pedido já foi entregue ou cancelado — nenhum dado.
     */
    static async verCorrida(ref: unknown, userId: string | null = null) {
        const c = await this.corridaPorRef(ref);
        if (!CompraService.AGUARDANDO_ENTREGA.includes(c.status)) return { situacao: 'encerrada' as const };
        const meu = this.corridaEhDe(c, userId);
        if (c.frete_motoboy_aceito_em) {
            if (!meu) return { situacao: 'aceita' as const };
            return {
                situacao: 'sua' as const, avisou_entrega_em: c.frete_motoboy_avisou_em,
                resumo: await this.resumoDaCorrida(c), detalhes: await this.detalhesDaCorrida(c),
            };
        }
        if (c.frete_motoboy_pedido_em) {
            if (!meu) return { situacao: 'reservada' as const };
            return { situacao: 'aguardando' as const, resumo: await this.resumoDaCorrida(c) };
        }
        return { situacao: 'aberta' as const, resumo: await this.resumoDaCorrida(c), voce: userId ? await this.situacaoDoEntregador(userId) : null };
    }

    /**
     * O entregador pede a corrida (D125). Só com conta e documento de
     * identidade aprovado pela moderação. O nome é o da conta; o WhatsApp é o
     * que ele confirma no formulário. O primeiro a pedir reserva a corrida,
     * mas NÃO vê endereço nenhum: quem vende confirma ou recusa.
     */
    static async pedirCorrida(ref: unknown, userId: string, entrada: { whatsapp?: unknown }) {
        const c = await this.corridaPorRef(ref);
        if (!CompraService.AGUARDANDO_ENTREGA.includes(c.status)) throw new ConflictError('Esta corrida já foi encerrada');
        // Quem comprou e quem vende este pedido não são o entregador dele.
        if (c.usuario_comprador_id === userId) throw new ValidationError('Este pedido é seu: quem comprou não pode pedir a corrida da própria entrega');
        if (await this.isSellerParty(c, userId)) throw new ValidationError('Você é quem vende este pedido: para entregar por conta própria, cancele a chamada do motoboy');
        const eu = await this.situacaoDoEntregador(userId);
        if (!eu.nome) throw new ValidationError('Cadastre o seu nome na conta antes de pedir uma corrida');
        if (!eu.cpf) throw new ValidationError('Cadastre o seu CPF na conta antes de pedir uma corrida');
        if (!eu.pode) {
            throw new ForbiddenError(eu.identidade === 'pendente'
                ? 'Seu documento de identidade está em análise. Você poderá pedir corridas quando a moderação aprovar'
                : 'Para pedir corridas, envie o seu documento de identidade e aguarde a aprovação');
        }
        const whatsapp = whatsappBr(entrada?.whatsapp);
        if (!whatsapp) throw new ValidationError('Informe o seu WhatsApp com DDD');
        const nome = eu.nome.slice(0, 80);
        const pediu = await prisma.compra.updateMany({
            where: {
                id: c.id, frete_motoboy_nonce: c.frete_motoboy_nonce, frete_motoboy_pedido_em: null, frete_motoboy_aceito_em: null,
                status: { in: [...CompraService.AGUARDANDO_ENTREGA] },
            },
            data: { frete_motoboy_nome: nome, frete_motoboy_whatsapp: whatsapp, frete_motoboy_usuario_id: userId, frete_motoboy_pedido_em: new Date() },
        });
        if (pediu.count === 0) throw new ConflictError('Outro entregador já pediu esta corrida');
        await this.logEvento(prisma, c.id, c.status, c.status, 'motoboy_pediu', userId, nome);
        await this.notifySellers(c.id, c.usuario_vendedor_id, userId, 'motoboy_pediu', 'Entregador quer a corrida', `${nome} quer fazer a entrega do pedido. Confirme ou recuse no card do pedido, em Entregas.`, true);
        return this.verCorrida(ref, userId);
    }

    /**
     * Quem vende confirma o entregador que pediu: só agora os endereços e
     * contatos abrem para ele. A escolha de quem entrega é de quem vende.
     */
    static async confirmarMotoboy(id: string, userId: string) {
        await this.assertPodeEntregar(id, userId);
        const c = await prisma.compra.findUnique({ where: { id }, select: CompraService.MOTOBOY_SELECT });
        if (!c) throw new NotFoundError('Pedido');
        if (!c.frete_motoboy_pedido_em || !c.frete_motoboy_usuario_id) throw new ValidationError('Nenhum entregador pediu esta corrida');
        if (!c.frete_motoboy_aceito_em) {
            const confirmou = await prisma.compra.updateMany({
                where: {
                    id, frete_motoboy_nonce: c.frete_motoboy_nonce, frete_motoboy_usuario_id: c.frete_motoboy_usuario_id,
                    frete_motoboy_aceito_em: null, status: { in: [...CompraService.AGUARDANDO_ENTREGA] },
                },
                data: { frete_motoboy_aceito_em: new Date() },
            });
            if (confirmou.count === 0) throw new ConflictError('O pedido mudou de estado — atualize a tela');
            await this.logEvento(prisma, id, c.status, c.status, 'confirmar_motoboy', userId, c.frete_motoboy_nome);
            await this.notify(c.frete_motoboy_usuario_id, userId, 'corrida_confirmada', 'Corrida confirmada', 'Quem vende confirmou você para a entrega. Abra o link da corrida para ver os endereços e os contatos.', id);
        }
        const fresco = await prisma.compra.findUniqueOrThrow({ where: { id }, select: CompraService.MOTOBOY_SELECT });
        return { motoboy: this.motoboyDto(fresco) };
    }

    /**
     * Quem vende recusa o entregador que pediu: o pedido dele é apagado e o
     * mesmo link volta a ficar aberto para outro. (Depois de confirmado, o
     * caminho é "Trocar de motoboy", que mata o link.)
     */
    static async recusarMotoboy(id: string, userId: string) {
        await this.assertPodeEntregar(id, userId);
        const c = await prisma.compra.findUnique({ where: { id }, select: CompraService.MOTOBOY_SELECT });
        if (!c) throw new NotFoundError('Pedido');
        if (!c.frete_motoboy_pedido_em) throw new ValidationError('Nenhum entregador pediu esta corrida');
        if (c.frete_motoboy_aceito_em) throw new ValidationError('Este entregador já foi confirmado. Para tirar a corrida dele, use "Trocar de motoboy"');
        const recusou = await prisma.compra.updateMany({
            where: { id, frete_motoboy_nonce: c.frete_motoboy_nonce, frete_motoboy_usuario_id: c.frete_motoboy_usuario_id, frete_motoboy_aceito_em: null },
            data: { frete_motoboy_nome: null, frete_motoboy_whatsapp: null, frete_motoboy_usuario_id: null, frete_motoboy_pedido_em: null },
        });
        if (recusou.count === 0) throw new ConflictError('O pedido mudou de estado — atualize a tela');
        await this.logEvento(prisma, id, c.status, c.status, 'recusar_motoboy', userId, c.frete_motoboy_nome);
        await this.notify(c.frete_motoboy_usuario_id, userId, 'corrida_recusada', 'Corrida não confirmada', 'Quem vende não confirmou você para esta entrega.', id);
        const fresco = await prisma.compra.findUniqueOrThrow({ where: { id }, select: CompraService.MOTOBOY_SELECT });
        return { motoboy: this.motoboyDto(fresco) };
    }

    /**
     * O entregador confirmado avisa que entregou (2026-12-11). NÃO dá a
     * baixa: a baixa começa o prazo de arrependimento e libera o repasse, e é
     * de quem vende. O aviso grava o instante, entra no histórico do pedido e
     * manda uma notificação a quem vende, que confere e toca em "Registrar
     * entrega". Avisar de novo não repete a notificação.
     */
    static async avisarEntregaDaCorrida(ref: unknown, userId: string) {
        const c = await this.corridaPorRef(ref);
        if (!CompraService.AGUARDANDO_ENTREGA.includes(c.status)) throw new ConflictError('Esta corrida já foi encerrada');
        // Não confirmado, ou de outra pessoa: a mesma resposta de link que não existe.
        if (!c.frete_motoboy_aceito_em || !this.corridaEhDe(c, userId)) throw new NotFoundError('Corrida');
        const avisou = await prisma.compra.updateMany({
            where: {
                id: c.id, frete_motoboy_nonce: c.frete_motoboy_nonce, frete_motoboy_usuario_id: userId,
                frete_motoboy_aceito_em: { not: null }, frete_motoboy_avisou_em: null,
                status: { in: [...CompraService.AGUARDANDO_ENTREGA] },
            },
            data: { frete_motoboy_avisou_em: new Date() },
        });
        if (avisou.count === 1) {
            const nome = c.frete_motoboy_nome ?? 'O entregador';
            await this.logEvento(prisma, c.id, c.status, c.status, 'motoboy_avisou', userId, c.frete_motoboy_nome);
            await this.notifySellers(c.id, c.usuario_vendedor_id, userId, 'motoboy_avisou', 'Motoboy avisou que entregou', `${nome} avisou que entregou o pedido. Confira e toque em "Registrar entrega", em Entregas.`, true);
        }
        // Lê de novo: entre o aviso e a leitura quem vende pode ter cancelado
        // a chamada ou registrado a entrega.
        return this.verCorrida(ref, userId);
    }

    private static async assertPodeEntregar(id: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, frete_metodo: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeEntregar(c, userId))) {
            throw new ForbiddenError('Você não tem permissão para marcar este pedido como entregue');
        }
    }

    /** Produtores distintos dos itens — destinatários das notificações quando
     *  a compra de grupo não tem um vendedor de registro (multi-produtor). */
    private static async produtoresDaCompra(compraId: string): Promise<string[]> {
        const itens = await prisma.compraProduto.findMany({
            where: { compra_id: compraId },
            select: { tipo: { select: { produto: { select: { usuario_vendedor_id: true } } } } },
        });
        return [...new Set(
            itens.map((i) => i.tipo.produto.usuario_vendedor_id).filter((v): v is string => !!v),
        )];
    }

    /** Notifica o(s) vendedor(es) do pedido — o vendedor de registro, ou todos
     *  os produtores dos itens numa compra de grupo multi-produtor. Com
     *  `incluirGestaoDeVendas`, numa venda do grupo também quem gerencia as
     *  vendas dele: quem criou, `perfil / gerenciar` (2026-10-26: a venda
     *  nasce para o grupo quando o comprovante entra, e é a gestão do grupo
     *  que confere o extrato da conta do grupo — não só a produtora do item)
     *  e, desde 2026-11-23, quem tem `produtos / gerenciar` — a mesma régua
     *  de `isSellerParty`: quem pode dar a baixa e tocar o pedido fica
     *  sabendo que ele chegou. `produtos / visualizar` e `aprovar` não. */
    private static async notifySellers(
        compraId: string,
        vendedorId: string | null | undefined,
        actorId: string | null,
        tipo: string,
        titulo: string,
        corpo: string,
        incluirGestaoDeVendas = false,
    ): Promise<void> {
        // Venda grupo-branded (grupo_vendedor_id set): o aviso é sobre a venda
        // do grupo — rotula os destinatários com o grupo. Venda pessoal = null.
        const c = await prisma.compra.findUnique({ where: { id: compraId }, select: { grupo_vendedor_id: true } });
        const grupoId = c?.grupo_vendedor_id ?? null;
        const alvos = new Set<string>(vendedorId ? [vendedorId] : await this.produtoresDaCompra(compraId));
        if (incluirGestaoDeVendas && grupoId) {
            // usuariosComGrant já traz criador + perfil/gerenciar; conta apagada
            // ou banida não recebe aviso.
            const ids = await GrupoAuthService.usuariosComGrant(grupoId, 'produtos', 'gerenciar');
            const vivos = ids.length
                ? await prisma.usuario.findMany({ where: { id: { in: ids }, deleted: false, banned: false }, select: { id: true } })
                : [];
            for (const u of vivos) alvos.add(u.id);
        }
        for (const alvo of alvos) {
            await this.notify(alvo, actorId, tipo, titulo, corpo, compraId, grupoId);
        }
    }

    /**
     * Comprador anexa um comprovante do Pix à própria compra (modo manual) —
     * APPEND-ONLY e SÓ ENQUANTO o pedido aguarda pagamento: cada anexo vira
     * uma linha nova no histórico ("trocar" = anexar por cima, os anteriores
     * ficam), e a baixa do vendedor SELA o conjunto — depois dela nada mais
     * entra nem sai: o histórico é exatamente o material que respaldou a
     * confirmação (disputa, auditoria).
     *
     * A imagem precisa ser um upload do PRÓPRIO comprador (uploaded_by):
     * comprovante é documento de quem paga, e o vínculo não pode apontar para
     * a imagem de outra pessoa.
     */
    static async anexarComprovante(compraId: string, userId: string, imagemId: string, e2eId: string | null = null) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                usuario_comprador_id: true,
                grupo_comprador_id: true,
                usuario_vendedor_id: true,
                status: true,
                pagamento: { select: { id: true, split_mode: true, pix_status: true } },
                itens: { select: { produto_unidade_tipo_id: true } },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeAtuarComoComprador(c, userId, 'gerenciar'))) {
            throw new ForbiddenError('Só o comprador anexa o comprovante do próprio pedido');
        }
        // Gate pelo pagamento da compra (split_mode), não pelo env: pedidos
        // manuais continuam aceitando comprovante mesmo se o modo global for
        // desligado no meio do caminho.
        if (c.pagamento?.split_mode !== 'manual') {
            throw new ValidationError('Este pedido não usa pagamento manual — o comprovante não se aplica');
        }
        if (c.status !== 'pending' || c.pagamento.pix_status === 'paid') {
            throw new ValidationError('O comprovante só pode ser anexado enquanto o pedido aguarda pagamento');
        }
        const img = await prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { uploaded_by: true, imagem_url: true, file_size: true, mime_type: true },
        });
        if (!img) throw new NotFoundError('Imagem');
        if (img.uploaded_by !== userId) throw new ForbiddenError('A imagem não é um upload seu');
        // Comprovante é arquivo do bucket PRIVADO (upload pela rota
        // /comprovante/arquivo). Uma foto pública enviada por POST /imagens
        // teria URL aberta e poderia ser apagada pelo dono depois da baixa.
        if (!ImageService.isPrivada(img.imagem_url)) {
            throw new ValidationError('Envie o comprovante pelo botão de anexar comprovante do pedido');
        }
        // Reenvio do MESMO arquivo logo em seguida (a conexão cai enquanto o
        // servidor modera a imagem, o app mostra "falha" e a pessoa manda de
        // novo): mesma regra do comprovante de repasse (02/11/2026). Mesmo
        // pedido, mesma pessoa, mesmo tamanho e tipo, nos últimos 15 min, não
        // recusado → já está anexado: o upload novo é descartado, sem segundo
        // comprovante nem segundo aviso ao vendedor.
        if (img.file_size != null) {
            const recentes = await prisma.pagamentoPixComprovante.findMany({
                where: { pagamento_pix_id: c.pagamento.id, rejeitado_em: null, imagem_id: { not: imagemId }, enviado_em: { gte: new Date(Date.now() - 15 * 60 * 1000) } },
                select: { imagem_id: true },
            });
            if (recentes.length > 0) {
                const igual = await prisma.imagem.findFirst({
                    where: { id: { in: recentes.map((r) => r.imagem_id).filter((x): x is string => !!x) }, uploaded_by: userId, file_size: img.file_size, mime_type: img.mime_type },
                    select: { id: true },
                });
                if (igual) {
                    console.info(`[CompraService] Comprovante repetido ignorado: compra=${compraId} imagem=${imagemId} igual=${igual.id}`);
                    await ImageService.descartarUploadPrivado(imagemId);
                    return this.getById(compraId, userId);
                }
            }
        }
        // E2E opcional: mesma régua do reembolso (formato + inédito). Não
        // prova nada — vira o código que o vendedor PROCURA no extrato.
        const e2e = await this.normalizarE2e(e2eId, { compraId });

        const agora = new Date();
        const pagamentoId = c.pagamento.id;
        try {
            await prisma.$transaction(async (tx) => {
                // Só entra comprovante se o pedido AINDA aguarda pagamento neste
                // instante (a checagem lá em cima foi feita antes): a condição
                // vai no UPDATE, e 0 linhas = a baixa ou o cancelamento chegou
                // primeiro. O mesmo UPDATE grava o ponteiro do MAIS RECENTE — o
                // "tem comprovante?" barato das listas.
                const { count } = await tx.pagamentoPix.updateMany({
                    where: { id: pagamentoId, pix_status: { not: 'paid' }, compra: { is: { status: 'pending' } } },
                    data: { comprovante_imagem_id: imagemId, comprovante_enviado_em: agora },
                });
                if (count === 0) throw new ValidationError('O comprovante só pode ser anexado enquanto o pedido aguarda pagamento');
                await this.reservarE2e(tx, e2e, compraId, 'pagamento');
                await tx.pagamentoPixComprovante.create({
                    data: { pagamento_pix_id: pagamentoId, imagem_id: imagemId, enviado_em: agora, e2e_id: e2e },
                });
                // D55: com comprovante o pedido deixa de ser carrinho — as linhas
                // saem do carrinho de quem comprou, na MESMA transação (antes
                // era uma gravação solta depois).
                await this.tirarDoCarrinho(tx, c.usuario_comprador_id, c.itens.map((i) => i.produto_unidade_tipo_id));
            });
        } catch (e) {
            // Índice único do E2E: dois pedidos com o mesmo identificador no
            // mesmo instante passavam os dois pela busca de "inédito".
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new ValidationError('Este identificador Pix já foi usado em outro pedido');
            }
            throw e;
        }
        // Valor e nome no corpo: o gesto de verificação do vendedor é olhar o
        // PRÓPRIO extrato — com "R$ 27,50 de Pedro" no aviso, achar a linha é
        // um bater de olhos. E o texto manda conferir, nunca presume pago: o
        // comprovante pode ser forjado ou de transferência agendada — a
        // segurança do modo manual É o humano olhando a conta.
        const [comprador, compraTotais] = await Promise.all([
            fetchUserProfiles([userId]),
            prisma.compra.findUnique({ where: { id: compraId }, select: { total_amount: true } }),
        ]);
        const quem = comprador.get(userId)?.nome ?? 'o comprador';
        const valor = compraTotais?.total_amount != null
            ? `R$ ${Number(compraTotais.total_amount).toFixed(2).replace('.', ',')}`
            : 'Pagamento';
        await this.notifySellers(
            compraId, c.usuario_vendedor_id, userId,
            // Mesmo rótulo do chip de status em Vendas feitas ("Comprovante
            // enviado"): o aviso diz o que ACONTECEU — o comprador mandou o
            // comprovante — e nunca cobra nota fiscal (quem não tem CNPJ não
            // emite; a nota, quando exigida, aparece no próprio pedido).
            'comprovante_recebido', 'Comprovante enviado',
            `${valor} de ${quem} — comprovante anexado. Confira o extrato e confirme em Vendas feitas.`,
            // Venda do grupo: quem gerencia as vendas dele também recebe
            // (sino + push, abrindo a venda na lente do grupo).
            true,
        );
        return this.getById(compraId, userId);
    }

    /**
     * Lembrete matinal de baixas pendentes (modo manual): pedidos com
     * comprovante anexado há 2h+ que seguem aguardando a confirmação do
     * vendedor. Um lembrete por pedido por dia (dedupe pela própria tabela de
     * notificação — tipo + ref_id nas últimas 20h), tom neutro de propósito:
     * o comprovante pode não corresponder a dinheiro no extrato, então o
     * texto cobra a CONFERÊNCIA, nunca anuncia pagamento.
     */
    static async lembrarBaixasPendentes(): Promise<number> {
        const pendentes = await prisma.compra.findMany({
            where: {
                status: 'pending',
                pagamento: {
                    is: {
                        split_mode: 'manual',
                        pix_status: 'pending',
                        comprovante_imagem_id: { not: null },
                        comprovante_enviado_em: { lt: new Date(Date.now() - 2 * 3600_000) },
                    },
                },
            },
            select: {
                id: true, usuario_vendedor_id: true, grupo_vendedor_id: true,
                pagamento: { select: { comprovantes: { select: { rejeitado_em: true }, orderBy: { enviado_em: 'desc' as const }, take: 1 } } },
            },
        });
        let enviados = 0;
        for (const c of pendentes) {
            // Comprovante mais recente recusado pelo vendedor (D37): ele já
            // fez a parte dele — o lembrete se cala até chegar um novo.
            if (c.pagamento?.comprovantes[0]?.rejeitado_em) continue;
            const ja = await prisma.notificacao.findFirst({
                where: {
                    tipo: 'baixa_lembrete',
                    ref_id: c.id,
                    created_at: { gte: new Date(Date.now() - 20 * 3600_000) },
                },
                select: { id: true },
            });
            if (ja) continue;
            const alvos = c.usuario_vendedor_id ? [c.usuario_vendedor_id] : await this.produtoresDaCompra(c.id);
            for (const alvo of alvos) {
                await NotificacaoService.emit({
                    usuarioId: alvo,
                    tipo: 'baixa_lembrete',
                    titulo: 'Pedido aguardando sua confirmação',
                    corpo: 'Há um comprovante esperando conferência — confira o extrato e dê a baixa em Vendas feitas.',
                    refTipo: 'compra',
                    refId: c.id,
                    grupoId: c.grupo_vendedor_id ?? null,
                });
            }
            enviados++;
        }
        return enviados;
    }

    /**
     * Lembrete matinal de NOTAS pendentes: pedidos pagos (ainda não
     * entregues) cuja nota é exigida e não foi anexada — um aviso por
     * vendedor por dia. É lembrete, não cobrança: nada trava sem a nota —
     * vendedor por dia ("{n} pedidos aguardando nota fiscal"), dedupe pela
     * tabela de notificação (tipo `nota_lembrete`, ref = vendedor).
     */
    static async lembrarNotasPendentes(): Promise<number> {
        // Vendas antigas sem snapshot ficariam fora do `not: 'nao_contribuinte'`
        // (NULL não casa): preenche antes, com o perfil atual do emitente.
        await FiscalService.preencherSnapshotEmitente(await prisma.compra.findMany({
            where: { status: { in: ['pago', 'separado', 'conferido'] }, vendedor_perfil_fiscal: null },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, vendedor_perfil_fiscal: true },
        }));
        const abertos = await prisma.compra.findMany({
            where: {
                status: { in: ['pago', 'separado', 'conferido'] },
                nota_fiscal_chave: null,
                nota_fiscal_imagem_id: null,
                vendedor_perfil_fiscal: { not: 'nao_contribuinte' },
            },
            select: { id: true, usuario_vendedor_id: true, frete_metodo: true, vendedor_perfil_fiscal: true, comprador_documento: true, nota_fiscal_solicitada_em: true },
        });
        const porVendedor = new Map<string, number>();
        for (const c of abertos) {
            const exige = FiscalService.notaObrigatoria({
                vendedorPerfil: c.vendedor_perfil_fiscal,
                freteMetodo: c.frete_metodo,
                compradorCnpj: !!c.comprador_documento && somenteDigitos(c.comprador_documento).length === 14,
                solicitada: !!c.nota_fiscal_solicitada_em,
            });
            if (!exige) continue;
            const alvos = c.usuario_vendedor_id ? [c.usuario_vendedor_id] : await this.produtoresDaCompra(c.id);
            for (const a of alvos) porVendedor.set(a, (porVendedor.get(a) ?? 0) + 1);
        }
        let enviados = 0;
        for (const [vendedorId, n] of porVendedor) {
            const ja = await prisma.notificacao.findFirst({
                where: { tipo: 'nota_lembrete', usuario_id: vendedorId, created_at: { gte: new Date(Date.now() - 20 * 3600_000) } },
                select: { id: true },
            });
            if (ja) continue;
            await NotificacaoService.emit({
                usuarioId: vendedorId,
                tipo: 'nota_lembrete',
                titulo: n === 1 ? '1 pedido aguardando nota fiscal' : `${n} pedidos aguardando nota fiscal`,
                corpo: 'A lei exige nota fiscal nesses pedidos. Anexe a chave de acesso ou o arquivo em Vendas feitas.',
                refTipo: 'usuario',
                refId: vendedorId,
            });
            enviados++;
        }
        return enviados;
    }

    /**
     * Serve os BYTES de um comprovante pelo proxy autenticado — a única forma
     * de ler um comprovante, porque o objeto no bucket é privado e a linha de
     * `imagem` guarda a key, não uma URL.
     *
     * Quem pode: o comprador e o seller party — e só. Entregador com grant
     * `entrega_* / entregar` vê o pedido (getById), mas documento bancário do
     * pagador não é insumo de entrega. Cada leitura fica logada: para um
     * documento com nome/CPF/conta, "quem olhou" é resposta que uma disputa
     * ou uma revisão LGPD vai pedir.
     */
    static async getComprovanteArquivo(compraId: string, imagemId: string, userId: string): Promise<{
        buffer?: Buffer;
        body?: import('stream').Readable;
        contentType: string;
        contentLength?: number;
        isPdf: boolean;
    }> {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true,
                usuario_comprador_id: true,
                grupo_comprador_id: true,
                usuario_vendedor_id: true,
                grupo_vendedor_id: true,
                pagamento: {
                    select: {
                        comprovante_imagem_id: true,
                        comprovantes: { select: { imagem_id: true } },
                    },
                },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeAtuarComoComprador(c, userId, 'visualizar')) && !(await this.isSellerParty(c, userId))) {
            // D56: moderação/segurança abrem o comprovante de um pedido alheio
            // para analisar denúncia/recusa — com finalidade registrada
            // (LGPD: acesso restrito, com motivo e rastro). Ninguém mais.
            if (!(await this.ehModeracaoOuSeguranca(userId))) {
                throw new ForbiddenError('Você não tem acesso a este comprovante');
            }
            await AdminActionLogService.record({
                adminId: userId, action: 'ver_comprovante_pix', targetType: 'compra', targetId: compraId,
                reason: `Análise de comprovante ${imagemId} (moderação/segurança)`,
            });
        }
        // O imagemId tem que pertencer ao histórico DESTA compra — sem isso a
        // rota viraria um leitor genérico de imagens alheias por id.
        const ids = new Set((c.pagamento?.comprovantes ?? []).map((r) => r.imagem_id));
        if (c.pagamento?.comprovante_imagem_id) ids.add(c.pagamento.comprovante_imagem_id);
        if (!ids.has(imagemId)) throw new NotFoundError('Comprovante');

        const img = await prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { imagem_url: true, mime_type: true, file_size: true },
        });
        if (!img?.imagem_url) throw new NotFoundError('Comprovante');
        console.log(`[CompraService] Comprovante servido: compra=${compraId} imagem=${imagemId} leitor=${userId}`);

        const stored = img.imagem_url;
        const isPdf = (img.mime_type ?? '').toLowerCase() === 'application/pdf';
        if (stored.startsWith('data:')) {
            // Seed/legado: o valor guardado É o arquivo (data-URI).
            const virgula = stored.indexOf(',');
            const meta = stored.slice(5, virgula);
            const dados = stored.slice(virgula + 1);
            const base64 = /;base64$/i.test(meta);
            const buffer = Buffer.from(base64 ? dados : decodeURIComponent(dados), base64 ? 'base64' : 'utf8');
            return { buffer, contentType: meta.replace(/;base64$/i, '') || 'application/octet-stream', contentLength: buffer.length, isPdf };
        }
        // Legado: URL pública completa (objetos anteriores à privatização
        // moram no bucket principal). Novo: key nua no bucket privado.
        const legacyKey = stored.startsWith('http') ? SpacesService.extractKeyFromUrl(stored) : null;
        if (stored.startsWith('http') && !legacyKey) throw new NotFoundError('Comprovante');
        const obj = await SpacesService.getPrivateObject(legacyKey ?? stored, !!legacyKey);
        return {
            body: obj.body,
            contentType: obj.contentType ?? img.mime_type ?? 'application/octet-stream',
            contentLength: obj.contentLength ?? (img.file_size != null ? Number(img.file_size) : undefined),
            isPdf,
        };
    }

    /**
     * PNG do QR da cobrança arquivado no bucket privado (auditoria), pelo
     * proxy autenticado. Mesma autorização do comprovante: comprador ou
     * seller party. 404 quando a compra não teve QR arquivado (bucket ausente
     * na criação, ou falha de upload) — o copia-e-cola em texto continua no
     * payload do pedido.
     */
    static async getQrCodeArquivo(compraId: string, userId: string): Promise<{
        body: import('stream').Readable;
        contentType: string;
        contentLength?: number;
    }> {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true,
                usuario_comprador_id: true,
                grupo_comprador_id: true,
                usuario_vendedor_id: true,
                grupo_vendedor_id: true,
                pagamento: { select: { qr_code_image_url: true, qr_code_text: true } },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await this.podeAtuarComoComprador(c, userId, 'visualizar')) && !(await this.isSellerParty(c, userId))) {
            throw new ForbiddenError('Você não tem acesso a este pedido');
        }
        const key = c.pagamento?.qr_code_image_url;
        if (!key) {
            // Sem imagem arquivada: regenera do copia-e-cola guardado (mesmo QR).
            const texto = c.pagamento?.qr_code_text;
            if (!texto) throw new NotFoundError('QR Code arquivado');
            console.log(`[CompraService] QR regenerado do copia-e-cola: compra=${compraId} leitor=${userId}`);
            return PixQrArquivoService.regenerar(texto);
        }
        console.log(`[CompraService] QR arquivado servido: compra=${compraId} leitor=${userId}`);
        return PixQrArquivoService.ler(key);
    }

    /**
     * Baixa do pagamento: o comprador pagou direto na chave do vendedor/grupo
     * e anexou o comprovante (ou mandou por fora); quem vende confere o
     * extrato e confirma aqui (markPaidByTxid, com ator no evento — a
     * auditoria mostra QUEM deu a baixa).
     *
     * Só um seller party confirma (assertSeller): é quem vê o dinheiro na
     * própria conta — não existe confirmação de graça por terceiros.
     */
    /** Quem pode LER a compra (comprador, ou quem vê as compras do grupo comprador). */
    static async podeLerCompra(c: { usuario_comprador_id: string; grupo_comprador_id: string | null }, userId: string): Promise<boolean> {
        return this.podeAtuarComoComprador(c, userId, 'visualizar');
    }

    static async confirmarPagamento(id: string, userId: string) {
        const compra = await prisma.compra.findUnique({
            where: { id },
            select: { id: true, status: true, usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true },
        });
        if (!compra) throw new NotFoundError('Pedido');
        await this.assertPodeMexerNaBaixa(compra, userId);
        // Quem comprou não dá baixa no próprio pagamento. Em venda de grupo o
        // "seller party" é qualquer integrante com produtos/gerenciar (ou quem
        // publicou o item): sem esta trava, um integrante comprava do próprio
        // grupo, confirmava o Pix que não fez e levava a mercadoria — e a
        // parte da produtora virava dívida do grupo.
        if (await this.podeAtuarComoComprador(compra, userId, 'gerenciar')) {
            throw new ForbiddenError('Quem fez o pedido não pode confirmar o próprio pagamento — outra pessoa do grupo precisa dar a baixa');
        }
        const pag = await prisma.pagamentoPix.findUnique({
            where: { compra_id: id },
            select: { txid: true, pix_status: true },
        });
        if (!pag?.txid) throw new NotFoundError('Cobrança');
        if (pag.pix_status === 'paid') throw new ValidationError('Este pagamento já foi confirmado');
        // Reembolsado/cancelado têm pix_status ≠ 'paid' — é o estado do PEDIDO
        // que diz se ainda há pagamento a confirmar.
        if (compra.status !== 'pending') {
            throw new ValidationError('Este pedido não está aguardando pagamento');
        }
        const ok = await this.markPaidByTxid(pag.txid, null, { manual: true, confirmado_por: userId }, userId);
        if (!ok) throw new ValidationError('Pagamento não pôde ser confirmado');
        // O aviso ao comprador ("o vendedor confirmou o seu Pix") sai de dentro
        // do markPaidByTxid, junto com o do vendedor.
        return this.getById(id, userId);
    }

    private static async markPaidByTxid(txid: string, e2e: string | null, payload: any, atorId: string | null = null): Promise<boolean> {
        const compraId = await prisma.$transaction(async (tx) => {
            const pag = await tx.pagamentoPix.findUnique({
                where: { txid },
                select: { id: true, compra_id: true, pix_status: true, webhook_count: true },
            });
            if (!pag || pag.pix_status === 'paid') return null;
            // Só um pedido AGUARDANDO pagamento vira 'pago'. Sem isto, um
            // pedido reembolsado ou cancelado (pix_status ≠ 'paid') voltava a
            // 'pago' por uma segunda baixa manual ou por um webhook repetido,
            // e reentrava nas filas de repasse sem o dinheiro existir.
            // A condição vai no próprio UPDATE (e ele vem primeiro): ler o
            // status e gravar depois deixava duas baixas simultâneas (duplo
            // clique) passarem as duas, e deixava uma baixa atropelar um
            // cancelamento que acabou de acontecer. Quem chega em segundo
            // espera a linha, encontra o pedido fora de 'pending' e sai sem
            // gravar nada.
            const { count } = await tx.compra.updateMany({
                where: { id: pag.compra_id, status: 'pending' },
                data: { status: 'pago', paid_at: new Date() },
            });
            if (count === 0) return null;

            await tx.pagamentoPix.update({
                where: { id: pag.id },
                data: {
                    pix_status: 'paid',
                    paid_at: new Date(),
                    end_to_end_id: e2e,
                    last_webhook_type: atorId ? 'manual' : 'pix',
                    last_webhook_payload: payload ?? undefined,
                    last_webhook_at: new Date(),
                    webhook_count: (pag.webhook_count ?? 0) + 1,
                },
            });
            // ator_id NULL = system/webhook event; no modo manual é o vendedor
            // que deu a baixa. The only path into 'pago' is a pending order
            // being confirmed, so de_status is 'pending'.
            await this.logEvento(tx, pag.compra_id, 'pending', 'pago', 'pagar', atorId);

            // Flip every reserved unit on this order to 'vendido'.
            const itens = await tx.compraProduto.findMany({
                where: { compra_id: pag.compra_id },
                select: { id: true },
            });
            for (const item of itens) {
                await transitionCompraProdutoUnits(tx, item.id, ['reservado'], 'vendido');
            }
            // D55: pago é pago — se o vendedor deu a baixa por um comprovante
            // que veio pelo WhatsApp (sem anexo no app), o pedido ainda estava
            // "no carrinho" do comprador; sai agora. No PSP é no-op.
            const dados = await tx.compra.findUnique({
                where: { id: pag.compra_id },
                select: { usuario_comprador_id: true, itens: { select: { produto_unidade_tipo_id: true } } },
            });
            if (dados) {
                await this.tirarDoCarrinho(tx, dados.usuario_comprador_id, dados.itens.map((i) => i.produto_unidade_tipo_id));
            }
            return pag.compra_id;
        });
        if (!compraId) return false;
        const compra = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { usuario_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true },
        });
        const compradorId = compra?.usuario_comprador_id ?? '';
        // Dois avisos, um por lado, com TIPOS distintos — o tipo decide o
        // deep-link do push/sino (vendas × compras) e o texto que cada um lê:
        //  • quem vende: 'pagamento_recebido' → Vendas feitas;
        //  • quem compra: 'pedido_pago' → Compras feitas + modal do evento.
        // Antes o aviso do vendedor saía como 'pedido_pago', e quando a mesma
        // pessoa compra e vende (ou é produtora num pedido de grupo) ela lia
        // "você recebeu um pagamento" no lugar de "seu pagamento foi confirmado".
        // Baixa MANUAL: o ator é quem conferiu o comprovante — e essa pessoa
        // não recebe "Pagamento recebido" sobre o próprio toque (create()
        // descarta auto-notificação); os demais produtores do pedido recebem.
        // Webhook: ator = comprador, para o aviso chegar a todo vendedor.
        await this.notifySellers(
            compraId, compra?.usuario_vendedor_id, atorId ?? compradorId,
            'pagamento_recebido', 'Pagamento recebido', 'Você recebeu um pagamento PIX de um pedido.',
        );
        // Webhook/simulado: ator é o SISTEMA (createdBy null) — passar o próprio
        // comprador como autor faria o create() descartar o aviso como
        // auto-notificação.
        if (compradorId) {
            await NotificacaoService.emit({
                usuarioId: compradorId, tipo: 'pedido_pago', titulo: 'Pagamento confirmado',
                corpo: atorId
                    ? 'O vendedor confirmou o recebimento do seu Pix — pedido em andamento.'
                    : 'Seu pagamento Pix foi confirmado — pedido em andamento.',
                refTipo: 'compra', refId: compraId, createdBy: atorId, grupoId: compra?.grupo_comprador_id ?? null,
            });
        }
        return true;
    }

    // ── Pix conferido pelo banco (D123, 2026-12-09) ─────────────────────────
    // Só existe para o grupo ligado por PIX_BANCO_* (pixBancoService.ts). A
    // conversa com o banco mora lá; aqui mora o que isso faz com o PEDIDO.

    /** Última consulta ao banco por pagamento — segura o "conferir agora" e o clique repetido. */
    private static pixBancoUltimaConsulta = new Map<string, number>();
    private static pixBancoRodada = 0;

    /**
     * Pergunta ao banco por UMA cobrança e age conforme o estado do pedido:
     *
     *  • pedido aguardando + cobrança paga no valor certo → baixa (ator =
     *    sistema), exatamente a mesma `markPaidByTxid` da baixa manual;
     *  • pedido que já saiu de 'pending' (cancelado, baixa manual…) com a
     *    cobrança ainda ativa → remove no banco, para ninguém pagar um pedido
     *    que não existe mais;
     *  • pedido cancelado e o banco diz que foi PAGA → o dinheiro entrou sem
     *    pedido: avisa quem vende e quem comprou para combinarem a devolução.
     *
     * A prova é sempre a resposta do banco à NOSSA pergunta, com o NOSSO
     * txid — nunca um aviso recebido de fora.
     */
    private static async conferirPixNoBanco(pagamentoId: string): Promise<'pago' | 'aguardando' | 'encerrada'> {
        const pag = await prisma.pagamentoPix.findUnique({
            where: { id: pagamentoId },
            select: {
                id: true, txid: true, pix_amount: true, pix_status: true, end_to_end_id: true, expires_at: true,
                cobranca_banco: true, cobranca_banco_encerrada_em: true,
                compra: { select: { id: true, status: true, usuario_vendedor_id: true, grupo_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true } },
            },
        });
        if (!pag?.txid || !pag.cobranca_banco || pag.cobranca_banco_encerrada_em) return 'encerrada';
        // A conta é a de quem vendeu ESTE pedido. Se o bloco saiu do ambiente
        // ou a credencial foi recusada, não há a quem perguntar: a cobrança
        // fica como está (comprovante e baixa manual continuam valendo).
        const conta = PixBancoService.contaDe({ grupoId: pag.compra.grupo_vendedor_id, usuarioId: pag.compra.usuario_vendedor_id });
        if (!conta || !(await PixBancoService.estado(conta)).ligado) return 'aguardando';
        const encerrar = async (extra: Prisma.PagamentoPixUpdateInput = {}) => {
            await prisma.pagamentoPix.update({ where: { id: pag.id }, data: { cobranca_banco_encerrada_em: new Date(), ...extra } });
            this.pixBancoUltimaConsulta.delete(pag.id);
        };
        const pendente = pag.compra.status === 'pending';
        // Baixa já feita pelo próprio banco: nada a perguntar.
        if (!pendente && pag.pix_status === 'paid' && pag.end_to_end_id) { await encerrar(); return 'encerrada'; }

        this.pixBancoUltimaConsulta.set(pag.id, Date.now());
        const cob = await PixBancoService.consultar(conta, pag.txid);
        const centavos = (v: unknown) => Math.round(Number(v) * 100);
        const devido = centavos(pag.pix_amount);
        const recebido = (cob?.pix ?? []).reduce((soma, p) => soma + (Number.isFinite(Number(p.valor)) ? centavos(p.valor) : 0), 0);
        const paga = !!cob && cob.status === 'CONCLUIDA' && cob.pix.length > 0
            && recebido >= devido
            && (cob.valorOriginal == null || centavos(cob.valorOriginal) === devido);
        const e2e = cob?.pix[0]?.endToEndId?.slice(0, 100) ?? null;
        const prova = cob ? { banco: true, status: cob.status, valor_original: cob.valorOriginal, pix: cob.pix.slice(0, 5) } : null;
        // Venceu há mais de uma hora e ninguém pagou: o banco não aceita mais.
        const vencida = !!pag.expires_at && pag.expires_at.getTime() + 60 * 60 * 1000 < Date.now();

        if (pendente) {
            if (paga) {
                const ok = await this.markPaidByTxid(pag.txid, e2e, prova, null);
                if (!ok) return 'aguardando'; // corrida com um cancelamento: a próxima rodada resolve
                await encerrar();
                return 'pago';
            }
            if (!cob || cob.status !== 'ATIVA' || vencida) { await encerrar(); return 'encerrada'; }
            return 'aguardando';
        }

        // Daqui para baixo o pedido já não espera pagamento.
        if (paga) {
            if (pag.pix_status === 'paid') {
                // Quem vende deu a baixa à mão antes da varredura: é o mesmo Pix.
                await encerrar({ end_to_end_id: e2e });
                return 'encerrada';
            }
            await encerrar({ end_to_end_id: e2e, last_webhook_type: 'pix_sem_pedido', last_webhook_payload: prova ?? undefined, last_webhook_at: new Date() });
            const valor = (devido / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
            console.warn(`🏦 Pix pelo banco: a cobrança do pedido ${pag.compra.id} foi paga depois de o pedido sair de 'pending' (${pag.compra.status}).`);
            await this.notifySellers(
                pag.compra.id, pag.compra.usuario_vendedor_id, null,
                'pagamento_recebido', 'Pix recebido de um pedido cancelado',
                `O banco registrou um Pix de ${valor} de um pedido que já estava cancelado. Combine com quem comprou: devolver o valor ou fazer um pedido novo.`,
                true,
            );
            await NotificacaoService.emit({
                usuarioId: pag.compra.usuario_comprador_id, tipo: 'pedido_cancelado', titulo: 'Seu Pix entrou depois do cancelamento',
                corpo: `Você pagou ${valor} de um pedido que já estava cancelado. Fale com quem vende para receber o valor de volta ou fazer um pedido novo.`,
                refTipo: 'compra', refId: pag.compra.id, createdBy: null, grupoId: pag.compra.grupo_comprador_id ?? null,
            });
            return 'encerrada';
        }
        if (cob && cob.status === 'ATIVA' && !vencida) {
            // Se alguém pagar entre a consulta e a remoção, o banco recusa a
            // remoção, isto lança, e a próxima rodada encontra CONCLUIDA.
            await PixBancoService.remover(conta, pag.txid);
        }
        await encerrar();
        return 'encerrada';
    }

    /**
     * Varredura: toda cobrança criada no banco que ainda não foi dada por
     * encerrada. As da última hora são conferidas a cada rodada; as mais
     * velhas, a cada dez (quem paga, paga logo — e o "conferir agora" do
     * pedido não espera a rodada).
     */
    static async varrerPixDoBanco(): Promise<{ conferidos: number; confirmados: number }> {
        if (!PixBancoService.configurado()) return { conferidos: 0, confirmados: 0 };
        const todas = this.pixBancoRodada++ % 10 === 0;
        const abertas = await prisma.pagamentoPix.findMany({
            where: {
                cobranca_banco: { not: null },
                cobranca_banco_encerrada_em: null,
                ...(todas ? {} : { created_at: { gt: new Date(Date.now() - 60 * 60 * 1000) } }),
            },
            select: { id: true },
            orderBy: { created_at: 'desc' },
            take: 200,
        });
        let confirmados = 0;
        for (const p of abertas) {
            try {
                if ((await this.conferirPixNoBanco(p.id)) === 'pago') confirmados++;
            } catch (e) {
                console.error(`🏦 Pix pelo banco: falha ao conferir o pagamento ${p.id} — fica para a próxima rodada:`, (e as Error).message);
            }
        }
        return { conferidos: abertas.length, confirmados };
    }

    /**
     * "Já paguei": quem comprou (ou quem vende) pede a conferência deste
     * pedido agora, sem esperar a varredura. No máximo uma consulta ao banco
     * a cada 10 s por pedido; fora disso devolve só o estado atual. Pedido
     * sem cobrança no banco: devolve o estado atual, sem erro.
     */
    static async conferirPixDoPedido(id: string, userId: string) {
        const atual = await this.getById(id, userId); // também é o controle de acesso
        const pag = await prisma.pagamentoPix.findUnique({
            where: { compra_id: id },
            select: { id: true, cobranca_banco: true, cobranca_banco_encerrada_em: true },
        });
        if (!pag?.cobranca_banco || pag.cobranca_banco_encerrada_em || !PixBancoService.configurado()) return atual;
        const ultima = this.pixBancoUltimaConsulta.get(pag.id) ?? 0;
        if (Date.now() - ultima < 10_000) return atual;
        this.pixBancoUltimaConsulta.set(pag.id, Date.now());
        try {
            await this.conferirPixNoBanco(pag.id);
        } catch (e) {
            console.error(`🏦 Pix pelo banco: falha no "conferir agora" do pedido ${id}:`, (e as Error).message);
            return atual;
        }
        return this.getById(id, userId);
    }

    /** Banco de Mentira (dev): a página "Pagar" pede a conferência na hora. */
    static async conferirPixPorTxid(txid: string): Promise<void> {
        const pag = await prisma.pagamentoPix.findUnique({ where: { txid }, select: { id: true } });
        if (pag) await this.conferirPixNoBanco(pag.id);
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
     * A baixa depende de gente (comprovante pelo WhatsApp, vendedor conferir
     * o extrato), então a tolerância é longa — env
     * MARKETPLACE_PEDIDO_NAO_PAGO_HORAS (padrão 72 h depois do vencimento da
     * cobrança; ≤ 0 desliga). Pedido com comprovante anexado não entra:
     * recusado fica com encerrarPedidosComComprovanteRecusado, pendente de
     * conferência espera o vendedor.
     */
    static async expirarPedidosNaoPagos(agora: Date = new Date()): Promise<{ expirados: number }> {
        const horas = Number(process.env.MARKETPLACE_PEDIDO_NAO_PAGO_HORAS ?? 72);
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
                await this.executarCancelamento(c.id, c.status, null, null, 'Pagamento não realizado dentro do prazo.', 'sistema');
                expirados++;
            } catch (e) {
                console.error(`expirarPedidosNaoPagos: falha na compra ${c.id} — fica para a próxima rodada`, e);
            }
        }
        return { expirados };
    }
}
