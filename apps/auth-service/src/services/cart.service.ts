import { CartError, validateCartQuantity } from './cart-validation';
import prisma from '@packages/libs/prisma/index.js';
import {
  NotFoundError,
} from '@packages/error-handler/index.js';

const productSelect = {
  id: true,
  title: true,
  slug: true,
  stock: true,
  sale_price: true,
  status: true,
  isDeleted: true,
  images: {
    select: {
      url: true,
    },
  },
} as const;

const isPublicImageUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') {
    return false;
  }

  try {
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.hostname.length > 0 &&
      url.username.length === 0 &&
      url.password.length === 0
    );
  } catch {
    return false;
  }
};

const ensureCart = (userId: string) =>
  prisma.carts.upsert({
    where: { userId },
    update: {},
    create: { userId },
    select: { id: true },
  });

const serializeCart = async (cartId: string) => {
  const items = await prisma.cartItems.findMany({
    where: { cartId },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      productId: true,
      variantId: true,
      quantity: true,
    },
  });

  const productIds = [...new Set(items.map(({ productId }) => productId))];
  const products =
    productIds.length > 0
      ? await prisma.products.findMany({
          where: { id: { in: productIds } },
          select: productSelect,
        })
      : [];
  const productsById = new Map(
    products.map((product) => [product.id, product])
  );

  const serializedItems = items.map((item) => {
    const product = productsById.get(item.productId);
    const available = Boolean(
      product &&
        !product.isDeleted &&
        product.status === 'Active' &&
        product.stock > 0
    );
    const lineSubtotal = product ? product.sale_price * item.quantity : 0;

    return {
      id: item.id,
      productId: item.productId,
      variantId: item.variantId || null,
      quantity: item.quantity,
      available,
      product: product
        ? {
            id: product.id,
            title: product.title,
            slug: product.slug,
            salePrice: product.sale_price,
            stock: product.stock,
            images: product.images.filter(({ url }) => isPublicImageUrl(url)),
          }
        : null,
      lineSubtotal,
    };
  });

  return {
    items: serializedItems,
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    subtotal: serializedItems.reduce(
      (total, item) => (item.available ? total + item.lineSubtotal : total),
      0
    ),
  };
};

const getCartForUser = async (userId: string) => {
  const cart = await ensureCart(userId);
  return {
    id: cart.id,
    ...(await serializeCart(cart.id)),
  };
};

export const getCustomerCart = getCartForUser;

/** Serialize writes on the cart document so concurrent adds cannot exceed stock. */
const mutateQuantity = async (userId: string, productId: string, quantity: number, variantId: string, replace: boolean) => {
  const cart = await ensureCart(userId);
  for (let attempt = 0; ; attempt++) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.carts.update({ where: { id: cart.id }, data: { updatedAt: new Date() } });
        const product = await tx.products.findUnique({ where: { id: productId }, select: {
          stock: true, status: true, isDeleted: true,
          shops: { select: { sellers: { select: { email: true } } } },
        } });
        if (!product || product.isDeleted || product.status !== 'Active') {
          throw new CartError('PRODUCT_UNAVAILABLE', 'Product is unavailable.', 404);
        }
        const user = await tx.users.findUnique({ where: { id: userId }, select: { email: true } });
        if (user?.email && user.email.toLowerCase() === product.shops?.sellers?.email.toLowerCase()) {
          throw new CartError('OWN_PRODUCT', 'You cannot add a product from your own shop.', 403);
        }
        const lines = await tx.cartItems.findMany({ where: { cartId: cart.id, productId } });
        const current = lines.find(line => line.variantId === variantId);
        if (replace && !current) throw new NotFoundError('Cart item not found.');
        const others = lines.reduce((total, line) => total + (replace && line.id === current?.id ? 0 : line.quantity), 0);
        validateCartQuantity(quantity, product.stock, others);
        await tx.cartItems.upsert({
          where: { cartId_productId_variantId: { cartId: cart.id, productId, variantId } },
          create: { cartId: cart.id, productId, variantId, quantity },
          update: { quantity: replace ? quantity : { increment: quantity } },
        });
      });
      break;
    } catch (error) {
      if (attempt < 3 && typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2034') continue;
      throw error;
    }
  }
  return getCartForUser(userId);
};

export const addCartItem = async (userId: string, productId: string, quantity: number, variantId = '') => {
  const cart = await mutateQuantity(userId, productId, quantity, variantId, false);
  try {
    await prisma.productAnalytics.upsert({ where: { productId }, update: { cartAdds: { increment: quantity } }, create: { productId, cartAdds: quantity } });
  } catch (error) { console.error('Could not update cart analytics:', error); }
  return cart;
};

export const updateCartItemQuantity = (userId: string, productId: string, quantity: number, variantId = '') =>
  mutateQuantity(userId, productId, quantity, variantId, true);

export const removeCartItem = async (userId: string, productId: string, variantId = '') => {
  const cart = await ensureCart(userId);
  const result = await prisma.cartItems.deleteMany({
    where: { cartId: cart.id, productId, variantId },
  });

  if (result.count === 0) {
    throw new NotFoundError('Cart item not found.');
  }

  return getCartForUser(userId);
};

export const clearCustomerCart = async (userId: string) => {
  const cart = await ensureCart(userId);
  await prisma.cartItems.deleteMany({
    where: { cartId: cart.id },
  });

  return getCartForUser(userId);
};
