// Vitest setup file
import { vi, afterEach } from 'vitest';
import { enableAutoUnmount } from '@vue/test-utils';

// Desmonta o que cada teste montou. Sem isto as telas dos testes anteriores
// ficam vivas e TODAS reagem a cada mudança de store/router compartilhado
// (ex.: setGrupoContexto): o custo cresce a cada teste até a suíte travar,
// comendo CPU e memória (GastosResumo.test.ts, 2026-11-22).
enableAutoUnmount(afterEach);

// Mock navigator properties that might not exist in test environment
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});
