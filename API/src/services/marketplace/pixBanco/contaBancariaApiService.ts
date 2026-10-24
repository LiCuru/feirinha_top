import crypto from 'crypto';
import { prisma } from '../../../prismaClient';
import { ValidationError, NotFoundError } from '../../../middleware/errorHandler';
import { Cofre } from '../../../utils/cofre';
import { ClienteApiPix, ErroBanco, type Transporte } from './clienteApiPix';
import { perfilBanco, bancosDisponiveis, type Ambiente, type PerfilBanco } from './perfisBanco';
import { CompraService } from '../compraService';
import { AssinaturaCobrancaService } from '../assinaturaCobrancaService';

/**
 * Conta bancária com API Pix — confirmação automática do pagamento pelo
 * banco de quem vende (2026-10-21).
 *
 * A vendedora (ou o grupo) cola as credenciais da aplicação que criou no
 * painel do banco dela. A partir daí:
 *   1. no checkout, a cobrança do pedido nasce no banco DELA (`cob` com o
 *      nosso txid) e o comprador vê o QR dinâmico;
 *   2. quando o Pix cai, o banco avisa `/webhooks/pix/:token` (token
 *      aleatório desta conta) — e a varredura confere as abertas de tempos
 *      em tempos, caso o aviso não chegue;
 *   3. em qualquer um dos dois caminhos a baixa só sai depois de RECONSULTAR
 *      a cobrança no banco com as credenciais da conta: o aviso é gatilho,
 *      a prova é o que o banco responde (`status === 'CONCLUIDA'`).
 *
 * O dinheiro vai direto para a conta dela (D61): a plataforma só automatiza o
 * que ela faria no app do banco. Por isso as precauções são sobre as
 * CREDENCIAIS, não sobre dinheiro em custódia:
 *   • cifradas pelo Cofre (chave fora do banco de dados, AAD = id da linha);
 *   • a ativação é recusada se o banco conceder escopo de ENVIAR Pix — uma
 *     credencial vazada não pode mover dinheiro;
 *   • segredos nunca voltam para a tela; só os 4 últimos caracteres do id;
 *   • salvar/ativar/remover exigem a senha de quem está logado (uma sessão
 *     roubada não redireciona as cobranças para outra conta).
 *
 * Banco-agnóstico por construção: o que muda por banco mora em perfisBanco.ts.
 *
 * 2026-10-22: a PLATAFORMA também tem a sua conta aqui (`plataforma = true`,
 * uma só), ligada em /financeiro por quem tem o grant financeiro/gerenciar.
 * É nela que nasce a cobrança da MENSALIDADE de quem vende
 * (assinaturaCobrancaService.ts) — o mesmo caminho do pedido, com a
 * plataforma como favorecida. Webhook, varredura e consulta sob demanda
 * conferem os dois tipos de cobrança (pedido e mensalidade) pelo txid.
 */

export type Dono =
    | { usuarioId: string; grupoId?: undefined; plataforma?: undefined }
    | { grupoId: string; usuarioId?: undefined; plataforma?: undefined }
    | { plataforma: true; usuarioId?: undefined; grupoId?: undefined };

export interface ContaDTO {
    /** Esta é a conta da plataforma (recebe a mensalidade), não de quem vende. */
    plataforma: boolean;
    banco: string;
    banco_rotulo: string;
    ambiente: Ambiente;
    chave_pix: string;
    client_id_final: string | null;
    certificado_nome: string | null;
    status: 'pendente' | 'ativa';
    webhook_registrado_em: Date | null;
    ultimo_teste_em: Date | null;
    ultimo_erro: string | null;
    ultimo_erro_em: Date | null;
    atualizado_em: Date;
}

export interface EtapaAtivacao { etapa: string; ok: boolean; detalhe: string }

type Linha = NonNullable<Awaited<ReturnType<typeof prisma.contaBancariaApi.findFirst>>>;

const TXID_RE = /^[a-zA-Z0-9]{26,35}$/;
const clientes = new Map<string, ClienteApiPix>();

function ondeDono(dono: Dono) {
    if (dono.plataforma) return { plataforma: true };
    return dono.grupoId ? { grupo_id: dono.grupoId } : { usuario_id: dono.usuarioId! };
}

