import prisma from '@packages/libs/prisma/index';
import { createStripeCheckout, createStripeTransfer, getStripePaymentIntent } from './stripe';
import { createPaymentSession, handleStripeOrderEvent, updateSellerDeliveryStatus, verifyCoupon } from './orders';
import { sendOrderReceipt } from './receipt';

jest.mock('@packages/libs/prisma/index', () => ({
  __esModule: true,
  default: {
    users: { findUnique: jest.fn() }, addresses: { findFirst: jest.fn() }, carts: { findUnique: jest.fn() },
    discount_codes: { findUnique: jest.fn() },
    orders: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    orderItems: { createMany: jest.fn(), findMany: jest.fn() },
    orderTransfers: { createMany: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    products: { updateMany: jest.fn(), update: jest.fn(), findMany: jest.fn() },
    shops: { findUnique: jest.fn() },
    productAnalytics: { upsert: jest.fn() },
    sellerOrderNotifications: { createMany: jest.fn() },
    adminOrderAlerts: { create: jest.fn() },
    cartItems: { deleteMany: jest.fn() },
    $transaction: jest.fn(),
  },
}));
jest.mock('@packages/libs/redis/index', () => ({ __esModule: true, default: { setex: jest.fn() } }));
jest.mock('./stripe', () => ({ createStripeCheckout: jest.fn(), createStripeTransfer: jest.fn(), getStripePaymentIntent: jest.fn() }));
jest.mock('./receipt', () => ({ sendOrderReceipt: jest.fn() }));

const db = prisma as jest.Mocked<typeof prisma>;
const orderId = '507f1f77bcf86cd799439011';

beforeEach(() => {
  jest.clearAllMocks();
  (db.orders.findUnique as jest.Mock).mockResolvedValue(null);
  (db.users.findUnique as jest.Mock).mockResolvedValue({ email: 'buyer@example.test' });
  (db.addresses.findFirst as jest.Mock).mockResolvedValue({
    label: 'Home', name: 'Buyer', street: '123 Market Street', city: 'Austin', zipCode: '78701', country: 'United States',
  });
  (db.carts.findUnique as jest.Mock).mockResolvedValue({ items: [
    { quantity: 2, product: { id: 'a', title: 'A', sale_price: 12.5, stock: 4, status: 'Active', isDeleted: false, shops: { sellers: { id: 'sellerA', stripeId: 'acct_A' } } } },
    { quantity: 1, product: { id: 'b', title: 'B', sale_price: 10, stock: 3, status: 'Active', isDeleted: false, shops: { sellers: { id: 'sellerB', stripeId: 'acct_B' } } } },
  ] });
  (db.products.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
  (db.orders.create as jest.Mock).mockResolvedValue({ id: orderId, totalCents: 3500, currency: 'usd' });
  (db.orderItems.findMany as jest.Mock).mockResolvedValue([
    { title: 'A', quantity: 2, subtotalCents: 2500, discountCents: 0 },
    { title: 'B', quantity: 1, subtotalCents: 1000, discountCents: 0 },
  ]);
  (db.$transaction as jest.Mock).mockImplementation((callback) => callback(db));
  (createStripeCheckout as jest.Mock).mockResolvedValue({ id: 'cs_test_123', url: 'https://checkout.stripe.com/c/test' });
});

it('reserves both sellers’ stock and creates one payment session from server prices', async () => {
  const result = await createPaymentSession('buyer', {
    selectedAddressId: orderId, checkoutKey: 'checkout_test_12345', paymentMethod: 'online',
  });
  expect(result).toMatchObject({ orderId, totalCents: 3500, checkoutUrl: 'https://checkout.stripe.com/c/test' });
  expect(db.products.updateMany).toHaveBeenCalledTimes(2);
  expect(db.orderTransfers.createMany).toHaveBeenCalledWith({ data: [
    expect.objectContaining({ sellerId: 'sellerA', amountCents: 2500 }),
    expect.objectContaining({ sellerId: 'sellerB', amountCents: 1000 }),
  ] });
  expect(createStripeCheckout).toHaveBeenCalledWith(orderId, 'buyer@example.test', [
    expect.objectContaining({ unitPriceCents: 2500 }),
    expect.objectContaining({ unitPriceCents: 1000 }),
  ]);
});

it('reuses a pending session without reserving stock twice', async () => {
  (db.orders.findUnique as jest.Mock).mockResolvedValue({
    id: orderId, userId: 'buyer', status: 'Pending', shippingAddress: 'Home: Buyer, 123 Market Street, Austin, 78701, United States',
    couponCode: null, stripeSessionId: 'cs_test_123', checkoutUrl: 'https://checkout.stripe.com/c/test',
    totalCents: 3500, currency: 'usd', items: [],
  });
  await createPaymentSession('buyer', {
    selectedAddressId: orderId, checkoutKey: 'checkout_test_12345', paymentMethod: 'online',
  });
  expect(db.$transaction).not.toHaveBeenCalled();
  expect(createStripeCheckout).not.toHaveBeenCalled();
});

it('resolves a selected address only when it belongs to the customer', async () => {
  (db.addresses.findFirst as jest.Mock).mockResolvedValue({
    label: 'Home', name: 'Buyer', street: '123 Market Street', city: 'Austin', zipCode: '78701', country: 'United States',
  });
  await createPaymentSession('buyer', {
    selectedAddressId: orderId, checkoutKey: 'checkout_address_12345', paymentMethod: 'online',
  });
  expect(db.addresses.findFirst).toHaveBeenCalledWith({ where: { id: orderId, userId: 'buyer' } });
  expect(db.orders.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
    shippingAddress: 'Home: Buyer, 123 Market Street, Austin, 78701, United States',
  }) }));
});

