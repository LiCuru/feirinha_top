import crypto from 'crypto';
import { segredoWebhookOpenFinanceServe } from '../../utils/configGuard';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, UnauthorizedError } from '../../middleware/errorHandler';
import { CompraService } from './compraService';

/**
 * Pix pelo Open Finance (2026-10-13) — a opção PADRÃO de pagamento do pedido.
 *
 * A plataforma não intermedeia o dinheiro (D61): um INICIADOR de pagamento,
 * licenciado pelo Banco Central, dispara o Pix da conta do comprador direto
 * para a chave do vendedor/grupo e nos devolve o resultado. Aqui só mora a
 * coreografia: criar a iniciação, mandar o comprador autorizar no banco,
 * receber o resultado (webhook ou consulta) e dar a baixa do pedido pelo
 * MESMO caminho da baixa manual (CompraService.markPaidByTxid). A chave Pix
 * com comprovante continua existindo como segunda opção.
 *
 * Dois adaptadores, escolhidos por OPEN_FINANCE_PROVEDOR:
 *   • 'fake' — banco de mentira servido pela própria API (dev/teste): a
 *     tela do "banco" tem Autorizar/Recusar e volta para a feirinha. Nunca
 *     em produção.
 *   • 'http' — o iniciador contratado. O contrato REST abaixo é genérico e
 *     documentado; os nomes de campo do provedor real entram neste arquivo
 *     e em nenhum outro (lição da saída da Efí: adaptador fino, domínio
 *     limpo).
 */

export type StatusIniciacao = 'criada' | 'autorizada' | 'concluida' | 'rejeitada' | 'cancelada' | 'expirada';
const FINAIS: StatusIniciacao[] = ['concluida', 'rejeitada', 'cancelada', 'expirada'];

export interface PedidoDeIniciacao {
    /** Nosso id da linha pagamento_iniciacao — vai ao provedor como referência. */
    referencia: string;
    valor: number;
    chave: string;
    nomeRecebedor: string | null;
    descricao: string;
    urlRetorno: string;
}
export interface RespostaIniciacao { iniciacaoId: string; urlAutorizacao: string; status: StatusIniciacao }
export interface ResultadoIniciacao { status: StatusIniciacao; endToEndId: string | null; payload: unknown }

export interface IniciadorPagamento {
    readonly nome: 'fake' | 'http';
    criar(p: PedidoDeIniciacao): Promise<RespostaIniciacao>;
    consultar(iniciacaoId: string): Promise<ResultadoIniciacao>;
}

