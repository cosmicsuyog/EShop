jest.mock('Packages/libs/redis', () => ({
  __esModule: true,
  default: {
    status: 'ready',
    eval: jest.fn(),
    get: jest.fn(),
    set: jest.fn(),
  },
}));
