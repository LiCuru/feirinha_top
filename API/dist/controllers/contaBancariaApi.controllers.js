"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.situacaoPagamentoCompra = exports.webhookPixBanco = exports.removerContaBancaria = exports.ativarContaBancaria = exports.salvarContaBancaria = exports.situacaoContaBancaria = exports.uploadCertificadoBanco = void 0;
const multer_1 = __importDefault(require("multer"));
const contaBancariaApiService_1 = require("../services/marketplace/pixBanco/contaBancariaApiService");
const grupoAuthService_1 = require("../services/grupo/grupoAuthService");
const passwordService_1 = require("../services/auth/passwordService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
/**
 * Conta bancária com API Pix (2026-10-21): confirmação automática do
 * pagamento pelo banco de quem vende. Rotas da pessoa (/auth/conta-bancaria)
 * e do grupo (/auth/grupos/:grupoId/conta-bancaria), mesmo controlador —
 * só muda quem é o dono e quem pode mexer. Ver contaBancariaApiService.ts.
 */
/** Upload do certificado do banco (.p12/.pfx/.pem), pequeno e em memória. */
exports.uploadCertificadoBanco = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 64 * 1024, files: 1, fieldNameSize: 50, fieldSize: 4 * 1024, fields: 12 },
    fileFilter: (_req, file, cb) => {
        const nome = (file.originalname || '').toLowerCase();
        if (!/\.(p12|pfx|pem)$/.test(nome)) {
            return cb(new errorHandler_1.ValidationError('Envie o certificado do banco: arquivo .p12 (ou .pfx/.pem)'));
        }
        cb(null, true);
    },
});
async function donoDaRota(req, acao) {
    const userId = String(req.user.id);
    // A conta da PLATAFORMA (2026-10-22): rota /auth/financeiro/conta-bancaria,
    // atrás do grant financeiro/gerenciar (conferido na rota, em index.ts).
    if (req.path.startsWith('/auth/financeiro/conta-bancaria'))
        return { plataforma: true };
    const grupoId = typeof req.params.grupoId === 'string' ? req.params.grupoId : null;
    if (!grupoId)
        return { usuarioId: userId };
    if (acao === 'gerir') {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(userId, grupoId);
    }
    else {
        const pode = (await grupoAuthService_1.GrupoAuthService.canManage(userId, grupoId))
            || (await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(userId, grupoId, 'financeiro', 'visualizar'));
        if (!pode)
            throw new errorHandler_1.ForbiddenError('Você não tem permissão para ver os dados financeiros deste grupo');
    }
    return { grupoId };
}
/**
 * A senha prova que é a dona da sessão, não só alguém com a sessão aberta:
 * quem troca a conta que recebe as cobranças redireciona dinheiro. Conta sem
 * senha (só Google) não tem o que conferir — passa.
 */
async function exigirSenha(req) {
    const registro = await passwordService_1.PasswordService.getLatestPassword(String(req.user.id));
    if (!registro)
        return;
    const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';
    if (!senha)
        throw new errorHandler_1.ValidationError('Informe sua senha para confirmar');
    if (!(await passwordService_1.PasswordService.verifyPassword(senha, registro.senha_hash)))
        throw new errorHandler_1.UnauthorizedError('Senha incorreta');
}
const situacaoContaBancaria = async (req, res) => {
    try {
        const dono = await donoDaRota(req, 'ler');
        res.json(await contaBancariaApiService_1.ContaBancariaApiService.situacao(dono));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.situacaoContaBancaria = situacaoContaBancaria;
/** multipart/form-data: banco, ambiente, chave_pix, client_id, client_secret, certificado_senha?, senha + arquivo `certificado`. */
const salvarContaBancaria = async (req, res) => {
    try {
        const dono = await donoDaRota(req, 'gerir');
        await exigirSenha(req);
        const b = req.body ?? {};
        const txt = (k) => (typeof b[k] === 'string' ? b[k] : '');
        const arquivo = req.file;
        const conta = await contaBancariaApiService_1.ContaBancariaApiService.salvar(dono, {
            banco: txt('banco'),
            ambiente: txt('ambiente') || 'producao',
            chave_pix: txt('chave_pix'),
            client_id: txt('client_id'),
            client_secret: txt('client_secret'),
            certificado: arquivo?.buffer ?? null,
            certificado_nome: arquivo?.originalname ?? null,
            certificado_senha: txt('certificado_senha') || null,
        }, String(req.user.id));
        res.json({ message: 'Credenciais salvas. Agora toque em "Testar e ativar".', conta });
        if (dono.plataforma)
            console.log(`[pixBanco] conta da plataforma salva por=${req.user.id}`);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.salvarContaBancaria = salvarContaBancaria;
const ativarContaBancaria = async (req, res) => {
    try {
        const dono = await donoDaRota(req, 'gerir');
        await exigirSenha(req);
        const r = await contaBancariaApiService_1.ContaBancariaApiService.ativar(dono);
        res.status(r.ok ? 200 : 422).json({
            ok: r.ok,
            message: r.ok
                ? (dono.plataforma ? 'Conta ativada: as mensalidades passam a ser confirmadas pelo banco.' : 'Conta ativada: os pedidos passam a ser confirmados pelo banco.')
                : 'A ativação não passou — veja as etapas.',
            etapas: r.etapas,
            conta: r.conta,
        });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.ativarContaBancaria = ativarContaBancaria;
const removerContaBancaria = async (req, res) => {
    try {
        const dono = await donoDaRota(req, 'gerir');
        await exigirSenha(req);
        await contaBancariaApiService_1.ContaBancariaApiService.remover(dono);
        res.json({ message: dono.plataforma
                ? 'Conta desligada: as credenciais foram apagadas. Ninguém consegue pagar a mensalidade até ligar outra.'
                : 'Conta desligada: as credenciais foram apagadas. Os pedidos voltam ao comprovante.' });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removerContaBancaria = removerContaBancaria;
/** Webhook do banco — público, sem sessão. O token da URL identifica a conta. */
const webhookPixBanco = async (req, res) => {
    try {
        const token = String(req.params.token ?? '');
        const r = await contaBancariaApiService_1.ContaBancariaApiService.receberWebhook(token, req.body);
        res.status(200).json({ ok: true, ...r });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.webhookPixBanco = webhookPixBanco;
/** "Já caiu?" — situação da cobrança do pedido para a tela do comprador (confere no banco sob demanda). */
const situacaoPagamentoCompra = async (req, res) => {
    try {
        const { CompraService } = await Promise.resolve().then(() => __importStar(require('../services/marketplace/compraService')));
        res.json(await CompraService.situacaoPagamento(req.params.compraId, String(req.user.id)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.situacaoPagamentoCompra = situacaoPagamentoCompra;
//# sourceMappingURL=contaBancariaApi.controllers.js.map