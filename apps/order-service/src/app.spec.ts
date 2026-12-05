import { request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

jest.mock('@packages/libs/prisma/index', () => ({ __esModule: true, default: {} }));
jest.mock('@packages/libs/redis/index', () => ({ __esModule: true, default: {} }));

import { createApp } from './app';

const send = (port: number, method: string, path: string, body?: string) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = request({
      hostname: '127.0.0.1', port, path, method,
      headers: body ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } : {},
    }, (res) => {
      let responseBody = '';
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => { responseBody += chunk; });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: responseBody }));
    });
    req.on('error', reject);
    req.end(body);
  });

describe('Order Service HTTP boundary', () => {
  let server: Server;
  let port: number;

  beforeAll(async () => {
    server = createApp().listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });

  it('serves its health endpoint', async () => {
    const response = await send(port, 'GET', '/health-check');
    expect(response.status).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ service: 'order-service', status: 'ok' });
  });

  it('requires a customer session before creating a payment session', async () => {
    const response = await send(port, 'POST', '/api/payment-session', '{}');
    expect(response.status).toBe(401);
  });

  it('rejects an unsigned Stripe webhook before processing it', async () => {
    const response = await send(port, 'POST', '/api/stripe-webhook', '{"id":"evt_fake"}');
    expect(response.status).toBe(400);
    expect(JSON.parse(response.body)).toEqual({ error: 'Order webhook signature is invalid.' });
  });

  it('also exposes the direct Stripe CLI webhook path', async () => {
    const response = await send(port, 'POST', '/api/create-order', '{"id":"evt_fake"}');
    expect(response.status).toBe(400);
    expect(JSON.parse(response.body)).toEqual({ error: 'Order webhook signature is invalid.' });
  });
});
