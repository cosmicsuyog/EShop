import type { NextFunction, Request, Response } from 'express';
import { ValidationError } from '@packages/error-handler/index';
import { publishUserEvent, type UserEventAction } from '@packages/utils/kafka/publishUserEvent';

const objectIdPattern = /^[a-f\d]{24}$/i;
const actions = new Set<UserEventAction>([
  'product_view',
  'add_to_cart',
  'remove_from_cart',
  'add_to_wishlist',
  'remove_from_wishlist',
  'purchase',
]);

const optionalText = (value: unknown, name: string, maxLength: number) => {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' || value.trim().length > maxLength) {
    throw new ValidationError(`${name} is invalid.`);
  }
  return value.trim();
};

export const trackUserEvent = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.authenticatedUser?.id;
    const action = req.body?.action;
    if (typeof action !== 'string' || !actions.has(action as UserEventAction)) {
      throw new ValidationError('User activity action is invalid.');
    }

    const productId = optionalText(req.body?.productId, 'Product ID', 24);
    const shopId = optionalText(req.body?.shopId, 'Shop ID', 24);
    if (productId && !objectIdPattern.test(productId)) throw new ValidationError('Product ID is invalid.');
    if (shopId && !objectIdPattern.test(shopId)) throw new ValidationError('Shop ID is invalid.');
    if (['add_to_cart', 'remove_from_cart', 'add_to_wishlist', 'remove_from_wishlist', 'purchase'].includes(action) && !productId) {
      throw new ValidationError('Product ID is required for this activity.');
    }

    await publishUserEvent({
      userId,
      productId,
      shopId,
      action: action as UserEventAction,
      device: optionalText(req.body?.device, 'Device', 120),
      country: optionalText(req.body?.country, 'Country', 100),
      city: optionalText(req.body?.city, 'City', 100),
    });
    return res.status(202).json({ success: true, message: 'Activity queued.' });
  } catch (error) {
    return next(error);
  }
};
