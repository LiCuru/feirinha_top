import { CompraService } from './compraService';

/**
 * Varredura periódica do encerramento de reembolsos por fora sem resposta
 * do comprador — mesmo shape do devolucaoAutoAceiteService: roda no boot e
 * depois a cada intervalo. A regra (comprovante há N dias, sem confirmação e
 * sem contestação → vale como recebido; env
 * MARKETPLACE_REEMBOLSO_CONFIRMACAO_DIAS, ≤ 0 desliga) vive em
 * CompraService.encerrarReembolsosSilenciosos; aqui é só o relógio.
 * Ver docs/REEMBOLSO_CONTESTACAO.md.
 */
export class ReembolsoEncerramentoService {
    private interval: NodeJS.Timeout | null = null;

    start(intervalMs: number = 60 * 60 * 1000) { // default: a cada hora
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
            const { encerrados } = await CompraService.encerrarReembolsosSilenciosos();
            if (encerrados > 0) {
                console.log(`💸 ${encerrados} reembolso(s) encerrado(s) automaticamente por silêncio do comprador`);
            }
        } catch (error) {
            const msg = (error as any)?.message || '';
            console.error('💸 Reembolso encerramento sweep failed:', msg);
        }
    }
}

export const reembolsoEncerramentoService = new ReembolsoEncerramentoService();
