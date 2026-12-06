import { FeirinhaConfiadaService } from './feirinhaConfiadaService';
import { federacaoAtiva } from './federacaoConfig';

/**
 * Relógio da busca dos catálogos das feirinhas da lista de confiança (D116).
 * A regra vive em FeirinhaConfiadaService.buscarTodas; aqui é só o intervalo.
 * Mesmo shape do reservaExpiracaoService. Com FEDERACAO desligada não liga.
 */
export class FederacaoBuscaService {
    private interval: NodeJS.Timeout | null = null;

    start(intervalMs: number = 30 * 60 * 1000) { // a cada 30 minutos
        if (!federacaoAtiva()) return;
        console.log('🧺 Starting federation catalogue fetch...');
        // A primeira busca espera o servidor terminar de subir.
        setTimeout(() => { void this.run(); }, 60 * 1000).unref();
        this.interval = setInterval(() => { void this.run(); }, intervalMs);
    }

    stop() {
        if (this.interval) { clearInterval(this.interval); this.interval = null; }
    }

    async run() {
        try {
            const { feirinhas, ok } = await FeirinhaConfiadaService.buscarTodas();
            if (feirinhas > 0) console.log(`🧺 Catálogos buscados: ${ok} de ${feirinhas} feirinha(s) responderam`);
        } catch (error) {
            console.error('🧺 Federation catalogue fetch failed:', (error as any)?.message || '');
        }
    }
}

export const federacaoBuscaService = new FederacaoBuscaService();
