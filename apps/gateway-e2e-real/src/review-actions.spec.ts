/* eslint-disable @nx/enforce-module-boundaries -- isolated local fixture database. */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '../../../generated/prisma/index.js';

const db = new PrismaClient();
const gateway = process.env.E2E_GATEWAY_URL ?? 'http://localhost:8000';
const users: string[] = [];
const cookies: string[] = [];
let productId: string;
let reviewId: string;
let restore: (() => Promise<unknown>) | undefined;
const input = { rating: 4, title: 'Fixture review', body: 'A sufficiently detailed fixture review body.', displayName: 'Fixture customer', images: [] };
async function action(action: string, user = 1, body: unknown = { reason: 'SPAM' }, id = reviewId, method = 'POST') {
  const response = await fetch(`${gateway}/product/api/reviews/${id}${action ? '/' + action : ''}`, {
    method, headers: { 'content-type': 'application/json', cookie: cookies[user], origin: 'http://localhost:3100' },
    ...(method === 'DELETE' || body === undefined || body === null ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  console.log(`${method} review/${action || 'owner'} -> ${response.status} ${text}`);
  return { status: response.status, body: JSON.parse(text) };
}
beforeAll(async () => {
  const url = new URL(process.env.DATABASE_URL ?? '');
  if (url.hostname !== '127.0.0.1' || url.port !== '27018' || url.pathname !== '/eshop_development') throw new Error('Local fixture database required');
  const product = await db.products.findUniqueOrThrow({ where: { slug: 'e2e-test-product', isTestData: true } });
  productId = product.id;
  restore = () => db.products.update({ where: { id: productId, isTestData: true }, data: {
    isDeleted: product.isDeleted, ratingAverage: product.ratingAverage, ratingCount: product.ratingCount,
    ratingDistribution: product.ratingDistribution, rattings: product.rattings, updatedAt: product.updatedAt,
  } });
  const password = randomUUID();
  const hash = await bcrypt.hash(password, 10);
  for (let i = 0; i < 4; i++) {
    const email = `e2e-review-rules-${randomUUID()}@example.test`;
    const user = await db.users.create({ data: { email, googleId: email, password: hash, name: 'E2E review rules', following: [] } });
    users.push(user.id);
    const login = await fetch(`${gateway}/api/login-user`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
    expect(login.status).toBe(200);
    cookies.push(login.headers.getSetCookie().map(cookie => cookie.split(';')[0]).join('; '));
  }
}, 60000);
beforeEach(async () => {
  const review = await db.review.create({ data: { ...input, productId, userId: users[0] } });
  reviewId = review.id;
});
afterEach(async () => {
  if (reviewId) {
    await db.reviewHelpfulVote.deleteMany({ where: { reviewId } });
    await db.reviewReport.deleteMany({ where: { reviewId } });
    await db.review.deleteMany({ where: { id: reviewId, userId: users[0] } });
  }
  await restore?.();
});
afterAll(async () => { await restore?.(); await db.users.deleteMany({ where: { id: { in: users } } }); await db.$disconnect(); });

it.each(['report', 'helpful'])('%s hidden review returns the identical missing-review 404, even for its owner', async endpoint => {
  await db.review.update({ where: { id: reviewId }, data: { status: 'HIDDEN' } });
  const absent = await action(endpoint, 1, { reason: 'SPAM' }, '000000000000000000000001');
  expect(absent.status).toBe(404);
  for (const user of [0, 1]) {
    const hidden = await action(endpoint, user);
    expect(hidden.status).toBe(404); expect(hidden.body).toEqual(absent.body);
  }
});
it.each(['report', 'helpful'])('%s own published review returns 400', async endpoint => { expect((await action(endpoint, 0)).status).toBe(400); });
it('duplicate report returns 409', async () => { expect((await action('report')).status).toBe(201); expect((await action('report')).status).toBe(409); });
it.each([['bad reason', { reason: 'INVALID' }], ['missing reason', {}], ['missing body', null], ['bad note', { reason: 'SPAM', note: 42 }]])('%s returns 400', async (_label, body) => { expect((await action('report', 1, body)).status).toBe(400); });
it('malformed ObjectId returns 400', async () => { expect((await action('report', 1, { reason: 'SPAM' }, 'malformed')).status).toBe(400); });
it('report on a soft-deleted fixture product returns 404', async () => { await db.products.update({ where: { id: productId, isTestData: true }, data: { isDeleted: true } }); expect((await action('report')).status).toBe(404); });
it('third report hides a fixture review without a 500', async () => { for (const user of [1, 2, 3]) expect((await action('report', user)).status).toBe(201); expect((await db.review.findUniqueOrThrow({ where: { id: reviewId } })).status).toBe('HIDDEN'); });
it('hidden review owner can GET, edit without republishing, and delete; others get 404', async () => {
  await db.review.update({ where: { id: reviewId }, data: { status: 'HIDDEN' } });
  const response = await fetch(`${gateway}/product/api/products/${productId}/reviews`, { headers: { cookie: cookies[0] } });
  expect(response.status).toBe(200); expect((await response.json()).myReview.id).toBe(reviewId);
  expect((await action('', 1, input, reviewId, 'PUT')).status).toBe(404);
  expect((await action('', 1, undefined, reviewId, 'DELETE')).status).toBe(404);
  expect((await action('', 0, input, reviewId, 'PUT')).status).toBe(200);
  expect((await db.review.findUniqueOrThrow({ where: { id: reviewId } })).status).toBe('HIDDEN');
  expect((await action('', 0, undefined, reviewId, 'DELETE')).status).toBe(200);
});
it.each(['PUT', 'DELETE'])('%s missing review returns 404', async method => { expect((await action('', 0, input, '000000000000000000000001', method)).status).toBe(404); });
