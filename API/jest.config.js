module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  // Use transform instead of globals for ts-jest v29+
  transform: {
    '^.+\\.ts$': ['ts-jest', {
      tsconfig: 'tsconfig.test.json'
    }]
  },
  // Limit Jest's project roots so it doesn't scan compiled output under dist/
  roots: ['<rootDir>/src', '<rootDir>/tests'],
  testMatch: ['**/tests/**/*.test.ts'],
  globalSetup: '<rootDir>/tests/globalSetup.js',
  setupFiles: ['<rootDir>/tests/test-environment.ts'],
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts'],
  // Module name mapper for consistent mocking
  moduleNameMapper: {
    // Mock sightengine to avoid node-fetch ESM issues
    '^sightengine$': '<rootDir>/tests/__mocks__/sightengine.js',
    // These patterns help Jest find manual mocks
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
  testTimeout: 30000, // 30 seconds timeout for tests
  verbose: true,
  collectCoverage: false, // Set to true if you want coverage reports
  coverageDirectory: 'coverage',
  coveragePathIgnorePatterns: [
    '/node_modules/',
    '/tests/',
    '/dist/',
    '/src/generated/'
  ],
  // Handle async operations better
  detectOpenHandles: true,
  forceExit: true,
  // Force sequential execution to prevent database conflicts
  maxWorkers: 1,
  // Clear all mocks between tests
  clearMocks: true,
  resetMocks: true,
  restoreMocks: true,
  // Run tests serially to avoid database conflicts
  // Note: use CLI flag --runInBand when needed; not a config option
  // runInBand: true,
  // Ignore built files to prevent duplicate mocks and module confusion
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
  // Watch mode configuration
  watchPathIgnorePatterns: [
    '/node_modules/',
    '/dist/',
    '/coverage/',
    '\\.git/',
  ],
  watchman: false, // Disable watchman for better Docker compatibility
  // Bail on first test failure to prevent cascading issues
  bail: false,
  // Increase memory for better stability
  workerIdleMemoryLimit: '1GB',
};