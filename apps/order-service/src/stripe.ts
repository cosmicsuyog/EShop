import crypto from 'node:crypto';
import axios from 'axios';

export type StripeCheckoutSession = {
  id: string;
  url: string | null;
  payment_status: string;
  amount_total: number | null;
  currency: string | null;
  payment_intent: string | null;
  metadata: Record<string, string> | null;
};

export type StripePaymentIntent = {
  id: string;
  amount: number;
  amount_received?: number;
  currency: string | null;
  status: string;
  latest_charge: string | null;
  client_secret?: string | null;
  metadata: Record<string, string> | null;
};

export type StripeEvent = {
  id: string;
  type: string;
  account?: string;
  data: { object: StripeCheckoutSession | StripePaymentIntent };
};

const stripeKey = () => {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error('STRIPE_SECRET_KEY is required for checkout.');
  return key;
};

const stripePost = async <T>(path: string, fields: URLSearchParams, idempotencyKey: string): Promise<T> => {
  const { data } = await axios.post<T>(`https://api.stripe.com/v1/${path}`, fields.toString(), {
    headers: {
      Authorization: `Bearer ${stripeKey()}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': idempotencyKey,
    },
    timeout: 15000,
  });
  return data;
};

export const createStripeCheckout = (
  orderId: string,
  email: string,
  items: { title: string; quantity: number; unitPriceCents: number }[]
) => {
  const origin = process.env.USER_UI_ORIGIN?.trim() || 'http://localhost:3000';
  const fields = new URLSearchParams({
    mode: 'payment',
    success_url: `${origin}/orders/${orderId}?checkout=success`,
    cancel_url: `${origin}/cart?checkout=canceled`,
    client_reference_id: orderId,
    customer_email: email,
    'metadata[orderId]': orderId,
    'payment_intent_data[metadata][orderId]': orderId,
    'payment_intent_data[transfer_group]': `order_${orderId}`,
    'payment_method_types[0]': 'card',
  });
  items.forEach((item, index) => {
    fields.set(`line_items[${index}][price_data][currency]`, 'usd');
    fields.set(`line_items[${index}][price_data][product_data][name]`, item.title.slice(0, 100));
    fields.set(`line_items[${index}][price_data][unit_amount]`, String(item.unitPriceCents));
    fields.set(`line_items[${index}][quantity]`, String(item.quantity));
  });
  return stripePost<StripeCheckoutSession>('checkout/sessions', fields, `checkout_${orderId}`);
};

export const createStripePaymentIntent = (
  orderId: string,
  email: string,
  amountCents: number,
  currency = 'usd'
) => stripePost<StripePaymentIntent>(
  'payment_intents',
  new URLSearchParams({
    amount: String(amountCents),
    currency,
    receipt_email: email,
    'metadata[orderId]': orderId,
    transfer_group: `order_${orderId}`,
    'automatic_payment_methods[enabled]': 'true',
  }),
  `payment_intent_${orderId}`
);

export const createStripeTransfer = (
  orderId: string,
  sellerId: string,
  accountId: string,
  amountCents: number,
  sourceTransaction: string
) => stripePost<{ id: string }>(
  'transfers',
  new URLSearchParams({
    amount: String(amountCents), currency: 'usd', destination: accountId,
    source_transaction: sourceTransaction, transfer_group: `order_${orderId}`,
    'metadata[orderId]': orderId, 'metadata[sellerId]': sellerId,
  }),
  `transfer_${orderId}_${sellerId}`
);

export const getStripePaymentIntent = async (id: string) => {
  const { data } = await axios.get<{
    id: string;
    status: string;
    amount: number;
    amount_received: number;
    currency: string;
    latest_charge: string | null;
    client_secret: string | null;
  }>(
    `https://api.stripe.com/v1/payment_intents/${encodeURIComponent(id)}`,
    { headers: { Authorization: `Bearer ${stripeKey()}` }, timeout: 15000 }
  );
  return data;
};

export const verifyStripeEvent = (body: Buffer, header: string | undefined): StripeEvent => {
  const secret = (process.env.ORDER_STRIPE_WEBHOOK_SECRET ?? process.env.STRIPE_WEBHOOK_SECRET)?.trim();
  if (!secret || !header) throw new Error('Order webhook secret or signature is missing.');
  const parts = header.split(',').map((part) => part.trim().split('='));
  const timestamp = parts.find(([key]) => key === 't')?.[1];
  const signatures = parts.filter(([key]) => key === 'v1').map(([, value]) => value);
  if (!timestamp || !/^\d+$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) {
    throw new Error('Stripe webhook timestamp is invalid.');
  }
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${body.toString('utf8')}`).digest();
  const valid = signatures.some((signature) => {
    if (!signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
    return crypto.timingSafeEqual(expected, Buffer.from(signature, 'hex'));
  });
  if (!valid) throw new Error('Stripe webhook signature is invalid.');
  const event = JSON.parse(body.toString('utf8')) as StripeEvent;
  if (!event.id || !event.type || !event.data?.object?.id) throw new Error('Stripe webhook payload is invalid.');
  return event;
};
