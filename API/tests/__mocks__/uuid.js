// Mock for uuid module
const v4Mock = jest.fn(() => {
  const uuid = 'mocked-uuid-' + Date.now() + '-' + Math.random().toString(36).substring(7);
  console.log('[UUID MOCK] v4() called, returning:', uuid);
  return uuid;
});

module.exports = {
  v4: v4Mock,
  v1: jest.fn(() => 'mocked-uuid-v1'),
  v3: jest.fn(() => 'mocked-uuid-v3'),
  v5: jest.fn(() => 'mocked-uuid-v5'),
  NIL: '00000000-0000-0000-0000-000000000000',
  parse: jest.fn((uuid) => uuid),
  stringify: jest.fn((arr) => arr),
  validate: jest.fn(() => true),
  version: jest.fn(() => 4)
};
