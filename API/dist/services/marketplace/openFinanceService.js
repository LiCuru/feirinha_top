"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OpenFinanceService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const configGuard_1 = require("../../utils/configGuard");
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const compraService_1 = require("./compraService");
const FINAIS = ['concluida', 'rejeitada', 'cancelada', 'expirada'];
function baseFront() {
    return (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/+$/, '');
}
function baseApi() {
    return (process.env.API_BASE_URL || process.env.PUBLIC_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
}
/** Banco de mentira: a "autorização" é uma página nossa com dois botões. */
class IniciadorFake {
    constructor() {
        this.nome = 'fake';
    }
    async criar(p) {
        const iniciacaoId = `fake_${p.referencia}`;
        return { iniciacaoId, urlAutorizacao: `${baseApi()}/open-finance/simulador/${p.referencia}`, status: 'criada' };
    }
    async consultar(_iniciacaoId) {
        // O fake não tem estado próprio: o que vale é o que o simulador gravou.
        return { status: 'criada', endToEndId: null, payload: null };
    }
}
/**
 * Iniciador contratado — contrato REST genérico:
 *   POST {base}/iniciacoes  { referencia, valor, chave, nome, descricao, url_retorno }
 *        → { id, url_autorizacao }
 *   GET  {base}/iniciacoes/{id} → { status, end_to_end_id? }
 * Autorização: Bearer OPEN_FINANCE_TOKEN. Os status do provedor viram os
 * nossos em `mapearStatus`. Ao contratar o iniciador, é AQUI que se adapta.
 */
class IniciadorHttp {
    constructor() {
        this.nome = 'http';
    }
    base() {
        const b = process.env.OPEN_FINANCE_BASE_URL;
        if (!b)
            throw new errorHandler_1.ValidationError('Open Finance não está configurado neste servidor');
        return b.replace(/\/+$/, '');
    }
    headers() {
        return { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPEN_FINANCE_TOKEN ?? ''}` };
    }
    static mapearStatus(s) {
        const v = String(s ?? '').toLowerCase();
        if (['concluida', 'completed', 'settled', 'accepted_settlement_completed', 'acsc', 'paid'].includes(v))
            return 'concluida';
        if (['autorizada', 'authorised', 'authorized', 'accepted', 'pending_settlement', 'acsp', 'acpd'].includes(v))
            return 'autorizada';
        if (['rejeitada', 'rejected', 'rjct', 'failed', 'error'].includes(v))
            return 'rejeitada';
        if (['cancelada', 'canceled', 'cancelled', 'canc'].includes(v))
            return 'cancelada';
        if (['expirada', 'expired'].includes(v))
            return 'expirada';
        return 'criada';
    }
    async criar(p) {
        const res = await fetch(`${this.base()}/iniciacoes`, {
            method: 'POST', headers: this.headers(),
            body: JSON.stringify({ referencia: p.referencia, valor: p.valor, chave: p.chave, nome: p.nomeRecebedor, descricao: p.descricao, url_retorno: p.urlRetorno }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.id || !data?.url_autorizacao) {
            throw new errorHandler_1.ValidationError(data?.error ?? 'O iniciador de pagamento não aceitou o pedido');
        }
        return { iniciacaoId: String(data.id), urlAutorizacao: String(data.url_autorizacao), status: IniciadorHttp.mapearStatus(data.status) };
    }
    async consultar(iniciacaoId) {
        const res = await fetch(`${this.base()}/iniciacoes/${encodeURIComponent(iniciacaoId)}`, { headers: this.headers() });
        const data = await res.json().catch(() => ({}));
        if (!res.ok)
            throw new errorHandler_1.ValidationError('Não foi possível consultar o pagamento no iniciador');
        return { status: IniciadorHttp.mapearStatus(data.status), endToEndId: data.end_to_end_id ?? null, payload: data };
    }
}
class OpenFinanceService {
    static ativo() {
        return process.env.PAGAMENTO_OPEN_FINANCE_ATIVO === 'true';
    }
    static provedorNome() {
        return process.env.OPEN_FINANCE_PROVEDOR === 'http' ? 'http' : 'fake';
    }
    /** O banco de mentira só existe fora de produção. */
    static simuladorDisponivel() {
        return this.provedorNome() === 'fake' && process.env.NODE_ENV !== 'production';
    }
    static iniciador() {
        if (this.provedorNome() === 'http')
            return new IniciadorHttp();
        if (process.env.NODE_ENV === 'production')
            throw new errorHandler_1.ValidationError('Open Finance sem iniciador configurado');
        return new IniciadorFake();
    }
    static urlRetorno(compraId) {
        return `${baseFront()}/mercado?compra=${encodeURIComponent(compraId)}&of=retorno`;
    }
    static serializar(i) {
        return {
            id: i.id,
            status: i.status,
            url_autorizacao: i.url_autorizacao,
            valor: Number(i.valor),
            end_to_end_id: i.end_to_end_id,
            criada_em: i.created_at,
            concluida_em: i.concluida_em,
        };
    }
    /**
     * Cria a iniciação e devolve a URL onde o comprador autoriza no banco.
     * Uma iniciação ainda em curso do mesmo pedido é reaproveitada (mesma
     * URL) — abrir duas no banco confundiria a pessoa.
     */
    static async iniciar(compraId, userId) {
        if (!this.ativo())
            throw new errorHandler_1.ValidationError('Pagamento pelo banco não está disponível neste servidor');
        const dados = await compraService_1.CompraService.dadosParaIniciacaoPagamento(compraId, userId);
        const provedor = this.provedorNome();
        const emCurso = await prismaClient_1.prisma.pagamentoIniciacao.findFirst({
            where: { compra_id: compraId, provedor, status: { in: ['criada', 'autorizada'] } },
            orderBy: { created_at: 'desc' },
        });
        if (emCurso?.url_autorizacao)
            return this.serializar(emCurso);
        const linha = await prismaClient_1.prisma.pagamentoIniciacao.create({
            data: { compra_id: compraId, provedor, chave_destino: dados.chave, valor: dados.valor, criado_por: userId },
        });
        try {
            const resp = await this.iniciador().criar({
                referencia: linha.id,
                valor: dados.valor,
                chave: dados.chave,
                nomeRecebedor: dados.nomeRecebedor,
                descricao: `Feirinha — pedido ${compraId.slice(0, 8)}`,
                urlRetorno: this.urlRetorno(compraId),
            });
            const atual = await prismaClient_1.prisma.pagamentoIniciacao.update({
                where: { id: linha.id },
                data: { iniciacao_id: resp.iniciacaoId, url_autorizacao: resp.urlAutorizacao, status: resp.status },
            });
            return this.serializar(atual);
        }
        catch (e) {
            await prismaClient_1.prisma.pagamentoIniciacao.update({ where: { id: linha.id }, data: { status: 'rejeitada', payload_resultado: { erro: e.message } } });
            throw e;
        }
    }
    /** Situação da iniciação mais recente do pedido; consulta o provedor se ainda aberta. */
    static async consultar(compraId, userId) {
        const compra = await prismaClient_1.prisma.compra.findUnique({ where: { id: compraId }, select: { usuario_comprador_id: true, grupo_comprador_id: true } });
        if (!compra)
            throw new errorHandler_1.NotFoundError('Pedido');
        if (!(await compraService_1.CompraService.podeLerCompra(compra, userId)))
            throw new errorHandler_1.NotFoundError('Pedido');
        const linha = await prismaClient_1.prisma.pagamentoIniciacao.findFirst({ where: { compra_id: compraId }, orderBy: { created_at: 'desc' } });
        if (!linha)
            return null;
        if (FINAIS.includes(linha.status) || !linha.iniciacao_id || this.provedorNome() === 'fake')
            return this.serializar(linha);
        try {
            const r = await this.iniciador().consultar(linha.iniciacao_id);
            if (r.status !== linha.status)
                return this.serializar(await this.aplicarResultado(linha.id, r));
        }
        catch { /* provedor indisponível: devolve o que temos */ }
        return this.serializar(linha);
    }
    /**
     * Aplica um resultado vindo do provedor (webhook, consulta ou simulador).
     * Só anda para a frente; 'concluida' dá a baixa do pedido (idempotente —
     * markPaidByTxid ignora pedido já pago).
     */
    static async aplicarResultado(iniciacaoLinhaId, r) {
        const linha = await prismaClient_1.prisma.pagamentoIniciacao.findUnique({ where: { id: iniciacaoLinhaId }, include: { compra: { select: { pagamento: { select: { txid: true } } } } } });
        if (!linha)
            throw new errorHandler_1.NotFoundError('Iniciação');
        if (FINAIS.includes(linha.status))
            return linha;
        const payload = (r.payload && typeof r.payload === 'object') ? r.payload : (r.payload == null ? undefined : { payload: r.payload });
        const atual = await prismaClient_1.prisma.pagamentoIniciacao.update({
            where: { id: linha.id },
            data: {
                status: r.status,
                end_to_end_id: r.endToEndId ?? linha.end_to_end_id,
                payload_resultado: payload,
                concluida_em: r.status === 'concluida' ? new Date() : null,
            },
        });
        if (r.status === 'concluida' && linha.compra.pagamento?.txid) {
            await compraService_1.CompraService.confirmarPagamentoIniciado(linha.compra.pagamento.txid, r.endToEndId, { iniciacao_id: linha.iniciacao_id, provedor: linha.provedor });
        }
        return atual;
    }
    /**
     * Webhook do iniciador: `X-Assinatura` = HMAC-SHA256(corpo cru) com
     * OPEN_FINANCE_WEBHOOK_SEGREDO, comparado em tempo constante. Corpo:
     * { referencia | id, status, end_to_end_id? }. Idempotente.
     */
    static async receberWebhook(assinatura, corpoCru, corpo) {
        const segredo = process.env.OPEN_FINANCE_WEBHOOK_SEGREDO;
        // Segredo curto ou igual ao texto de exemplo conta como ausente (2026-10-21).
        if (!segredo || !(0, configGuard_1.segredoWebhookOpenFinanceServe)(segredo))
            throw new errorHandler_1.UnauthorizedError('Webhook não configurado');
        const esperado = crypto_1.default.createHmac('sha256', segredo).update(corpoCru).digest('hex');
        const recebido = String(assinatura ?? '').trim().toLowerCase().replace(/^sha256=/, '');
        if (recebido.length !== esperado.length || !crypto_1.default.timingSafeEqual(Buffer.from(recebido), Buffer.from(esperado))) {
            throw new errorHandler_1.UnauthorizedError('Assinatura do webhook inválida');
        }
        const referencia = typeof corpo?.referencia === 'string' ? corpo.referencia : null;
        const iniciacaoId = corpo?.id != null ? String(corpo.id) : null;
        const linha = referencia
            ? await prismaClient_1.prisma.pagamentoIniciacao.findUnique({ where: { id: referencia } })
            : iniciacaoId
                ? await prismaClient_1.prisma.pagamentoIniciacao.findUnique({ where: { provedor_iniciacao_id: { provedor: 'http', iniciacao_id: iniciacaoId } } })
                : null;
        if (!linha)
            throw new errorHandler_1.NotFoundError('Iniciação');
        return this.aplicarResultado(linha.id, {
            status: IniciadorHttp.mapearStatus(corpo?.status),
            endToEndId: corpo?.end_to_end_id ? String(corpo.end_to_end_id) : null,
            payload: corpo,
        });
    }
    // ── Banco de mentira (dev/teste) ─────────────────────────────────────────
    static async simuladorDados(iniciacaoLinhaId) {
        if (!this.simuladorDisponivel())
            throw new errorHandler_1.NotFoundError('Simulador');
        const linha = await prismaClient_1.prisma.pagamentoIniciacao.findUnique({ where: { id: iniciacaoLinhaId } });
        if (!linha || linha.provedor !== 'fake')
            throw new errorHandler_1.NotFoundError('Iniciação');
        return { linha, urlRetorno: this.urlRetorno(linha.compra_id) };
    }
    static async simuladorDecidir(iniciacaoLinhaId, decisao) {
        const { linha, urlRetorno } = await this.simuladorDados(iniciacaoLinhaId);
        const e2e = decisao === 'autorizar' ? `E${Date.now()}${crypto_1.default.randomBytes(6).toString('hex').toUpperCase()}`.slice(0, 32) : null;
        await this.aplicarResultado(linha.id, {
            status: decisao === 'autorizar' ? 'concluida' : 'rejeitada',
            endToEndId: e2e,
            payload: { simulador: true, decisao },
        });
        return { urlRetorno };
    }
}
exports.OpenFinanceService = OpenFinanceService;
//# sourceMappingURL=openFinanceService.js.map