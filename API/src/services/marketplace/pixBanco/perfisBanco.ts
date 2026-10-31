import type { Transporte } from './clienteApiPix';
import { BancoSimulador } from './bancoSimulador';

/**
 * Perfis de banco para a API Pix (2026-10-21).
 *
 * A API Pix é uma especificação do Banco Central: criar cobrança
 * (`PUT /v2/cob/{txid}`), consultar (`GET /v2/cob/{txid}`), registrar webhook
 * (`PUT /v2/webhook/{chave}`) e o formato do aviso são IGUAIS em todo banco.
 * O que muda entre bancos é pequeno e mora aqui: endereços, tipo de
 * certificado, cabeçalhos extras, como o banco se autentica ao chamar o nosso
 * webhook. Suportar um banco novo = acrescentar um perfil; o núcleo
 * (clienteApiPix.ts, contaBancariaApiService.ts) não muda.
 *
 * Provedores (2026-10-26): o Mercado Pago, recomendado, fala a própria API
 * (`api: 'mercadopago'`, clienteMercadoPago.ts); o banco de mentira fala a
 * API Pix do BC (`api: 'bacen'`, só fora de produção) — serve para percorrer
 * a jornada inteira em dev sem conta em lugar nenhum e mantém o motor da API
 * Pix do BC vivo para um banco futuro. A Efí (primeiro banco, 2026-10-21)
 * saiu a pedido da operadora em 2026-10-26; o motor que ela usava ficou.
 */

export type BancoId = 'mercadopago' | 'simulador';
export type Ambiente = 'producao' | 'homologacao';

export interface PerfilBanco {
    id: BancoId;
    rotulo: string;
    /**
     * Que API o provedor fala (2026-10-26): 'bacen' = a API Pix do Banco
     * Central (clienteApiPix.ts); 'mercadopago' = a API de pagamentos do
     * Mercado Pago (clienteMercadoPago.ts). O núcleo escolhe o cliente por aqui.
     */
    api: 'bacen' | 'mercadopago';
    /** O que a pessoa cola: Client ID + Secret (+ certificado) ou só um Access Token. */
    credenciais: 'client_id_secret' | 'access_token';
    /** Endereço base da API Pix por ambiente. */
    base: Record<Ambiente, string>;
    /** Caminho do token OAuth2 (client_credentials + certificado). */
    tokenPath: string;
    /** Formato do certificado que o banco entrega ('nenhum' = o banco não usa mTLS). */
    certificado: 'p12' | 'pem' | 'nenhum';
    /**
     * Escopos que a aplicação precisa ter para a confirmação automática:
     * criar/ler cobrança, ler Pix, ler/escrever webhook. Nada além.
     */
    escoposNecessarios: string[];
    /**
     * Escopos que a aplicação NÃO pode ter. Se o banco conceder algum deles,
     * a ativação é recusada: uma credencial vazada não pode mover dinheiro.
     */
    escoposProibidos: string[];
    /** Cabeçalhos extras no registro do webhook (ex.: pular mTLS no nosso lado). */
    cabecalhosWebhook: Record<string, string>;
    /**
     * Sufixo que o banco acrescenta à URL registrada ao chamar o webhook de
     * Pix recebido (bancos da API do BC chamam `<url>/pix`). A rota aceita com e sem.
     */
    sufixoWebhookPix: string;
    /** O banco só aceita webhook em https (todo banco de verdade). */
    exigeWebhookHttps: boolean;
    /** Perfil que só existe fora de produção (banco de mentira). */
    somenteForaDeProducao: boolean;
    /**
     * Transporte próprio (sem rede) — só o simulador tem. Um banco de verdade
     * usa o transporte padrão do cliente (axios + certificado).
     */
    transporte?: () => Transporte;
    /** Texto curto, por banco, de como criar a aplicação — vai para a tela. */
    guia: { passos: string[]; urlPainel: string | null };
}

