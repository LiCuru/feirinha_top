"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PERFIS_BANCO = void 0;
exports.perfilBanco = perfilBanco;
exports.bancosDisponiveis = bancosDisponiveis;
const bancoSimulador_1 = require("./bancoSimulador");
exports.PERFIS_BANCO = {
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
        transporte: () => bancoSimulador_1.BancoSimulador.transporte,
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
function emProducao() {
    return process.env.NODE_ENV === 'production';
}
/** Perfil pelo id — o banco de mentira não existe em produção (nem para linhas já salvas). */
function perfilBanco(id) {
    const p = exports.PERFIS_BANCO[id] ?? null;
    if (p?.somenteForaDeProducao && emProducao())
        return null;
    return p;
}
function bancosDisponiveis() {
    return Object.values(exports.PERFIS_BANCO)
        .filter((p) => !(p.somenteForaDeProducao && emProducao()))
        .map((p) => ({ id: p.id, rotulo: p.rotulo, certificado: p.certificado, simulador: p.somenteForaDeProducao, guia: p.guia }));
}
//# sourceMappingURL=perfisBanco.js.map