it('blocks checkout when the customer has not selected a delivery address', async () => {
  await expect(createPaymentSession('buyer', {
    checkoutKey: 'checkout_without_address', paymentMethod: 'online',
  })).rejects.toThrow('Please set your delivery address to create an order');
  expect(db.carts.findUnique).not.toHaveBeenCalled();
});

it('releases reserved stock after a signed expired session event is handled', async () => {
  (db.orders.findUnique as jest.Mock).mockResolvedValue({
    id: orderId, status: 'Pending', stripeSessionId: 'cs_test_123',
    items: [{ productId: 'a', quantity: 2 }],
  });
  await handleStripeOrderEvent({
    id: 'evt_test_1', type: 'checkout.session.expired',
    data: { object: { id: 'cs_test_123', metadata: { orderId } } as never },
  });
  expect(db.orders.update).toHaveBeenCalledWith({ where: { id: orderId }, data: { status: 'Failed' } });
  expect(db.products.update).toHaveBeenCalledWith({ where: { id: 'a' }, data: { stock: { increment: 2 } } });
});

it('fulfills a paid two-seller checkout once and transfers each seller share', async () => {
  const paidSession = {
    id: 'cs_test_123', metadata: { orderId }, payment_status: 'paid',
    amount_total: 3500, currency: 'usd', payment_intent: 'pi_test_123', url: null,
  };
  (db.orders.findUnique as jest.Mock)
    .mockResolvedValueOnce({ id: orderId, userId: 'buyer', status: 'Pending', stripeSessionId: paidSession.id, totalCents: 3500, currency: 'usd' })
    .mockResolvedValueOnce({ id: orderId, emailSentAt: null, totalCents: 3500, shippingAddress: '123 Market Street', items: [], user: { email: 'buyer@example.test', name: 'Buyer' } });
  (db.orders.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
  (db.orderItems.findMany as jest.Mock).mockResolvedValue([
    { productId: 'a', sellerId: 'sellerA', title: 'A', quantity: 2, subtotalCents: 2500, discountCents: 0 },
    { productId: 'b', sellerId: 'sellerB', title: 'B', quantity: 1, subtotalCents: 1000, discountCents: 0 },
  ]);
  (db.carts.findUnique as jest.Mock).mockResolvedValue({ id: 'cart_1' });
  (db.orderTransfers.findMany as jest.Mock).mockResolvedValue([
    { id: 'transfer_a', sellerId: 'sellerA', stripeAccountId: 'acct_A', amountCents: 2500, stripeTransferId: null },
    { id: 'transfer_b', sellerId: 'sellerB', stripeAccountId: 'acct_B', amountCents: 1000, stripeTransferId: null },
  ]);
  (getStripePaymentIntent as jest.Mock).mockResolvedValue({ status: 'succeeded', latest_charge: 'ch_test_123' });
  (createStripeTransfer as jest.Mock)
    .mockResolvedValueOnce({ id: 'tr_test_a' })
    .mockResolvedValueOnce({ id: 'tr_test_b' });
  (sendOrderReceipt as jest.Mock).mockResolvedValue(true);

  await handleStripeOrderEvent({ id: 'evt_test_paid', type: 'checkout.session.completed', data: { object: paidSession } });

  expect(db.orders.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: orderId, status: 'Pending' } }));
  expect(db.productAnalytics.upsert).toHaveBeenCalledTimes(2);
  expect(db.sellerOrderNotifications.createMany).toHaveBeenCalledWith({ data: [
    expect.objectContaining({ sellerId: 'sellerA', orderId }),
    expect.objectContaining({ sellerId: 'sellerB', orderId }),
  ] });
  expect(db.adminOrderAlerts.create).toHaveBeenCalledTimes(1);
  expect(db.cartItems.deleteMany).toHaveBeenCalledTimes(1);
  expect(createStripeTransfer).toHaveBeenNthCalledWith(1, orderId, 'sellerA', 'acct_A', 2500, 'ch_test_123');
  expect(createStripeTransfer).toHaveBeenNthCalledWith(2, orderId, 'sellerB', 'acct_B', 1000, 'ch_test_123');
  expect(sendOrderReceipt).toHaveBeenCalledTimes(1);
});

it('verifies a seller coupon against a matching cart product', async () => {
  (db.discount_codes.findUnique as jest.Mock).mockResolvedValue({
    sellerId: 'sellerA', discountType: 'percentage', discountValue: 10, discountCode: 'SAVE10',
  });
  (db.products.findMany as jest.Mock).mockResolvedValue([
    { id: 'product_a', sale_price: 20, shopId: 'shop_a', shops: { sellerId: 'sellerA' } },
  ]);

  await expect(verifyCoupon(' save10 ', [{ id: 'product_a', quantity: 2 }])).resolves.toMatchObject({
    valid: true, discountAmount: 4, discountProductId: 'product_a', discountType: 'percentage',
  });
  expect(db.discount_codes.findUnique).toHaveBeenCalledWith({ where: { discountCode: 'SAVE10' } });
});

it('allows sellers to advance delivery status but rejects backward transitions', async () => {
  (db.orders.findUnique as jest.Mock).mockResolvedValue({
    id: orderId, deliveryStatus: 'Packed', items: [{ sellerId: 'sellerA' }],
  });
  (db.orders.update as jest.Mock).mockResolvedValue({ id: orderId, deliveryStatus: 'Shipped' });
  await expect(updateSellerDeliveryStatus('sellerA', orderId, 'Shipped')).resolves.toMatchObject({ deliveryStatus: 'Shipped' });

  await expect(updateSellerDeliveryStatus('sellerA', orderId, 'Ordered')).rejects.toThrow('cannot move backwards');
  expect(db.orders.update).toHaveBeenCalledTimes(1);
});
