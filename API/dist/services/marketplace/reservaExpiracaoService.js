"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reservaExpiracaoService = exports.ReservaExpiracaoService = void 0;
const compraService_1 = require("./compraService");
/**
 * Relógio da expiração de pedidos não pagos: a regra (prazos, quem entra, a
 * releitura na Efí antes de cancelar) vive em
 * CompraService.expirarPedidosNaoPagos; aqui é só o intervalo. Mesmo shape do
 * comprovanteRecusadoService.
 */
class ReservaExpiracaoService {
    constructor() {
        this.interval = null;
    }
    start(intervalMs = 15 * 60 * 1000) {
        console.log('📦 Starting unpaid order expiry sweep...');
        void this.run();
        this.interval = setInterval(() => { void this.run(); }, intervalMs);
    }
    stop() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
            console.log('🛑 Unpaid order expiry sweep stopped');
        }
    }
    async run() {
        try {
            const { expirados } = await compraService_1.CompraService.expirarPedidosNaoPagos();
            if (expirados > 0) {
                console.log(`📦 ${expirados} pedido(s) não pago(s) cancelado(s) automaticamente; estoque liberado`);
            }
        }
        catch (error) {
            const msg = error?.message || '';
            console.error('📦 Unpaid order expiry sweep failed:', msg);
        }
    }
}
exports.ReservaExpiracaoService = ReservaExpiracaoService;
exports.reservaExpiracaoService = new ReservaExpiracaoService();
//# sourceMappingURL=reservaExpiracaoService.js.map