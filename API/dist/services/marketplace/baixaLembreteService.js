"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.baixaLembreteService = exports.BaixaLembreteService = void 0;
const compraService_1 = require("./compraService");
const assinaturaService_1 = require("./assinaturaService");
const assinaturaCobrancaService_1 = require("./assinaturaCobrancaService");
/**
 * Agendador do lembrete matinal de baixas pendentes (Pix manual). Tick por
 * hora, mas só age às 8h de Brasília — junto com o fim das horas de silêncio
 * do push: o vendedor acorda, o telefone lembra o que ficou de ontem.
 * A lógica (busca + dedupe + emissão) mora em
 * CompraService.lembrarBaixasPendentes; aqui é só o relógio.
 */
class BaixaLembreteService {
    constructor() {
        this.timer = null;
    }
    start() {
        if (this.timer)
            return;
        this.timer = setInterval(() => { void this.tick(); }, 3600000);
        console.log('✅ Baixa-pendente reminder service running (daily at 08:00 America/Sao_Paulo)');
    }
    stop() {
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
    }
    async tick() {
        const hora = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' })
            .format(new Date()));
        if (hora !== 8)
            return;
        try {
            const n = await compraService_1.CompraService.lembrarBaixasPendentes();
            if (n > 0)
                console.log(`[BaixaLembrete] ${n} pedido(s) lembrado(s)`);
            // Mesma manhã: vendedores com nota fiscal exigida e ausente.
            const nf = await compraService_1.CompraService.lembrarNotasPendentes();
            if (nf > 0)
                console.log(`[BaixaLembrete] ${nf} vendedor(es) lembrado(s) de nota fiscal`);
            // Assinaturas vencendo / vencidas (só com COBRANCA_ATIVA).
            const av = await assinaturaService_1.AssinaturaService.avisarVencimentos();
            if (av > 0)
                console.log(`[BaixaLembrete] ${av} aviso(s) de assinatura`);
            // Cobranças de mensalidade cujo QR venceu sem pagamento.
            const ex = await assinaturaCobrancaService_1.AssinaturaCobrancaService.expirarVencidas();
            if (ex > 0)
                console.log(`[BaixaLembrete] ${ex} cobrança(s) de mensalidade expirada(s)`);
        }
        catch (e) {
            console.error('[BaixaLembrete] falhou:', e);
        }
    }
}
exports.BaixaLembreteService = BaixaLembreteService;
exports.baixaLembreteService = new BaixaLembreteService();
//# sourceMappingURL=baixaLembreteService.js.map