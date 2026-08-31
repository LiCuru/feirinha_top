import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { BaixaLembreteService } from '../../src/services/marketplace/baixaLembreteService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { AssinaturaService } from '../../src/services/marketplace/assinaturaService';

// ── About this suite ─────────────────────────────────────────────────────────
// O BaixaLembreteService é só o RELÓGIO da manhã: tick por hora, age às 8h de
// Brasília e chama, nesta ordem, CompraService.lembrarBaixasPendentes,
// CompraService.lembrarNotasPendentes e AssinaturaService.avisarVencimentos
// (cada um com suíte própria: pagamentoManual, notaFiscalPedido,
// assinaturaService). Aqui: a janela de hora, a ordem, idempotência do
// start/stop e o erro engolido — relógio falso, sem banco.

const HORA = 3600_000;
const OITO_BRASILIA = new Date('2026-08-25T11:15:00Z'); // 08:15 em UTC-3
const NOVE_BRASILIA = new Date('2026-08-25T12:15:00Z');

let service: BaixaLembreteService;
let baixas: any; let notas: any; let assinaturas: any;

// O relógio falso ANDA ao avançar os timers: para o tick cair em `alvo`,
// o ponteiro é posto uma hora antes e avança até lá.
async function tickEm(alvo: Date) {
    jest.setSystemTime(new Date(alvo.getTime() - HORA));
    await jest.advanceTimersByTimeAsync(HORA);
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    baixas = jest.spyOn(CompraService, 'lembrarBaixasPendentes').mockResolvedValue(3);
    notas = jest.spyOn(CompraService, 'lembrarNotasPendentes').mockResolvedValue(1);
    assinaturas = jest.spyOn(AssinaturaService, 'avisarVencimentos').mockResolvedValue(0);
    service = new BaixaLembreteService();
});

afterEach(() => {
    service.stop();
    jest.useRealTimers();
});

describe('BaixaLembreteService — o relógio do lembrete matinal', () => {
    it('às 8h (Brasília) o tick roda os três lembretes, em ordem', async () => {
        service.start();
        expect(baixas).not.toHaveBeenCalled();
        await tickEm(OITO_BRASILIA);
        expect(baixas).toHaveBeenCalledTimes(1);
        expect(notas).toHaveBeenCalledTimes(1);
        expect(assinaturas).toHaveBeenCalledTimes(1);
        expect(baixas.mock.invocationCallOrder[0]).toBeLessThan(notas.mock.invocationCallOrder[0]);
        expect(notas.mock.invocationCallOrder[0]).toBeLessThan(assinaturas.mock.invocationCallOrder[0]);
        // Só loga o que teve volume (> 0).
        expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/3 pedido\(s\) lembrado/));
        expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/1 vendedor\(es\) lembrado/));
        expect(console.log).not.toHaveBeenCalledWith(expect.stringMatching(/aviso\(s\) de assinatura/));
    });

    it('em qualquer outra hora o tick não chama nada', async () => {
        service.start();
        await tickEm(NOVE_BRASILIA);
        await tickEm(new Date(NOVE_BRASILIA.getTime() + 5 * HORA));
        expect(baixas).not.toHaveBeenCalled();
        expect(notas).not.toHaveBeenCalled();
        expect(assinaturas).not.toHaveBeenCalled();
    });

    it('start duas vezes mantém um timer só; stop zera e para os ticks', async () => {
        service.start();
        service.start();
        expect(jest.getTimerCount()).toBe(1);
        await tickEm(OITO_BRASILIA);
        expect(baixas).toHaveBeenCalledTimes(1);
        service.stop();
        expect(jest.getTimerCount()).toBe(0);
        await tickEm(OITO_BRASILIA);
        expect(baixas).toHaveBeenCalledTimes(1);
    });

    it('erro no primeiro lembrete interrompe a rodada, é logado e não derruba o relógio', async () => {
        baixas.mockRejectedValueOnce(new Error('banco fora'));
        service.start();
        await tickEm(OITO_BRASILIA);
        expect(console.error).toHaveBeenCalledWith('[BaixaLembrete] falhou:', expect.any(Error));
        expect(notas).not.toHaveBeenCalled();
        expect(assinaturas).not.toHaveBeenCalled();
        // Manhã seguinte roda de novo, inteira.
        await tickEm(new Date(OITO_BRASILIA.getTime() + 24 * HORA));
        expect(baixas).toHaveBeenCalledTimes(2);
        expect(notas).toHaveBeenCalledTimes(1);
        expect(assinaturas).toHaveBeenCalledTimes(1);
    });
});
