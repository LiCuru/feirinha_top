"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.webhookPixBanco = exports.removerContaBancaria = exports.ativarContaBancaria = exports.salvarContaBancaria = exports.situacaoContaBancaria = exports.uploadCertificadoBanco = void 0;
const multer_1 = __importDefault(require("multer"));
const contaBancariaApiService_1 = require("../services/marketplace/pixBanco/contaBancariaApiService");
const passwordService_1 = require("../services/auth/passwordService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
/**
 * Conta da PLATAFORMA com API Pix (2026-10-22): a cobrança de cada mensalidade
 * nasce nela e é confirmada pelo provedor. Rotas /auth/financeiro/conta-bancaria,
 * atrás do grant financeiro/gerenciar (conferido em index.ts). Salvar, ativar e
 * remover exigem a senha. Até 2026-10-26 (D73) este controlador também servia
 * a conta da própria vendedora e do grupo — saiu. Ver contaBancariaApiService.ts.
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
/**
 * A senha prova que é a dona da sessão, não só alguém com a sessão aberta:
 * quem troca a conta que recebe as mensalidades redireciona dinheiro. Conta
 * sem senha (só Google) não tem o que conferir — passa.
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
const situacaoContaBancaria = async (_req, res) => {
    try {
        res.json(await contaBancariaApiService_1.ContaBancariaApiService.situacao());
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.situacaoContaBancaria = situacaoContaBancaria;
/** multipart/form-data: banco, ambiente, chave_pix, client_id, client_secret, certificado_senha?, senha + arquivo `certificado`. */
const salvarContaBancaria = async (req, res) => {
    try {
        await exigirSenha(req);
        const b = req.body ?? {};
        const txt = (k) => (typeof b[k] === 'string' ? b[k] : '');
        const arquivo = req.file;
        const conta = await contaBancariaApiService_1.ContaBancariaApiService.salvar({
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
        console.log(`[pixBanco] conta da plataforma salva por=${req.user.id}`);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.salvarContaBancaria = salvarContaBancaria;
const ativarContaBancaria = async (req, res) => {
    try {
        await exigirSenha(req);
        const r = await contaBancariaApiService_1.ContaBancariaApiService.ativar();
        res.status(r.ok ? 200 : 422).json({
            ok: r.ok,
            message: r.ok ? 'Conta ativada: as mensalidades passam a ser confirmadas pelo banco.' : 'A ativação não passou — veja as etapas.',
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
        await exigirSenha(req);
        await contaBancariaApiService_1.ContaBancariaApiService.remover();
        res.json({ message: 'Conta desligada: as credenciais foram apagadas. Ninguém consegue pagar a mensalidade até ligar outra.' });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removerContaBancaria = removerContaBancaria;
/** Webhook do provedor — público, sem sessão. O token da URL identifica a conta. */
const webhookPixBanco = async (req, res) => {
    try {
        const token = String(req.params.token ?? '');
        // Mercado Pago (2026-10-26) às vezes manda `?type=payment&data.id=…` na URL com corpo vazio.
        const corpo = { ...req.query, ...(req.body && typeof req.body === 'object' ? req.body : {}) };
        const r = await contaBancariaApiService_1.ContaBancariaApiService.receberWebhook(token, corpo);
        res.status(200).json({ ok: true, ...r });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.webhookPixBanco = webhookPixBanco;
//# sourceMappingURL=contaBancariaApi.controllers.js.map