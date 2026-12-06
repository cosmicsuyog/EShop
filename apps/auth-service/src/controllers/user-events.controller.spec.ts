import type { NextFunction, Request, Response } from 'express';
import { ValidationError } from '@packages/error-handler/index';
import { publishUserEvent } from '@packages/utils/kafka/publishUserEvent';
import { trackUserEvent } from './user-events.controller';

jest.mock('@packages/utils/kafka/publishUserEvent', () => ({
  __esModule: true,
  publishUserEvent: jest.fn(),
}));

describe('trackUserEvent', () => {
  const publish = jest.mocked(publishUserEvent);

  const makeResponse = () => {
    const response = { status: jest.fn(), json: jest.fn() };
    response.status.mockReturnValue(response);
    return response;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    publish.mockResolvedValue(undefined);
  });

  it('uses the verified authenticated user instead of a caller-supplied userId', async () => {
    const response = makeResponse();
    const next = jest.fn() as NextFunction;
    const request = {
      authenticatedUser: { id: '507f1f77bcf86cd799439011' },
      body: {
        userId: '507f1f77bcf86cd799439099',
        productId: '507f1f77bcf86cd799439012',
        shopId: '507f1f77bcf86cd799439013',
        action: 'add_to_cart',
        device: 'Desktop',
        country: 'India',
        city: 'Delhi',
      },
    } as unknown as Request;

    await trackUserEvent(request, response as unknown as Response, next);

    expect(publish).toHaveBeenCalledWith({
      userId: '507f1f77bcf86cd799439011',
      productId: '507f1f77bcf86cd799439012',
      shopId: '507f1f77bcf86cd799439013',
      action: 'add_to_cart',
      device: 'Desktop',
      country: 'India',
      city: 'Delhi',
    });
    expect(response.status).toHaveBeenCalledWith(202);
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects unknown activity types', async () => {
    const response = makeResponse();
    const next = jest.fn() as NextFunction;

    await trackUserEvent(
      { body: { action: 'delete_account' } } as unknown as Request,
      response as unknown as Response,
      next
    );

    expect(next).toHaveBeenCalledWith(expect.any(ValidationError));
    expect(publish).not.toHaveBeenCalled();
  });

  it('requires a product id for cart and wishlist activity', async () => {
    const response = makeResponse();
    const next = jest.fn() as NextFunction;

    await trackUserEvent(
      {
        body: { action: 'add_to_wishlist' },
      } as unknown as Request,
      response as unknown as Response,
      next
    );

    expect(next).toHaveBeenCalledWith(expect.any(ValidationError));
    expect(publish).not.toHaveBeenCalled();
  });
});
