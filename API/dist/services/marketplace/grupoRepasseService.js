"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoRepasseService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("./marketplaceUtils");
const grupoAuthService_1 = require("../grupo/grupoAuthService");
const notificacaoService_1 = require("./notificacaoService");
const pixManualService_1 = require("./pixManualService");
const imageService_1 = require("../content/imageService");
class GrupoRepasseService {
    static async exigirGrant(grupoId, userId, acesso) {
        const grupo = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
        if (!grupo)
            throw new errorHandler_1.NotFoundError('Grupo');
        if (!(await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(userId, grupoId, 'financeiro', acesso))) {
            throw new errorHandler_1.ForbiddenError(acesso === 'gerenciar'
                ? 'Só quem gerencia as finanças do grupo registra repasses'
                : 'Você não tem acesso às finanças do grupo');
        }
    }
    /**
     * Pendências POR PRODUTOR: compras do grupo liberadas cujo quinhão do
     * produtor ainda não tem linha de repasse. Vem com a chave Pix e o
     * copia-e-cola do TOTAL — o admin paga o acumulado numa transferência só.
     */
    static async pendencias(grupoId, viewerId) {
        await this.exigirGrant(grupoId, viewerId, 'visualizar');
        const agora = new Date();
        const compras = await prismaClient_1.prisma.compra.findMany({
            where: {
                grupo_vendedor_id: grupoId,
                status: 'entregue',
                liberacao_prevista: { not: null, lte: agora },
                pagamento: { pix_status: 'paid' },
            },
            select: {
                id: true,
                usuario_vendedor_id: true,
                liberacao_prevista: true,
                pagamento: { select: { splits: true } },
                repasses: { select: { usuario_id: true } },
                eventos: {
                    where: { para_status: 'entregue' },
                    orderBy: { criado_em: 'desc' },
                    take: 1,
                    select: { criado_em: true },
                },
            },
        });
        const porProdutor = new Map();
        for (const c of compras) {
            const sp = c.pagamento?.splits ?? null;
            if (!sp)
                continue;
            const produtoresSp = Array.isArray(sp.produtores) && sp.produtores.length > 0
                ? sp.produtores
                : sp.produtor
                    ? [{ ...sp.produtor, id: sp.produtor.id ?? c.usuario_vendedor_id }]
                    : [];
            for (const p of produtoresSp) {
                const produtorId = p.id ?? c.usuario_vendedor_id;
                const valor = Number(p.amount ?? 0);
                if (!produtorId || valor <= 0)
                    continue;
                if (c.repasses.some((r) => r.usuario_id === produtorId))
                    continue;
                const entry = porProdutor.get(produtorId) ?? { pix_key: null, total: 0, compras: [] };
                entry.pix_key = p.pix_key ?? entry.pix_key;
                entry.total += valor;
                entry.compras.push({
                    compra_id: c.id,
                    valor,
                    entregue_em: c.eventos[0]?.criado_em ?? null,
                    liberado_em: c.liberacao_prevista,
                });
                porProdutor.set(produtorId, entry);
            }
        }
        const perfis = await (0, marketplaceUtils_1.fetchUserProfiles)([...porProdutor.keys()]);
        const itens = await Promise.all([...porProdutor.entries()].map(async ([produtorId, e]) => {
            const total = Math.round(e.total * 100) / 100;
            // Copia-e-cola do total, direto para a chave do produtor — o admin
            // não digita valor nem chave (é onde nascem os erros).
            const copia_cola = e.pix_key
                ? pixManualService_1.PixManualService.montarCopiaCola({
                    chave: e.pix_key,
                    valor: total,
                    nome: perfis.get(produtorId)?.nome ?? null,
                })
                : null;
            // QR escaneável do mesmo copia-e-cola, para pagar sem copiar/colar.
            const qr_code_base64 = copia_cola
                ? await pixManualService_1.PixManualService.montarQrCodeBase64(copia_cola)
                : null;
            return {
                produtor: perfis.get(produtorId) ?? { id: produtorId, nome: null },
                produtor_id: produtorId,
                pix_key: e.pix_key,
                total,
                compras: e.compras,
                copia_cola,
                qr_code_base64,
            };
        }));
        return itens.sort((a, b) => b.total - a.total);
    }
    /**
     * Registra o pagamento de um LOTE: valida cada compra (do grupo, liberada,
     * quinhão do produtor sem repasse) e cria lote + linhas de repasse numa
     * transação — a idempotência vem da UNIQUE (compra × favorecido) do
     * ledger. O valor é SEMPRE recalculado dos splits congelados, nunca aceito
     * do cliente.
     */
    static async pagar(grupoId, adminId, input) {
        await this.exigirGrant(grupoId, adminId, 'gerenciar');
        const { produtor_id: produtorId, compra_ids: compraIds } = input;
        if (!produtorId || !Array.isArray(compraIds) || compraIds.length === 0) {
            throw new errorHandler_1.ValidationError('Informe o produtor e ao menos uma compra');
        }
        const agora = new Date();
        const compras = await prismaClient_1.prisma.compra.findMany({
            where: { id: { in: compraIds }, grupo_vendedor_id: grupoId },
            select: {
                id: true, status: true, usuario_vendedor_id: true, liberacao_prevista: true,
                pagamento: { select: { pix_status: true, splits: true } },
                repasses: { select: { usuario_id: true } },
            },
        });
        if (compras.length !== compraIds.length)
            throw new errorHandler_1.ValidationError('Alguma compra não existe ou não é deste grupo');
        const linhas = [];
        for (const c of compras) {
            if (c.pagamento?.pix_status !== 'paid')
                throw new errorHandler_1.ValidationError(`Compra ${c.id.slice(0, 8)} ainda não paga`);
            if (c.status !== 'entregue')
                throw new errorHandler_1.ValidationError(`Compra ${c.id.slice(0, 8)} ainda não entregue`);
            if (!c.liberacao_prevista || c.liberacao_prevista > agora) {
                throw new errorHandler_1.ValidationError(`Compra ${c.id.slice(0, 8)} ainda na janela de arrependimento (CDC art. 49)`);
            }
            if (c.repasses.some((r) => r.usuario_id === produtorId)) {
                throw new errorHandler_1.ValidationError(`Compra ${c.id.slice(0, 8)} já tem repasse para este produtor`);
            }
            const sp = c.pagamento?.splits ?? {};
            const produtoresSp = Array.isArray(sp.produtores) && sp.produtores.length > 0
                ? sp.produtores
                : sp.produtor
                    ? [{ ...sp.produtor, id: sp.produtor.id ?? c.usuario_vendedor_id }]
                    : [];
            const alvo = produtoresSp.find((p) => (p.id ?? c.usuario_vendedor_id) === produtorId);
            const valor = Number(alvo?.amount ?? 0);
            if (!alvo || valor <= 0)
                throw new errorHandler_1.ValidationError(`Compra ${c.id.slice(0, 8)} não tem quinhão deste produtor`);
            linhas.push({ compra_id: c.id, valor, pix_key: alvo.pix_key ?? null });
        }
        const total = Math.round(linhas.reduce((s, l) => s + l.valor, 0) * 100) / 100;
        const lote = await prismaClient_1.prisma.$transaction(async (tx) => {
            const novo = await tx.grupoRepasseLote.create({
                data: {
                    grupo_id: grupoId,
                    produtor_id: produtorId,
                    valor: total,
                    observacao: input.observacao ?? null,
                    pago_por: adminId,
                },
            });
            for (const l of linhas) {
                await tx.repasse.create({
                    data: {
                        compra_id: l.compra_id,
                        usuario_id: produtorId,
                        valor: l.valor,
                        pix_key: l.pix_key,
                        metodo: 'grupo_pix_manual',
                        pago_por: adminId,
                        lote_id: novo.id,
                    },
                });
            }
            return novo;
        });
        const grupos = await (0, marketplaceUtils_1.fetchGrupoRefs)([grupoId]);
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: produtorId,
            tipo: 'repasse_pago',
            titulo: 'Repasse do grupo a caminho',
            corpo: `R$ ${total.toFixed(2).replace('.', ',')} de ${grupos.get(grupoId)?.nome ?? 'seu grupo'} (${linhas.length} venda${linhas.length > 1 ? 's' : ''}) — confira sua conta e confirme o recebimento em Finanças.`,
            refTipo: 'grupo_repasse_lote',
            refId: lote.id,
            createdBy: adminId,
        });
        return this.serializarLote(lote.id, adminId);
    }
    /** Anexa comprovante ao lote — append-only, só até a confirmação selar. */
    static async anexarComprovante(loteId, adminId, imagemId) {
        const lote = await prismaClient_1.prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: { id: true, grupo_id: true, produtor_id: true, confirmado_em: true },
        });
        if (!lote)
            throw new errorHandler_1.NotFoundError('Repasse');
        await this.exigirGrant(lote.grupo_id, adminId, 'gerenciar');
        if (lote.confirmado_em)
            throw new errorHandler_1.ValidationError('O produtor já confirmou — o conjunto de comprovantes está selado');
        const img = await prismaClient_1.prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true } });
        if (!img)
            throw new errorHandler_1.NotFoundError('Imagem');
        if (img.uploaded_by !== adminId)
            throw new errorHandler_1.ForbiddenError('A imagem não é um upload seu');
        await prismaClient_1.prisma.grupoRepasseComprovante.create({ data: { lote_id: loteId, imagem_id: imagemId } });
        return this.serializarLote(loteId, adminId);
    }
    /** Confirmação do produtor: só ele, uma vez — sela os comprovantes. */
    static async confirmar(loteId, produtorId) {
        const lote = await prismaClient_1.prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: { id: true, grupo_id: true, produtor_id: true, confirmado_em: true, pago_por: true, valor: true },
        });
        if (!lote)
            throw new errorHandler_1.NotFoundError('Repasse');
        if (lote.produtor_id !== produtorId)
            throw new errorHandler_1.ForbiddenError('Só o produtor favorecido confirma o recebimento');
        if (lote.confirmado_em)
            throw new errorHandler_1.ValidationError('Repasse já confirmado');
        // Comprovante recusado trava a confirmação até chegar um novo: quem
        // disse "essa prova não serve" não pode, no toque seguinte, dar a
        // mesma prova por boa. Lote sem comprovante nenhum segue confirmável —
        // é o caso de quem combinou o Pix por fora e só quer dar baixa.
        const [total, validos] = await Promise.all([
            prismaClient_1.prisma.grupoRepasseComprovante.count({ where: { lote_id: loteId } }),
            prismaClient_1.prisma.grupoRepasseComprovante.count({ where: { lote_id: loteId, rejeitado_em: null } }),
        ]);
        if (total > 0 && validos === 0) {
            throw new errorHandler_1.ValidationError('Você marcou o comprovante como inválido — aguarde o grupo anexar um novo para confirmar o recebimento');
        }
        await prismaClient_1.prisma.grupoRepasseLote.update({ where: { id: loteId }, data: { confirmado_em: new Date() } });
        const perfis = await (0, marketplaceUtils_1.fetchUserProfiles)([produtorId]);
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: lote.pago_por,
            tipo: 'repasse_confirmado',
            titulo: 'Repasse confirmado',
            corpo: `${perfis.get(produtorId)?.nome ?? 'O produtor'} confirmou o recebimento de R$ ${((0, marketplaceUtils_1.decToNum)(lote.valor) ?? 0).toFixed(2).replace('.', ',')}.`,
            refTipo: 'grupo_repasse_lote',
            refId: loteId,
            createdBy: produtorId,
        });
        return this.serializarLote(loteId, produtorId);
    }
    /**
     * O produtor marca um comprovante como inválido (errado/ilegível) antes de
     * confirmar. Só ele, só enquanto o lote não foi confirmado. O admin é
     * avisado para anexar um comprovante correto (append-only). Não desfaz o
     * lote — o dinheiro já foi (ou não) enviado por fora; isto só sinaliza que
     * a prova anexada não serve.
     */
    static async rejeitarComprovante(loteId, comprovanteId, produtorId, motivo) {
        const lote = await prismaClient_1.prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: { id: true, produtor_id: true, confirmado_em: true, pago_por: true },
        });
        if (!lote)
            throw new errorHandler_1.NotFoundError('Repasse');
        if (lote.produtor_id !== produtorId)
            throw new errorHandler_1.ForbiddenError('Só o produtor favorecido pode marcar um comprovante como inválido');
        if (lote.confirmado_em)
            throw new errorHandler_1.ValidationError('Repasse já confirmado — os comprovantes estão selados');
        const comp = await prismaClient_1.prisma.grupoRepasseComprovante.findFirst({
            where: { id: comprovanteId, lote_id: loteId },
            select: { id: true, rejeitado_em: true },
        });
        if (!comp)
            throw new errorHandler_1.NotFoundError('Comprovante');
        if (comp.rejeitado_em)
            throw new errorHandler_1.ValidationError('Este comprovante já foi marcado como inválido');
        await prismaClient_1.prisma.grupoRepasseComprovante.update({
            where: { id: comprovanteId },
            data: {
                rejeitado_em: new Date(),
                rejeitado_por: produtorId,
                motivo: typeof motivo === 'string' ? motivo.slice(0, 500) : null,
            },
        });
        const perfis = await (0, marketplaceUtils_1.fetchUserProfiles)([produtorId]);
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: lote.pago_por,
            tipo: 'repasse_comprovante_rejeitado',
            titulo: 'Comprovante recusado',
            corpo: `${perfis.get(produtorId)?.nome ?? 'O produtor'} marcou um comprovante como inválido${motivo ? `: ${motivo}` : ''}. Anexe um comprovante correto.`,
            refTipo: 'grupo_repasse_lote',
            refId: loteId,
            createdBy: produtorId,
        });
        return this.serializarLote(loteId, produtorId);
    }
    /** Lotes do grupo (visão do admin financeiro). */
    static async listar(grupoId, viewerId) {
        await this.exigirGrant(grupoId, viewerId, 'visualizar');
        const lotes = await prismaClient_1.prisma.grupoRepasseLote.findMany({
            where: { grupo_id: grupoId },
            orderBy: { pago_em: 'desc' },
            take: 60,
            select: { id: true },
        });
        return Promise.all(lotes.map((l) => this.serializarLote(l.id, viewerId)));
    }
    /** Lotes DO produtor logado (visão pessoal — é aqui que ele confirma). */
    static async meus(produtorId) {
        const lotes = await prismaClient_1.prisma.grupoRepasseLote.findMany({
            where: { produtor_id: produtorId },
            orderBy: { pago_em: 'desc' },
            take: 60,
            select: { id: true },
        });
        return Promise.all(lotes.map((l) => this.serializarLote(l.id, produtorId)));
    }
    /**
     * Bytes de um comprovante do lote, pelo proxy autenticado (objeto privado,
     * sem URL pública). Quem pode: o produtor favorecido ou quem tem
     * `financeiro / visualizar` no grupo. Cada leitura fica logada.
     */
    static async comprovanteArquivo(loteId, imagemId, viewerId) {
        const lote = await prismaClient_1.prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: { id: true, grupo_id: true, produtor_id: true },
        });
        if (!lote)
            throw new errorHandler_1.NotFoundError('Repasse');
        if (lote.produtor_id !== viewerId) {
            if (!(await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(viewerId, lote.grupo_id, 'financeiro', 'visualizar'))) {
                throw new errorHandler_1.ForbiddenError('Você não tem acesso a este comprovante');
            }
        }
        const pertence = await prismaClient_1.prisma.grupoRepasseComprovante.findFirst({
            where: { lote_id: loteId, imagem_id: imagemId },
            select: { id: true },
        });
        if (!pertence)
            throw new errorHandler_1.NotFoundError('Comprovante');
        console.log(`[GrupoRepasse] Comprovante servido: lote=${loteId} imagem=${imagemId} leitor=${viewerId}`);
        return imageService_1.ImageService.resolveArquivoPrivado(imagemId);
    }
    static async serializarLote(loteId, _viewerId) {
        const l = await prismaClient_1.prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: {
                id: true, grupo_id: true, produtor_id: true, valor: true, observacao: true,
                pago_por: true, pago_em: true, confirmado_em: true,
                comprovantes: { orderBy: { enviado_em: 'desc' }, select: { id: true, imagem_id: true, enviado_em: true, rejeitado_em: true, motivo: true } },
                repasses: { select: { compra_id: true, valor: true } },
            },
        });
        if (!l)
            throw new errorHandler_1.NotFoundError('Repasse');
        const compraIds = l.repasses.map((r) => r.compra_id);
        const [grupos, imgs, comprasRows] = await Promise.all([
            (0, marketplaceUtils_1.fetchGrupoRefs)([l.grupo_id]),
            l.comprovantes.length
                ? prismaClient_1.prisma.imagem.findMany({
                    where: { id: { in: l.comprovantes.map((c) => c.imagem_id) } },
                    select: { id: true, mime_type: true, imagem_url: true },
                })
                : Promise.resolve([]),
            // Detalhe de cada venda do lote: o que foi comprado + quem comprou,
            // com a linha de cada item marcada quando é deste produtor (destaque).
            compraIds.length
                ? prismaClient_1.prisma.compra.findMany({
                    where: { id: { in: compraIds } },
                    select: {
                        id: true, usuario_comprador_id: true, timestamp: true,
                        total_amount: true, status: true,
                        itens: {
                            select: {
                                titulo_snapshot: true, rotulo_snapshot: true, unidade_snapshot: true,
                                quantidade: true, preco_unitario_snapshot: true,
                                tipo: { select: { produto: { select: { usuario_vendedor_id: true } } } },
                            },
                        },
                    },
                })
                : Promise.resolve([]),
        ]);
        const perfis = await (0, marketplaceUtils_1.fetchUserProfiles)([
            l.produtor_id, l.pago_por, ...comprasRows.map((c) => c.usuario_comprador_id),
        ]);
        const mimeById = new Map(imgs.map((i) => [i.id, i.mime_type ?? '']));
        const urlById = new Map(imgs.map((i) => [i.id, i.imagem_url ?? '']));
        const compraById = new Map(comprasRows.map((c) => [c.id, c]));
        return {
            id: l.id,
            grupo: grupos.get(l.grupo_id) ?? null,
            produtor: perfis.get(l.produtor_id) ?? null,
            valor: (0, marketplaceUtils_1.decToNum)(l.valor),
            observacao: l.observacao,
            pago_por: perfis.get(l.pago_por) ?? null,
            pago_em: l.pago_em,
            confirmado_em: l.confirmado_em,
            compras: l.repasses.map((r) => {
                const c = compraById.get(r.compra_id);
                return {
                    compra_id: r.compra_id,
                    valor: (0, marketplaceUtils_1.decToNum)(r.valor), // quinhão DESTE produtor nesta venda (destaque)
                    comprador: c ? (perfis.get(c.usuario_comprador_id) ?? null) : null,
                    data: c?.timestamp ?? null,
                    total: c ? (0, marketplaceUtils_1.decToNum)(c.total_amount) : null,
                    status: c?.status ?? null,
                    itens: (c?.itens ?? []).map((i) => ({
                        titulo: i.titulo_snapshot,
                        rotulo: i.rotulo_snapshot,
                        unidade: i.unidade_snapshot,
                        quantidade: i.quantidade,
                        preco_unitario: (0, marketplaceUtils_1.decToNum)(i.preco_unitario_snapshot),
                        meu: i.tipo?.produto?.usuario_vendedor_id === l.produtor_id,
                    })),
                };
            }),
            // Mesma forma do ComprovantesPix do front: proxy path + conferido
            // (selado pela confirmação do produtor, espelho da baixa).
            comprovantes: l.comprovantes.map((c) => ({
                id: c.id,
                // Comprovante é documento bancário: o objeto é privado e sai
                // daqui como caminho do proxy autenticado. Exceção (a mesma do
                // lado das compras): data-URI já É o arquivo — não há objeto no
                // bucket para o proxy buscar, então vai como está.
                imagem_url: (urlById.get(c.imagem_id) ?? '').startsWith('data:')
                    ? urlById.get(c.imagem_id)
                    : `/auth/repasses-lote/${l.id}/comprovantes/${c.imagem_id}/arquivo`,
                enviado_em: c.enviado_em,
                is_pdf: (mimeById.get(c.imagem_id) ?? '').toLowerCase() === 'application/pdf',
                conferido: !!l.confirmado_em && c.enviado_em <= l.confirmado_em,
                rejeitado_em: c.rejeitado_em,
                motivo: c.motivo,
            })),
        };
    }
}
exports.GrupoRepasseService = GrupoRepasseService;
//# sourceMappingURL=grupoRepasseService.js.map