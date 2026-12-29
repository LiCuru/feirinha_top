import { ClienteApiPix, ErroBanco, ErroEscopos, transporteAxios, type CobConsultada, type Transporte } from './clienteApiPix';
import { lerContasPixBanco, type ConfigPixBanco, type LeituraContas } from './configPixBanco';
import { BancoSimulador } from './bancoSimulador';

/**
 * Pix conferido pelo banco (D123/D124, 2026-12-09) — serviço técnico de quem
 * faz o deploy, para quantos grupos e pessoas quiser, uma conta para cada.
 *
 * Quem instala a feirinha cria, no banco de quem vende, uma credencial da API
 * Pix que só cria e lê cobranças e, se configurado, cadastra o aviso.
 * A entrega é por variável de ambiente (PIX_BANCO_<n>_*) — nunca pelo banco de
 * dados. A partir daí:
 *   • o pedido DESSE grupo/pessoa nasce como cobrança no banco dele (QR dinâmico);
 *   • a varredura pergunta ao banco se a cobrança foi paga e dá a baixa;
 *   • todo o resto da feirinha continua no Pix estático com comprovante.
 *
 * O dinheiro continua caindo direto na conta de quem vende; a plataforma não
 * recebe nem repassa nada. O cliente confere os escopos de cada token.
 * As permissões da aplicação precisam ser restritas também no banco, pois
 * o token pode representar apenas parte delas. Uma recusa deixa só o dono
 * daquela conta no Pix manual.
 *
 * A prova do pagamento é sempre a resposta do banco a uma pergunta deste
 * servidor. Desde D164 (2026-12-25) a conta pode também receber o aviso do
 * banco (webhook, pixBancoAvisoService.ts), que só ADIANTA essa pergunta.
 *
 * Aqui mora só a conversa com o banco. Quem dá a baixa no pedido é o
 * CompraService (conferirPixNoBanco / varrerPixDoBanco).
 */

export type EstadoPixBanco =
    | { ligado: false; motivo: 'desligado' | 'recusado' | 'banco_fora'; detalhe?: string }
    | { ligado: true; simulador: boolean };

interface Falha { motivo: 'recusado' | 'banco_fora'; detalhe: string; ate: number }

const TXID_RE = /^[a-zA-Z0-9]{26,35}$/;
/** Banco fora do ar na hora da prova: tenta de novo depois disto. */
const REPROVA_MS = 60_000;

export class PixBancoService {
    private static leitura: LeituraContas | null = null;
    /** Por conta (rótulo): o cliente guarda o token validado. Só falhas ficam em cache aqui. */
    private static clientes = new Map<string, ClienteApiPix>();
    private static falhas = new Map<string, Falha>();
    private static transporteInjetado: Transporte | null = null;

    /** Testes: relê as variáveis e (opcional) troca a rede por um banco falso. */
    static reiniciar(transporte: Transporte | null = null): void {
        this.leitura = null;
        this.clientes.clear();
        this.falhas.clear();
        this.transporteInjetado = transporte;
    }

    private static ler(): LeituraContas {
        if (!this.leitura) this.leitura = lerContasPixBanco();
        return this.leitura;
    }

    /** As contas com as variáveis completas. Não prova as credenciais. */
    static contas(): ConfigPixBanco[] {
        return this.ler().contas;
    }

    /** Blocos que começaram a ser escritos e têm erro (para o log de partida). */
    static invalidas(): LeituraContas['invalidas'] {
        return this.ler().invalidas;
    }

    static configurado(): boolean {
        return this.contas().length > 0;
    }

    /**
     * Modo de TESTE do aviso do banco (2026-12-25): com
     * `PIX_BANCO_SO_WEBHOOK=true`, o servidor para de perguntar ao banco por
     * conta própria — nem de minuto em minuto, nem no "Já paguei", nem na
     * conferência automática da tela. Só o aviso do banco (webhook) faz o
     * servidor consultar e fechar o pedido. Serve para ver o aviso funcionar
     * de verdade: sem isto, a pergunta periódica fecha o pedido antes e não dá
     * para saber quem fechou. Só vale em desenvolvimento e teste; em produção
     * a API não sobe com a linha (um aviso perdido deixaria o pedido preso).
     */
    static somenteWebhook(): boolean {
        return (process.env.PIX_BANCO_SO_WEBHOOK ?? '').trim().toLowerCase() === 'true'
            && ['development', 'test'].includes(process.env.NODE_ENV ?? '');
    }

