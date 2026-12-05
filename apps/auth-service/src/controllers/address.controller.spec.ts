import type { NextFunction, Request, Response } from 'express';
import prisma from '@packages/libs/prisma/index.js';
import { addUserAddress, deleteUserAddress, getUserAddresses } from './address.controller';

jest.mock('@packages/libs/prisma/index.js', () => ({
  __esModule: true,
  default: {
    addresses: {
      updateMany: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      delete: jest.fn(),
    },
  },
}));

describe('address controllers', () => {
  const response = () => {
    const value = { status: jest.fn(), json: jest.fn() };
    value.status.mockReturnValue(value);
    return value;
  };

  beforeEach(() => jest.clearAllMocks());

  it('creates an address for the verified user and never trusts body userId', async () => {
    const res = response();
    jest.mocked(prisma.addresses.create).mockResolvedValue({ id: 'address-1' } as never);
    await addUserAddress({ authenticatedUser: { id: 'user-a' }, body: { userId: 'user-b', label: 'Home', name: 'A', street: '1 Main', city: 'Delhi', zipCode: '110001', country: 'India', isDefault: true } } as unknown as Request, res as unknown as Response, jest.fn() as NextFunction);
    expect(prisma.addresses.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ userId: 'user-a', label: 'Home' }) }));
  });

  it('only deletes an address owned by the verified user', async () => {
    const res = response();
    const next = jest.fn() as NextFunction;
    jest.mocked(prisma.addresses.findFirst).mockResolvedValue(null);
    const addressId = '507f1f77bcf86cd799439041';
    await deleteUserAddress({ authenticatedUser: { id: 'user-a' }, params: { addressId } } as unknown as Request, res as unknown as Response, next);
    expect(prisma.addresses.findFirst).toHaveBeenCalledWith({ where: { id: addressId, userId: 'user-a' } });
    expect(prisma.addresses.delete).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('lists addresses only for the verified user', async () => {
    const res = response();
    jest.mocked(prisma.addresses.findMany).mockResolvedValue([]);
    await getUserAddresses({ authenticatedUser: { id: 'user-a' } } as unknown as Request, res as unknown as Response, jest.fn() as NextFunction);
    expect(prisma.addresses.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-a' } }));
  });
});
