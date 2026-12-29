// O andamento do pedido depois de pago: separado, conferido, entregue,
// voltar uma etapa, entrega não realizada e o comprovante de postagem.
//
// Parte do serviço de pedidos. O resto do sistema chama tudo por `CompraService`
// (compraService.ts), que é a porta de entrada; não importe este arquivo direto.

import { situacaoNaoRecebi } from './tetoVendasService';
import { avisarModeracao } from '../security/avisoModeracaoService';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { FiscalService } from '../fiscal/fiscalService';
import { somenteDigitos } from '../fiscal/documentos';
import { MelhorEnvioService } from './melhorEnvioService';
import { ImageService } from '../content/imageService';
import { CompraBase } from './compraBase';
import { CompraConsulta } from './compraConsulta';
import { CompraPagamento } from './compraPagamento';
import { CompraEmailPostagem } from './compraEmailPostagem';
import { reais } from '../../utils/dinheiro';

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

export class CompraEntrega {
    /** Dentro desta janela, a mesma tentativa de entrega (pessoa + texto) é o mesmo toque repetido. */
    static readonly TENTATIVA_REPETIDA_MS = 5_000;

    static async marcarSeparado(id: string, userId: string) {
        await CompraBase.assertSeller(id, userId);
        await CompraBase.transicionar(id, 'separado', 'separar', userId);
        const res = await CompraConsulta.getById(id, userId);
        await CompraBase.notifyBuyers(id, userId, 'pedido_separado', 'Pedido separado', 'Seu pedido foi separado pelo vendedor.');
        return res;
    }
    static async marcarConferido(id: string, userId: string, imagemId: string | null = null) {
        await CompraBase.assertSeller(id, userId);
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
        await CompraBase.transicionar(id, 'conferido', 'conferir', userId, null, imagemId);
        const res = await CompraConsulta.getById(id, userId);
        await CompraBase.notifyBuyers(id, userId, 'pedido_conferido', 'Pedido conferido', 'Seu pedido foi conferido e está pronto.');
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
            custo = reais(custo);
        }
        // Venda de GRUPO pelos Correios: quem pagou a postagem. 'membro' (do
        // próprio bolso) vira pendência de reembolso em Repasses do grupo;
        // 'grupo' (caixa do grupo) não gera nada. Validado antes da transição.
        const pagoPor = (custoPagoPor ?? '').trim().toLowerCase() || null;
        if (pagoPor && pagoPor !== 'grupo' && pagoPor !== 'membro') {
            throw new ValidationError("Quem pagou a postagem: informe 'grupo' ou 'membro'");
        }
        await CompraBase.assertPodeEntregar(id, userId);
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
        // O código gravado é SEMPRE o do Melhor Envio (2026-12-20): um
        // código digitado na baixa é ignorado.
        if (comEtiqueta && !atual.frete_rastreio) {
            const dono = CompraBase.donoMelhorEnvio(atual);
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
        // Despacho só com a etiqueta do Melhor Envio gerada pelo pedido
        // (D117, 2026-12-05) — e, desde 2026-12-20, SEM exceção: a postagem
        // "de balcão" (rastreio, valor e recibo digitados) deixou de existir
        // também para pedido antigo e para compra em nome de grupo. Pedido
        // que não consegue etiqueta sai por reembolso.
        if (atual.frete_metodo === 'correios' && !comEtiqueta) {
            throw new ValidationError('Gere a etiqueta pelo Melhor Envio antes de registrar o despacho deste pedido');
        }
        // `pagoPor` só faz sentido numa venda de grupo pelos Correios — fora
        // disso é ignorado, para a coluna nunca dizer algo sobre um frete que
        // não existe.
        // A08-1 (revisão de 2026-12-21): com etiqueta, o custo e quem pagou já
        // foram gravados na COMPRA da etiqueta, pelo servidor. O que vier no
        // corpo deste pedido é ignorado — antes sobrescrevia aqueles valores,
        // e quem dava a baixa criava uma "postagem do bolso" de qualquer valor
        // a receber do grupo. Fora dos Correios o custo digitado não existe.
        if (comEtiqueta || atual.frete_metodo !== 'correios') custo = null;
        const gravarPagoPor = !comEtiqueta && pagoPor && atual.grupo_vendedor_id && atual.frete_metodo === 'correios' ? pagoPor : null;
        // Uma transação só: a etapa 'entregue', o aviso de nota ausente, os
        // dados da postagem e a data de liberação do repasse. Eram quatro
        // gravações soltas; se o servidor caísse antes da última, o pedido
        // ficava 'entregue' sem `liberacao_prevista` e nunca entrava na fila
        // de repasse (e 'entregue' não se desfaz nem se repete).
        await CompraBase.transicionar(id, 'entregue', 'entregar', userId, null, null, null, async (tx) => {
            if (motivoNotaAusente) {
                await CompraBase.logEvento(tx, id, 'entregue', 'entregue', 'entregue_sem_nota', userId, `aviso: ${motivoNotaAusente} — ${FiscalService.mensagemNota(motivoNotaAusente)}`);
            }
            if (codigoDaEtiqueta || custo != null || gravarPagoPor) {
                await tx.compra.update({
                    where: { id },
                    data: {
                        ...(codigoDaEtiqueta ? { frete_rastreio: codigoDaEtiqueta } : {}),
                        ...(custo != null ? { frete_custo_real: custo } : {}),
                        ...(gravarPagoPor ? { frete_custo_pago_por: gravarPagoPor } : {}),
                    },
                });
            }
            await CompraPagamento.estamparLiberacao(id, tx);
        });
        // A moderação só é avisada se a nota não aparecer em 7 dias (D178,
        // 2026-12-27): ver fiscal/vendasSemNotaService.ts.
        const res = await CompraConsulta.getById(id, userId);
        // Despacho por transportadora (2026-12-13): quem vende entregou o
        // pacote à transportadora, não a quem comprou. O aviso diz "postado"
        // e leva o código de rastreio, quando há. O tipo do aviso e o status
        // gravado continuam os mesmos ('pedido_entregue' / 'entregue').
        if (atual?.frete_metodo === 'correios') {
            const rastreio = codigoDaEtiqueta || atual.frete_rastreio || null;
            await CompraBase.notifyBuyers(id, userId, 'pedido_entregue', 'Pedido postado',
                `Seu pedido foi postado na transportadora e está a caminho.${rastreio ? ` Código de rastreio: ${rastreio}. Acompanhe em ${CompraBase.linkDeRastreio(rastreio, comEtiqueta)}` : ''}`);
            // 2026-12-20: e também por e-mail, com os dados do pedido, o
            // código e o link de rastreio — só quando já há código; sem ele,
            // o e-mail sai quando o código chegar. Fora do await: não segura a baixa.
            void CompraEmailPostagem.avisar(id);
        } else {
            await CompraBase.notifyBuyers(id, userId, 'pedido_entregue', 'Pedido entregue', 'Seu pedido foi marcado como entregue.');
        }
        return res;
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
        if (!(await CompraBase.podeEntregar(c, userId))) {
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
            !(await CompraBase.podeVerEntrega(c, userId))
            && !(await CompraBase.podeAtuarComoComprador(c, userId, 'visualizar'))
            && !(await CompraBase.isSellerParty(c, userId))
        ) {
            throw new ForbiddenError('Você não tem acesso a este comprovante');
        }
        if (!c.frete_comprovante_imagem_id) throw new NotFoundError('Comprovante');
        console.log(`[CompraService] Comprovante de postagem servido: compra=${compraId} imagem=${c.frete_comprovante_imagem_id} leitor=${userId}`);
        return ImageService.resolveArquivoPrivado(c.frete_comprovante_imagem_id);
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
        // 2026-12-26: a entrega marcada POR ENGANO se desfaz, numa janela
        // curta e com travas próprias (ver desfazerEntrega).
        if (c.status === 'entregue') return CompraEntrega.desfazerEntrega(id, userId);
        // ALT-5: desfazer a BAIXA ('pago' → 'pending') é mexer no caixa, e é de
        // quem cuida do financeiro; as outras etapas continuam de quem vende.
        if (c.status === 'pago') await CompraBase.assertPodeMexerNaBaixa(c, userId);
        else await CompraBase.assertSeller(id, userId);
        // 'entregue' não passa por aqui (ver desfazerEntrega, acima): fora da
        // janela do engano, erro na entrega vira disputa (não recebi / devolução).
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
            await CompraPagamento.desfazerPagamentoManual(id, userId);
        } else {
            await CompraBase.transicionar(id, prev, 'reverter', userId);
        }
        const res = await CompraConsulta.getById(id, userId);
        // O comprador já foi avisado da etapa que acabou de ser desfeita —
        // sem este aviso ele ficaria com a informação errada.
        const ROTULO: Record<string, string> = { pago: 'pagamento confirmado', separado: 'separado', conferido: 'conferido' };
        await CompraBase.notifyBuyers(
            id, userId, 'pedido_revertido', 'Etapa do pedido desfeita',
            `O vendedor desfez a última etapa — seu pedido voltou para "${ROTULO[prev] ?? prev}".`,
        );
        return res;
    }

    /** Quanto tempo depois de marcar a entrega ainda dá para desfazer o engano. */
    static readonly DESFAZER_ENTREGA_MINUTOS = 30;

    /**
     * Desfaz uma entrega marcada POR ENGANO (2026-12-26, pedido dela).
     *
     * A entrega dispara três coisas: o prazo de arrependimento de quem comprou,
     * a data de liberação do repasse e o aviso "pedido entregue". Por isso ela
     * não se desfazia. Mas marcar é um toque numa lista de pedidos parecidos, e
     * o engano deixava o pedido "entregue" sem ter sido, com aviso falso a quem
     * comprou. Agora o engano se corrige, só enquanto TODAS estas travas valem:
     *
     *  1. no máximo 30 minutos desde a marcação (tempo de perceber o engano,
     *     pouco para servir de manobra depois de uma reclamação);
     *  2. nenhum repasse deste pedido foi pago;
     *  3. quem comprou não pediu devolução, não marcou "não recebi" e não
     *     avaliou o produto nem quem vende depois da marcação;
     *  4. quem desfaz é quem pode marcar a entrega deste pedido;
     *  5. não é despacho por transportadora: ali a "entrega" é a postagem, com
     *     etiqueta e e-mail de rastreio já enviados.
     *
     * O pedido volta à etapa em que estava antes da entrega, a data de
     * liberação do repasse é apagada (é regravada quando a entrega for marcada
     * de novo) e quem comprou é avisado de que foi engano. O histórico guarda
     * as duas linhas: a entrega e o desfazer, com quem fez cada uma.
     */
    private static async desfazerEntrega(id: string, userId: string) {
        await CompraBase.assertPodeEntregar(id, userId);
        const RECUSA = 'A entrega não pode mais ser desfeita';
        const FORA = `${RECUSA} — se houve erro, trate pela devolução ou pelo "não recebi" de quem comprou`;
        const prev = await prisma.$transaction(async (tx) => {
            const c = await tx.compra.findUnique({
                where: { id },
                select: {
                    status: true, frete_metodo: true, usuario_comprador_id: true,
                    usuario_vendedor_id: true, grupo_vendedor_id: true,
                    itens: { select: { post_id: true, nao_entregue: true } },
                },
            });
            if (!c) throw new NotFoundError('Pedido');
            if (c.status !== 'entregue') throw new ValidationError('O pedido mudou de etapa agora há pouco — atualize a tela e confira');
            if (c.frete_metodo === 'correios') {
                throw new ValidationError('A postagem não pode ser desfeita: a etiqueta já foi usada e quem comprou já recebeu o rastreio. Se houve erro, trate pela devolução');
            }
            const entrega = await tx.compraStatusEvento.findFirst({
                where: { compra_id: id, acao: 'entregar', para_status: 'entregue' },
                orderBy: { criado_em: 'desc' },
                select: { criado_em: true, de_status: true },
            });
            if (!entrega) throw new ValidationError(FORA);
            const limite = entrega.criado_em.getTime() + CompraEntrega.DESFAZER_ENTREGA_MINUTOS * 60_000;
            if (Date.now() > limite) {
                throw new ValidationError(`${RECUSA}: já passaram ${CompraEntrega.DESFAZER_ENTREGA_MINUTOS} minutos. Se houve erro, trate pela devolução ou pelo "não recebi" de quem comprou`);
            }
            if (await tx.repasse.count({ where: { compra_id: id } })) {
                throw new ValidationError(`${RECUSA}: o repasse deste pedido já foi pago`);
            }
            if (c.itens.some((i) => i.nao_entregue) || await tx.compraDevolucaoItem.count({ where: { compra_id: id } })) {
                throw new ValidationError(`${RECUSA}: quem comprou já abriu uma devolução ou informou que não recebeu`);
            }
            const [avaliouProduto, avaliouVendedor] = await Promise.all([
                tx.avaliacaoProduto.count({
                    where: { usuario_id: c.usuario_comprador_id, produto_id: { in: c.itens.map((i) => i.post_id) }, updated_at: { gte: entrega.criado_em } },
                }),
                tx.avaliacaoVendedor.count({
                    where: {
                        comprador_id: c.usuario_comprador_id, updated_at: { gte: entrega.criado_em },
                        ...(c.grupo_vendedor_id ? { grupo_vendedor_id: c.grupo_vendedor_id } : { usuario_vendedor_id: c.usuario_vendedor_id }),
                    },
                }),
            ]);
            if (avaliouProduto || avaliouVendedor) throw new ValidationError(`${RECUSA}: quem comprou já avaliou este pedido`);

            const antes = ['pago', 'separado', 'conferido'].includes(entrega.de_status ?? '') ? entrega.de_status as string : 'conferido';
            // Só grava se o pedido AINDA está 'entregue' (dois toques, ou um
            // pedido de devolução que entrou neste instante).
            const { count } = await tx.compra.updateMany({ where: { id, status: 'entregue' }, data: { status: antes, liberacao_prevista: null } });
            if (count === 0) throw new ValidationError('O pedido mudou de etapa agora há pouco — atualize a tela e confira');
            await CompraBase.logEvento(tx, id, 'entregue', antes, 'reverter', userId, 'entrega marcada por engano');
            return antes;
        });
        const res = await CompraConsulta.getById(id, userId);
        const ROTULO: Record<string, string> = { pago: 'pagamento confirmado', separado: 'separado', conferido: 'conferido' };
        await CompraBase.notifyBuyers(
            id, userId, 'pedido_revertido', 'A entrega foi marcada por engano',
            `Seu pedido tinha sido marcado como entregue por engano e voltou para "${ROTULO[prev] ?? prev}". Ele ainda não foi entregue; o prazo de arrependimento só começa quando a entrega for registrada de verdade.`,
        );
        return res;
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
        await CompraBase.assertPodeEntregar(id, userId);
        const rotulo = ENTREGA_NAO_REALIZADA_ROTULO[motivo];
        const notaEvento = [rotulo, notaLimpa].filter(Boolean).join(' — ');
        const gravou = await prisma.$transaction(async (tx) => {
            // Trava a linha do pedido: a checagem do status e a gravação da
            // tentativa acontecem sem que uma baixa de entrega (ou um
            // reembolso) entre no meio.
            const [linha] = await tx.$queryRaw<{ status: string }[]>`SELECT status FROM compra WHERE id = ${id}::uuid FOR UPDATE`;
            if (!linha) throw new NotFoundError('Pedido');
            if (!CompraBase.AGUARDANDO_ENTREGA.includes(linha.status)) {
                throw new ValidationError('Este pedido não está aguardando entrega');
            }
            // Toque duplo: a mesma pessoa, o mesmo texto, nos últimos segundos.
            // A janela é curta de propósito (era 1 minuto até 2026-11-19): com
            // um motivo só na lista (Correios) e sem detalhe, a segunda
            // tentativa de verdade tem o mesmo texto da primeira, e a janela
            // longa a engolia em silêncio. Pode haver quantas tentativas forem
            // necessárias; isto só segura o envio repetido do mesmo toque.
            const repetida = await tx.compraStatusEvento.findFirst({
                where: { compra_id: id, acao: 'tentativa_entrega', ator_id: userId, nota: notaEvento, criado_em: { gte: new Date(Date.now() - CompraEntrega.TENTATIVA_REPETIDA_MS) } },
                select: { id: true },
            });
            if (repetida) return false;
            await CompraBase.logEvento(tx, id, linha.status, linha.status, 'tentativa_entrega', userId, notaEvento);
            return true;
        });
        if (gravou) {
            const c = await prisma.compra.findUnique({ where: { id }, select: { usuario_vendedor_id: true } });
            const detalhe = `${rotulo}${notaLimpa ? ` (${notaLimpa})` : ''}`;
            await CompraBase.notifyBuyers(
                id, userId, 'pedido_entrega_falhou', 'Entrega não realizada',
                `Não foi possível entregar o seu pedido: ${detalhe.charAt(0).toLowerCase()}${detalhe.slice(1)}. Combine uma nova entrega com quem vende.`,
            );
            // Quem vende fica sabendo quando foi outra pessoa que tentou (o
            // aviso a si mesmo é descartado pelo próprio serviço de avisos).
            await CompraBase.notifySellers(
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
        await CompraBase.assertPodeAtuarComoComprador(compra, userId, 'gerenciar');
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
        await CompraBase.notifySellers(compraId, compra.usuario_vendedor_id, userId, 'pedido_nao_entregue', 'Item não recebido', 'O comprador reportou um item como não entregue.');
        return CompraConsulta.getById(compraId, userId);
    }

    /**
     * "Não recebi" do pedido inteiro (D179). Avisa quem vende e a moderação, e
     * vale também para o pedido pago e atrasado, em que a entrega nunca foi
     * marcada. Fica registrado como evento; o status não muda.
     */
    static async naoRecebi(compraId: string, userId: string) {
        const compra = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true },
        });
        if (!compra) throw new NotFoundError('Pedido');
        await CompraBase.assertPodeAtuarComoComprador(compra, userId, 'gerenciar');
        await prisma.$transaction(async (tx) => {
            // Dois toques seguidos entram em fila: o segundo já acha a reclamação.
            await tx.$queryRaw`SELECT id FROM compra WHERE id = ${compraId}::uuid FOR UPDATE`;
            const c = await tx.compra.findUniqueOrThrow({
                where: { id: compraId },
                select: { status: true, frete_metodo: true, frete_prazo_dias: true, pagamento: { select: { paid_at: true } }, eventos: { orderBy: { criado_em: 'asc' }, select: { acao: true } } },
            });
            const s = situacaoNaoRecebi(c);
            if (s.avisado) throw new ValidationError('A Feirinha Top já foi avisada deste pedido');
            if (!s.pode) throw new ValidationError('Este pedido ainda está no prazo de entrega');
            if (c.status === 'entregue') {
                await tx.compraProduto.updateMany({
                    where: { compra_id: compraId },
                    data: { nao_entregue: true, nao_entregue_informado_por: userId, nao_entregue_informado_at: new Date(), nao_entregue_note: 'Não recebido' },
                });
            }
            await CompraBase.logEvento(tx, compraId, c.status, c.status, 'nao_recebi', userId, null, null, compra.grupo_comprador_id);
        });
        await CompraBase.notifySellers(compraId, compra.usuario_vendedor_id, userId, 'pedido_nao_entregue', 'Pedido não recebido', 'Quem comprou avisou que não recebeu este pedido. A Feirinha Top também foi avisada.', true);
        await avisarModeracao({
            tipo: 'moderacao_nao_recebi',
            titulo: 'Pedido não recebido',
            corpo: 'Uma pessoa pagou e avisou que não recebeu o pedido. Veja em Vendas em aberto.',
            refTipo: 'compra', refId: compraId, createdBy: userId,
        });
        return CompraConsulta.getById(compraId, userId);
    }
}
