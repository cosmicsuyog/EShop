import prisma from '@packages/libs/prisma/index.js';
import { sendLog } from '@packages/utils/logs/send-log.js';
import { AuthError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@packages/error-handler/index.js';
import type { DeliveryStatus } from '@packages/types/order.js';
import { priceCheckout } from './pricing.js';
import { createStripeCheckout, createStripePaymentIntent, createStripeTransfer, getStripePaymentIntent, type StripeCheckoutSession, type StripeEvent, type StripePaymentIntent } from './stripe.js';
import { sendOrderReceipt } from './receipt.js';
import axios from 'axios';
import redis from '@packages/libs/redis/index.js';

const objectId = /^[a-f\d]{24}$/i;
const checkoutKeyPattern = /^[a-zA-Z0-9_-]{16,80}$/;
const PAYMENT_SESSION_TTL_SECONDS = 10 * 60;
const DELIVERY_STATUSES: DeliveryStatus[] = ['Ordered', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered'];

const cachePaymentSession = async (userId: string, checkoutKey: string, orderId: string) => {
  const setex = (redis as unknown as { setex?: (key: string, ttl: number, value: string) => Promise<unknown> }).setex;
  if (typeof setex === 'function') {
    try {
      await setex.call(redis, `payment-session:${userId}:${checkoutKey}`, PAYMENT_SESSION_TTL_SECONDS, orderId);
    } catch (error) {
      // The durable order row remains the source of truth for the hosted
      // Checkout flow; Redis is an expiry/index optimization only.
      console.error('Could not cache payment session:', error instanceof Error ? error.message : 'unknown error');
    }
  }
};

const formatShippingAddress = (address: {
  label: string;
  name: string;
  street: string;
  city: string;
  zipCode: string;
  country: string;
}) => [
  `${address.label}: ${address.name}`,
  address.street,
  `${address.city}, ${address.zipCode}`,
  address.country,
].join(', ');

type PaymentSessionOptions = { createHostedSession?: boolean };

export const createPaymentSession = async (userId: string, input: unknown, options: PaymentSessionOptions = {}) => {
  const createHostedSession = options.createHostedSession !== false;
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ValidationError('Checkout details are required.');
  const body = input as Record<string, unknown>;
  const selectedAddressId = typeof body.selectedAddressId === 'string' ? body.selectedAddressId.trim() : '';
  if (!selectedAddressId) throw new ValidationError('Please set your delivery address to create an order.');
  if (!objectId.test(selectedAddressId)) throw new ValidationError('Shipping address is invalid.');
  const selectedAddress = await prisma.addresses.findFirst({ where: { id: selectedAddressId, userId } });
  if (!selectedAddress) throw new ValidationError('Select a shipping address saved to your account.');
  const address = formatShippingAddress(selectedAddress);
  const checkoutKey = typeof body.checkoutKey === 'string' ? body.checkoutKey.trim() : '';
  const couponPayload = body.coupon && typeof body.coupon === 'object' && !Array.isArray(body.coupon)
    ? body.coupon as Record<string, unknown>
    : undefined;
  const rawCode = typeof body.couponCode === 'string'
    ? body.couponCode
    : typeof couponPayload?.code === 'string'
      ? couponPayload.code
      : typeof couponPayload?.discountCode === 'string'
        ? couponPayload.discountCode
        : '';
  const code = rawCode.trim().toUpperCase();
  if (address.length < 8 || address.length > 300) throw new ValidationError('Select a delivery address before checkout.');
  if (!checkoutKeyPattern.test(checkoutKey)) throw new ValidationError('Checkout key is invalid.');
  if (code && !/^[A-Z0-9_-]{2,30}$/.test(code)) throw new ValidationError('Discount code is invalid.');
  if (body.paymentMethod !== 'online') throw new ValidationError('Only online payment is available.');

  const existing = await prisma.orders.findUnique({ where: { checkoutKey } });
  if (existing) {
    if (existing.userId !== userId) throw new AuthError('Checkout key belongs to another customer.');
    if (existing.status !== 'Pending') throw new ConflictError('This checkout has already finished.');
    if (existing.shippingAddress !== address || existing.couponCode !== (code || null)) {
      // A checkout key is scoped to one cart/address/coupon snapshot. Mark an
      // old pending order failed so its stock reservation can be released,
      // then let the caller retry with a fresh key.
      await releasePendingOrder(existing.id);
      throw new ConflictError('Checkout details changed. Start a new checkout.');
    }
    if (createHostedSession && existing.stripeSessionId && existing.checkoutUrl) {
      await cachePaymentSession(userId, checkoutKey, existing.id);
      return {
        orderId: existing.id, checkoutUrl: existing.checkoutUrl,
        totalCents: existing.totalCents, currency: existing.currency,
      };
    }
  }

  const user = await prisma.users.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) throw new AuthError('Customer account was not found.');
  let order = existing;
  if (!order) {
    const cart = await prisma.carts.findUnique({ where: { userId }, include: {
      items: { include: { product: { include: { shops: { include: { sellers: true } } } } } },
    } });
    if (!cart?.items.length) throw new ValidationError('Your cart is empty.');
    const products = cart.items.map(({ product, quantity }) => {
      if (product.isDeleted || product.status !== 'Active') {
        throw new ValidationError(`${product.title} is unavailable for checkout.`);
      }
      if (!product.shops.sellers?.stripeId) throw new ValidationError('Seller not connected to Stripe.');
      return {
        productId: product.id, sellerId: product.shops.sellers.id,
        stripeAccountId: product.shops.sellers.stripeId,
        title: product.title, quantity, stock: product.stock, salePrice: product.sale_price,
      };
    });
    const coupon = code ? await prisma.discount_codes.findUnique({ where: { discountCode: code } }) : null;
    if (code && !coupon) throw new ValidationError('Discount code was not found.');
    const feeBps = process.env.PLATFORM_FEE_BPS ? Number(process.env.PLATFORM_FEE_BPS) : 0;
    const priced = priceCheckout(products, coupon, feeBps);
    order = await prisma.$transaction(async (tx) => {
      for (const line of priced.lines) {
        const updated = await tx.products.updateMany({
          where: { id: line.productId, stock: { gte: line.quantity }, status: 'Active', isDeleted: false },
          data: { stock: { decrement: line.quantity } },
        });
        if (updated.count !== 1) throw new ConflictError(`${line.title} is no longer available in that quantity.`);
      }
      const created = await tx.orders.create({
        data: {
          userId, checkoutKey, shippingAddress: address, couponCode: code || null,
          subtotalCents: priced.subtotalCents, discountCents: priced.discountCents,
          totalCents: priced.totalCents, platformFeeCents: priced.platformFeeCents,
        },
      });
      await tx.orderItems.createMany({ data: priced.lines.map((line) => ({
        orderId: created.id, productId: line.productId, sellerId: line.sellerId,
        title: line.title, quantity: line.quantity, unitPriceCents: line.unitPriceCents,
        subtotalCents: line.subtotalCents, discountCents: line.discountCents,
      })) });
      await tx.orderTransfers.createMany({ data: priced.sellers.filter((seller) => seller.amountCents > 0).map((seller) => ({
        orderId: created.id, sellerId: seller.sellerId,
        stripeAccountId: seller.stripeAccountId, amountCents: seller.amountCents,
      })) });
      return created;
    });
  }

  if (!createHostedSession) {
    return { orderId: order.id, totalCents: order.totalCents, currency: order.currency };
  }

  const items = await prisma.orderItems.findMany({ where: { orderId: order.id } });
  let session: StripeCheckoutSession;
  try {
    session = await createStripeCheckout(order.id, user.email, items
      .filter((item) => item.subtotalCents > item.discountCents)
      .map((item) => ({ title: item.title + ' x ' + item.quantity, quantity: 1, unitPriceCents: item.subtotalCents - item.discountCents })));
    if (!session.url || !session.url.startsWith('https://checkout.stripe.com/') || !session.id.startsWith('cs_')) {
      throw new Error('Stripe returned an invalid Checkout Session.');
    }
  } catch (error) {
    // A timeout is ambiguous: Stripe may have created the session. Keep the
    // reservation so retrying the same key can recover via Stripe idempotency.
    if (axios.isAxiosError(error) && error.response?.status && error.response.status >= 400 && error.response.status < 500) {
      await releasePendingOrder(order.id);
    }
    throw error;
  }
  await prisma.orders.update({ where: { id: order.id }, data: { stripeSessionId: session.id, checkoutUrl: session.url } });
  await cachePaymentSession(userId, checkoutKey, order.id);
  return { orderId: order.id, checkoutUrl: session.url, totalCents: order.totalCents, currency: order.currency };
};

/** Returns the paid orders containing items owned by the authenticated seller. */
export const listSellerOrders = async (sellerId: string) => {
  const shop = await prisma.shops.findUnique({ where: { sellerId }, select: { id: true } });
  if (!shop) throw new NotFoundError('Seller shop not found.');
  return prisma.orders.findMany({
    where: { items: { some: { sellerId } } },
    include: {
      user: { select: { id: true, name: true, email: true, avatar: true } },
      items: { where: { sellerId } },
    },
    orderBy: { createdAt: 'desc' },
  });
};

/** Loads an order for its owner or a seller who owns at least one line item. */
export const getOrderDetails = async (orderId: string, viewer: { userId?: string; sellerId?: string; admin?: boolean }) => {
  if (!objectId.test(orderId)) throw new ValidationError('Order ID is invalid.');
  const order = await prisma.orders.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) throw new NotFoundError('Order not found with the id.');
  const sellerOwnsOrder = Boolean(viewer.sellerId && order.items.some((item) => item.sellerId === viewer.sellerId));
  if (!viewer.admin && order.userId !== viewer.userId && !sellerOwnsOrder) throw new ForbiddenError('You are not allowed to view this order.');
  const [coupon, products] = await Promise.all([
    order.couponCode
      ? prisma.discount_codes.findUnique({ where: { discountCode: order.couponCode } })
      : Promise.resolve(null),
    prisma.products.findMany({
      where: { id: { in: order.items.map((item) => item.productId) } },
      select: { id: true, title: true, images: { select: { id: true, file_id: true, url: true } } },
    }),
  ]);
  const productMap = new Map(products.map((product) => [product.id, product]));
  const items = order.items.map((item) => ({
    ...item,
    selectedOptions: null,
    product: productMap.get(item.productId) ?? null,
  }));
  return { ...order, items, shippingAddress: order.shippingAddress || null, couponCode: coupon?.discountCode ?? order.couponCode };
};

