import { CompraService } from './compraService';

/**
 * Varredura periódica do código de rastreio dos pedidos postados com
 * etiqueta do Melhor Envio — mesmo shape do reembolsoEncerramentoService:
 * roda no boot e depois a cada intervalo. A regra (quais pedidos, por
 * quantos dias, o segundo e-mail a quem comprou) vive em
 * CompraService.buscarRastreiosPendentes; aqui é só o relógio.
 */
export class RastreioPendenteService {
    private interval: NodeJS.Timeout | null = null;

    start(intervalMs: number = 60 * 60 * 1000) { // default: a cada hora
        console.log('📦 Starting rastreio pendente service...');
        void this.run();
        this.interval = setInterval(() => { void this.run(); }, intervalMs);
    }

    stop() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
            console.log('🛑 Rastreio pendente service stopped');
        }
    }

    async run() {
        try {
            const { encontrados } = await CompraService.buscarRastreiosPendentes();
            if (encontrados > 0) {
                console.log(`📦 ${encontrados} código(s) de rastreio encontrado(s) e avisado(s) a quem comprou`);
            }
        } catch (error) {
            const msg = (error as any)?.message || '';
            console.error('📦 Rastreio pendente sweep failed:', msg);
        }
    }
}

export const rastreioPendenteService = new RastreioPendenteService();