export const PERFIS_BANCO: Record<string, PerfilBanco> = {
    // Primeiro da lista = o recomendado (2026-10-26): conta grátis para pessoa
    // física e jurídica, sem certificado, uma credencial só (Access Token),
    // e o guia cabe em cinco passos.
    mercadopago: {
        id: 'mercadopago',
        rotulo: 'Mercado Pago',
        api: 'mercadopago',
        credenciais: 'access_token',
        // Mesmo endereço nos dois ambientes: o que muda é o token (TEST- × APP_USR-).
        base: { producao: 'https://api.mercadopago.com', homologacao: 'https://api.mercadopago.com' },
        tokenPath: '/users/me',
        certificado: 'nenhum',
        escoposNecessarios: [],
        escoposProibidos: [],
        cabecalhosWebhook: {},
        sufixoWebhookPix: '',
        exigeWebhookHttps: true,
        somenteForaDeProducao: false,
        guia: {
            urlPainel: 'https://www.mercadopago.com.br/developers/panel/app',
            passos: [
                'Tenha uma conta no Mercado Pago (pessoa física ou empresa). A chave Pix da conta você cadastra lá, no app do Mercado Pago.',
                'No computador, entre em mercadopago.com.br/developers → "Suas integrações" → "Criar aplicação". Dê um nome (ex.: Feirinha), escolha "Pagamentos online" e, em "Produto", "CheckoutTransparente".',
                'Na aplicação criada, abra "Credenciais de produção" e copie o Access Token (começa com APP_USR-). Para testar sem dinheiro de verdade, use as "Credenciais de teste" (começa com TEST-) e marque aqui o ambiente de testes.',
                'Cole o Access Token aqui e confirme com a sua senha. Depois toque em "Testar e ativar": a Feirinha cria e cancela um pagamento de R$ 0,01 para provar que o token vale.',
                'O token vale para tudo que a sua conta faz, então ele fica trancado no cofre da Feirinha e nunca volta para a tela. A Feirinha só cria cobranças Pix e consulta se foram pagas — nunca estorna, transfere nem saca. Se um dia quiser cortar o acesso, apague a aplicação no painel do Mercado Pago.',
            ],
        },
    },
    simulador: {
        id: 'simulador',
        rotulo: 'Banco de Mentira (só testes)',
        api: 'bacen',
        credenciais: 'client_id_secret',
        // Não há rede: o transporte abaixo responde em processo. O endereço
        // só dá forma às URLs que o cliente monta.
        base: { producao: 'simulador://banco', homologacao: 'simulador://banco' },
        tokenPath: '/oauth/token',
        certificado: 'nenhum',
        escoposNecessarios: ['cob.write', 'cob.read', 'pix.read', 'webhook.write', 'webhook.read'],
        escoposProibidos: ['pix.send'],
        cabecalhosWebhook: {},
        sufixoWebhookPix: '/pix',
        exigeWebhookHttps: false,
        somenteForaDeProducao: true,
        transporte: () => BancoSimulador.transporte,
        guia: {
            urlPainel: null,
            passos: [
                'Este banco não existe: nenhum dinheiro anda. Serve para ver a jornada inteira (ligar a conta, vender, o banco confirmar) sem abrir conta em lugar nenhum.',
                'Chave Pix: qualquer texto (uma chave com a palavra "errada" é recusada, como um banco de verdade recusa chave de outra conta).',
                'Client ID e Client Secret: qualquer texto com 8 caracteres ou mais. Não precisa de certificado.',
                'Para ver a recusa por permissão proibida, termine o Client ID com "-send": o banco de mentira concede "enviar Pix" e a ativação é barrada.',
                'Depois de ativar, compre algo de quem ligou a conta: o QR do pedido abre a página do banco de mentira, com um botão "Pagar". Ao tocar, o banco avisa a Feirinha e o pedido é confirmado sozinho.',
            ],
        },
    },
};

function emProducao(): boolean {
    return process.env.NODE_ENV === 'production';
}

/**
 * Perfil só para TESTES: a suíte registra um "banco falso" que fala a API Pix
 * do BC com certificado, para o motor (clienteApiPix.ts) continuar coberto
 * sem nenhum banco de verdade no código. Fora de NODE_ENV=test não faz nada.
 */
export function registrarPerfilParaTestes(perfil: PerfilBanco): void {
    if (process.env.NODE_ENV !== 'test') return;
    (PERFIS_BANCO as Record<string, PerfilBanco>)[perfil.id] = perfil;
}

/** Perfil pelo id — o banco de mentira não existe em produção (nem para linhas já salvas). */
export function perfilBanco(id: string): PerfilBanco | null {
    const p = (PERFIS_BANCO as Record<string, PerfilBanco>)[id] ?? null;
    if (p?.somenteForaDeProducao && emProducao()) return null;
    return p;
}

export function bancosDisponiveis(): { id: BancoId; rotulo: string; api: PerfilBanco['api']; credenciais: PerfilBanco['credenciais']; certificado: PerfilBanco['certificado']; simulador: boolean; guia: PerfilBanco['guia'] }[] {
    return Object.values(PERFIS_BANCO)
        .filter((p) => !(p.somenteForaDeProducao && emProducao()))
        .map((p) => ({ id: p.id, rotulo: p.rotulo, api: p.api, credenciais: p.credenciais, certificado: p.certificado, simulador: p.somenteForaDeProducao, guia: p.guia }));
}
