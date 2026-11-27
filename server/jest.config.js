module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.ts'],
  globalSetup: '<rootDir>/jest.global-setup.ts',
  setupFiles: ['<rootDir>/jest.env.ts', 'dotenv/config'],
  testTimeout: 20000,
  silent: true,
  testPathIgnorePatterns: [
    '/node_modules/',
    '/__tests__/helpers.ts',
    '/__tests__/socket-helpers.ts',
  ],
};