/** Returns all orders for an authenticated administrator without exposing password hashes. */
export const listAdminOrders = async () => {
  const orders = await prisma.orders.findMany({
    orderBy: { createdAt: 'desc' }, take: 200,
    select: {
      id: true, totalCents: true, currency: true, status: true, deliveryStatus: true, createdAt: true,
      user: { select: { id: true, name: true, email: true } },
      items: { take: 1, select: { product: { select: { shops: { select: { id: true, name: true } } } } } },
    },
  });
  return orders.map(({ items, ...order }) => ({ ...order, shop: items[0]?.product.shops ?? null }));
};

/** Updates delivery status in one direction only; courier integration can plug in at Out for Delivery. */
export const updateSellerDeliveryStatus = async (sellerId: string, orderId: string, deliveryStatus: string) => {
  if (!objectId.test(orderId) || !deliveryStatus) throw new ValidationError('Missing order ID or delivery status.');
  if (!DELIVERY_STATUSES.includes(deliveryStatus as DeliveryStatus)) throw new ValidationError('Invalid delivery status.');
  const order = await prisma.orders.findUnique({ where: { id: orderId }, include: { items: { select: { sellerId: true } } } });
  if (!order) throw new NotFoundError('Order not found.');
  if (!order.items.some((item) => item.sellerId === sellerId)) throw new ForbiddenError('You are not allowed to update this order.');
  const currentIndex = DELIVERY_STATUSES.indexOf((order.deliveryStatus || 'Ordered') as DeliveryStatus);
  const nextIndex = DELIVERY_STATUSES.indexOf(deliveryStatus as DeliveryStatus);
  if (nextIndex < currentIndex) throw new ValidationError('Delivery status cannot move backwards.');
  return prisma.orders.update({ where: { id: orderId }, data: { deliveryStatus } });
};

