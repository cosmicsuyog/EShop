/* eslint-disable @nx/enforce-module-boundaries -- this isolated test reads the local fixture database. */
import { PrismaClient } from '../../../generated/prisma/index.js';

const gateway = process.env.E2E_GATEWAY_URL ?? 'http://localhost:8000';
const password = process.env.E2E_FIXTURE_PASSWORD ?? 'local-e2e-password';
const productSlug = 'e2e-test-product';
const prisma = new PrismaClient();

type Session = { cookie: string };
const login = async (path: string, email: string): Promise<Session> => {
  const response = await fetch(`${gateway}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:3001' }, body: JSON.stringify({ email, password }) });
  if (!response.ok) throw new Error(`Fixture login failed (${response.status}): ${await response.text()}`);
  return { cookie: response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ') };
};
const sellerA = () => login('/api/login-seller', process.env.E2E_SELLER_A_EMAIL ?? 'e2e-seller-a@example.test');
const sellerB = () => login('/api/login-seller', process.env.E2E_SELLER_B_EMAIL ?? 'e2e-seller-b@example.test');
const payload = (overrides: Record<string, unknown> = {}) => ({ title: 'E2E Test Product', slug: productSlug, category: 'Beverages', subcategory: 'Soft Drinks', short_description: 'A changed fixture description with enough useful detail.', detailed_description: 'A detailed fixture description for the gateway test.', highlights: ['Fresh highlight', 'Second highlight'], attributes: [{ key: 'Volume', value: '330 ml' }], tags: ['e2e'], colors: [], sizes: [], stock: 10, sale_price: 100, regular_price: 150, images: [], ...overrides });
const put = async (id: string, session: Session | undefined, body: Record<string, unknown>) => fetch(`${gateway}/product/api/seller/products/${id}`, { method: 'PUT', headers: { 'content-type': 'application/json', origin: 'http://localhost:3001', ...(session ? { cookie: session.cookie } : {}) }, body: JSON.stringify(body) });

beforeAll(async () => {
  const health = await fetch(`${gateway}/gateway-health`);
  if (!health.ok) throw new Error(`Gateway is unavailable at ${gateway}; start local services.`);
  const product = await prisma.products.findUnique({ where: { slug: productSlug }, select: { id: true, shopId: true, isDeleted: true } });
  if (!product) throw new Error('E2E fixture product is missing; run node scripts/seed-e2e-fixtures.mjs');
});
afterAll(async () => { await prisma.$disconnect(); });

describe('real gateway seller product editing', () => {
  let productId: string;
  beforeEach(async () => { productId = (await prisma.products.findUniqueOrThrow({ where: { slug: productSlug }, select: { id: true } })).id; const session = await sellerA(); await put(productId, session, payload()); });
  afterEach(async () => { const session = await sellerA(); await put(productId, session, payload({ highlights: [], attributes: [] })); });

  it('seller A PUT returns 200 and public GET persists changes', async () => {
    const response = await put(productId, await sellerA(), payload({ category: 'Beverages', highlights: ['One', 'Two', 'Three'], attributes: [{ key: 'Volume', value: '500 ml' }], sale_price: 110, regular_price: 150 }));
    expect(response.status).toBe(200);
    const product = await (await fetch(`${gateway}/product/api/products/${productSlug}`)).json();
    expect(product.product).toEqual(expect.objectContaining({ category: 'Beverages', highlights: ['One', 'Two', 'Three'], sale_price: 110, regular_price: 150 }));
    expect(product.product.attributes).toEqual([{ key: 'Volume', value: '500 ml' }]);
  });
  it('seller B PUT returns 403 for a product owned by seller A', async () => { expect((await put(productId, await sellerB(), payload())).status).toBe(403); });
  it('unauthenticated PUT returns 401', async () => { expect((await put(productId, undefined, payload())).status).toBe(401); });
  it('rejects MRP below sale price with a 400 field error', async () => { const response = await put(productId, await sellerA(), payload({ sale_price: 150, regular_price: 100 })); expect(response.status).toBe(400); expect(await response.text()).toMatch(/price|MRP/i); });
});
