import { CompraService } from './compraService';

/**
 * Relógio da expiração de pedidos não pagos: a regra (prazos, quem entra, a
 * releitura na Efí antes de cancelar) vive em
 * CompraService.expirarPedidosNaoPagos; aqui é só o intervalo. Mesmo shape do
 * comprovanteRecusadoService.
 */
export class ReservaExpiracaoService {
    private interval: NodeJS.Timeout | null = null;

    start(intervalMs: number = 15 * 60 * 1000) { // default: a cada 15 minutos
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
            const { expirados } = await CompraService.expirarPedidosNaoPagos();
            if (expirados > 0) {
                console.log(`📦 ${expirados} pedido(s) não pago(s) cancelado(s) automaticamente; estoque liberado`);
            }
        } catch (error) {
            const msg = (error as any)?.message || '';
            console.error('📦 Unpaid order expiry sweep failed:', msg);
        }
    }
}

export const reservaExpiracaoService = new ReservaExpiracaoService();