/** Verifies a seller-owned coupon against the current cart snapshot. */
export const verifyCoupon = async (couponCode: string, cartInput: unknown) => {
  if (!couponCode || !cartInput) throw new ValidationError('Coupon code and cart are required.');
  const coupon = await prisma.discount_codes.findUnique({ where: { discountCode: couponCode.trim().toUpperCase() } });
  if (!coupon) throw new ValidationError("Coupon code isn't valid.");
  const cart = Array.isArray(cartInput)
    ? cartInput
    : cartInput && typeof cartInput === 'object' && Array.isArray((cartInput as { items?: unknown }).items)
      ? (cartInput as { items: unknown[] }).items
      : [];
  if (!cart.length) throw new ValidationError('Coupon code and cart are required.');
  const requested = cart.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const value = item as { id?: unknown; productId?: unknown; quantity?: unknown };
    const id = typeof value.productId === 'string' ? value.productId : typeof value.id === 'string' ? value.id : '';
    const quantity = typeof value.quantity === 'number' && Number.isFinite(value.quantity) ? value.quantity : 1;
    return id ? [{ id, quantity: Math.max(1, Math.floor(quantity)) }] : [];
  });
  const products = await prisma.products.findMany({
    where: { id: { in: requested.map((item) => item.id) } },
    select: { id: true, sale_price: true, shopId: true, shops: { select: { sellerId: true } } },
  });
  const matched = products.find((product) => product.shops.sellerId === coupon.sellerId);
  if (!matched) return { valid: false, discountAmount: 0, discount: 0, discountProductId: '', discountType: coupon.discountType, message: 'No matching product found in cart for this coupon.' };
  const quantity = requested.find((item) => item.id === matched.id)?.quantity ?? 1;
  const lineTotal = Math.max(0, matched.sale_price * quantity);
  const discountAmount = coupon.discountType === 'percentage'
    ? Math.min(lineTotal, lineTotal * coupon.discountValue / 100)
    : Math.min(lineTotal, coupon.discountValue);
  return {
    valid: discountAmount > 0,
    discountAmount,
    discount: coupon.discountValue,
    discountProductId: matched.id,
    discountType: coupon.discountType,
    message: discountAmount > 0 ? 'Coupon applied successfully.' : 'Coupon code is not valid for this cart.',
  };
};

