import { GrupoRepasseService } from './grupoRepasseService';
import { VendasSemNotaService } from '../fiscal/vendasSemNotaService';
import { conferirEAvisar } from '../gasto/conferenciaFinancasService';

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
/**
 * O ALERTA DE ATRASO (quinhão liberado há mais de um mês sem repasse) é
 * diário, às 9h: moderação + quem cuida do dinheiro do grupo. O dedupe por
 * grupo (6 dias) mora no serviço; aqui só o relógio.
 */
const HORA_DO_ALERTA_DE_ATRASO = 9;
/**
 * A CONFERÊNCIA DAS FINANÇAS (2026-12-23) roda toda madrugada, às 4h, quando
 * ninguém está comprando: compara vendas, repasses e as telas de Finanças e
 * só avisa a moderação se algum número não fechar
 * (gasto/conferenciaFinancasService.ts). CONFERENCIA_FINANCAS=false desliga.
 */
const HORA_DA_CONFERENCIA = 4;

export class RepasseLembreteService {
    private timer: NodeJS.Timeout | null = null;

    start() {
        if (this.timer) return;
        this.timer = setInterval(() => { void this.tick(); }, 3600_000);
        console.log('✅ Repasse reminder service running (Fridays at 08:00; overdue alert daily at 09:00; finance check daily at 04:00 America/Sao_Paulo)');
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
        if (hora === HORA_DA_CONFERENCIA && process.env.CONFERENCIA_FINANCAS !== 'false') {
            try {
                const n = await conferirEAvisar();
                if (n > 0) console.log(`[RepasseLembrete] conferência das finanças: ${n} divergência(s), moderação avisada`);
            } catch (e) {
                console.error('[RepasseLembrete] conferência das finanças falhou:', e);
            }
            return;
        }
        if (hora === HORA_DO_ALERTA_DE_ATRASO) {
            try {
                const n = await GrupoRepasseService.alertarRepassesAtrasados();
                if (n > 0) console.log(`[RepasseLembrete] ${n} grupo(s) avisado(s) de repasse atrasado`);
            } catch (e) {
                console.error('[RepasseLembrete] alerta de atraso falhou:', e);
            }
            // D53: a escada do vencimento (gestora + produtor) — mesma hora, cada
            // um engole a própria falha. (Os lembretes para o produtor confirmar
            // o recebimento saíram em 2026-11-10: comprovante anexado = pago.)
            try {
                const n = await GrupoRepasseService.cobrarVencimentos();
                if (n > 0) console.log(`[RepasseLembrete] ${n} grupo(s) cobrado(s) pelo vencimento`);
            } catch (e) {
                console.error('[RepasseLembrete] cobrança de vencimento falhou:', e);
            }
            // D91: aviso único a quem recebe, 5 dias antes de fechar o prazo de contestar.
            try {
                const n = await GrupoRepasseService.avisarPrazoContestacao();
                if (n > 0) console.log(`[RepasseLembrete] ${n} lote(s) avisado(s) do fim do prazo de contestação`);
            } catch (e) {
                console.error('[RepasseLembrete] aviso do prazo de contestação falhou:', e);
            }
            // D178: entregas que completaram 7 dias sem a nota exigida → moderação.
            try {
                const n = await VendasSemNotaService.avisarAtrasadas();
                if (n > 0) console.log(`[RepasseLembrete] ${n} entrega(s) sem nota há 7 dias, moderação avisada`);
            } catch (e) {
                console.error('[RepasseLembrete] aviso de nota atrasada falhou:', e);
            }
            return;
        }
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
