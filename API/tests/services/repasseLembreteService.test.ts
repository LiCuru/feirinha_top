import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { RepasseLembreteService } from '../../src/services/marketplace/repasseLembreteService';
import { GrupoRepasseService } from '../../src/services/marketplace/grupoRepasseService';

// ── About this suite ─────────────────────────────────────────────────────────
// O RepasseLembreteService é só o RELÓGIO do lembrete semanal de repasses:
// tick por hora, age apenas na sexta às 8h de Brasília e delega tudo a
// GrupoRepasseService.lembrarRepassesPendentes (busca + dedupe + emissão, que
// tem suíte própria). Aqui: a janela (dia + hora), a idempotência do start,
// o stop e o erro engolido — sempre com relógio falso e sem tocar o banco.

const HORA = 3600_000;
// Sexta 28/08/2026, 08:30 em America/Sao_Paulo (UTC-3) = 11:30Z.
const SEXTA_8H = new Date('2026-08-28T11:30:00Z');
const SEXTA_9H = new Date('2026-08-28T12:30:00Z');
const QUINTA_8H = new Date('2026-08-27T11:30:00Z');

let service: RepasseLembreteService;
let lembrar: any;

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
    lembrar = jest.spyOn(GrupoRepasseService, 'lembrarRepassesPendentes').mockResolvedValue(2);
    service = new RepasseLembreteService();
});

afterEach(() => {
    service.stop();
    jest.useRealTimers();
});

describe('RepasseLembreteService — o relógio do lembrete semanal', () => {
    it('sexta às 8h (Brasília): o tick chama lembrarRepassesPendentes', async () => {
        service.start();
        expect(lembrar).not.toHaveBeenCalled(); // start não dispara na hora
        await tickEm(SEXTA_8H);
        expect(lembrar).toHaveBeenCalledTimes(1);
        expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/2 grupo\(s\) lembrado/));
    });

    it('fora da janela não age: sexta às 9h e quinta às 8h passam em branco', async () => {
        service.start();
        await tickEm(SEXTA_9H);
        await tickEm(QUINTA_8H);
        expect(lembrar).not.toHaveBeenCalled();
    });

    it('start é idempotente (um único timer) e stop encerra os ticks', async () => {
        service.start();
        service.start();
        expect(jest.getTimerCount()).toBe(1);
        await tickEm(SEXTA_8H);
        expect(lembrar).toHaveBeenCalledTimes(1);
        service.stop();
        expect(jest.getTimerCount()).toBe(0);
        await tickEm(SEXTA_8H);
        expect(lembrar).toHaveBeenCalledTimes(1);
    });

    it('falha no serviço de repasse é engolida e logada; o relógio segue vivo', async () => {
        lembrar.mockRejectedValueOnce(new Error('banco fora'));
        service.start();
        await tickEm(SEXTA_8H);
        expect(console.error).toHaveBeenCalledWith('[RepasseLembrete] falhou:', expect.any(Error));
        expect(jest.getTimerCount()).toBe(1);
        await tickEm(SEXTA_8H);
        expect(lembrar).toHaveBeenCalledTimes(2);
    });
});