/** Creates a server-priced order and a Stripe PaymentIntent for PaymentElement. */
export const createPaymentIntentSession = async (userId: string, input: unknown) => {
  await createPaymentSession(userId, input, { createHostedSession: false });
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ValidationError('Checkout details are required.');
  const body = input as Record<string, unknown>;
  const checkoutKey = typeof body.checkoutKey === 'string' ? body.checkoutKey.trim() : '';
  const order = await prisma.orders.findFirst({
    where: { checkoutKey, userId },
    select: { id: true, totalCents: true, discountCents: true, couponCode: true, currency: true, paymentIntentId: true },
  });
  if (!order) throw new NotFoundError('Payment session could not be created.');
  const user = await prisma.users.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) throw new AuthError('Customer account was not found.');
  if (order.paymentIntentId) {
    const existing = await getStripePaymentIntent(order.paymentIntentId);
    if (!existing.client_secret) throw new Error('Stripe did not return a payment client secret.');
    return { sessionId: order.id, clientSecret: existing.client_secret, totalCents: order.totalCents, discountCents: order.discountCents, couponCode: order.couponCode, currency: order.currency };
  }
  const paymentIntent = await createStripePaymentIntent(order.id, user.email, order.totalCents, order.currency);
  if (!paymentIntent.id || !paymentIntent.client_secret) throw new Error('Stripe returned an invalid PaymentIntent.');
  await prisma.orders.update({ where: { id: order.id }, data: { paymentIntentId: paymentIntent.id } });
  return { sessionId: order.id, clientSecret: paymentIntent.client_secret, totalCents: order.totalCents, discountCents: order.discountCents, couponCode: order.couponCode, currency: order.currency };
};

const releasePendingOrder = async (orderId: string) => prisma.$transaction(async (tx) => {
  const order = await tx.orders.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order || order.status !== 'Pending') return;
  await tx.orders.update({ where: { id: orderId }, data: { status: 'Failed' } });
  for (const item of order.items) {
    await tx.products.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
  }
});

const completePaidOrder = async (orderId: string, paymentIntentId: string, knownOrder?: { status: string; userId: string; couponCode?: string | null; emailSentAt?: Date | null }) => {
  const order = knownOrder ?? await prisma.orders.findUnique({ where: { id: orderId } });
  if (!order || order.status === 'Failed') throw new Error(`Order ${orderId} is not payable.`);
  if (order.couponCode) {
    const coupon = await prisma.discount_codes.findUnique({ where: { discountCode: order.couponCode } });
    if (!coupon) throw new ValidationError('Coupon is no longer valid.');
  }
  if (order.status === 'Pending') {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.orders.updateMany({ where: { id: orderId, status: 'Pending' }, data: { status: 'Paid', paidAt: new Date(), paymentIntentId } });
      if (updated.count !== 1) return;
      const items = await tx.orderItems.findMany({ where: { orderId } });
      for (const item of items) {
        await tx.productAnalytics.upsert({
          where: { productId: item.productId },
          update: { soldUnits: { increment: item.quantity } },
          create: { productId: item.productId, soldUnits: item.quantity },
        });
      }
      const sellers = [...new Set(items.map((item) => item.sellerId))];
      await tx.sellerOrderNotifications.createMany({ data: sellers.map((sellerId) => ({
        sellerId, orderId, message: `New order received: ${orderId}`,
      })) });
      await tx.adminOrderAlerts.create({ data: { orderId, message: `Order ${orderId} paid successfully.` } });
      const cart = await tx.carts.findUnique({ where: { userId: order.userId }, select: { id: true } });
      if (cart) {
        await tx.cartItems.deleteMany({ where: {
          cartId: cart.id,
          OR: items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
        } });
      }
    });
  }
  const intent = await getStripePaymentIntent(paymentIntentId);
  if (intent.status !== 'succeeded' || !intent.latest_charge) throw new Error('PaymentIntent has no successful charge yet.');
  const transfers = await prisma.orderTransfers.findMany({ where: { orderId } });
  for (const transfer of transfers) {
    if (transfer.stripeTransferId) continue;
    const created = await createStripeTransfer(orderId, transfer.sellerId, transfer.stripeAccountId, transfer.amountCents, intent.latest_charge);
    await prisma.orderTransfers.update({ where: { id: transfer.id }, data: { stripeTransferId: created.id } });
  }
  const receiptOrder = await prisma.orders.findUnique({ where: { id: orderId }, include: { items: true, user: { select: { email: true, name: true } } } });
  if (receiptOrder && !receiptOrder.emailSentAt) {
    try {
      const sent = await sendOrderReceipt(receiptOrder);
      if (sent) await prisma.orders.update({ where: { id: orderId }, data: { emailSentAt: new Date() } });
    } catch (error) {
      console.error(`Could not send receipt for order ${orderId}:`, error);
    }
  }
};