function baseFront(): string {
    return (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/+$/, '');
}
function baseApi(): string {
    return (process.env.API_BASE_URL || process.env.PUBLIC_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

/** Banco de mentira: a "autorização" é uma página nossa com dois botões. */
class IniciadorFake implements IniciadorPagamento {
    readonly nome = 'fake' as const;
    async criar(p: PedidoDeIniciacao): Promise<RespostaIniciacao> {
        const iniciacaoId = `fake_${p.referencia}`;
        return { iniciacaoId, urlAutorizacao: `${baseApi()}/open-finance/simulador/${p.referencia}`, status: 'criada' };
    }
    async consultar(_iniciacaoId: string): Promise<ResultadoIniciacao> {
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
class IniciadorHttp implements IniciadorPagamento {
    readonly nome = 'http' as const;
    private base() {
        const b = process.env.OPEN_FINANCE_BASE_URL;
        if (!b) throw new ValidationError('Open Finance não está configurado neste servidor');
        return b.replace(/\/+$/, '');
    }
    private headers() {
        return { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPEN_FINANCE_TOKEN ?? ''}` };
    }
    static mapearStatus(s: unknown): StatusIniciacao {
        const v = String(s ?? '').toLowerCase();
        if (['concluida', 'completed', 'settled', 'accepted_settlement_completed', 'acsc', 'paid'].includes(v)) return 'concluida';
        if (['autorizada', 'authorised', 'authorized', 'accepted', 'pending_settlement', 'acsp', 'acpd'].includes(v)) return 'autorizada';
        if (['rejeitada', 'rejected', 'rjct', 'failed', 'error'].includes(v)) return 'rejeitada';
        if (['cancelada', 'canceled', 'cancelled', 'canc'].includes(v)) return 'cancelada';
        if (['expirada', 'expired'].includes(v)) return 'expirada';
        return 'criada';
    }
    async criar(p: PedidoDeIniciacao): Promise<RespostaIniciacao> {
        const res = await fetch(`${this.base()}/iniciacoes`, {
            method: 'POST', headers: this.headers(),
            body: JSON.stringify({ referencia: p.referencia, valor: p.valor, chave: p.chave, nome: p.nomeRecebedor, descricao: p.descricao, url_retorno: p.urlRetorno }),
        });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok || !data?.id || !data?.url_autorizacao) {
            throw new ValidationError(data?.error ?? 'O iniciador de pagamento não aceitou o pedido');
        }
        return { iniciacaoId: String(data.id), urlAutorizacao: String(data.url_autorizacao), status: IniciadorHttp.mapearStatus(data.status) };
    }
    async consultar(iniciacaoId: string): Promise<ResultadoIniciacao> {
        const res = await fetch(`${this.base()}/iniciacoes/${encodeURIComponent(iniciacaoId)}`, { headers: this.headers() });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) throw new ValidationError('Não foi possível consultar o pagamento no iniciador');
        return { status: IniciadorHttp.mapearStatus(data.status), endToEndId: data.end_to_end_id ?? null, payload: data };
    }
}

export class OpenFinanceService {
    static ativo(): boolean {
        return process.env.PAGAMENTO_OPEN_FINANCE_ATIVO === 'true';
    }
    static provedorNome(): 'fake' | 'http' {
        return process.env.OPEN_FINANCE_PROVEDOR === 'http' ? 'http' : 'fake';
    }
    /** O banco de mentira só existe fora de produção. */
    static simuladorDisponivel(): boolean {
        return this.provedorNome() === 'fake' && process.env.NODE_ENV !== 'production';
    }
    private static iniciador(): IniciadorPagamento {
        if (this.provedorNome() === 'http') return new IniciadorHttp();
        if (process.env.NODE_ENV === 'production') throw new ValidationError('Open Finance sem iniciador configurado');
        return new IniciadorFake();
    }

    static urlRetorno(compraId: string): string {
        return `${baseFront()}/mercado?compra=${encodeURIComponent(compraId)}&of=retorno`;
    }

    static serializar(i: { id: string; status: string; url_autorizacao: string | null; valor: unknown; end_to_end_id: string | null; created_at: Date; concluida_em: Date | null }) {
        return {
            id: i.id,
            status: i.status as StatusIniciacao,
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
    static async iniciar(compraId: string, userId: string) {
        if (!this.ativo()) throw new ValidationError('Pagamento pelo banco não está disponível neste servidor');
        const dados = await CompraService.dadosParaIniciacaoPagamento(compraId, userId);
        const provedor = this.provedorNome();

        const emCurso = await prisma.pagamentoIniciacao.findFirst({
            where: { compra_id: compraId, provedor, status: { in: ['criada', 'autorizada'] } },
            orderBy: { created_at: 'desc' },
        });
        if (emCurso?.url_autorizacao) return this.serializar(emCurso);

        const linha = await prisma.pagamentoIniciacao.create({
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
            const atual = await prisma.pagamentoIniciacao.update({
                where: { id: linha.id },
                data: { iniciacao_id: resp.iniciacaoId, url_autorizacao: resp.urlAutorizacao, status: resp.status },
            });
            return this.serializar(atual);
        } catch (e) {
            await prisma.pagamentoIniciacao.update({ where: { id: linha.id }, data: { status: 'rejeitada', payload_resultado: { erro: (e as Error).message } } });
            throw e;
        }
    }

    /** Situação da iniciação mais recente do pedido; consulta o provedor se ainda aberta. */
    static async consultar(compraId: string, userId: string) {
        const compra = await prisma.compra.findUnique({ where: { id: compraId }, select: { usuario_comprador_id: true, grupo_comprador_id: true } });
        if (!compra) throw new NotFoundError('Pedido');
        if (!(await CompraService.podeLerCompra(compra, userId))) throw new NotFoundError('Pedido');
        const linha = await prisma.pagamentoIniciacao.findFirst({ where: { compra_id: compraId }, orderBy: { created_at: 'desc' } });
        if (!linha) return null;
        if (FINAIS.includes(linha.status as StatusIniciacao) || !linha.iniciacao_id || this.provedorNome() === 'fake') return this.serializar(linha);
        try {
            const r = await this.iniciador().consultar(linha.iniciacao_id);
            if (r.status !== linha.status) return this.serializar(await this.aplicarResultado(linha.id, r));
        } catch { /* provedor indisponível: devolve o que temos */ }
        return this.serializar(linha);
    }

    /**
     * Aplica um resultado vindo do provedor (webhook, consulta ou simulador).
     * Só anda para a frente; 'concluida' dá a baixa do pedido (idempotente —
     * markPaidByTxid ignora pedido já pago).
     */
    static async aplicarResultado(iniciacaoLinhaId: string, r: ResultadoIniciacao) {
        const linha = await prisma.pagamentoIniciacao.findUnique({ where: { id: iniciacaoLinhaId }, include: { compra: { select: { pagamento: { select: { txid: true } } } } } });
        if (!linha) throw new NotFoundError('Iniciação');
        if (FINAIS.includes(linha.status as StatusIniciacao)) return linha;
        const payload = (r.payload && typeof r.payload === 'object') ? (r.payload as object) : (r.payload == null ? undefined : { payload: r.payload });
        const atual = await prisma.pagamentoIniciacao.update({
            where: { id: linha.id },
            data: {
                status: r.status,
                end_to_end_id: r.endToEndId ?? linha.end_to_end_id,
                payload_resultado: payload as any,
                concluida_em: r.status === 'concluida' ? new Date() : null,
            },
        });
        if (r.status === 'concluida' && linha.compra.pagamento?.txid) {
            await CompraService.confirmarPagamentoIniciado(linha.compra.pagamento.txid, r.endToEndId, { iniciacao_id: linha.iniciacao_id, provedor: linha.provedor });
        }
        return atual;
    }

    /**
     * Webhook do iniciador: `X-Assinatura` = HMAC-SHA256(corpo cru) com
     * OPEN_FINANCE_WEBHOOK_SEGREDO, comparado em tempo constante. Corpo:
     * { referencia | id, status, end_to_end_id? }. Idempotente.
     */
    static async receberWebhook(assinatura: string | undefined, corpoCru: string, corpo: any) {
        const segredo = process.env.OPEN_FINANCE_WEBHOOK_SEGREDO;
        // Segredo curto ou igual ao texto de exemplo conta como ausente (2026-10-21).
        if (!segredo || !segredoWebhookOpenFinanceServe(segredo)) throw new UnauthorizedError('Webhook não configurado');
        const esperado = crypto.createHmac('sha256', segredo).update(corpoCru).digest('hex');
        const recebido = String(assinatura ?? '').trim().toLowerCase().replace(/^sha256=/, '');
        if (recebido.length !== esperado.length || !crypto.timingSafeEqual(Buffer.from(recebido), Buffer.from(esperado))) {
            throw new UnauthorizedError('Assinatura do webhook inválida');
        }
        const referencia = typeof corpo?.referencia === 'string' ? corpo.referencia : null;
        const iniciacaoId = corpo?.id != null ? String(corpo.id) : null;
        const linha = referencia
            ? await prisma.pagamentoIniciacao.findUnique({ where: { id: referencia } })
            : iniciacaoId
                ? await prisma.pagamentoIniciacao.findUnique({ where: { provedor_iniciacao_id: { provedor: 'http', iniciacao_id: iniciacaoId } } })
                : null;
        if (!linha) throw new NotFoundError('Iniciação');
        return this.aplicarResultado(linha.id, {
            status: IniciadorHttp.mapearStatus(corpo?.status),
            endToEndId: corpo?.end_to_end_id ? String(corpo.end_to_end_id) : null,
            payload: corpo,
        });
    }

    // ── Banco de mentira (dev/teste) ─────────────────────────────────────────
    static async simuladorDados(iniciacaoLinhaId: string) {
        if (!this.simuladorDisponivel()) throw new NotFoundError('Simulador');
        const linha = await prisma.pagamentoIniciacao.findUnique({ where: { id: iniciacaoLinhaId } });
        if (!linha || linha.provedor !== 'fake') throw new NotFoundError('Iniciação');
        return { linha, urlRetorno: this.urlRetorno(linha.compra_id) };
    }
    static async simuladorDecidir(iniciacaoLinhaId: string, decisao: 'autorizar' | 'recusar') {
        const { linha, urlRetorno } = await this.simuladorDados(iniciacaoLinhaId);
        const e2e = decisao === 'autorizar' ? `E${Date.now()}${crypto.randomBytes(6).toString('hex').toUpperCase()}`.slice(0, 32) : null;
        await this.aplicarResultado(linha.id, {
            status: decisao === 'autorizar' ? 'concluida' : 'rejeitada',
            endToEndId: e2e,
            payload: { simulador: true, decisao },
        });
        return { urlRetorno };
    }
}
