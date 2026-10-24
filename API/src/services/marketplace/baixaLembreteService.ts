import { CompraService } from './compraService';
import { AssinaturaService } from './assinaturaService';
import { AssinaturaCobrancaService } from './assinaturaCobrancaService';

/**
 * Agendador do lembrete matinal de baixas pendentes (Pix manual). Tick por
 * hora, mas só age às 8h de Brasília — junto com o fim das horas de silêncio
 * do push: o vendedor acorda, o telefone lembra o que ficou de ontem.
 * A lógica (busca + dedupe + emissão) mora em
 * CompraService.lembrarBaixasPendentes; aqui é só o relógio.
 */
export class BaixaLembreteService {
    private timer: NodeJS.Timeout | null = null;

    start() {
        if (this.timer) return;
        this.timer = setInterval(() => { void this.tick(); }, 3600_000);
        console.log('✅ Baixa-pendente reminder service running (daily at 08:00 America/Sao_Paulo)');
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
            const n = await CompraService.lembrarBaixasPendentes();
            if (n > 0) console.log(`[BaixaLembrete] ${n} pedido(s) lembrado(s)`);
            // Mesma manhã: vendedores com nota fiscal exigida e ausente.
            const nf = await CompraService.lembrarNotasPendentes();
            if (nf > 0) console.log(`[BaixaLembrete] ${nf} vendedor(es) lembrado(s) de nota fiscal`);
            // Assinaturas vencendo / vencidas (só com COBRANCA_ATIVA).
            const av = await AssinaturaService.avisarVencimentos();
            if (av > 0) console.log(`[BaixaLembrete] ${av} aviso(s) de assinatura`);
            // Cobranças de mensalidade cujo QR venceu sem pagamento.
            const ex = await AssinaturaCobrancaService.expirarVencidas();
            if (ex > 0) console.log(`[BaixaLembrete] ${ex} cobrança(s) de mensalidade expirada(s)`);
        } catch (e) {
            console.error('[BaixaLembrete] falhou:', e);
        }
    }
}

export const baixaLembreteService = new BaixaLembreteService();
