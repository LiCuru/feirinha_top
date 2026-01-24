const { sanitizeSlug } = require('./dist/middleware/validation');

// Test cases
const tests = [
  { input: 'Test User', expected: 'test-user' },
  { input: 'João da Silva', expected: 'joao-da-silva' },
  { input: 'User@123', expected: 'user123' },
  { input: '  Spaced  Out  ', expected: 'spaced-out' },
  { input: 'CamelCaseUser', expected: 'camelcaseuser' },
  { input: 'user___with---dashes', expected: 'user-with-dashes' },
  { input: '!@#$%^&*()', expected: '' },
  { input: 'Hello World 2024!', expected: 'hello-world-2024' }
];

console.log('Testing slug sanitization:\n');
let passed = 0;
let failed = 0;

tests.forEach(test => {
  const result = sanitizeSlug(test.input);
  const status = result === test.expected ? '✓' : '✗';
  if (result === test.expected) {
    passed++;
  } else {
    failed++;
  }
  console.log(`${status} "${test.input}" -> "${result}" ${result !== test.expected ? `(expected "${test.expected}")` : ''}`);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
