"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pagarPixSimulador = exports.paginaPixSimulador = void 0;
const bancoSimulador_1 = require("../services/marketplace/pixBanco/bancoSimulador");
const errorHandler_1 = require("../middleware/errorHandler");
/**
 * Banco de Mentira da API Pix (2026-10-21) — a "página do banco" onde o
 * comprador paga a cobrança do pedido em dev. Só existe fora de produção e
 * com PIX_BANCO_ATIVO. Mesmo desenho do simulador do Open Finance.
 */
const escapar = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TXID_RE = /^[a-zA-Z0-9]{26,35}$/;
function cobDaRota(req) {
    if (!bancoSimulador_1.BancoSimulador.disponivel())
        throw new errorHandler_1.NotFoundError('Simulador');
    const txid = String(req.params.txid ?? '');
    if (!TXID_RE.test(txid))
        throw new errorHandler_1.NotFoundError('Cobrança');
    const cob = bancoSimulador_1.BancoSimulador.cob(txid);
    if (!cob)
        throw new errorHandler_1.NotFoundError('Cobrança');
    return cob;
}
const paginaPixSimulador = async (req, res) => {
    try {
        const cob = cobDaRota(req);
        const valor = Number(cob.valor.original).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        const paga = cob.status === 'CONCLUIDA';
        const removida = cob.status !== 'ATIVA' && !paga;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Banco de Mentira — pagar Pix</title>
<style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:24px;display:flex;justify-content:center}
main{max-width:420px;width:100%}h1{font-size:1.1rem;margin:0 0 4px;color:#94a3b8}.v{font-size:2rem;margin:12px 0}
.c{background:#1e293b;border-radius:12px;padding:16px;margin:16px 0}.l{color:#94a3b8;font-size:.85rem}
button{width:100%;padding:14px;border:0;border-radius:10px;font-size:1rem;margin-top:10px;cursor:pointer}
.ok{background:#22c55e;color:#052e16}.no{background:#334155;color:#e2e8f0}.aviso{font-size:.8rem;color:#f59e0b}.pago{color:#22c55e;font-weight:600}</style></head>
<body><main>
<h1>🏦 Banco de Mentira</h1><p class="aviso">Simulador de desenvolvimento — nenhum dinheiro de verdade.</p>
<div class="c"><div class="l">Pix para a chave</div><div>${escapar(cob.chave)}</div>
<div class="v">${escapar(valor)}</div><div class="l">${escapar(cob.solicitacaoPagador ?? '')} · txid ${escapar(cob.txid.slice(0, 10))}…</div></div>
<div id="estado">${paga ? '<p class="pago">✓ Esta cobrança já foi paga. O banco avisou a Feirinha; volte lá para ver o pedido confirmado.</p>'
            : removida ? '<p>Esta cobrança foi cancelada por quem recebe.</p>'
                : '<button class="ok" onclick="pagar()">Pagar com biometria (de mentira)</button><p class="l">Ao tocar, o banco de mentira marca a cobrança como paga e avisa a Feirinha — igual ao que um banco de verdade faria quando o Pix cai.</p>'}</div>
<script>
async function pagar(){
  const b = document.querySelector('button.ok'); if (b) b.disabled = true;
  const r = await fetch(location.pathname, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  const j = await r.json().catch(() => ({}));
  document.getElementById('estado').innerHTML = j.ok
    ? '<p class="pago">✓ Pago! O banco avisou a Feirinha. Volte para a Feirinha: o pedido aparece confirmado.</p>'
    : '<p class="aviso">Não deu: ' + (j.error || 'erro') + '</p>';
}
</script></main></body></html>`);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.paginaPixSimulador = paginaPixSimulador;
const pagarPixSimulador = async (req, res) => {
    try {
        const cob = cobDaRota(req);
        if (cob.status !== 'ATIVA') {
            res.status(400).json({ ok: false, error: cob.status === 'CONCLUIDA' ? 'Esta cobrança já foi paga' : 'Esta cobrança não está mais ativa' });
            return;
        }
        const paga = await bancoSimulador_1.BancoSimulador.pagar(cob.txid);
        res.json({ ok: paga?.status === 'CONCLUIDA', status: paga?.status ?? null, e2e: paga?.pix[0]?.endToEndId ?? null });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.pagarPixSimulador = pagarPixSimulador;
//# sourceMappingURL=pixSimulador.controllers.js.map