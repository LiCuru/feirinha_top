import { ContaBancariaApiService } from './contaBancariaApiService';

/**
 * Relógio da varredura das mensalidades criadas na API do provedor da plataforma:
 * a regra vive em ContaBancariaApiService.varrer; aqui é só o intervalo.
 * Mesmo shape do reservaExpiracaoService.
 */
export class PixBancoVarreduraService {
    private interval: NodeJS.Timeout | null = null;

    start(intervalMs: number = 2 * 60 * 1000) { // a cada 2 minutos
        if (!ContaBancariaApiService.ativo()) return;
        console.log('🏦 Starting bank Pix charge sweep...');
        void this.run();
        this.interval = setInterval(() => { void this.run(); }, intervalMs);
    }

    stop() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
            console.log('🛑 Bank Pix charge sweep stopped');
        }
    }

    async run() {
        try {
            const { conferidos, confirmados } = await ContaBancariaApiService.varrer();
            if (confirmados > 0) console.log(`🏦 ${confirmados} de ${conferidos} cobrança(s) confirmada(s) pelo provedor na varredura`);
        } catch (error) {
            console.error('🏦 Bank Pix charge sweep failed:', (error as any)?.message || '');
        }
    }
}

export const pixBancoVarreduraService = new PixBancoVarreduraService();
