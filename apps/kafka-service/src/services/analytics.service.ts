import prisma from '@packages/libs/prisma';
import type { Prisma } from '@prisma/client';
import type { UserEvent } from '@packages/utils/kafka/publishUserEvent';

const objectIdPattern = /^[a-f\d]{24}$/i;

const actionEntry = (event: UserEvent) => {
  const entry: Record<string, string> = {
    action: event.action,
    timestamp: new Date().toISOString(),
  };
  if (event.productId) entry.productId = event.productId;
  if (event.shopId) entry.shopId = event.shopId;
  return entry;
};

export const updateProductAnalytics = async (event: UserEvent) => {
  if (!event.productId || !objectIdPattern.test(event.productId)) return;

  const increment = {
    views: event.action === 'product_view' ? 1 : 0,
    cartAdds: event.action === 'add_to_cart' ? 1 : 0,
    wishlistAdds: event.action === 'add_to_wishlist' ? 1 : 0,
    soldUnits: event.action === 'purchase' ? 1 : 0,
  };

  await prisma.productAnalytics.upsert({
    where: { productId: event.productId },
    update: {
      views: { increment: increment.views },
      cartAdds: { increment: increment.cartAdds },
      wishlistAdds: { increment: increment.wishlistAdds },
      soldUnits: { increment: increment.soldUnits },
    },
    create: {
      productId: event.productId,
      views: increment.views,
      cartAdds: Math.max(0, increment.cartAdds),
      wishlistAdds: Math.max(0, increment.wishlistAdds),
      soldUnits: increment.soldUnits,
    },
  });
};

export const updateUserAnalytics = async (event: UserEvent) => {
  if (!event.userId || !objectIdPattern.test(event.userId)) {
    await updateProductAnalytics(event);
    return;
  }

  const current = await prisma.userAnalytics.findUnique({
    where: { userId: event.userId },
    select: { actions: true },
  });
  let actions = (Array.isArray(current?.actions) ? [...current.actions] : []) as Prisma.InputJsonValue[];

  if (event.action === 'remove_from_cart' || event.action === 'remove_from_wishlist') {
    const addedAction = event.action === 'remove_from_cart' ? 'add_to_cart' : 'add_to_wishlist';
    actions = actions.filter((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return true;
      const value = entry as { productId?: unknown; action?: unknown };
      return !(value.productId === event.productId && value.action === addedAction);
    });
  } else {
    const duplicate = event.action !== 'product_view' && actions.some((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
      const value = entry as { productId?: unknown; action?: unknown };
      return value.productId === event.productId && value.action === event.action;
    });
    if (!duplicate) actions.push(actionEntry(event));
  }

  actions = actions.slice(-100);
  await prisma.userAnalytics.upsert({
    where: { userId: event.userId },
    update: {
      actions,
      country: event.country,
      city: event.city,
      device: event.device,
      lastVisited: new Date(),
    },
    create: {
      userId: event.userId,
      actions,
      country: event.country,
      city: event.city,
      device: event.device,
      lastVisited: new Date(),
    },
  });
  await updateProductAnalytics(event);
};
