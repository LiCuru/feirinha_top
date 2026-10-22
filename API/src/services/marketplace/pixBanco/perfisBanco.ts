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
 * Primeiro banco: Efí — a única que encontramos com API Pix para conta de
 * pessoa física (Efí Pro), e a que o guia da plataforma ensina a abrir.
 * Segundo "banco": o simulador (banco de mentira, só fora de produção) — serve
 * para percorrer a jornada inteira em dev sem conta em banco nenhum, e prova
 * que o núcleo aceita outro banco sem mudar.
 */

export type BancoId = 'efi' | 'simulador';
export type Ambiente = 'producao' | 'homologacao';

export interface PerfilBanco {
    id: BancoId;
    rotulo: string;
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
     * Pix recebido (a Efí chama `<url>/pix`). A rota aceita com e sem.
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

export const PERFIS_BANCO: Record<BancoId, PerfilBanco> = {
    efi: {
        id: 'efi',
        rotulo: 'Efí (Efí Bank)',
        base: {
            producao: 'https://pix.api.efipay.com.br',
            homologacao: 'https://pix-h.api.efipay.com.br',
        },
        tokenPath: '/oauth/token',
        certificado: 'p12',
        escoposNecessarios: ['cob.write', 'cob.read', 'pix.read', 'webhook.write', 'webhook.read'],
        escoposProibidos: ['pix.send', 'gn.qrcodes.pay', 'pix.write', 'gn.split.write', 'gn.pix.evp.write'],
        // A Efí exige certificado do lado de quem recebe o webhook (mTLS) a
        // menos que o registro peça para pular; como a nossa URL leva um
        // segredo próprio e TODO aviso é reconsultado no banco antes de dar
        // baixa, o aviso é só gatilho — pular o mTLS não enfraquece a prova.
        cabecalhosWebhook: { 'x-skip-mtls-checking': 'true' },
        sufixoWebhookPix: '/pix',
        exigeWebhookHttps: true,
        somenteForaDeProducao: false,
        guia: {
            urlPainel: 'https://app.sejaefi.com.br',
            passos: [
                'Abra uma conta Efí pelo aplicativo. Se for pessoa física, escolha (ou migre para) a conta Efí Pro, que tem acesso à API.',
                'No painel da Efí (computador), vá em API → Aplicações → Nova aplicação. Dê um nome (ex.: Feirinha) e, em Produção, marque SÓ estas permissões da API Pix: Cobranças (ler e alterar), Pix (só LER), Webhooks (ler e alterar).',
                'NÃO marque "Enviar Pix", "Pagar QR Code" nem "Split". Se marcar, a ativação aqui é recusada de propósito.',
                'Copie o Client ID e o Client Secret de Produção da aplicação.',
                'Ainda no painel, em API → Meus certificados, crie um certificado de Produção e baixe o arquivo .p12 (só dá para baixar uma vez).',
                'Cole aqui a chave Pix da sua conta Efí, o Client ID, o Client Secret e envie o arquivo .p12. Depois toque em "Testar e ativar".',
            ],
        },
    },
    simulador: {
        id: 'simulador',
        rotulo: 'Banco de Mentira (só testes)',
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

/** Perfil pelo id — o banco de mentira não existe em produção (nem para linhas já salvas). */
export function perfilBanco(id: string): PerfilBanco | null {
    const p = (PERFIS_BANCO as Record<string, PerfilBanco>)[id] ?? null;
    if (p?.somenteForaDeProducao && emProducao()) return null;
    return p;
}

export function bancosDisponiveis(): { id: BancoId; rotulo: string; certificado: PerfilBanco['certificado']; simulador: boolean; guia: PerfilBanco['guia'] }[] {
    return Object.values(PERFIS_BANCO)
        .filter((p) => !(p.somenteForaDeProducao && emProducao()))
        .map((p) => ({ id: p.id, rotulo: p.rotulo, certificado: p.certificado, simulador: p.somenteForaDeProducao, guia: p.guia }));
}
