import { CompraService } from './compraService';

/**
 * Varredura periódica do aceite automático de devoluções (CDC art. 49) —
 * mesmo shape dos cleanup services de sessão/token: roda no boot e depois a
 * cada intervalo. A regra em si (N dias de silêncio, env
 * MARKETPLACE_DEVOLUCAO_AUTO_ACEITE_DIAS, ≤ 0 desliga) vive em
 * CompraService.autoAceitarDevolucoesSilenciosas; aqui é só o relógio.
 */
export class DevolucaoAutoAceiteService {
    private interval: NodeJS.Timeout | null = null;

    start(intervalMs: number = 60 * 60 * 1000) { // default: a cada hora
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
            const { aceitas } = await CompraService.autoAceitarDevolucoesSilenciosas();
            if (aceitas > 0) {
                console.log(`↩️  ${aceitas} devolução(ões) aceita(s) automaticamente por silêncio do vendedor`);
            }
        } catch (error) {
            const msg = (error as any)?.message || '';
            console.error('↩️  Devolução auto-aceite sweep failed:', msg);
        }
    }
}

export const devolucaoAutoAceiteService = new DevolucaoAutoAceiteService();