function baseApi(): string {
    return (process.env.API_BASE_URL || process.env.PUBLIC_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

function textoDoErro(e: unknown): string {
    const m = e instanceof Error ? e.message : String(e);
    return m.slice(0, 500);
}

export class ContaBancariaApiService {
    /** Transporte HTTP injetado pelos testes (nunca em produção). */
    static transporteParaTestes: Transporte | null = null;

    /** A função existe neste servidor? Precisa do flag E do cofre. */
    static ativo(): boolean {
        return process.env.PIX_BANCO_ATIVO === 'true' && Cofre.disponivel();
    }

    static motivoIndisponivel(): string | null {
        if (process.env.PIX_BANCO_ATIVO !== 'true') return 'A confirmação automática pelo banco não está ligada neste servidor (PIX_BANCO_ATIVO).';
        if (!Cofre.disponivel()) return 'O cofre de credenciais não está configurado neste servidor (COFRE_CHAVE).';
        return null;
    }

    private static exigirAtivo(): void {
        const m = this.motivoIndisponivel();
        if (m) throw new ValidationError(m);
    }

    static bancos() {
        return bancosDisponiveis();
    }

    static serializar(l: Linha): ContaDTO {
        const perfil = perfilBanco(l.banco);
        return {
            plataforma: l.plataforma,
            banco: l.banco,
            banco_rotulo: perfil?.rotulo ?? l.banco,
            ambiente: l.ambiente as Ambiente,
            chave_pix: l.chave_pix,
            client_id_final: l.client_id_final,
            certificado_nome: l.certificado_nome,
            status: l.status as 'pendente' | 'ativa',
            webhook_registrado_em: l.webhook_registrado_em,
            ultimo_teste_em: l.ultimo_teste_em,
            ultimo_erro: l.ultimo_erro,
            ultimo_erro_em: l.ultimo_erro_em,
            atualizado_em: l.updated_at,
        };
    }

    /** Situação para a tela (nunca inclui segredos). */
    static async situacao(dono: Dono): Promise<{ disponivel: boolean; motivo: string | null; conta: ContaDTO | null; bancos: ReturnType<typeof bancosDisponiveis> }> {
        const motivo = this.motivoIndisponivel();
        const linha = await prisma.contaBancariaApi.findFirst({ where: ondeDono(dono) });
        return { disponivel: !motivo, motivo, conta: linha ? this.serializar(linha) : null, bancos: this.bancos() };
    }

    /**
     * Salva (ou substitui) as credenciais. Volta para 'pendente': nada entra
     * em uso antes de "Testar e ativar" passar. Um certificado novo é
     * obrigatório ao criar; ao substituir, pode-se manter o anterior.
     */
    static async salvar(dono: Dono, dadosEntrada: {
        banco: string;
        ambiente: string;
        chave_pix: string;
        client_id: string;
        client_secret: string;
        certificado: Buffer | null;
        certificado_nome?: string | null;
        certificado_senha?: string | null;
    }, criadoPor: string): Promise<ContaDTO> {
        this.exigirAtivo();
        let dados = dadosEntrada;
        const perfil = perfilBanco(dados.banco);
        if (!perfil) throw new ValidationError('Banco não suportado');
        const ambiente: Ambiente = dados.ambiente === 'homologacao' ? 'homologacao' : 'producao';
        // Sandbox do banco confirma cobranças de mentira: nunca em produção.
        if (ambiente === 'homologacao' && process.env.NODE_ENV === 'production') {
            throw new ValidationError('O ambiente de homologação do banco não pode ser usado em produção');
        }
        const chave = dados.chave_pix.trim();
        if (!chave || chave.length > 77) throw new ValidationError('Informe a chave Pix da conta no banco (até 77 caracteres)');
        const clientId = dados.client_id.trim();
        const clientSecret = dados.client_secret.trim();
        if (clientId.length < 8 || clientId.length > 200) throw new ValidationError('Client ID inválido');
        if (clientSecret.length < 8 || clientSecret.length > 200) throw new ValidationError('Client Secret inválido');
        if (dados.certificado && dados.certificado.length > 64 * 1024) throw new ValidationError('Certificado maior que 64 KB');

        const existente = await prisma.contaBancariaApi.findFirst({ where: ondeDono(dono) });
        // Banco sem mTLS (o simulador) não tem certificado: guarda um vazio.
        if (perfil.certificado === 'nenhum') dados = { ...dados, certificado: Buffer.alloc(0), certificado_nome: null, certificado_senha: null };
        if (!dados.certificado && !existente) throw new ValidationError('Envie o arquivo do certificado (.p12) gerado no painel do banco');

        // O AAD amarra os blobs ao id da linha: precisamos do id antes de cifrar.
        const id = existente?.id ?? crypto.randomUUID();
        const cifrar = (v: string) => Cofre.cifrar(v, `conta_bancaria_api:${id}`);
        const comum = {
            banco: perfil.id,
            ambiente,
            chave_pix: chave,
            client_id_cifrado: cifrar(clientId),
            client_secret_cifrado: cifrar(clientSecret),
            client_id_final: clientId.slice(-4),
            ...(dados.certificado
                ? {
                    certificado_cifrado: cifrar(dados.certificado.toString('base64')),
                    certificado_senha_cifrada: dados.certificado_senha ? cifrar(dados.certificado_senha) : null,
                    certificado_nome: (dados.certificado_nome ?? '').slice(0, 120) || null,
                }
                : {}),
            status: 'pendente',
            escopos: null,
            webhook_registrado_em: null,
            webhook_url: null,
            ultimo_teste_em: null,
            ultimo_erro: null,
            ultimo_erro_em: null,
        };
        clientes.delete(id);
        const linha = existente
            ? await prisma.contaBancariaApi.update({ where: { id }, data: comum })
            : await prisma.contaBancariaApi.create({
                data: {
                    id,
                    ...ondeDono(dono),
                    ...comum,
                    certificado_cifrado: comum.certificado_cifrado!,
                    webhook_token: crypto.randomBytes(32).toString('hex'),
                    criado_por: criadoPor,
                },
            });
        return this.serializar(linha);
    }

    /** Apaga as credenciais; tenta tirar o webhook do banco (best-effort). */
    static async remover(dono: Dono): Promise<void> {
        const linha = await prisma.contaBancariaApi.findFirst({ where: ondeDono(dono) });
        if (!linha) return;
        if (linha.status === 'ativa' && Cofre.disponivel()) {
            try { await (await this.cliente(linha)).removerWebhook(linha.chave_pix); } catch { /* o banco pode estar fora; as credenciais somem mesmo assim */ }
        }
        clientes.delete(linha.id);
        await prisma.contaBancariaApi.delete({ where: { id: linha.id } });
    }

    private static decifrar(l: Linha) {
        const aad = `conta_bancaria_api:${l.id}`;
        return {
            clientId: Cofre.decifrar(l.client_id_cifrado, aad),
            clientSecret: Cofre.decifrar(l.client_secret_cifrado, aad),
            certificado: Buffer.from(Cofre.decifrar(l.certificado_cifrado, aad), 'base64'),
            certificadoSenha: l.certificado_senha_cifrada ? Cofre.decifrar(l.certificado_senha_cifrada, aad) : null,
        };
    }

    private static async cliente(l: Linha): Promise<ClienteApiPix> {
        const chaveCache = `${l.id}:${l.updated_at.getTime()}`;
        const pronto = clientes.get(chaveCache);
        if (pronto) return pronto;
        const perfil = perfilBanco(l.banco);
        if (!perfil) throw new ValidationError('Banco não suportado');
        // O simulador responde em processo (transporte do perfil); os testes
        // injetam um banco falso; o resto é rede com certificado.
        const transporte = perfil.transporte?.() ?? this.transporteParaTestes ?? undefined;
        const c = new ClienteApiPix(perfil, l.ambiente as Ambiente, this.decifrar(l), transporte);
        for (const k of clientes.keys()) if (k.startsWith(`${l.id}:`)) clientes.delete(k);
        clientes.set(chaveCache, c);
        return c;
    }

    static webhookUrl(l: { webhook_token: string }): string {
        return `${baseApi()}/webhooks/pix/${l.webhook_token}`;
    }

    /**
     * "Testar e ativar": conecta, confere os escopos, cria e cancela uma
     * cobrança de 1 centavo (prova que a chave é desta conta), registra o
     * webhook e confere que ficou registrado. Cada etapa vira uma linha
     * legível para a tela. Só com TODAS ok a conta passa a 'ativa'.
     */
    static async ativar(dono: Dono): Promise<{ ok: boolean; etapas: EtapaAtivacao[]; conta: ContaDTO }> {
        this.exigirAtivo();
        const linha = await prisma.contaBancariaApi.findFirst({ where: ondeDono(dono) });
        if (!linha) throw new NotFoundError('Conta bancária');
        const perfil = perfilBanco(linha.banco) as PerfilBanco | null;
        if (!perfil) throw new ValidationError('Banco não suportado neste servidor');
        const etapas: EtapaAtivacao[] = [];
        let escopos: string[] = [];
        let webhookRegistrado: string | null = null;
        const falhar = async (erro: string) => {
            const atual = await prisma.contaBancariaApi.update({
                where: { id: linha.id },
                data: { status: 'pendente', ultimo_teste_em: new Date(), ultimo_erro: erro.slice(0, 500), ultimo_erro_em: new Date(), escopos: escopos.join(' ').slice(0, 500) || null },
            });
            return { ok: false, etapas, conta: this.serializar(atual) };
        };

        const url = this.webhookUrl(linha);
        if (perfil.exigeWebhookHttps && !/^https:\/\//i.test(url)) {
            etapas.push({ etapa: 'Endereço do webhook', ok: false, detalhe: `O banco só aceita webhook em https — este servidor está em ${baseApi()} (API_BASE_URL).` });
            return falhar('API_BASE_URL precisa ser https para o banco chamar o webhook');
        }

        let cli: ClienteApiPix;
        try {
            cli = await this.cliente(linha);
            const tk = await cli.obterToken();
            escopos = tk.escopos;
            etapas.push({ etapa: 'Conexão com o banco', ok: true, detalhe: `Credenciais e certificado aceitos (${perfil.rotulo}, ${linha.ambiente}).` });
        } catch (e) {
            etapas.push({ etapa: 'Conexão com o banco', ok: false, detalhe: textoDoErro(e) });
            return falhar(`Conexão: ${textoDoErro(e)}`);
        }

        // Escopos: proibidos derrubam; necessários ausentes avisam (alguns
        // bancos não listam o escopo no token).
        const proibidos = perfil.escoposProibidos.filter((s) => escopos.includes(s));
        if (proibidos.length) {
            etapas.push({ etapa: 'Permissões da aplicação', ok: false, detalhe: `A aplicação tem permissão de mover dinheiro (${proibidos.join(', ')}). Por segurança, crie a aplicação no banco SEM essas permissões e tente de novo.` });
            return falhar(`Aplicação com permissão proibida: ${proibidos.join(', ')}`);
        }
        const faltam = escopos.length ? perfil.escoposNecessarios.filter((s) => !escopos.includes(s)) : [];
        etapas.push({
            etapa: 'Permissões da aplicação', ok: faltam.length === 0,
            detalhe: escopos.length
                ? (faltam.length ? `Faltam permissões: ${faltam.join(', ')}.` : 'Só as permissões necessárias — sem envio de Pix.')
                : 'O banco não informou as permissões no token; as próximas etapas conferem na prática.',
        });
        if (faltam.length) return falhar(`Faltam permissões: ${faltam.join(', ')}`);

        try {
            const txid = crypto.randomBytes(16).toString('hex');
            const cob = await cli.criarCob(txid, { valor: '0.01', chave: linha.chave_pix, expiracaoSegundos: 300, solicitacaoPagador: 'Teste de conexão (não pagar)' });
            try { await cli.cancelarCob(cob.txid); } catch { /* em homologação a cob de 1 centavo pode já estar paga */ }
            etapas.push({ etapa: 'Cobrança de teste', ok: true, detalhe: 'Cobrança de R$ 0,01 criada na sua chave e cancelada em seguida.' });
        } catch (e) {
            const msg = textoDoErro(e);
            etapas.push({ etapa: 'Cobrança de teste', ok: false, detalhe: /chave/i.test(msg) ? `${msg} — confira se a chave Pix informada é desta conta no banco.` : msg });
            return falhar(`Cobrança de teste: ${msg}`);
        }

        try {
            await cli.registrarWebhook(linha.chave_pix, url);
            const lido = await cli.consultarWebhook(linha.chave_pix);
            if (!lido.webhookUrl || !lido.webhookUrl.startsWith(url)) {
                etapas.push({ etapa: 'Aviso automático (webhook)', ok: false, detalhe: 'O banco não devolveu o webhook registrado.' });
                return falhar('Webhook não ficou registrado');
            }
            webhookRegistrado = lido.webhookUrl;
            etapas.push({ etapa: 'Aviso automático (webhook)', ok: true, detalhe: 'O banco vai avisar a Feirinha quando um Pix cair nesta chave.' });
        } catch (e) {
            etapas.push({ etapa: 'Aviso automático (webhook)', ok: false, detalhe: textoDoErro(e) });
            return falhar(`Webhook: ${textoDoErro(e)}`);
        }

        const atual = await prisma.contaBancariaApi.update({
            where: { id: linha.id },
            data: {
                status: 'ativa',
                escopos: escopos.join(' ').slice(0, 500) || null,
                webhook_url: webhookRegistrado,
                webhook_registrado_em: new Date(),
                ultimo_teste_em: new Date(),
                ultimo_erro: null,
                ultimo_erro_em: null,
            },
        });
        return { ok: true, etapas, conta: this.serializar(atual) };
    }

    // ── Checkout ────────────────────────────────────────────────────────────

    /** Conta ATIVA do favorecido do pedido (grupo numa venda do grupo, senão o produtor). */
    static async contaAtivaDoFavorecido(dono: Dono): Promise<Linha | null> {
        if (!this.ativo()) return null;
        const linha = await prisma.contaBancariaApi.findFirst({ where: { ...ondeDono(dono), status: 'ativa' } });
        // Banco que não existe neste servidor (o simulador em produção): como se não houvesse conta.
        return linha && perfilBanco(linha.banco) ? linha : null;
    }

    /** Conta ATIVA da plataforma — a que recebe a mensalidade (2026-10-22). */
    static async contaDaPlataforma(): Promise<Linha | null> {
        return this.contaAtivaDoFavorecido({ plataforma: true });
    }

    /** Remove uma cob no banco (quem paga desistiu da mensalidade). Best-effort: o banco pode estar fora. */
    static async cancelarCobrancaNoBanco(contaId: string, txid: string): Promise<void> {
        const conta = await prisma.contaBancariaApi.findUnique({ where: { id: contaId } });
        if (!conta) return;
        try { await (await this.cliente(conta)).cancelarCob(txid); } catch (e) { console.warn(`[pixBanco] cancelar cob ${txid} falhou:`, textoDoErro(e)); }
    }

    /**
     * Cria a cobrança no banco da favorecida com o NOSSO txid. Em falha
     * registra o erro na conta e devolve null — o checkout cai no BR Code
     * estático com comprovante; a venda nunca é bloqueada pelo banco.
     */
    static async criarCobrancaNoBanco(conta: Linha, c: { txid: string; valorCentavos: number; expiracaoSegundos: number; descricao: string }): Promise<{ pixCopiaCola: string } | null> {
        try {
            const cli = await this.cliente(conta);
            const cob = await cli.criarCob(c.txid, {
                valor: (c.valorCentavos / 100).toFixed(2),
                chave: conta.chave_pix,
                expiracaoSegundos: c.expiracaoSegundos,
                solicitacaoPagador: c.descricao,
            });
            return { pixCopiaCola: cob.pixCopiaECola };
        } catch (e) {
            console.error(`[pixBanco] cobrança no banco falhou (conta ${conta.id}):`, textoDoErro(e));
            await prisma.contaBancariaApi.update({ where: { id: conta.id }, data: { ultimo_erro: `Cobrança: ${textoDoErro(e)}`.slice(0, 500), ultimo_erro_em: new Date() } }).catch(() => undefined);
            return null;
        }
    }

    // ── Confirmação ─────────────────────────────────────────────────────────

    /**
     * A PROVA: reconsulta a cob no banco com as credenciais da conta. Só
     * devolve algo se CONCLUIDA e com valor ≥ esperado (em reais). É o único
     * lugar que fala com o banco para confirmar — pedido e mensalidade passam
     * por aqui.
     */
    private static async provaNoBanco(contaId: string, txid: string, esperadoReais: number, origem: 'webhook' | 'varredura' | 'consulta'): Promise<{ e2e: string | null; payload: Record<string, unknown> } | null> {
        const conta = await prisma.contaBancariaApi.findUnique({ where: { id: contaId } });
        if (!conta) return null;
        const cli = await this.cliente(conta);
        const cob = await cli.consultarCob(txid);
        if (cob.status !== 'CONCLUIDA') return null;
        const recebido = cob.pix.reduce((s, p) => s + (Number(p.valor) || 0), 0);
        if (!(recebido + 0.005 >= esperadoReais)) {
            console.warn(`[pixBanco] cob ${txid} CONCLUIDA com valor menor que o cobrado (${recebido} < ${esperadoReais}); não confirmada`);
            return null;
        }
        return {
            e2e: cob.pix[0]?.endToEndId ?? null,
            payload: {
                origem: `banco_${origem}`, banco: conta.banco, ambiente: conta.ambiente, cob_status: cob.status,
                pix: cob.pix.map((p) => ({ e2e: p.endToEndId, valor: p.valor, horario: p.horario })),
            },
        };
    }

    /**
     * Confere UMA cobrança de PEDIDO no banco e, se CONCLUIDA com valor
     * suficiente, dá a baixa (ator sistema, E2E do Pix). Idempotente:
     * markPaidByTxid ignora pedido já pago. Devolve true se confirmou agora.
     */
    static async conferirNoBanco(pag: { txid: string | null; pix_amount: unknown; conta_bancaria_api_id: string | null; pix_status: string | null }, origem: 'webhook' | 'varredura' | 'consulta'): Promise<boolean> {
        if (!pag.txid || !pag.conta_bancaria_api_id || pag.pix_status === 'paid') return false;
        const prova = await this.provaNoBanco(pag.conta_bancaria_api_id, pag.txid, Number(pag.pix_amount), origem);
        if (!prova) return false;
        return CompraService.confirmarPagamentoPeloBanco(pag.txid, prova.e2e, prova.payload);
    }

    /**
     * O mesmo para uma cobrança de MENSALIDADE (2026-10-22): a prova é a mesma
     * reconsulta; a baixa registra a assinatura. Devolve true se confirmou agora.
     */
    static async conferirAssinaturaNoBanco(cob: { txid: string; valor_centavos: number; conta_bancaria_api_id: string | null; status: string }, origem: 'webhook' | 'varredura' | 'consulta'): Promise<boolean> {
        if (!cob.conta_bancaria_api_id || cob.status !== 'pendente') return false;
        const prova = await this.provaNoBanco(cob.conta_bancaria_api_id, cob.txid, cob.valor_centavos / 100, origem);
        if (!prova) return false;
        return AssinaturaCobrancaService.confirmarPeloBanco(cob.txid, prova.e2e, prova.payload);
    }

    /**
     * Webhook do banco (`POST /webhooks/pix/:token[/pix]`). O token identifica
     * a conta; o corpo só diz QUAIS txids olhar — nunca é a prova. Devolve
     * sempre 200 ao banco quando o token existe (senão ele fica reenviando).
     */
    static async receberWebhook(token: string, corpo: any): Promise<{ confirmados: number; conferidos: number }> {
        if (!/^[a-f0-9]{64}$/.test(token)) throw new NotFoundError('Webhook');
        const conta = await prisma.contaBancariaApi.findUnique({ where: { webhook_token: token }, select: { id: true } });
        if (!conta) throw new NotFoundError('Webhook');
        const itens: any[] = Array.isArray(corpo?.pix) ? corpo.pix.slice(0, 50) : [];
        let confirmados = 0;
        let conferidos = 0;
        for (const it of itens) {
            const txid = typeof it?.txid === 'string' ? it.txid : '';
            if (!TXID_RE.test(txid)) continue;
            // Só cobranças que ESTA conta criou: um webhook de uma conta não
            // confirma o pedido de outra. O txid pode ser de um pedido ou de
            // uma mensalidade (conta da plataforma).
            const pag = await prisma.pagamentoPix.findFirst({
                where: { txid, conta_bancaria_api_id: conta.id },
                select: { txid: true, pix_amount: true, conta_bancaria_api_id: true, pix_status: true },
            });
            const ass = pag ? null : await prisma.assinaturaCobranca.findFirst({
                where: { txid, conta_bancaria_api_id: conta.id },
                select: { txid: true, valor_centavos: true, conta_bancaria_api_id: true, status: true },
            });
            if (!pag && !ass) continue;
            conferidos++;
            try {
                const ok = pag ? await this.conferirNoBanco(pag, 'webhook') : await this.conferirAssinaturaNoBanco(ass!, 'webhook');
                if (ok) confirmados++;
            } catch (e) {
                console.error(`[pixBanco] webhook: conferência do txid ${txid} falhou:`, textoDoErro(e));
            }
        }
        return { confirmados, conferidos };
    }

    /**
     * Varredura: confere no banco as cobranças abertas criadas por API —
     * cobre webhook que não chegou, servidor fora do ar na hora, banco que
     * exige mTLS no webhook. Só cobranças ainda dentro do prazo (mais 1 h de
     * folga); as vencidas ficam para a expiração do pedido.
     */
    static async varrer(agora: Date = new Date(), limite = 100): Promise<{ conferidos: number; confirmados: number }> {
        if (!this.ativo()) return { conferidos: 0, confirmados: 0 };
        const abertas = await prisma.pagamentoPix.findMany({
            where: {
                conta_bancaria_api_id: { not: null },
                pix_status: 'pending',
                expires_at: { gt: new Date(agora.getTime() - 60 * 60 * 1000) },
                compra: { status: 'pending' },
            },
            select: { txid: true, pix_amount: true, conta_bancaria_api_id: true, pix_status: true },
            orderBy: { created_at: 'asc' },
            take: limite,
        });
        let confirmados = 0;
        for (const pag of abertas) {
            try {
                if (await this.conferirNoBanco(pag, 'varredura')) confirmados++;
            } catch (e) {
                if (e instanceof ErroBanco && e.httpStatus === 404) continue; // cob não existe mais nesse banco
                console.error(`[pixBanco] varredura: txid ${pag.txid} falhou:`, textoDoErro(e));
            }
        }
        // Mensalidades no ar (conta da plataforma) — mesma regra de prazo.
        const mensalidades = await prisma.assinaturaCobranca.findMany({
            where: {
                conta_bancaria_api_id: { not: null },
                status: 'pendente',
                expires_at: { gt: new Date(agora.getTime() - 60 * 60 * 1000) },
            },
            select: { txid: true, valor_centavos: true, conta_bancaria_api_id: true, status: true },
            orderBy: { created_at: 'asc' },
            take: limite,
        });
        for (const cob of mensalidades) {
            try {
                if (await this.conferirAssinaturaNoBanco(cob, 'varredura')) confirmados++;
            } catch (e) {
                if (e instanceof ErroBanco && e.httpStatus === 404) continue;
                console.error(`[pixBanco] varredura (mensalidade): txid ${cob.txid} falhou:`, textoDoErro(e));
            }
        }
        return { conferidos: abertas.length + mensalidades.length, confirmados };
    }

    /**
     * Consulta sob demanda (a tela do comprador perguntando "já caiu?"):
     * confere no banco no máximo uma vez a cada 10 s por cobrança.
     */
    private static ultimaConsulta = new Map<string, number>();
    private static freio(txid: string): boolean {
        const ultima = this.ultimaConsulta.get(txid) ?? 0;
        if (Date.now() - ultima < 10_000) return false;
        this.ultimaConsulta.set(txid, Date.now());
        if (this.ultimaConsulta.size > 5000) this.ultimaConsulta.clear();
        return true;
    }
    static async conferirSobDemanda(pag: { txid: string | null; pix_amount: unknown; conta_bancaria_api_id: string | null; pix_status: string | null }): Promise<boolean> {
        if (!pag.txid || !pag.conta_bancaria_api_id || pag.pix_status === 'paid' || !this.ativo()) return false;
        if (!this.freio(pag.txid)) return false;
        try {
            return await this.conferirNoBanco(pag, 'consulta');
        } catch (e) {
            console.error(`[pixBanco] consulta: txid ${pag.txid} falhou:`, textoDoErro(e));
            return false;
        }
    }
    /** O "já caiu?" da caixa da assinatura — mesmo freio, mesma prova. */
    static async conferirAssinaturaSobDemanda(cob: { txid: string; valor_centavos: number; conta_bancaria_api_id: string | null; status: string }): Promise<boolean> {
        if (!cob.conta_bancaria_api_id || cob.status !== 'pendente' || !this.ativo()) return false;
        if (!this.freio(cob.txid)) return false;
        try {
            return await this.conferirAssinaturaNoBanco(cob, 'consulta');
        } catch (e) {
            console.error(`[pixBanco] consulta (mensalidade): txid ${cob.txid} falhou:`, textoDoErro(e));
            return false;
        }
    }
}
