// tests/test-environment.ts
// Test environment configuration
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
process.env.HOST = process.env.HOST || '0.0.0.0';
process.env.PORT = process.env.TEST_PORT || '3001';

// Suppress console logs during tests (optional)
if (process.env.SUPPRESS_TEST_LOGS === 'true') {
  console.log = jest.fn();
  console.error = jest.fn();
  console.warn = jest.fn();
}

export {};
