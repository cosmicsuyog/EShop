import { readFileSync } from 'node:fs';
const swc = JSON.parse(readFileSync(`${__dirname}/.spec.swcrc`, 'utf8'));
swc.swcrc = false;
export default { displayName: 'gateway-e2e-real', preset: '../../jest.preset.cjs', testEnvironment: 'node', transform: { '^.+\\.[tj]s$': ['@swc/jest', swc] }, testMatch: ['<rootDir>/src/**/*.spec.ts'] };
