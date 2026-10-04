"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.repasseLembreteService = exports.RepasseLembreteService = void 0;
const grupoRepasseService_1 = require("./grupoRepasseService");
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
const DIA_DO_LEMBRETE = 'sex'; // sexta-feira, em pt-BR abreviado
const HORA_DO_LEMBRETE = 8;
/**
 * O ALERTA DE ATRASO (quinhão liberado há mais de um mês sem repasse) é
 * diário, às 9h: moderação + quem cuida do dinheiro do grupo. O dedupe por
 * grupo (6 dias) mora no serviço; aqui só o relógio.
 */
const HORA_DO_ALERTA_DE_ATRASO = 9;
class RepasseLembreteService {
    constructor() {
        this.timer = null;
    }
    start() {
        if (this.timer)
            return;
        this.timer = setInterval(() => { void this.tick(); }, 3600000);
        console.log('✅ Repasse reminder service running (Fridays at 08:00; overdue alert daily at 09:00 America/Sao_Paulo)');
    }
    stop() {
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
    }
    async tick() {
        const agora = new Date();
        const hora = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' })
            .format(agora));
        if (hora === HORA_DO_ALERTA_DE_ATRASO) {
            try {
                const n = await grupoRepasseService_1.GrupoRepasseService.alertarRepassesAtrasados();
                if (n > 0)
                    console.log(`[RepasseLembrete] ${n} grupo(s) com repasse ATRASADO alertado(s)`);
            }
            catch (e) {
                console.error('[RepasseLembrete] alerta de atraso falhou:', e);
            }
            // D53: a escada do vencimento (gestora + produtor) e os lembretes de
            // confirmação — mesma hora, cada um engole a própria falha.
            try {
                const n = await grupoRepasseService_1.GrupoRepasseService.cobrarVencimentos();
                if (n > 0)
                    console.log(`[RepasseLembrete] ${n} grupo(s) cobrado(s) pelo vencimento`);
            }
            catch (e) {
                console.error('[RepasseLembrete] cobrança de vencimento falhou:', e);
            }
            try {
                const n = await grupoRepasseService_1.GrupoRepasseService.lembrarConfirmacoes();
                if (n > 0)
                    console.log(`[RepasseLembrete] ${n} lote(s) lembrado(s) para confirmar`);
            }
            catch (e) {
                console.error('[RepasseLembrete] lembrete de confirmação falhou:', e);
            }
            return;
        }
        if (hora !== HORA_DO_LEMBRETE)
            return;
        const diaSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'America/Sao_Paulo' })
            .format(agora)
            .toLowerCase()
            .replace(/[.]/g, '')
            .slice(0, 3);
        if (diaSemana !== DIA_DO_LEMBRETE)
            return;
        try {
            const n = await grupoRepasseService_1.GrupoRepasseService.lembrarRepassesPendentes();
            if (n > 0)
                console.log(`[RepasseLembrete] ${n} grupo(s) lembrado(s)`);
        }
        catch (e) {
            console.error('[RepasseLembrete] falhou:', e);
        }
    }
}
exports.RepasseLembreteService = RepasseLembreteService;
exports.repasseLembreteService = new RepasseLembreteService();
//# sourceMappingURL=repasseLembreteService.js.map