const { readFileSync } = require('node:fs');
const swcJestConfig = JSON.parse(readFileSync(`${__dirname}/.spec.swcrc`, 'utf-8'));
swcJestConfig.swcrc = false;
module.exports = {
  displayName: 'order-service',
  preset: '../../jest.preset.cjs',
  testEnvironment: 'node',
  moduleNameMapper: {
    '^@packages/(.*)\\.js$': '<rootDir>/../../Packages/$1',
    '^@packages/(.*)$': '<rootDir>/../../Packages/$1',
    '^([.]{1,2}/.*)\\.js$': '$1',
  },
  transform: { '^.+\\.ts$': ['@swc/jest', swcJestConfig] },
  moduleFileExtensions: ['ts', 'js'],
};
