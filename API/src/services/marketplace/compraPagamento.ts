// O pagamento do pedido: o comprovante de Pix, a baixa (manual ou pelo
// banco), o QR da cobrança e os lembretes de baixa pendente.
//
// Parte do serviço de pedidos. O resto do sistema chama tudo por `CompraService`
// (compraService.ts), que é a porta de entrada; não importe este arquivo direto.

import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles, fetchGrupoRefs } from './marketplaceUtils';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { PixBancoService } from './pixBanco/pixBancoService';
import { PixQrArquivoService } from './pixQrArquivoService';
import { NotificacaoService } from './notificacaoService';
import { SpacesService } from '../infra/spacesService';
import { ImageService } from '../content/imageService';
import { AdminActionLogService } from '../security/adminActionLogService';
import { transitionCompraProdutoUnits } from './compraEstoque';
import { CompraBase } from './compraBase';
import { CompraConsulta } from './compraConsulta';

export class CompraPagamento {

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
    static async desfazerPagamentoManual(id: string, userId: string): Promise<void> {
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
            await CompraBase.logEvento(tx, id, 'pago', 'pending', 'reverter', userId);
            const itens = await tx.compraProduto.findMany({ where: { compra_id: id }, select: { id: true } });
            for (const item of itens) {
                await transitionCompraProdutoUnits(tx, item.id, ['vendido'], 'reservado');
            }
        });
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
    static async estamparLiberacao(compraId: string, db: Prisma.TransactionClient = prisma): Promise<void> {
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
        if (!(await CompraBase.podeAtuarComoComprador(c, userId, 'gerenciar'))) {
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
                    return CompraConsulta.getById(compraId, userId);
                }
            }
        }
        // E2E opcional: mesma régua do reembolso (formato + inédito). Não
        // prova nada — vira o código que o vendedor PROCURA no extrato.
        const e2e = await CompraBase.normalizarE2e(e2eId, { compraId });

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
                await CompraBase.reservarE2e(tx, e2e, compraId, 'pagamento');
                await tx.pagamentoPixComprovante.create({
                    data: { pagamento_pix_id: pagamentoId, imagem_id: imagemId, enviado_em: agora, e2e_id: e2e },
                });
                // D55: com comprovante o pedido deixa de ser carrinho — as linhas
                // saem do carrinho de quem comprou, na MESMA transação (antes
                // era uma gravação solta depois).
                await CompraBase.tirarDoCarrinho(tx, c.usuario_comprador_id, c.itens.map((i) => i.produto_unidade_tipo_id));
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
        await CompraBase.notifySellers(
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
        return CompraConsulta.getById(compraId, userId);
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
            const alvos = c.usuario_vendedor_id ? [c.usuario_vendedor_id] : await CompraBase.produtoresDaCompra(c.id);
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
        if (!(await CompraBase.podeAtuarComoComprador(c, userId, 'visualizar')) && !(await CompraBase.isSellerParty(c, userId))) {
            // D56: moderação/segurança abrem o comprovante de um pedido alheio
            // para analisar denúncia/recusa — com finalidade registrada
            // (LGPD: acesso restrito, com motivo e rastro). Ninguém mais.
            if (!(await CompraBase.ehModeracaoOuSeguranca(userId))) {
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
        if (!(await CompraBase.podeAtuarComoComprador(c, userId, 'visualizar')) && !(await CompraBase.isSellerParty(c, userId))) {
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

    static async confirmarPagamento(id: string, userId: string) {
        const compra = await prisma.compra.findUnique({
            where: { id },
            select: { id: true, status: true, usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true },
        });
        if (!compra) throw new NotFoundError('Pedido');
        await CompraBase.assertPodeMexerNaBaixa(compra, userId);
        // Quem comprou não dá baixa no próprio pagamento. Em venda de grupo o
        // "seller party" é qualquer integrante com produtos/gerenciar (ou quem
        // publicou o item): sem esta trava, um integrante comprava do próprio
        // grupo, confirmava o Pix que não fez e levava a mercadoria — e a
        // parte da produtora virava dívida do grupo.
        if (await CompraBase.podeAtuarComoComprador(compra, userId, 'gerenciar')) {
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
        const ok = await CompraPagamento.markPaidByTxid(pag.txid, null, { manual: true, confirmado_por: userId }, userId);
        if (!ok) throw new ValidationError('Pagamento não pôde ser confirmado');
        // O aviso ao comprador ("o vendedor confirmou o seu Pix") sai de dentro
        // do markPaidByTxid, junto com o do vendedor.
        return CompraConsulta.getById(id, userId);
    }

    static async markPaidByTxid(txid: string, e2e: string | null, payload: any, atorId: string | null = null): Promise<boolean> {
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
            await CompraBase.logEvento(tx, pag.compra_id, 'pending', 'pago', 'pagar', atorId);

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
                await CompraBase.tirarDoCarrinho(tx, dados.usuario_comprador_id, dados.itens.map((i) => i.produto_unidade_tipo_id));
            }
            return pag.compra_id;
        });
        if (!compraId) return false;
        const compra = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { usuario_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true, grupo_vendedor_id: true },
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
        // 2026-12-25: na venda de GRUPO o dinheiro cai na conta do grupo, e
        // com o Pix conferido pelo banco ninguém precisa abrir o pedido para ele
        // andar. Por isso o aviso vai também a quem responde por essa conta:
        // quem criou o grupo, `perfil / gerenciar` e `financeiro / gerenciar`.
        // O texto leva o valor e o nome do grupo, para servir de lembrete de
        // cada entrada. Uma pessoa recebe um aviso só, mesmo cabendo em dois papéis.
        const grupoVendedorId = compra?.grupo_vendedor_id ?? null;
        const alvos = new Set<string>(compra?.usuario_vendedor_id ? [compra.usuario_vendedor_id] : await CompraBase.produtoresDaCompra(compraId));
        let corpoVenda = 'Você recebeu um pagamento PIX de um pedido.';
        const pagoAgora = await prisma.pagamentoPix.findUnique({ where: { compra_id: compraId }, select: { pix_amount: true } });
        const valor = pagoAgora?.pix_amount != null
            ? Number(pagoAgora.pix_amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
            : null;
        if (grupoVendedorId) {
            const ids = await GrupoAuthService.usuariosComGrant(grupoVendedorId, 'financeiro', 'gerenciar');
            const vivos = ids.length
                ? await prisma.usuario.findMany({ where: { id: { in: ids }, deleted: false, banned: false }, select: { id: true } })
                : [];
            for (const u of vivos) alvos.add(u.id);
            const nomeGrupo = (await fetchGrupoRefs([grupoVendedorId])).get(grupoVendedorId)?.nome ?? null;
            corpoVenda = `${nomeGrupo ? `O grupo ${nomeGrupo}` : 'O grupo'} recebeu um Pix${valor ? ` de ${valor}` : ''} de um pedido.`;
        } else if (valor) {
            corpoVenda = `Você recebeu um Pix de ${valor} de um pedido.`;
        }
        for (const alvo of alvos) {
            await CompraBase.notify(alvo, atorId ?? compradorId, 'pagamento_recebido', 'Pagamento recebido', corpoVenda, compraId, grupoVendedorId);
        }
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
            CompraPagamento.pixBancoUltimaConsulta.delete(pag.id);
        };
        const pendente = pag.compra.status === 'pending';
        // Baixa já feita pelo próprio banco: nada a perguntar.
        if (!pendente && pag.pix_status === 'paid' && pag.end_to_end_id) { await encerrar(); return 'encerrada'; }

        CompraPagamento.pixBancoUltimaConsulta.set(pag.id, Date.now());
        const cob = await PixBancoService.consultar(conta, pag.txid);
        const centavos = (v: unknown) => Math.round(Number(v) * 100);
        const devido = centavos(pag.pix_amount);
        const recebido = (cob?.pix ?? []).reduce((soma, p) => soma + (Number.isFinite(Number(p.valor)) ? centavos(p.valor) : 0), 0);
        const paga = !!cob && cob.status === 'CONCLUIDA' && cob.pix.length > 0
            && recebido >= devido
            && (cob.valorOriginal == null || centavos(cob.valorOriginal) === devido);
        const e2e = cob?.pix[0]?.endToEndId?.slice(0, 100) ?? null;
        const prova = cob ? { banco: true, status: cob.status, valor_original: cob.valorOriginal, pix: cob.pix.slice(0, 5) } : null;
        // 2026-12-22: tarifa ESTIMADA do banco neste Pix, gravada na hora da
        // confirmação com o percentual da conta naquele dia (mudar o percentual
        // depois não reescreve o passado). Sem percentual informado, nada grava.
        const tarifa = conta.tarifaPercentual > 0 ? { tarifa_banco: Math.round(devido * conta.tarifaPercentual / 100) / 100 } : {};
        // Venceu há mais de uma hora e ninguém pagou: o banco não aceita mais.
        const vencida = !!pag.expires_at && pag.expires_at.getTime() + 60 * 60 * 1000 < Date.now();

        if (pendente) {
            if (paga) {
                const ok = await CompraPagamento.markPaidByTxid(pag.txid, e2e, prova, null);
                if (!ok) return 'aguardando'; // corrida com um cancelamento: a próxima rodada resolve
                await encerrar(tarifa);
                return 'pago';
            }
            if (!cob || cob.status !== 'ATIVA' || vencida) { await encerrar(); return 'encerrada'; }
            return 'aguardando';
        }

        // Daqui para baixo o pedido já não espera pagamento.
        if (paga) {
            if (pag.pix_status === 'paid') {
                // Quem vende deu a baixa à mão antes da varredura: é o mesmo Pix.
                await encerrar({ end_to_end_id: e2e, ...tarifa });
                return 'encerrada';
            }
            await encerrar({ end_to_end_id: e2e, last_webhook_type: 'pix_sem_pedido', last_webhook_payload: prova ?? undefined, last_webhook_at: new Date() });
            const valor = (devido / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
            console.warn(`🏦 Pix pelo banco: a cobrança do pedido ${pag.compra.id} foi paga depois de o pedido sair de 'pending' (${pag.compra.status}).`);
            await CompraBase.notifySellers(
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
        // Modo de teste do aviso do banco: só o webhook fecha pedido.
        if (PixBancoService.somenteWebhook()) return { conferidos: 0, confirmados: 0 };
        const todas = CompraPagamento.pixBancoRodada++ % 10 === 0;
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
                if ((await CompraPagamento.conferirPixNoBanco(p.id)) === 'pago') confirmados++;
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
        const atual = await CompraConsulta.getById(id, userId); // também é o controle de acesso
        const pag = await prisma.pagamentoPix.findUnique({
            where: { compra_id: id },
            select: { id: true, cobranca_banco: true, cobranca_banco_encerrada_em: true },
        });
        if (!pag?.cobranca_banco || pag.cobranca_banco_encerrada_em || !PixBancoService.configurado()) return atual;
        // Modo de teste do aviso do banco: o "Já paguei" e a conferência da
        // tela só devolvem o estado atual, sem perguntar ao banco.
        if (PixBancoService.somenteWebhook()) return atual;
        const ultima = CompraPagamento.pixBancoUltimaConsulta.get(pag.id) ?? 0;
        if (Date.now() - ultima < 10_000) return atual;
        CompraPagamento.pixBancoUltimaConsulta.set(pag.id, Date.now());
        try {
            await CompraPagamento.conferirPixNoBanco(pag.id);
        } catch (e) {
            console.error(`🏦 Pix pelo banco: falha no "conferir agora" do pedido ${id}:`, (e as Error).message);
            return atual;
        }
        return CompraConsulta.getById(id, userId);
    }

    /** Aviso do banco: no máximo uma pergunta ao banco a cada 3 s por pedido. */
    private static readonly AVISO_JANELA_MS = 3_000;
    private static pixBancoAvisoAgendado = new Map<string, NodeJS.Timeout>();

    /**
     * Aviso do banco (webhook, D164): o banco DESTA conta disse que caiu Pix
     * nestes txids. O aviso só adianta a pergunta: cada txid que seja de uma
     * cobrança nossa, aberta e desta mesma conta passa pela `conferirPixNoBanco`
     * de sempre, e é a resposta do banco que dá a baixa. O resto é ignorado
     * sem consultar o banco. Devolve quantas conferências foram feitas ou
     * agendadas.
     */
    static async conferirPixDoAviso(conta: { rotulo: string }, txids: string[]): Promise<number> {
        let pedidas = 0;
        for (const txid of txids) {
            const pag = await prisma.pagamentoPix.findUnique({
                where: { txid },
                select: {
                    id: true, cobranca_banco: true, cobranca_banco_encerrada_em: true,
                    compra: { select: { usuario_vendedor_id: true, grupo_vendedor_id: true } },
                },
            });
            if (!pag?.cobranca_banco || pag.cobranca_banco_encerrada_em) continue;
            const dona = PixBancoService.contaDe({ grupoId: pag.compra.grupo_vendedor_id, usuarioId: pag.compra.usuario_vendedor_id });
            if (!dona || dona.rotulo !== conta.rotulo) continue; // aviso de uma conta não mexe em pedido de outra
            pedidas++;
            const conferir = async () => {
                CompraPagamento.pixBancoAvisoAgendado.delete(pag.id);
                try { await CompraPagamento.conferirPixNoBanco(pag.id); }
                catch (e) { console.error(`🏦 Pix pelo banco: falha ao conferir o aviso do pagamento ${pag.id} — a varredura resolve:`, (e as Error).message); }
            };
            const espera = (CompraPagamento.pixBancoUltimaConsulta.get(pag.id) ?? 0) + CompraPagamento.AVISO_JANELA_MS - Date.now();
            if (espera <= 0) { await conferir(); continue; }
            // Consulta recente demais (ex.: a pessoa tocou em "Já paguei" um
            // instante antes de o Pix cair): confere quando a janela abrir.
            if (CompraPagamento.pixBancoAvisoAgendado.has(pag.id)) continue;
            const t = setTimeout(() => { void conferir(); }, espera);
            t.unref?.();
            CompraPagamento.pixBancoAvisoAgendado.set(pag.id, t);
        }
        return pedidas;
    }

    /** Banco de Mentira (dev): a página "Pagar" pede a conferência na hora. */
    static async conferirPixPorTxid(txid: string): Promise<void> {
        if (PixBancoService.somenteWebhook()) return; // modo de teste: só o aviso fecha pedido
        const pag = await prisma.pagamentoPix.findUnique({ where: { txid }, select: { id: true } });
        if (pag) await CompraPagamento.conferirPixNoBanco(pag.id);
    }
}
