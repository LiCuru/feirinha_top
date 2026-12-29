import { Request, Response } from 'express';
import { BancoSimulador } from '../services/marketplace/pixBanco/bancoSimulador';
import { CompraService } from '../services/marketplace/compraService';
import { PixBancoAvisoService } from '../services/marketplace/pixBanco/pixBancoAvisoService';
import { handleServiceError, NotFoundError } from '../middleware/errorHandler';

/**
 * Banco de Mentira da API Pix — a "página do banco" onde o comprador paga a
 * cobrança do pedido em dev. Só existe fora de produção e com
 * PIX_BANCO_SIMULADOR=true (D123, 2026-12-09).
 */
const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const TXID_RE = /^[a-zA-Z0-9]{26,35}$/;

function cobDaRota(req: Request) {
    if (!BancoSimulador.disponivel()) throw new NotFoundError('Simulador');
    const txid = String(req.params.txid ?? '');
    if (!TXID_RE.test(txid)) throw new NotFoundError('Cobrança');
    const cob = BancoSimulador.cob(txid);
    if (!cob) throw new NotFoundError('Cobrança');
    return cob;
}

export const paginaPixSimulador = async (req: Request, res: Response): Promise<void> => {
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
.ok{background:#22c55e;color:#052e16}.aviso{font-size:.8rem;color:#f59e0b}.pago{color:#22c55e;font-weight:600}</style></head>
<body><main>
<h1>🏦 Banco de Mentira</h1><p class="aviso">Simulador de desenvolvimento — nenhum dinheiro de verdade.</p>
<div class="c"><div class="l">Pix para a chave</div><div>${escapar(cob.chave)}</div>
<div class="v">${escapar(valor)}</div><div class="l">${escapar(cob.solicitacaoPagador ?? '')} · txid ${escapar(cob.txid.slice(0, 10))}…</div></div>
<div id="estado">${paga ? '<p class="pago">✓ Esta cobrança já foi paga. Volte para a Feirinha: o pedido aparece confirmado.</p>'
    : removida ? '<p>Esta cobrança foi cancelada por quem recebe.</p>'
    : '<button class="ok" id="pagar">Pagar (de mentira)</button><p class="l">Ao tocar, o banco de mentira marca a cobrança como paga. A Feirinha pergunta ao banco e confirma o pedido sozinha — igual ao que acontece com um banco de verdade quando o Pix cai.</p>'}</div>
<script>
const b = document.getElementById('pagar');
if (b) b.addEventListener('click', async () => {
  b.disabled = true;
  const r = await fetch(location.pathname, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  const j = await r.json().catch(() => ({}));
  const el = document.getElementById('estado');
  el.textContent = '';
  const p = document.createElement('p');
  p.className = j.ok ? 'pago' : 'aviso';
  p.textContent = j.ok ? '✓ Pago! Volte para a Feirinha: o pedido aparece confirmado.' : 'Não deu: ' + (j.error || 'erro');
  el.appendChild(p);
});
</script></main></body></html>`);
    } catch (e) { handleServiceError(e, res); }
};

export const pagarPixSimulador = async (req: Request, res: Response): Promise<void> => {
    try {
        const cob = cobDaRota(req);
        if (cob.status !== 'ATIVA') { res.status(400).json({ ok: false, error: cob.status === 'CONCLUIDA' ? 'Esta cobrança já foi paga' : 'Esta cobrança não está mais ativa' }); return; }
        const paga = BancoSimulador.pagar(cob.txid);
        // Conta com aviso (webhook) cadastrado: o banco de mentira "manda" o
        // aviso no formato do Banco Central, e ele entra pela mesma porta que
        // o de um banco de verdade (segredo → conta → pergunta ao banco).
        // Sem aviso cadastrado: pede a conferência direto, para o teste não
        // esperar o minuto da varredura.
        try {
            const url = BancoSimulador.webhookDe(cob.chave);
            const segredo = url ? PixBancoAvisoService.separarSegredo(new URL(url).pathname) : null;
            const conta = PixBancoAvisoService.contaDoSegredo(segredo);
            if (conta && paga) await PixBancoAvisoService.processar(conta, { pix: paga.pix });
            else await CompraService.conferirPixPorTxid(cob.txid);
        } catch (e) { console.warn('[pix-simulador] conferência imediata falhou; a varredura resolve:', (e as Error).message); }
        res.json({ ok: paga?.status === 'CONCLUIDA' });
    } catch (e) { handleServiceError(e, res); }
};

/**
 * Aviso do banco (webhook, D164) — a porta por onde o banco de uma conta
 * ligada diz "caiu Pix". O segredo foi tirado da URL lá no começo do
 * index.ts (não aparece em log). Segredo desconhecido: 404, igual a uma rota
 * que não existe. Segredo certo: responde 200 na hora e confere depois — o
 * banco só quer saber se o aviso chegou, e a conferência pergunta a ele.
 */
export const receberAvisoPixBanco = async (req: Request, res: Response): Promise<void> => {
    const conta = PixBancoAvisoService.contaDoSegredo((req as any).pixAvisoSegredo);
    if (!conta) { res.status(404).json({ code: 404, message: 'Rota não encontrada' }); return; }
    res.status(200).json({ ok: true });
    PixBancoAvisoService.processar(conta, req.body)
        .catch((e) => console.error(`🏦 Pix pelo banco [${conta.rotulo}]: falha ao tratar o aviso — a varredura resolve:`, (e as Error).message));
};
