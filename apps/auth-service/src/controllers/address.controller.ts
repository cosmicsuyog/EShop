import type { NextFunction, Request, Response } from 'express';
import prisma from '@packages/libs/prisma/index.js';
import { AuthError, ValidationError } from '@packages/error-handler/index';

const requiredText = (value: unknown, field: string) => {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`${field} is required.`);
  }
  return value.trim();
};

const parseAddressId = (value: unknown) => {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) {
    throw new ValidationError('Address ID must be a valid MongoDB ObjectId.');
  }
  return value;
};

const userIdFromRequest = (req: Request) => {
  const userId = req.authenticatedUser?.id;
  if (!userId) throw new AuthError();
  return userId;
};

/** Create a shipping address owned by the authenticated customer. */
export const addUserAddress = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = userIdFromRequest(req);
    const requiredFields = ['label', 'name', 'street', 'city', 'zipCode', 'country'];
    if (requiredFields.some((field) => typeof req.body?.[field] !== 'string' || req.body[field].trim().length === 0)) {
      throw new ValidationError('All fields are required');
    }
    const label = requiredText(req.body?.label, 'Label');
    const name = requiredText(req.body?.name, 'Name');
    const street = requiredText(req.body?.street, 'Street');
    const city = requiredText(req.body?.city, 'City');
    const zipCode = requiredText(req.body?.zipCode, 'ZIP code');
    const country = requiredText(req.body?.country, 'Country');
    const isDefault = req.body?.isDefault === true;

    if (isDefault) {
      await prisma.addresses.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }

    const address = await prisma.addresses.create({
      data: { userId, label, name, street, city, zipCode, country, isDefault },
    });
    return res.status(201).json({ success: true, address });
  } catch (error) {
    return next(error);
  }
};

/** Delete a shipping address only when it belongs to the authenticated customer. */
export const deleteUserAddress = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = userIdFromRequest(req);
    const addressId = parseAddressId(req.params.addressId);
    const address = await prisma.addresses.findFirst({ where: { id: addressId, userId } });
    if (!address) {
      return res.status(404).json({ success: false, message: 'Address not found or unauthorized' });
    }
    await prisma.addresses.delete({ where: { id: address.id } });
    return res.status(200).json({ success: true, message: 'Address deleted successfully' });
  } catch (error) {
    return next(error);
  }
};

/** List shipping addresses owned by the authenticated customer. */
export const getUserAddresses = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = userIdFromRequest(req);
    const addresses = await prisma.addresses.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return res.status(200).json({ success: true, addresses });
  } catch (error) {
    return next(error);
  }
};
