import type { NextFunction, Request, Response } from 'express';
import prisma from '@packages/libs/prisma/index.js';
import { AuthError, NotFoundError, ValidationError } from '@packages/error-handler/index.js';

const shopIdFrom = (req: Request) => {
  const value = typeof req.body?.shopId === 'string' ? req.body.shopId.trim() : '';
  if (!value) throw new ValidationError('Shop ID is required.');
  return value;
};

export const isFollowingShop = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.authenticatedUser?.id;
    if (!userId) throw new AuthError();
    const shopId = req.params.shopId;
    const user = await prisma.users.findUnique({ where: { id: userId }, select: { following: true } });
    return res.json({ success: true, isFollowing: Boolean(user?.following.includes(shopId)) });
  } catch (error) { return next(error); }
};

export const followShop = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.authenticatedUser?.id;
    if (!userId) throw new AuthError();
    const shopId = shopIdFrom(req);
    if (!await prisma.shops.findUnique({ where: { id: shopId }, select: { id: true } })) throw new NotFoundError('Shop not found.');
    const user = await prisma.users.findUnique({ where: { id: userId }, select: { following: true } });
    if (!user) throw new AuthError();
    const following = user.following.includes(shopId) ? user.following : [...user.following, shopId];
    await prisma.users.update({ where: { id: userId }, data: { following } });
    return res.json({ success: true, isFollowing: true, followersCount: await prisma.users.count({ where: { following: { has: shopId } } }) });
  } catch (error) { return next(error); }
};

export const unfollowShop = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.authenticatedUser?.id;
    if (!userId) throw new AuthError();
    const shopId = shopIdFrom(req);
    const user = await prisma.users.findUnique({ where: { id: userId }, select: { following: true } });
    if (!user) throw new AuthError();
    await prisma.users.update({ where: { id: userId }, data: { following: user.following.filter((id) => id !== shopId) } });
    return res.json({ success: true, isFollowing: false, followersCount: await prisma.users.count({ where: { following: { has: shopId } } }) });
  } catch (error) { return next(error); }
};
