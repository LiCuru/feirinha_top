import { MensalidadeService } from './mensalidadeService';

/**
 * Relógio da mensalidade (D93). Tick por hora, age às 8h de Brasília (o fim
 * das horas de silêncio do push): começa o mês de teste de quem já vende e
 * ainda não tem período, e manda os avisos de vencimento. A lógica mora em
 * MensalidadeService.varrer; aqui é só o relógio.
 */
export class MensalidadeLembreteService {
    private timer: NodeJS.Timeout | null = null;

    start() {
        if (this.timer) return;
        this.timer = setInterval(() => { void this.tick(); }, 3600_000);
        console.log('✅ Mensalidade reminder service running (daily at 08:00 America/Sao_Paulo)');
    }

    stop() {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }

    private async tick() {
        const hora = Number(
            new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' })
                .format(new Date()),
        );
        if (hora !== 8) return;
        try {
            const { testes, avisos } = await MensalidadeService.varrer();
            if (testes > 0 || avisos > 0) console.log(`[Mensalidade] ${testes} mês(es) de teste iniciado(s), ${avisos} aviso(s) de vencimento`);
        } catch (e) {
            console.error('[Mensalidade] varredura falhou:', e);
        }
    }
}

export const mensalidadeLembreteService = new MensalidadeLembreteService();