    /**
     * A conta em que o pedido deste vendedor nasce, se houver. Venda com a
     * marca de um grupo: só a conta DO GRUPO vale (nunca a pessoal de quem
     * produziu). Venda em nome próprio: a conta da pessoa.
     */
    static contaDe(lado: { grupoId?: string | null; usuarioId?: string | null }): ConfigPixBanco | null {
        const tipo = lado.grupoId ? 'grupo' : 'usuario';
        const id = (lado.grupoId ?? lado.usuarioId ?? '').toLowerCase();
        if (!id) return null;
        return this.contas().find((c) => c.dono.tipo === tipo && c.dono.id === id) ?? null;
    }

    private static cli(c: ConfigPixBanco): ClienteApiPix {
        let cliente = this.clientes.get(c.rotulo);
        if (!cliente) {
            const transporte = this.transporteInjetado ?? (c.simulador ? BancoSimulador.transporte : transporteAxios);
            cliente = new ClienteApiPix(c, transporte);
            this.clientes.set(c.rotulo, cliente);
        }
        return cliente;
    }

    /** Uma recusa dura até reiniciar. Se o banco cair, tenta de novo em um minuto. */
    static async estado(c: ConfigPixBanco | null): Promise<EstadoPixBanco> {
        if (!c) return { ligado: false, motivo: 'desligado' };
        let falha = this.falhas.get(c.rotulo);
        if (!falha || falha.ate <= Date.now()) {
            try {
                await this.cli(c).obterToken();
                this.falhas.delete(c.rotulo);
                return { ligado: true, simulador: c.simulador };
            } catch (e) {
                const recusado = e instanceof ErroEscopos
                    || (e instanceof ErroBanco && (e.httpStatus === 401 || e.httpStatus === 403));
                falha = {
                    motivo: recusado ? 'recusado' : 'banco_fora',
                    detalhe: (e as Error).message,
                    ate: recusado ? Infinity : Date.now() + REPROVA_MS,
                };
                this.falhas.set(c.rotulo, falha);
                console.error(`🏦 Pix pelo banco [${c.rotulo}] NÃO ligado — ${falha.detalhe}. Este vendedor segue no Pix manual.`);
            }
        }
        return { ligado: false, motivo: falha.motivo, detalhe: falha.detalhe };
    }

    /**
     * Cria a cobrança no banco com o nosso txid. Devolve null quando não deu
     * (não ligado, banco fora, chave recusada): quem chama cai no Pix
     * estático — a venda nunca para por causa do banco.
     */
    static async criarCobranca(c: ConfigPixBanco, args: { txid: string; valorCentavos: number; expiracaoSegundos: number; descricao?: string | null }): Promise<{ pixCopiaCola: string } | null> {
        if (!TXID_RE.test(args.txid) || !Number.isInteger(args.valorCentavos) || args.valorCentavos <= 0) return null;
        const est = await this.estado(c);
        if (!est.ligado) return null;
        try {
            const cob = await this.cli(c).criarCob(args.txid, {
                valor: (args.valorCentavos / 100).toFixed(2),
                expiracaoSegundos: args.expiracaoSegundos,
                solicitacaoPagador: args.descricao ?? null,
            });
            return { pixCopiaCola: cob.pixCopiaECola };
        } catch (e) {
            console.error(`🏦 Pix pelo banco [${c.rotulo}]: não consegui criar a cobrança; este pedido vai pelo Pix manual —`, (e as Error).message);
            return null;
        }
    }

    /** O que o banco diz desta cobrança. null = o banco não a conhece (404). */
    static async consultar(c: ConfigPixBanco, txid: string): Promise<CobConsultada | null> {
        try {
            return await this.cli(c).consultarCob(txid);
        } catch (e) {
            if (e instanceof ErroBanco && e.httpStatus === 404) return null;
            throw e;
        }
    }

    /** Cadastra no banco o endereço de aviso (webhook) da chave desta conta. Lança se o banco recusar. */
    static async registrarWebhook(c: ConfigPixBanco, url: string): Promise<void> {
        await this.cli(c).registrarWebhook(url);
    }

    /** Remove a cobrança ainda ativa (pedido cancelado). Lança se o banco recusar. */
    static async remover(c: ConfigPixBanco, txid: string): Promise<void> {
        await this.cli(c).removerCob(txid);
    }
}
