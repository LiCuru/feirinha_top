"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PERFIS_BANCO = void 0;
exports.registrarPerfilParaTestes = registrarPerfilParaTestes;
exports.perfilBanco = perfilBanco;
exports.bancosDisponiveis = bancosDisponiveis;
const bancoSimulador_1 = require("./bancoSimulador");
exports.PERFIS_BANCO = {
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
/**
 * Perfil só para TESTES: a suíte registra um "banco falso" que fala a API Pix
 * do BC com certificado, para o motor (clienteApiPix.ts) continuar coberto
 * sem nenhum banco de verdade no código. Fora de NODE_ENV=test não faz nada.
 */
function registrarPerfilParaTestes(perfil) {
    if (process.env.NODE_ENV !== 'test')
        return;
    exports.PERFIS_BANCO[perfil.id] = perfil;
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
        .map((p) => ({ id: p.id, rotulo: p.rotulo, api: p.api, credenciais: p.credenciais, certificado: p.certificado, simulador: p.somenteForaDeProducao, guia: p.guia }));
}
//# sourceMappingURL=perfisBanco.js.map