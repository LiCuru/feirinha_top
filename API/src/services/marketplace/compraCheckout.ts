// Fechar um pedido: a compra direta e a compra pelo carrinho, com as travas
// de quem compra (bloqueio, limite de pedidos em aberto, compra pelo grupo).
//
// Parte do serviço de pedidos. O resto do sistema chama tudo por `CompraService`
// (compraService.ts), que é a porta de entrada; não importe este arquivo direto.

import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError, ConflictError } from '../../middleware/errorHandler';
import { compraPorGrupoAtiva, COMPRA_POR_GRUPO_DESLIGADA } from './recursos';
import { decToNum } from './marketplaceUtils';
import { FiscalService } from '../fiscal/fiscalService';
import { somenteDigitos } from '../fiscal/documentos';
import { UsuarioSuspensaoService } from '../user/usuarioSuspensaoService';
import { GrupoSuspensaoService } from '../grupo/grupoSuspensaoService';
import { FreteService, FreteEscolha, FreteMetodo } from './freteService';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { GrupoRepasseService } from './grupoRepasseService';
import { MensalidadeService } from './mensalidadeService';
import { CompraBloqueioService, LadoVendedor } from './compraBloqueioService';
import { CompraQuarentenaService } from './compraQuarentenaService';
import { assertCompradorTemNome, assertCompradorTemWhatsapp, cpfDoCompradorExigido, assertEnderecoOwned, claimUnits, linkUnitsToCompraProduto, transitionCompraProdutoUnits } from './compraEstoque';
import { CompraBase } from './compraBase';
import { CompraConsulta } from './compraConsulta';
import { CompraRateio } from './compraRateio';
import { reais } from '../../utils/dinheiro';

/** Sinal interno: outro checkout do mesmo comprador terminou enquanto este montava o plano. */
class CheckoutSimultaneo extends Error {}

