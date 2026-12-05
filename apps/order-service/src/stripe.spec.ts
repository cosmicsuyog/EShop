import crypto from 'node:crypto';
import { verifyStripeEvent } from './stripe';

describe('Stripe order webhook signature', () => {
  const oldSecret = process.env.ORDER_STRIPE_WEBHOOK_SECRET;
  afterEach(() => { process.env.ORDER_STRIPE_WEBHOOK_SECRET = oldSecret; });
  it('accepts only a timely signature over the exact raw body', () => {
    process.env.ORDER_STRIPE_WEBHOOK_SECRET = 'whsec_test';
    const body = Buffer.from(JSON.stringify({ id: 'evt_test', type: 'checkout.session.completed', data: { object: { id: 'cs_test' } } }));
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = crypto.createHmac('sha256', 'whsec_test').update(`${timestamp}.${body}`).digest('hex');
    expect(verifyStripeEvent(body, `t=${timestamp},v1=${signature}`).id).toBe('evt_test');
    expect(() => verifyStripeEvent(Buffer.from(`${body.toString()} `), `t=${timestamp},v1=${signature}`)).toThrow('signature');
    expect(() => verifyStripeEvent(body, `t=${timestamp - 600},v1=${signature}`)).toThrow('timestamp');
  });
});
