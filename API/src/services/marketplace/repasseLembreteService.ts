import { GrupoRepasseService } from './grupoRepasseService';

/**
 * Agendador do lembrete SEMANAL de repasses a fazer (grupo → produtor). Tick
 * por hora, mas só age na sexta às 8h de Brasília: a feira fecha a semana e o
 * dinheiro sai antes do fim de semana, que é o ritmo que o produtor entende.
 *
 * Deliberadamente um lembrete, não uma trava: a venda liberada segue pagável
 * qualquer dia. A previsibilidade vem do aviso, não de segurar o dinheiro.
 *
 * A lógica (busca + dedupe + emissão) mora em
 * GrupoRepasseService.lembrarRepassesPendentes; aqui é só o relógio.
 */
const DIA_DO_LEMBRETE = 'sex';  // sexta-feira, em pt-BR abreviado
const HORA_DO_LEMBRETE = 8;

export class RepasseLembreteService {
    private timer: NodeJS.Timeout | null = null;

    start() {
        if (this.timer) return;
        this.timer = setInterval(() => { void this.tick(); }, 3600_000);
        console.log('✅ Repasse reminder service running (Fridays at 08:00 America/Sao_Paulo)');
    }

    stop() {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }

    private async tick() {
        const agora = new Date();
        const hora = Number(
            new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' })
                .format(agora),
        );
        if (hora !== HORA_DO_LEMBRETE) return;
        const diaSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'America/Sao_Paulo' })
            .format(agora)
            .toLowerCase()
            .replace(/[.]/g, '')
            .slice(0, 3);
        if (diaSemana !== DIA_DO_LEMBRETE) return;
        try {
            const n = await GrupoRepasseService.lembrarRepassesPendentes();
            if (n > 0) console.log(`[RepasseLembrete] ${n} grupo(s) lembrado(s)`);
        } catch (e) {
            console.error('[RepasseLembrete] falhou:', e);
        }
    }
}

export const repasseLembreteService = new RepasseLembreteService();
