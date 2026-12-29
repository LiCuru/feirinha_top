import crypto from 'crypto';
import { CompraService } from '../compraService';
import { PixBancoService } from './pixBancoService';
import { SemPermissaoWebhook } from './clienteApiPix';
import type { ConfigPixBanco } from './configPixBanco';

/**
 * Aviso do banco (webhook) — D164, 2026-12-25.
 *
 * Com PIX_BANCO_<n>_WEBHOOK_SEGREDO, o banco daquela conta passa a AVISAR o
 * servidor quando um Pix cai, em vez de o servidor só descobrir na pergunta
 * de minuto em minuto. O pedido fecha em um ou dois segundos.
 *
 * O aviso não prova nada. Qualquer pessoa pode mandar um POST para um
 * endereço público, então dele só se aproveita UMA coisa: os txids. Para cada
 * txid que seja de uma cobrança NOSSA, ABERTA e DESTA conta, o servidor faz a
 * mesma pergunta de sempre ao banco (CompraService.conferirPixNoBanco), e é a
 * resposta do banco que dá a baixa. Valor, pagador e o resto do corpo são
 * ignorados. Um aviso falso, no pior caso, adianta uma pergunta.
 *
 * Travas:
 *  • o endereço leva um segredo longo, um por conta; sem ele a resposta é 404
 *    e nada é consultado (o segredo é tirado da URL antes de qualquer log —
 *    ver `separarSegredo`, usado no começo do index.ts);
 *  • txid desconhecido, já encerrado ou de outra conta: ignorado, sem banco;
 *  • no máximo uma pergunta ao banco a cada 3 s por pedido; o aviso que chega
 *    dentro da janela fica agendado para o fim dela, não é perdido;
 *  • a pergunta periódica continua ligada: aviso que se perde não trava pedido.
 */

/** Quantos txids de um mesmo aviso são olhados (o banco manda um ou poucos). */
const MAX_TXIDS = 20;
const TXID_RE = /^[a-zA-Z0-9]{26,35}$/;
const CAMINHO = '/pix-banco/aviso';
/** `/pix-banco/aviso/<segredo>` e a variante `/pix-banco/aviso/<segredo>/pix` (há banco que acrescenta `/pix`). */
const URL_RE = /^\/pix-banco\/aviso\/([^/?#]+)(?:\/pix)?\/?(?:\?.*)?$/;

export type ResultadoRegistro = 'registrado' | 'sem_endereco' | 'sem_permissao' | 'falhou';

export class PixBancoAvisoService {
    static readonly CAMINHO = CAMINHO;

    /**
     * Tira o segredo da URL da requisição. O index.ts chama isto antes de
     * qualquer registro de requisição e troca a URL por `/pix-banco/aviso`,
     * para o segredo não parar em log nem em tabela de atividade.
     */
    static separarSegredo(url: string): string | null {
        const m = URL_RE.exec(url);
        if (!m) return null;
        try { return decodeURIComponent(m[1]); } catch { return null; }
    }

    /** A conta dona deste segredo. Comparação em tempo constante. */
    static contaDoSegredo(segredo: unknown): ConfigPixBanco | null {
        if (typeof segredo !== 'string' || segredo.length < 32 || segredo.length > 128) return null;
        const h = (s: string) => crypto.createHash('sha256').update(s).digest();
        const recebido = h(segredo);
        let achada: ConfigPixBanco | null = null;
        for (const c of PixBancoService.contas()) {
            if (c.webhookSegredo && crypto.timingSafeEqual(recebido, h(c.webhookSegredo))) achada = c;
        }
        return achada;
    }

    /** Endereço público da API, sem barra no fim. '' = não informado. */
    private static base(c: ConfigPixBanco): string {
        const informado = (process.env.PIX_BANCO_WEBHOOK_URL_BASE ?? '').trim().replace(/\/+$/, '');
        if (informado) return informado;
        // O banco de mentira não faz chamada de rede: qualquer endereço serve.
        return c.simulador ? 'http://localhost:3000' : '';
    }

    /** O endereço que o banco chama. null = conta sem aviso, ou sem endereço https. */
    static urlDoAviso(c: ConfigPixBanco): string | null {
        if (!c.webhookSegredo) return null;
        const base = this.base(c);
        if (!base || (!c.simulador && !/^https:\/\//i.test(base))) return null;
        return `${base}${CAMINHO}/${c.webhookSegredo}`;
    }

    /**
     * Cadastra no banco o endereço de aviso da conta (na partida da API).
     * Não lança: sem o cadastro a conta segue funcionando pela pergunta
     * periódica, e o log diz o que faltou.
     */
    static async registrarNoBanco(c: ConfigPixBanco): Promise<{ resultado: ResultadoRegistro; detalhe?: string }> {
        const url = this.urlDoAviso(c);
        if (!url) return { resultado: 'sem_endereco', detalhe: 'falta PIX_BANCO_WEBHOOK_URL_BASE com o endereço público (https) da API' };
        try {
            await PixBancoService.registrarWebhook(c, url);
            return { resultado: 'registrado' };
        } catch (e) {
            if (e instanceof SemPermissaoWebhook) return { resultado: 'sem_permissao', detalhe: e.message };
            return { resultado: 'falhou', detalhe: (e as Error).message };
        }
    }

    /** Os txids de um aviso no formato do Banco Central: `{ pix: [{ txid, … }] }`. */
    static txidsDoAviso(body: unknown): string[] {
        const pix = (body as any)?.pix;
        if (!Array.isArray(pix)) return [];
        const vistos = new Set<string>();
        for (const p of pix.slice(0, 100)) {
            const txid = p?.txid;
            if (typeof txid === 'string' && TXID_RE.test(txid)) vistos.add(txid);
            if (vistos.size >= MAX_TXIDS) break;
        }
        return [...vistos];
    }

    /**
     * Trata um aviso já aceito (segredo conferido): pede a conferência no
     * banco de cada cobrança citada. Devolve quantas conferências pediu.
     */
    static async processar(c: ConfigPixBanco, body: unknown): Promise<number> {
        const txids = this.txidsDoAviso(body);
        if (txids.length === 0) return 0; // o banco testa o endereço com corpo vazio ao cadastrar
        return CompraService.conferirPixDoAviso(c, txids);
    }
}
