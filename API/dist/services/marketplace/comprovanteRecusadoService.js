"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.comprovanteRecusadoService = exports.ComprovanteRecusadoService = void 0;
const compraService_1 = require("./compraService");
/**
 * Varredura periódica do estoque refém (D37): pedido pending cujo comprovante
 * mais recente foi recusado há mais de N horas e não recebeu comprovante
 * novo → cancelado pelo sistema, unidades liberadas. Mesmo shape do
 * reembolsoEncerramentoService: a regra (env
 * MARKETPLACE_COMPROVANTE_RECUSADO_HORAS, ≤ 0 desliga) vive em
 * CompraService.encerrarPedidosComComprovanteRecusado; aqui é só o relógio.
 * Ver docs/COMPROVANTE_PIX_RECUSA.md.
 */
class ComprovanteRecusadoService {
    constructor() {
        this.interval = null;
    }
    start(intervalMs = 60 * 60 * 1000) {
        console.log('🧾 Starting comprovante recusado sweep...');
        void this.run();
        this.interval = setInterval(() => { void this.run(); }, intervalMs);
    }
    stop() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
            console.log('🛑 Comprovante recusado sweep stopped');
        }
    }
    async run() {
        try {
            const { encerrados } = await compraService_1.CompraService.encerrarPedidosComComprovanteRecusado();
            if (encerrados > 0) {
                console.log(`🧾 ${encerrados} pedido(s) cancelado(s) automaticamente: comprovante recusado sem reenvio`);
            }
        }
        catch (error) {
            const msg = error?.message || '';
            console.error('🧾 Comprovante recusado sweep failed:', msg);
        }
    }
}
exports.ComprovanteRecusadoService = ComprovanteRecusadoService;
exports.comprovanteRecusadoService = new ComprovanteRecusadoService();
//# sourceMappingURL=comprovanteRecusadoService.js.map