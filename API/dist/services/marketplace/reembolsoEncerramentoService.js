"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reembolsoEncerramentoService = exports.ReembolsoEncerramentoService = void 0;
const compraService_1 = require("./compraService");
/**
 * Varredura periódica do encerramento de reembolsos por fora sem resposta
 * do comprador — mesmo shape do devolucaoAutoAceiteService: roda no boot e
 * depois a cada intervalo. A regra (comprovante há N dias, sem confirmação e
 * sem contestação → vale como recebido; env
 * MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS, ≤ 0 desliga) vive em
 * CompraService.encerrarReembolsosSilenciosos; aqui é só o relógio.
 * Ver docs/REEMBOLSO_CONTESTACAO.md.
 */
class ReembolsoEncerramentoService {
    constructor() {
        this.interval = null;
    }
    start(intervalMs = 60 * 60 * 1000) {
        console.log('💸 Starting reembolso encerramento service...');
        void this.run();
        this.interval = setInterval(() => { void this.run(); }, intervalMs);
    }
    stop() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
            console.log('🛑 Reembolso encerramento service stopped');
        }
    }
    async run() {
        try {
            const { encerrados } = await compraService_1.CompraService.encerrarReembolsosSilenciosos();
            if (encerrados > 0) {
                console.log(`💸 ${encerrados} reembolso(s) encerrado(s) automaticamente por silêncio do comprador`);
            }
        }
        catch (error) {
            const msg = error?.message || '';
            console.error('💸 Reembolso encerramento sweep failed:', msg);
        }
    }
}
exports.ReembolsoEncerramentoService = ReembolsoEncerramentoService;
exports.reembolsoEncerramentoService = new ReembolsoEncerramentoService();
//# sourceMappingURL=reembolsoEncerramentoService.js.map