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
// Cadastro fiscal ("qual destes você tem?"): mesmo padrão — desligado no
// global, ligado localmente por fiscalCadastro.test.ts.
process.env.FISCAL_EXIGIR_CADASTRO = process.env.FISCAL_EXIGIR_CADASTRO ?? 'false';
delete process.env.FISCAL_GRACE_ATE;
delete process.env.FISCAL_PRODUTOR_IE_DISPENSA_PF;
// Cobrança (D35): gate desligado na suíte global; assinaturaService.test.ts liga localmente.
delete process.env.COBRANCA_ATIVA;

// Suppress console logs during tests (optional)
if (process.env.SUPPRESS_TEST_LOGS === 'true') {
  console.log = jest.fn();
  console.error = jest.fn();
  console.warn = jest.fn();
}

export {};
