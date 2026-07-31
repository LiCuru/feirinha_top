"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.devolucaoAutoAceiteService = exports.DevolucaoAutoAceiteService = void 0;
const compraService_1 = require("./compraService");
/**
 * Varredura periódica do aceite automático de devoluções (CDC art. 49) —
 * mesmo shape dos cleanup services de sessão/token: roda no boot e depois a
 * cada intervalo. A regra em si (N dias de silêncio, env
 * MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS, ≤ 0 desliga) vive em
 * CompraService.autoAceitarDevolucoesSilenciosas; aqui é só o relógio.
 */
class DevolucaoAutoAceiteService {
    constructor() {
        this.interval = null;
    }
    start(intervalMs = 60 * 60 * 1000) {
        console.log('↩️  Starting devolução auto-aceite service (CDC art. 49)...');
        void this.run();
        this.interval = setInterval(() => { void this.run(); }, intervalMs);
    }
    stop() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
            console.log('🛑 Devolução auto-aceite service stopped');
        }
    }
    async run() {
        try {
            const { aceitas } = await compraService_1.CompraService.autoAceitarDevolucoesSilenciosas();
            if (aceitas > 0) {
                console.log(`↩️  ${aceitas} devolução(ões) aceita(s) automaticamente por silêncio do vendedor`);
            }
        }
        catch (error) {
            const msg = error?.message || '';
            console.error('↩️  Devolução auto-aceite sweep failed:', msg);
        }
    }
}
exports.DevolucaoAutoAceiteService = DevolucaoAutoAceiteService;
exports.devolucaoAutoAceiteService = new DevolucaoAutoAceiteService();
//# sourceMappingURL=devolucaoAutoAceiteService.js.map