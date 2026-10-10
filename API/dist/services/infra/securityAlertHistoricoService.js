"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.securityAlertHistoricoService = exports.SecurityAlertHistoricoService = void 0;
// Recalcula os alertas de segurança em intervalo fixo só para alimentar
// security_alert_historico (auditoria). Sem isto, o histórico só seria escrito
// quando alguém abrisse a aba de alertas, e o "encerrado em" de um alerta
// refletiria a próxima visita ao painel, não o momento em que a condição passou.
//
// SECURITY_ALERT_HISTORY_INTERVAL_MIN: minutos entre recálculos (padrão 15; 0 desliga).
const securityAlertService_1 = require("../security/securityAlertService");
function envMinutes(name, def) {
    const raw = parseInt(process.env[name] ?? '', 10);
    return Number.isFinite(raw) && raw >= 0 ? raw : def;
}
class SecurityAlertHistoricoService {
    constructor(intervalMinutes = envMinutes('SECURITY_ALERT_HISTORY_INTERVAL_MIN', 15)) {
        this.intervalId = null;
        this.intervalMs = intervalMinutes * 60000;
    }
    start() {
        if (this.intervalId) {
            console.warn('[SecurityAlertHistorico] Service already running');
            return;
        }
        if (this.intervalMs <= 0) {
            console.log('[SecurityAlertHistorico] Desligado (SECURITY_ALERT_HISTORY_INTERVAL_MIN=0)');
            return;
        }
        this.recalcular();
        this.intervalId = setInterval(() => this.recalcular(), this.intervalMs);
        console.log(`✅ Security alert history running (every ${this.intervalMs / 60000} min)`);
    }
    stop() {
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
            console.log('🛑 Security alert history service stopped');
        }
    }
    /** getSecurityAlerts já concilia o histórico; só precisa ser chamado. */
    recalcular() {
        securityAlertService_1.SecurityAlertService.getSecurityAlerts()
            .catch(err => console.error('[SecurityAlertHistorico] Recalculo falhou:', err?.message ?? err));
    }
}
exports.SecurityAlertHistoricoService = SecurityAlertHistoricoService;
exports.securityAlertHistoricoService = new SecurityAlertHistoricoService();
//# sourceMappingURL=securityAlertHistoricoService.js.map