export class CompraCheckout {
    /** Teto por linha do pedido — o mesmo do carrinho (`setCarrinhoItemBody`). */
    static readonly QUANTIDADE_MAX_POR_ITEM = 9999;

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
     * Teto de UNIDADES em pedidos não pagos por conta (revisão de 2026-12-21,
     * A04-2). O teto de pedidos acima deixa o primeiro carrinho passar inteiro,
     * e um carrinho são até 50 linhas de 9.999 unidades: uma conta nova
     * reservava o estoque da feira de uma vez, sem pagar. Aqui a conta é em
     * unidades, vale desde o primeiro pedido e cresce com o histórico: cada
     * pedido já pago soma uma vez o teto-base, até dez vezes.
     *
     * Env MARKETPLACE_MAX_UNIDADES_EM_ABERTO (padrão 100; ≤ 0 desliga).
     * `ignorar` = pedidos abertos que este checkout substitui ou reaproveita
     * (as unidades deles já estão dentro de `novas`).
     */
    private static async assertLimiteUnidadesEmAberto(userId: string, novas: number, ignorar: string[] = [], db: Prisma.TransactionClient = prisma): Promise<void> {
        const base = Number(process.env.MARKETPLACE_MAX_UNIDADES_EM_ABERTO ?? 100);
        if (!Number.isFinite(base) || base <= 0) return;
        const [pagos, abertas] = await Promise.all([
            db.compra.count({ where: { usuario_comprador_id: userId, pagamento: { is: { pix_status: 'paid' } } }, take: 9 }),
            db.compraProduto.aggregate({
                _sum: { quantidade: true },
                where: { compra: { usuario_comprador_id: userId, status: 'pending', ...(ignorar.length ? { id: { notIn: ignorar } } : {}) } },
            }),
        ]);
        const teto = base * (1 + Math.min(pagos, 9));
        const emAberto = abertas._sum.quantidade ?? 0;
        if (emAberto + novas > teto) {
            const err = new ValidationError(
                emAberto > 0
                    ? `Você já tem ${emAberto} ${emAberto === 1 ? 'unidade reservada' : 'unidades reservadas'} em pedidos aguardando pagamento, e o limite para a sua conta é de ${teto}. Pague ou cancele os pedidos em aberto antes de fazer um novo.`
                    : `Este pedido passa do limite de ${teto} unidades aguardando pagamento para a sua conta. Faça um pedido menor; o limite aumenta a cada pedido pago.`,
            );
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
        await CompraCheckout.assertCompradorPodeComprar(userId);
        await CompraCheckout.assertNaoBloqueado(userId, { usuario_vendedor_id: tipo.produto.usuario_vendedor_id, grupo_vendedor_id: tipo.produto.grupo_vendedor_id });
        const quantidade = input.quantidade ?? 1;
        if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > CompraCheckout.QUANTIDADE_MAX_POR_ITEM) {
            throw new ValidationError('Quantidade inválida');
        }
        if (input.endereco_id) await assertEnderecoOwned(userId, input.endereco_id);
        await assertCompradorTemNome(userId);
        await assertCompradorTemWhatsapp(userId);
        const cpfComprador = await cpfDoCompradorExigido(userId);
        await CompraCheckout.assertLimitePedidosPendentes(userId, 1);
        await CompraCheckout.assertLimiteUnidadesEmAberto(userId, quantidade);

        const preco = decToNum(tipo.precos?.[0]?.preco_unitario);
        if (preco == null || preco <= 0) throw new ValidationError('Variante sem preço definido');
        const titulo = tipo.produto.titulos?.[0]?.titulo ?? 'Produto';
        const subtotal = reais(preco * quantidade);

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

        const split = await CompraRateio.computeSplit(
            [{ sellerId: tipo.produto.usuario_vendedor_id, pessoaId: tipo.produto.responsavel_pessoa_id, subtotal, doGrupo: tipo.produto.do_grupo, postId: tipo.produto.id }],
            tipo.produto.grupo_vendedor_id,
            frete?.valor ?? 0,
        );

        const { charge, pix_key } = await CompraRateio.criarCobrancaPix(split, tipo.produto.grupo_vendedor_id);
        // Snapshot do emitente esperado (perfil/documento/UF da venda).
        const emitente = await FiscalService.snapshotEmitente(tipo.produto.usuario_vendedor_id, tipo.produto.grupo_vendedor_id);

        const compra = await prisma.$transaction(async (tx) => {
            // 0. Fila por comprador + teto de pendentes contado AQUI dentro: a
            //    contagem feita lá em cima, fora da transação, deixava N
            //    pedidos paralelos passarem todos.
            await CompraCheckout.travarComprador(tx, userId);
            await CompraCheckout.assertLimitePedidosPendentes(userId, 1, [], tx);
            await CompraCheckout.assertLimiteUnidadesEmAberto(userId, quantidade, [], tx);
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
            await CompraBase.logEvento(tx, c.id, null, 'pending', 'criar', userId);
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
        await CompraRateio.arquivarQrCobranca(compra.id, charge.pixCopiaCola);
        return CompraConsulta.getById(compra.id, userId);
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
    ): Promise<Awaited<ReturnType<typeof CompraConsulta.getById>>[]> {
        if (!Array.isArray(cart) || cart.length === 0) throw new ValidationError('Carrinho vazio');
        // Compra EM NOME DO GRUPO (CNPJ): ato explícito — o id vem do body,
        // nunca do header de lente. Quem clica precisa de compras/gerenciar
        // no grupo; o grupo precisa de CNPJ; o endereço é do grupo.
        const grupoComprador = grupoCompradorId ? await CompraCheckout.resolverGrupoComprador(userId, grupoCompradorId) : null;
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
            if (total > CompraCheckout.QUANTIDADE_MAX_POR_ITEM) throw new ValidationError('Quantidade inválida');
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
        await CompraCheckout.assertCompradorPodeComprar(userId);
        // Uma checagem por VENDEDOR distinto, não por linha do carrinho.
        const ladosVistos = new Set<string>();
        for (const id of tipoIds) {
            const pr = byId.get(id)!.produto;
            const lado = `${pr.usuario_vendedor_id ?? ''}|${pr.grupo_vendedor_id ?? ''}`;
            if (ladosVistos.has(lado)) continue;
            ladosVistos.add(lado);
            await CompraCheckout.assertNaoBloqueado(userId, { usuario_vendedor_id: pr.usuario_vendedor_id, grupo_vendedor_id: pr.grupo_vendedor_id });
        }
        if (grupoComprador) {
            await CompraCheckout.assertItensCompraveisPeloGrupo(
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
                where: { ...CompraBase.reservaAbertaWhere(userId), itens: { some: { produto_unidade_tipo_id: { in: tipoIds } } } },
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
        await CompraCheckout.assertLimitePedidosPendentes(userId, gruposParaCriar.length, substituidas);
        const unidadesDoCarrinho = [...merged.values()].reduce((a, b) => a + b, 0);
        await CompraCheckout.assertLimiteUnidadesEmAberto(userId, unidadesDoCarrinho, [...substituidas, ...reutilizadas]);
        if (gruposParaCriar.length === 0 && substituidas.length === 0) {
            return Promise.all(reutilizadas.map((id) => CompraConsulta.getById(id, userId)));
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
            split: Awaited<ReturnType<typeof CompraRateio.computeSplit>>;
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
                subtotal: reais(i.preco * i.quantidade),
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

            const split = await CompraRateio.computeSplit(produtores, grupoId, frete?.valor ?? 0);
            const { charge, pix_key } = await CompraRateio.criarCobrancaPix(split, grupoId);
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
            await CompraCheckout.travarComprador(tx, userId);
            const agoraAbertas = await tx.compra.findMany({
                where: { ...CompraBase.reservaAbertaWhere(userId), itens: { some: { produto_unidade_tipo_id: { in: tipoIds } } } },
                select: { id: true },
            });
            if (agoraAbertas.length !== planejadas.size || agoraAbertas.some((a) => !planejadas.has(a.id))) {
                throw new CheckoutSimultaneo();
            }
            await CompraCheckout.assertLimitePedidosPendentes(userId, plans.length, substituidas, tx);
            await CompraCheckout.assertLimiteUnidadesEmAberto(userId, unidadesDoCarrinho, [...substituidas, ...reutilizadas], tx);
            // D55: reservas abertas cujas linhas mudaram saem primeiro, para as
            // unidades voltarem a 'disponivel' antes do claim das novas. Ator =
            // o próprio comprador (foi o carrinho dele que mudou); sem aviso a
            // ninguém — o vendedor não tinha nada a fazer com uma reserva sem
            // comprovante.
            for (const id of substituidas) {
                // Mesma regra de cancelarReservasAbertasDoCarrinho: só sai a
                // reserva que continua aberta neste instante.
                const { count } = await tx.compra.updateMany({ where: { id, ...CompraBase.reservaAbertaWhere(userId) }, data: { status: 'cancelado' } });
                if (count === 0) continue;
                await CompraBase.logEvento(tx, id, 'pending', 'cancelado', 'cancelar', userId, 'Pix refeito a partir do carrinho — as linhas do pedido mudaram', null, grupoComprador?.id ?? null);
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
                await CompraBase.logEvento(tx, c.id, null, 'pending', 'criar', userId, null, null, grupoComprador?.id ?? null);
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
            return CompraCheckout.createFromCart(userId, cart, enderecoId, fretes, grupoCompradorId, true);
        }

        // createdIds segue a ordem de `plans` (um push por plano, na mesma
        // iteração). Fora da transação, best-effort — ver arquivarQrCobranca.
        await Promise.all(createdIds.map((id, i) => CompraRateio.arquivarQrCobranca(id, plans[i]?.charge.pixCopiaCola)));
        return Promise.all([...createdIds, ...reutilizadas].map((id) => CompraConsulta.getById(id, userId)));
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
}