export const getCustomerOrder = async (userId: string, orderId: string) => {
  if (!objectId.test(orderId)) throw new ValidationError('Order ID is invalid.');
  const order = await prisma.orders.findFirst({
    where: { id: orderId, userId },
    select: {
      id: true, status: true, currency: true, subtotalCents: true, discountCents: true,
      totalCents: true, shippingAddress: true, createdAt: true, paidAt: true,
      items: { select: { title: true, quantity: true, unitPriceCents: true, subtotalCents: true, discountCents: true } },
    },
  });
  if (!order) throw new NotFoundError('Order not found.');
  return order;
};

export const listCustomerOrders = async (userId: string) => {
  void sendLog({ type: 'info', message: 'Customer orders retrieved', source: 'order-service' });
  return prisma.orders.findMany({
    where: { userId }, orderBy: { createdAt: 'desc' }, take: 50,
    select: { id: true, status: true, deliveryStatus: true, currency: true, totalCents: true, createdAt: true, items: true },
  });
};

const fulfillOrder = async (session: StripeCheckoutSession) => {
  const orderId = session.metadata?.orderId;
  if (!orderId || !objectId.test(orderId)) throw new Error('Stripe session has no valid order ID.');
  const order = await prisma.orders.findUnique({ where: { id: orderId } });
  if (!order || order.stripeSessionId !== session.id || order.status === 'Failed' ||
    session.payment_status !== 'paid' || session.amount_total !== order.totalCents || session.currency !== order.currency) {
    throw new Error(`Stripe session does not match order ${orderId}.`);
  }
  const paymentIntentId = session.payment_intent;
  if (!paymentIntentId) throw new Error('Stripe session has no PaymentIntent.');
  await completePaidOrder(orderId, paymentIntentId, order);
};

const fulfillPaymentIntent = async (intent: StripePaymentIntent) => {
  const orderId = intent.metadata?.orderId;
  if (!orderId || !objectId.test(orderId)) throw new Error('PaymentIntent has no valid order ID.');
  const order = await prisma.orders.findUnique({ where: { id: orderId } });
  const amount = intent.amount_received || intent.amount;
  if (!order || order.paymentIntentId !== intent.id || intent.status !== 'succeeded' || amount !== order.totalCents || intent.currency !== order.currency) {
    throw new Error(`PaymentIntent does not match order ${orderId}.`);
  }
  await completePaidOrder(orderId, intent.id, order);
};

export const handleStripeOrderEvent = async (event: StripeEvent) => {
  if (event.account) throw new Error('Connected-account events are not accepted on the order webhook.');
  const session = event.data.object as StripeCheckoutSession;
  if (event.type === 'payment_intent.succeeded') {
    await fulfillPaymentIntent(event.data.object as StripePaymentIntent);
    return;
  }
  if (event.type === 'checkout.session.completed' && session.payment_status === 'paid') {
    await fulfillOrder(session);
  } else if (event.type === 'checkout.session.async_payment_succeeded') {
    await fulfillOrder(session);
  } else if (event.type === 'checkout.session.async_payment_failed' || event.type === 'checkout.session.expired') {
    const orderId = session.metadata?.orderId;
    if (orderId && objectId.test(orderId)) {
      const order = await prisma.orders.findUnique({ where: { id: orderId } });
      if (order?.stripeSessionId === session.id) await releasePendingOrder(orderId);
    }
  }
};
