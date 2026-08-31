"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoRepasseService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("./marketplaceUtils");
const grupoAuthService_1 = require("../grupo/grupoAuthService");
const notificacaoService_1 = require("./notificacaoService");
const pixManualService_1 = require("./pixManualService");
const pixQrArquivoService_1 = require("./pixQrArquivoService");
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
     * O núcleo das pendências, sem autorização e sem QR: para cada produtor, o
     * que o grupo deve e em quais vendas. Compartilhado pela tela (que soma o
     * Pix em cima disto) e pelo lembrete semanal (que só precisa do total).
     */
    static async coletarPendencias(grupoId, periodo) {
        const agora = new Date();
        // Nunca além de agora: venda liberada no futuro ainda está na janela de
        // arrependimento, mesmo que o filtro peça um período que a alcance.
        const teto = periodo?.ate && periodo.ate < agora ? periodo.ate : agora;
        const compras = await prismaClient_1.prisma.compra.findMany({
            where: {
                grupo_vendedor_id: grupoId,
                status: 'entregue',
                liberacao_prevista: {
                    not: null,
                    lte: teto,
                    ...(periodo?.desde ? { gte: periodo.desde } : {}),
                },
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
        return porProdutor;
    }
    /**
     * O mesmo, para quem ENTREGOU: cada compra do grupo entregue na cidade
     * rende ao entregador o frete daquela entrega. O favorecido é o ator do
     * último evento `entregar` — baixa sem ator (sistema/webhook) não gera
     * dívida com ninguém.
     *
     * A janela do CDC vale aqui também: se o comprador desiste dentro dela, o
     * reembolso devolve o frete, e o grupo teria pago uma entrega que a venda
     * não cobre mais.
     */
    static async coletarPendenciasEntrega(grupoId, periodo) {
        const agora = new Date();
        const teto = periodo?.ate && periodo.ate < agora ? periodo.ate : agora;
        const compras = await prismaClient_1.prisma.compra.findMany({
            where: {
                grupo_vendedor_id: grupoId,
                status: 'entregue',
                frete_metodo: 'local',
                frete_valor: { gt: 0 },
                liberacao_prevista: {
                    not: null,
                    lte: teto,
                    ...(periodo?.desde ? { gte: periodo.desde } : {}),
                },
                pagamento: { pix_status: 'paid' },
            },
            select: {
                id: true,
                frete_valor: true,
                liberacao_prevista: true,
                repasses: { where: { papel: 'entrega' }, select: { usuario_id: true } },
                eventos: {
                    where: { acao: 'entregar' },
                    orderBy: { criado_em: 'desc' },
                    take: 1,
                    select: { ator_id: true, criado_em: true },
                },
            },
        });
        const porEntregador = new Map();
        for (const c of compras) {
            const entregadorId = c.eventos[0]?.ator_id ?? null;
            if (!entregadorId)
                continue;
            // O frete de uma compra é pago UMA vez, a UM entregador. QUALQUER
            // repasse de entrega existente encerra a pendência — inclusive de
            // outro membro (entregou A, pagou, reverteu, re-entregou B): a
            // correção de um pagamento errado é estorno manual, nunca um
            // segundo repasse do mesmo frete.
            if (c.repasses.length)
                continue;
            const valor = (0, marketplaceUtils_1.decToNum)(c.frete_valor) ?? 0;
            if (valor <= 0)
                continue;
            const entry = porEntregador.get(entregadorId) ?? { pix_key: null, total: 0, compras: [] };
            entry.total += valor;
            entry.compras.push({
                compra_id: c.id,
                valor,
                entregue_em: c.eventos[0]?.criado_em ?? null,
                liberado_em: c.liberacao_prevista,
            });
            porEntregador.set(entregadorId, entry);
        }
        // A chave Pix do entregador é a do perfil dele (o produtor tem a dele
        // congelada no split; aqui não há split que a guarde).
        if (porEntregador.size > 0) {
            const chaves = await prismaClient_1.prisma.usuario.findMany({
                where: { id: { in: [...porEntregador.keys()] } },
                select: { id: true, pix_key: true },
            });
            for (const u of chaves) {
                const entry = porEntregador.get(u.id);
                if (entry)
                    entry.pix_key = u.pix_key ?? null;
            }
        }
        return porEntregador;
    }
    /**
     * Pendências POR PRODUTOR: compras do grupo liberadas cujo quinhão do
     * produtor ainda não tem linha de repasse. Vem com a chave Pix e o
     * copia-e-cola do TOTAL — o admin paga o acumulado numa transferência só.
     * `periodo` recorta por data de liberação; o Pix é gerado sobre o recorte,
     * então o que está na tela é exatamente o que se paga.
     */
    static async pendencias(grupoId, viewerId, periodo) {
        await this.exigirGrant(grupoId, viewerId, 'visualizar');
        const [porProdutor, porEntregador] = await Promise.all([
            this.coletarPendencias(grupoId, periodo),
            this.coletarPendenciasEntrega(grupoId, periodo),
        ]);
        // Uma lista só, cada linha dizendo a que título se paga. Quem produz e
        // entrega aparece duas vezes — são duas dívidas diferentes do grupo com
        // a mesma pessoa, e pagá-las juntas esconderia uma das duas.
        const entradas = [
            ...[...porProdutor.entries()].map(([id, e]) => [id, e, 'produtor']),
            ...[...porEntregador.entries()].map(([id, e]) => [id, e, 'entrega']),
        ];
        const perfis = await (0, marketplaceUtils_1.fetchUserProfiles)(entradas.map(([id]) => id));
        const itens = await Promise.all(entradas.map(async ([produtorId, e, papel]) => {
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
                papel,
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
     * Lembrete semanal de repasses a fazer, para quem cuida do dinheiro do
     * grupo. Não cria regra nenhuma — a venda liberada continua pagável a
     * qualquer momento; isto só dá ritmo, que é o que o produtor sente falta
     * ("recebo toda sexta") sem prender dinheiro que já é dele.
     *
     * Destinatários: quem tem `financeiro / gerenciar` aceito, mais quem criou
     * o grupo (que gerencia por definição, sem precisar de grant).
     *
     * Devolve quantos grupos foram lembrados.
     */
    static async lembrarRepassesPendentes() {
        // Grupos com ao menos uma venda liberada e paga — o filtro fino (quinhão
        // sem repasse) sai da agregação, mas isto já descarta a maioria.
        const candidatos = await prismaClient_1.prisma.compra.groupBy({
            by: ['grupo_vendedor_id'],
            where: {
                grupo_vendedor_id: { not: null },
                status: 'entregue',
                liberacao_prevista: { not: null, lte: new Date() },
                pagamento: { pix_status: 'paid' },
            },
        });
        let lembrados = 0;
        for (const { grupo_vendedor_id: grupoId } of candidatos) {
            if (!grupoId)
                continue;
            // Dedupe por grupo: uma vez por semana, mesmo que o serviço reinicie
            // ou o tick rode duas vezes no mesmo dia.
            const ja = await prismaClient_1.prisma.notificacao.findFirst({
                where: {
                    tipo: 'repasse_lembrete',
                    ref_id: grupoId,
                    created_at: { gte: new Date(Date.now() - 6 * 24 * 3600000) },
                },
                select: { id: true },
            });
            if (ja)
                continue;
            const porProdutor = await this.coletarPendencias(grupoId);
            if (porProdutor.size === 0)
                continue;
            const total = Math.round([...porProdutor.values()].reduce((s, e) => s + e.total, 0) * 100) / 100;
            if (total <= 0)
                continue;
            const [grupo, grants] = await Promise.all([
                prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } }),
                prismaClient_1.prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
                    where: {
                        grupo_id: grupoId,
                        deleted_at: null,
                        accepted_at: { not: null },
                        funcionalidade: { funcionalidade: 'financeiro' },
                        acesso: { acesso: 'gerenciar' },
                    },
                    select: { usuario_id: true },
                }),
            ]);
            const alvos = new Set(grants.map((g) => g.usuario_id));
            if (grupo?.created_by)
                alvos.add(grupo.created_by);
            if (alvos.size === 0)
                continue;
            const grupos = await (0, marketplaceUtils_1.fetchGrupoRefs)([grupoId]);
            const nome = grupos.get(grupoId)?.nome ?? 'seu grupo';
            const quantos = porProdutor.size;
            for (const alvo of alvos) {
                await notificacaoService_1.NotificacaoService.emit({
                    usuarioId: alvo,
                    tipo: 'repasse_lembrete',
                    titulo: 'Repasses a fazer',
                    corpo: `R$ ${total.toFixed(2).replace('.', ',')} a repassar para ${quantos} produtor${quantos > 1 ? 'es' : ''} de ${nome} — veja em Repasses do grupo.`,
                    refTipo: 'grupo',
                    refId: grupoId,
                });
            }
            lembrados++;
        }
        return lembrados;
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
        const papel = input.papel === 'entrega' ? 'entrega' : 'produtor';
        if (!produtorId || !Array.isArray(compraIds) || compraIds.length === 0) {
            throw new errorHandler_1.ValidationError('Informe o favorecido e ao menos uma compra');
        }
        const agora = new Date();
        const compras = await prismaClient_1.prisma.compra.findMany({
            where: { id: { in: compraIds }, grupo_vendedor_id: grupoId },
            select: {
                id: true, status: true, usuario_vendedor_id: true, liberacao_prevista: true,
                frete_metodo: true, frete_valor: true,
                pagamento: { select: { pix_status: true, splits: true } },
                repasses: { select: { usuario_id: true, papel: true } },
                eventos: {
                    where: { acao: 'entregar' },
                    orderBy: { criado_em: 'desc' },
                    take: 1,
                    select: { ator_id: true },
                },
            },
        });
        if (compras.length !== compraIds.length)
            throw new errorHandler_1.ValidationError('Alguma compra não existe ou não é deste grupo');
        const linhas = [];
        // A chave do entregador vem do perfil (o produtor tem a dele congelada
        // no split da venda; a entrega não tem onde guardar).
        const pixDoEntregador = papel === 'entrega'
            ? (await prismaClient_1.prisma.usuario.findUnique({ where: { id: produtorId }, select: { pix_key: true } }))?.pix_key ?? null
            : null;
        for (const c of compras) {
            if (c.pagamento?.pix_status !== 'paid')
                throw new errorHandler_1.ValidationError(`Compra ${c.id.slice(0, 8)} ainda não paga`);
            if (c.status !== 'entregue')
                throw new errorHandler_1.ValidationError(`Compra ${c.id.slice(0, 8)} ainda não entregue`);
            if (!c.liberacao_prevista || c.liberacao_prevista > agora) {
                throw new errorHandler_1.ValidationError(`Compra ${c.id.slice(0, 8)} ainda na janela de arrependimento (CDC art. 49)`);
            }
            // Produtor: cada produtor recebe seu quinhão uma vez — o bloqueio é
            // por favorecido. Entrega: o frete é um custo ÚNICO da compra — um
            // repasse de entrega já pago (a quem for) bloqueia qualquer outro,
            // senão reverter + re-entregar por outro membro pagaria o mesmo
            // frete duas vezes. O índice parcial uq_repasse_entrega_unica
            // garante o mesmo no banco.
            const jaRepassado = papel === 'entrega'
                ? c.repasses.some((r) => r.papel === 'entrega')
                : c.repasses.some((r) => r.usuario_id === produtorId && r.papel === papel);
            if (jaRepassado) {
                throw new errorHandler_1.ValidationError(papel === 'entrega'
                    ? `Compra ${c.id.slice(0, 8)} já tem repasse de entrega`
                    : `Compra ${c.id.slice(0, 8)} já tem repasse para este produtor`);
            }
            if (papel === 'entrega') {
                if (c.frete_metodo !== 'local') {
                    throw new errorHandler_1.ValidationError(`Compra ${c.id.slice(0, 8)} não é entrega na cidade — só essa gera repasse de entrega`);
                }
                if (c.eventos[0]?.ator_id !== produtorId) {
                    throw new errorHandler_1.ValidationError(`Compra ${c.id.slice(0, 8)} não foi entregue por esta pessoa`);
                }
                const valor = (0, marketplaceUtils_1.decToNum)(c.frete_valor) ?? 0;
                if (valor <= 0)
                    throw new errorHandler_1.ValidationError(`Compra ${c.id.slice(0, 8)} não tem frete a repassar`);
                linhas.push({ compra_id: c.id, valor, pix_key: pixDoEntregador });
                continue;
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
        // Copia-e-cola do lote, congelado no ato do pagamento (auditoria) —
        // MESMOS insumos do QR exibido em pendencias() (chave = última não
        // nula das linhas, valor = total, nome do favorecido), então o que se
        // arquiva é byte a byte o que o admin tinha na tela ao pagar.
        const pixKeyLote = linhas.reduce((acc, l) => l.pix_key ?? acc, null);
        const qrCodeText = pixKeyLote
            ? pixManualService_1.PixManualService.montarCopiaCola({
                chave: pixKeyLote,
                valor: total,
                nome: (await (0, marketplaceUtils_1.fetchUserProfiles)([produtorId])).get(produtorId)?.nome ?? null,
            })
            : null;
        const lote = await prismaClient_1.prisma.$transaction(async (tx) => {
            const novo = await tx.grupoRepasseLote.create({
                data: {
                    grupo_id: grupoId,
                    produtor_id: produtorId,
                    valor: total,
                    observacao: input.observacao ?? null,
                    pago_por: adminId,
                    papel,
                    qr_code_text: qrCodeText,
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
                        papel,
                    },
                });
            }
            return novo;
        });
        // PNG do QR no bucket privado + pointer — fora da transação, best-effort
        // (falha de armazenamento não desfaz o repasse; fica o texto).
        if (qrCodeText) {
            const key = await pixQrArquivoService_1.PixQrArquivoService.arquivar({ pasta: 'repasses', id: lote.id, copiaCola: qrCodeText });
            if (key) {
                await prismaClient_1.prisma.grupoRepasseLote
                    .update({ where: { id: lote.id }, data: { qr_code_key: key } })
                    .catch((err) => console.error(`[GrupoRepasse] QR arquivado mas pointer não gravado (lote=${lote.id}): ${err?.message}`));
            }
        }
        const grupos = await (0, marketplaceUtils_1.fetchGrupoRefs)([grupoId]);
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId: produtorId,
            tipo: 'repasse_pago',
            titulo: 'Repasse do grupo a caminho',
            corpo: papel === 'entrega'
                ? `R$ ${total.toFixed(2).replace('.', ',')} de ${grupos.get(grupoId)?.nome ?? 'seu grupo'} pelo frete de ${linhas.length} entrega${linhas.length > 1 ? 's' : ''} — confira sua conta e confirme o recebimento em Finanças.`
                : `R$ ${total.toFixed(2).replace('.', ',')} de ${grupos.get(grupoId)?.nome ?? 'seu grupo'} (${linhas.length} venda${linhas.length > 1 ? 's' : ''}) — confira sua conta e confirme o recebimento em Finanças.`,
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
            select: { id: true, grupo_id: true, produtor_id: true, confirmado_em: true, valor: true, pago_em: true },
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
        const primeiro = (await prismaClient_1.prisma.grupoRepasseComprovante.count({ where: { lote_id: loteId } })) === 0;
        await prismaClient_1.prisma.grupoRepasseComprovante.create({ data: { lote_id: loteId, imagem_id: imagemId } });
        // Avisa o produtor que o comprovante chegou — EXCETO no fluxo
        // "pagar + anexar num passo só" (primeiro comprovante logo após o
        // pagamento), onde o aviso `repasse_pago` acabou de sair e um segundo
        // sino no mesmo segundo seria ruído. Anexos posteriores (comprovante
        // recusado → um novo, ou o admin que pagou antes e anexou depois)
        // avisam sempre: é o que o produtor está esperando para conferir.
        const logoAposPagar = primeiro && Date.now() - lote.pago_em.getTime() < 5 * 60 * 1000;
        if (!logoAposPagar) {
            const grupos = await (0, marketplaceUtils_1.fetchGrupoRefs)([lote.grupo_id]);
            const valor = Number(lote.valor);
            await notificacaoService_1.NotificacaoService.emit({
                usuarioId: lote.produtor_id,
                tipo: 'repasse_comprovante',
                titulo: primeiro ? 'Comprovante do repasse anexado' : 'Novo comprovante do repasse',
                corpo: `R$ ${valor.toFixed(2).replace('.', ',')} de ${grupos.get(lote.grupo_id)?.nome ?? 'seu grupo'} — o comprovante do Pix foi anexado. Confira sua conta e confirme o recebimento em Meus repasses.`,
                refTipo: 'grupo_repasse_lote',
                refId: loteId,
                createdBy: adminId,
            });
        }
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
    static async meus(produtorId, grupoId = null) {
        // Repasses são assunto da lente de GRUPO: sem contexto de grupo não há
        // o que listar (a lente pessoal não mostra nada de grupo), e com
        // contexto a lista é só dos lotes DAQUELE grupo para este usuário.
        if (!grupoId)
            return [];
        const lotes = await prismaClient_1.prisma.grupoRepasseLote.findMany({
            where: { produtor_id: produtorId, grupo_id: grupoId },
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
    /**
     * PNG do QR do lote arquivado no bucket privado (auditoria), pelo proxy
     * autenticado. Mesma autorização do comprovante: o produtor favorecido ou
     * `financeiro / visualizar` no grupo. 404 se o lote não teve QR arquivado
     * (favorecido sem chave Pix, bucket ausente, falha de upload).
     */
    static async qrCodeArquivo(loteId, viewerId) {
        const lote = await prismaClient_1.prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: { id: true, grupo_id: true, produtor_id: true, qr_code_key: true },
        });
        if (!lote)
            throw new errorHandler_1.NotFoundError('Repasse');
        if (lote.produtor_id !== viewerId) {
            if (!(await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(viewerId, lote.grupo_id, 'financeiro', 'visualizar'))) {
                throw new errorHandler_1.ForbiddenError('Você não tem acesso a este repasse');
            }
        }
        if (!lote.qr_code_key)
            throw new errorHandler_1.NotFoundError('QR Code arquivado');
        console.log(`[GrupoRepasse] QR arquivado servido: lote=${loteId} leitor=${viewerId}`);
        return pixQrArquivoService_1.PixQrArquivoService.ler(lote.qr_code_key);
    }
    static async serializarLote(loteId, _viewerId) {
        const l = await prismaClient_1.prisma.grupoRepasseLote.findUnique({
            where: { id: loteId },
            select: {
                id: true, grupo_id: true, produtor_id: true, valor: true, observacao: true,
                pago_por: true, pago_em: true, confirmado_em: true, papel: true,
                qr_code_text: true, qr_code_key: true,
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
            papel: l.papel,
            // Auditoria do Pix do lote: o copia-e-cola gerado no ato e se o
            // PNG está arquivado (GET /auth/repasses-lote/:id/qrcode/arquivo).
            copia_cola: l.qr_code_text,
            qr_code_arquivado: !!l.qr_code_key,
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