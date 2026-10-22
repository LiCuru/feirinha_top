"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.decidirSimuladorOpenFinance = exports.simuladorOpenFinance = exports.webhookOpenFinance = exports.consultarOpenFinance = exports.iniciarOpenFinance = exports.configPagamento = void 0;
const openFinanceService_1 = require("../services/marketplace/openFinanceService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return req.user.id;
};
/** O que o checkout precisa saber: a opção padrão é o banco (Open Finance)? */
const configPagamento = async (_req, res) => {
    res.json({ open_finance: openFinanceService_1.OpenFinanceService.ativo(), simulador: openFinanceService_1.OpenFinanceService.ativo() && openFinanceService_1.OpenFinanceService.simuladorDisponivel() });
};
exports.configPagamento = configPagamento;
/** POST /auth/compras/:compraId/pagamento/open-finance → { url_autorizacao, ... } */
const iniciarOpenFinance = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.status(201).json(await openFinanceService_1.OpenFinanceService.iniciar(req.params.compraId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.iniciarOpenFinance = iniciarOpenFinance;
/** GET /auth/compras/:compraId/pagamento/open-finance → situação (ou null) */
const consultarOpenFinance = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await openFinanceService_1.OpenFinanceService.consultar(req.params.compraId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.consultarOpenFinance = consultarOpenFinance;
/** POST /webhooks/open-finance — do iniciador; assinatura HMAC no header X-Assinatura. */
const webhookOpenFinance = async (req, res) => {
    try {
        const cru = req.rawBody;
        const assinatura = req.header('x-assinatura') ?? req.header('x-signature') ?? undefined;
        await openFinanceService_1.OpenFinanceService.receberWebhook(assinatura, cru ?? JSON.stringify(req.body ?? {}), req.body);
        res.status(200).json({ ok: true });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.webhookOpenFinance = webhookOpenFinance;
// ── Banco de mentira (dev/teste): a "página do banco" ───────────────────────
const escapar = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const simuladorOpenFinance = async (req, res) => {
    try {
        const { linha } = await openFinanceService_1.OpenFinanceService.simuladorDados(req.params.iniciacaoId);
        const valor = Number(linha.valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        const finalizada = !['criada', 'autorizada'].includes(linha.status);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Banco de Mentira — autorizar Pix</title>
<style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:24px;display:flex;justify-content:center}
main{max-width:420px;width:100%}h1{font-size:1.1rem;margin:0 0 4px;color:#94a3b8}.v{font-size:2rem;margin:12px 0}
.c{background:#1e293b;border-radius:12px;padding:16px;margin:16px 0}.l{color:#94a3b8;font-size:.85rem}
button{width:100%;padding:14px;border:0;border-radius:10px;font-size:1rem;margin-top:10px;cursor:pointer}
.ok{background:#22c55e;color:#052e16}.no{background:#334155;color:#e2e8f0}.aviso{font-size:.8rem;color:#f59e0b}</style></head>
<body><main>
<h1>🏦 Banco de Mentira</h1><p class="aviso">Simulador de desenvolvimento — nenhum dinheiro de verdade.</p>
<div class="c"><div class="l">Pix pelo Open Finance para</div><div>${escapar(linha.chave_destino)}</div>
<div class="v">${escapar(valor)}</div><div class="l">pedido ${escapar(linha.compra_id.slice(0, 8))} · iniciação ${escapar(linha.id.slice(0, 8))}</div></div>
${finalizada ? `<p>Esta iniciação já foi ${escapar(linha.status)}.</p><button class="no" onclick="voltar()">Voltar à feirinha</button>` : `
<button class="ok" onclick="decidir('autorizar')">Autorizar com biometria (de mentira)</button>
<button class="no" onclick="decidir('recusar')">Recusar</button>`}
<script>
const base = location.pathname;
function voltar(){ location.href = ${JSON.stringify(openFinanceService_1.OpenFinanceService.urlRetorno(linha.compra_id))}; }
async function decidir(d){
  const r = await fetch(base + '/decidir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decisao: d }) });
  const j = await r.json().catch(() => ({}));
  location.href = j.url_retorno || ${JSON.stringify(openFinanceService_1.OpenFinanceService.urlRetorno(linha.compra_id))};
}
</script></main></body></html>`);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.simuladorOpenFinance = simuladorOpenFinance;
const decidirSimuladorOpenFinance = async (req, res) => {
    try {
        const decisao = req.body?.decisao === 'autorizar' ? 'autorizar' : 'recusar';
        const { urlRetorno } = await openFinanceService_1.OpenFinanceService.simuladorDecidir(req.params.iniciacaoId, decisao);
        res.json({ ok: true, url_retorno: urlRetorno });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.decidirSimuladorOpenFinance = decidirSimuladorOpenFinance;
//# sourceMappingURL=openFinance.controllers.js.map