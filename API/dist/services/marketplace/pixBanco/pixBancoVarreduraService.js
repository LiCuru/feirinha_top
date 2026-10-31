"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pixBancoVarreduraService = exports.PixBancoVarreduraService = void 0;
const contaBancariaApiService_1 = require("./contaBancariaApiService");
/**
 * Relógio da varredura das mensalidades criadas na API do provedor da plataforma:
 * a regra vive em ContaBancariaApiService.varrer; aqui é só o intervalo.
 * Mesmo shape do reservaExpiracaoService.
 */
class PixBancoVarreduraService {
    constructor() {
        this.interval = null;
    }
    start(intervalMs = 2 * 60 * 1000) {
        if (!contaBancariaApiService_1.ContaBancariaApiService.ativo())
            return;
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
            const { conferidos, confirmados } = await contaBancariaApiService_1.ContaBancariaApiService.varrer();
            if (confirmados > 0)
                console.log(`🏦 ${confirmados} de ${conferidos} cobrança(s) confirmada(s) pelo provedor na varredura`);
        }
        catch (error) {
            console.error('🏦 Bank Pix charge sweep failed:', error?.message || '');
        }
    }
}
exports.PixBancoVarreduraService = PixBancoVarreduraService;
exports.pixBancoVarreduraService = new PixBancoVarreduraService();
//# sourceMappingURL=pixBancoVarreduraService.js.map