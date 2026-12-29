// tests/test-environment.ts
// Test environment configuration
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
process.env.HOST = process.env.HOST || '0.0.0.0';
process.env.PORT = process.env.TEST_PORT || '3001';

// Marketplace tier gates: off by default so pre-existing suites (which create
// listings/orders without onboarding fixtures) keep exercising their own
// concern. The suites that test the gates themselves re-enable per test via
// these same env vars (see vendedorAutorizacao.test.ts).
process.env.MARKETPLACE_EXIGIR_VENDEDOR_APROVADO = process.env.MARKETPLACE_EXIGIR_VENDEDOR_APROVADO ?? 'false';
process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR = process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR ?? 'false';
// Forma de entrega para anunciar (2026-12-13): mesmo padrão, ligada por teste
// em vendedorAutorizacaoService.test.ts.
process.env.MARKETPLACE_EXIGIR_FORMA_DE_ENTREGA = process.env.MARKETPLACE_EXIGIR_FORMA_DE_ENTREGA ?? 'false';
// Cadastro fiscal ("qual destes você tem?"): mesmo padrão — desligado no
// global, ligado localmente por fiscalCadastro.test.ts.
process.env.FISCAL_EXIGIR_CADASTRO = process.env.FISCAL_EXIGIR_CADASTRO ?? 'false';
// 2FA para alterar o que já está preenchido (D165): mesmo padrão — desligado
// no global, ligado por teste em doisFatoresParaAlterar.test.ts.
process.env.DOIS_FATORES_EXIGIR = process.env.DOIS_FATORES_EXIGIR ?? 'false';
// Teto de vendas em aberto (D179): desligado no global, ligado em tetoVendas.test.ts.
process.env.MARKETPLACE_TETO_INICIAL = process.env.MARKETPLACE_TETO_INICIAL ?? '0';
delete process.env.FISCAL_GRACE_ATE;
delete process.env.FISCAL_PRODUTOR_IE_DISPENSA_PF;

// Suppress console logs during tests (optional)
if (process.env.SUPPRESS_TEST_LOGS === 'true') {
  console.log = jest.fn();
  console.error = jest.fn();
  console.warn = jest.fn();
}

export {};
