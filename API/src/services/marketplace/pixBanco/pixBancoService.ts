import { ClienteApiPix, ErroBanco, transporteAxios, type CobConsultada, type Transporte } from './clienteApiPix';
import { lerContasPixBanco, ESCOPOS_NECESSARIOS, type ConfigPixBanco, type LeituraContas } from './configPixBanco';
import { BancoSimulador } from './bancoSimulador';

/**
 * Pix conferido pelo banco (D123/D124, 2026-12-09) — serviço técnico de quem
 * faz o deploy, para quantos grupos e pessoas quiser, uma conta para cada.
 *
 * Quem instala a feirinha cria, no banco de quem vende, uma credencial da API
 * Pix que só cria e lê cobranças, e a entrega ao servidor por variável de
 * ambiente (PIX_BANCO_<n>_*, ver configPixBanco.ts) — nunca pelo banco de
 * dados. A partir daí:
 *   • o pedido DESSE grupo/pessoa nasce como cobrança no banco dele (QR dinâmico);
 *   • a varredura pergunta ao banco se a cobrança foi paga e dá a baixa;
 *   • todo o resto da feirinha continua no Pix estático com comprovante.
 *
 * O dinheiro continua caindo direto na conta de quem vende; a plataforma não
 * recebe nem repassa nada. O que este serviço tem na mão é uma credencial
 * que NÃO move dinheiro — e ele confere isso antes de ligar: se o token do
 * banco trouxer qualquer permissão fora da lista (devolver, enviar, pagar),
 * a ligação é recusada e aquele dono segue no Pix manual. Cada conta é
 * provada sozinha: uma recusada não desliga as outras. Sem webhook: nada de
 * fora chama este servidor; é ele que pergunta ao banco.
 *
 * Aqui mora só a conversa com o banco. Quem dá a baixa no pedido é o
 * CompraService (conferirPixNoBanco / varrerPixDoBanco).
 */

export type EstadoPixBanco =
    | { ligado: false; motivo: 'desligado' | 'recusado' | 'banco_fora'; detalhe?: string }
    | { ligado: true; simulador: boolean };

interface Prova { ok: boolean; definitivo: boolean; detalhe?: string; ate: number }

const TXID_RE = /^[a-zA-Z0-9]{26,35}$/;
/** Banco fora do ar na hora da prova: tenta de novo depois disto. */
const REPROVA_MS = 60_000;

export class PixBancoService {
    private static leitura: LeituraContas | null = null;
    /** Por conta (rótulo): o cliente (com o token dele) e a prova da credencial. */
    private static clientes = new Map<string, ClienteApiPix>();
    private static provas = new Map<string, Prova>();
    private static transporteInjetado: Transporte | null = null;

    /** Testes: relê as variáveis e (opcional) troca a rede por um banco falso. */
    static reiniciar(transporte: Transporte | null = null): void {
        this.leitura = null;
        this.clientes.clear();
        this.provas.clear();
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

    /**
     * Prova a credencial de UMA conta: pede um token e confere as permissões
     * que o banco concedeu. Recusa (definitiva, até reiniciar com outra
     * credencial) se:
     *   • faltar criar/ler cobrança;
     *   • vier qualquer permissão fora da lista permitida — é isto que
     *     garante que um vazamento do servidor não esvazia a conta;
     *   • o banco não disser quais permissões concedeu, a menos que quem
     *     instalou tenha assumido isso (…_ACEITAR_SEM_ESCOPOS=true).
     * Banco fora do ar não é recusa: tenta de novo em um minuto.
     */
    static async estado(c: ConfigPixBanco | null): Promise<EstadoPixBanco> {
        if (!c) return { ligado: false, motivo: 'desligado' };
        let prova = this.provas.get(c.rotulo);
        if (!prova || (!prova.definitivo && prova.ate < Date.now())) {
            prova = await this.provar(c);
            this.provas.set(c.rotulo, prova);
            if (!prova.ok) console.error(`🏦 Pix pelo banco [${c.rotulo}] NÃO ligado — ${prova.detalhe}. Este vendedor segue no Pix manual.`);
        }
        if (!prova.ok) return { ligado: false, motivo: prova.definitivo ? 'recusado' : 'banco_fora', detalhe: prova.detalhe };
        return { ligado: true, simulador: c.simulador };
    }

    private static async provar(c: ConfigPixBanco): Promise<Prova> {
        const P = `${c.rotulo}_`;
        try {
            const tk = await this.cli(c).obterToken();
            if (tk.escopos === null) {
                if (!c.aceitarSemEscopos) {
                    return { ok: false, definitivo: true, ate: 0, detalhe: `o banco não informou as permissões do token, então não dá para provar que a credencial não move dinheiro (confira no painel do banco e, se for só cobrança, ligue ${P}ACEITAR_SEM_ESCOPOS=true)` };
                }
                console.warn(`🏦 Pix pelo banco [${c.rotulo}]: o banco não informou as permissões do token; seguindo por ${P}ACEITAR_SEM_ESCOPOS=true.`);
                return { ok: true, definitivo: true, ate: 0 };
            }
            const faltam = ESCOPOS_NECESSARIOS.filter((e) => !tk.escopos!.includes(e));
            if (faltam.length) return { ok: false, definitivo: true, ate: 0, detalhe: `a credencial não tem a permissão ${faltam.join(', ')}` };
            const permitidos = new Set(c.escoposPermitidos);
            const demais = tk.escopos.filter((e) => !permitidos.has(e));
            if (demais.length) {
                return { ok: false, definitivo: true, ate: 0, detalhe: `a credencial tem permissão além de cobrança (${demais.join(', ')}); crie no banco uma credencial só com cob.write e cob.read` };
            }
            return { ok: true, definitivo: true, ate: 0 };
        } catch (e) {
            const definitivo = e instanceof ErroBanco && (e.httpStatus === 401 || e.httpStatus === 403);
            return { ok: false, definitivo, ate: Date.now() + REPROVA_MS, detalhe: (e as Error).message };
        }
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

    /** Remove a cobrança ainda ativa (pedido cancelado). Lança se o banco recusar. */
    static async remover(c: ConfigPixBanco, txid: string): Promise<void> {
        await this.cli(c).removerCob(txid);
    }
}
