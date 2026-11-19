/* eslint-disable @nx/enforce-module-boundaries -- this isolated test reads the local fixture database. */
import { PrismaClient } from '../../../generated/prisma/index.js';

const gateway = process.env.E2E_GATEWAY_URL ?? 'http://localhost:8000';
const password = process.env.E2E_FIXTURE_PASSWORD ?? 'local-e2e-password';
const productSlug = 'e2e-test-product';
const prisma = new PrismaClient();
let fixtureImagePayload: { fileId: string; url: string }[] = [];

type Session = { cookie: string };
const login = async (path: string, email: string): Promise<Session> => {
  const response = await fetch(`${gateway}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:3001' }, body: JSON.stringify({ email, password }) });
  if (!response.ok) throw new Error(`Fixture login failed (${response.status}): ${await response.text()}`);
  return { cookie: response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ') };
};
const sellerA = () => login('/api/login-seller', process.env.E2E_SELLER_A_EMAIL ?? 'e2e-seller-a@example.test');
const sellerB = () => login('/api/login-seller', process.env.E2E_SELLER_B_EMAIL ?? 'e2e-seller-b@example.test');
const payload = (overrides: Record<string, unknown> = {}) => ({ title: 'E2E Test Product', slug: productSlug, category: 'Beverages', subcategory: 'Soft Drinks', short_description: 'A changed fixture description with enough useful detail.', detailed_description: 'A detailed fixture description for the gateway test.', highlights: ['Fresh highlight', 'Second highlight'], attributes: [{ key: 'Volume', value: '330 ml' }], tags: ['e2e'], colors: [], sizes: [], stock: 10, sale_price: 100, regular_price: 150, images: fixtureImagePayload, ...overrides });
const put = async (id: string, session: Session | undefined, body: Record<string, unknown>) => fetch(`${gateway}/product/api/seller/products/${id}`, { method: 'PUT', headers: { 'content-type': 'application/json', origin: 'http://localhost:3001', ...(session ? { cookie: session.cookie } : {}) }, body: JSON.stringify(body) });
const post = async (session: Session, body: Record<string, unknown>) => fetch(`${gateway}/product/api/create-product`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:3001', cookie: session.cookie }, body: JSON.stringify(body) });

beforeAll(async () => {
  const health = await fetch(`${gateway}/gateway-health`);
  if (!health.ok) throw new Error(`Gateway is unavailable at ${gateway}; start local services.`);
  const product = await prisma.products.findUnique({ where: { slug: productSlug }, select: { id: true, shopId: true, isDeleted: true, images: { select: { file_id: true, url: true } } } });
  if (!product) throw new Error('E2E fixture product is missing; run node scripts/seed-e2e-fixtures.mjs');
  fixtureImagePayload = product.images.map(({ file_id: fileId, url }) => ({ fileId, url }));
  if (fixtureImagePayload.length === 0) throw new Error('E2E fixture product has no images; run node scripts/seed-e2e-fixtures.mjs to restore valid ImageKit fixtures.');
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
  it('category source returns shared taxonomy even when no product uses it', async () => {
    const categories = await (await fetch(`${gateway}/product/api/categories`)).json();
    expect(categories.categories).toEqual(['Beverages', 'Snacks', 'Groceries', 'Electronics', 'Home & Kitchen', 'Accessories', 'Kitchen', 'Personal Care', 'Home & Living', 'Fashion', 'Sports & Fitness']);
    const subcategories = await (await fetch(`${gateway}/product/api/subcategories?category=Beverages`)).json();
    expect(subcategories.subcategories).toEqual(expect.arrayContaining(['Soft Drinks', 'Juices']));
    const electronics = await (await fetch(`${gateway}/product/api/subcategories?category=Electronics`)).json();
    expect(electronics.subcategories).toContain('Accessories');
    const product = await (await fetch(`${gateway}/product/api/products/${productSlug}`)).json();
    expect(product.product).toEqual(expect.objectContaining({ category: 'Beverages', subcategory: 'Soft Drinks' }));
  });
  it('rejects unknown category paths on edit with a 400 field error', async () => {
    const response = await put(productId, await sellerA(), payload({ category: 'Unknown category', subcategory: 'Unknown subcategory' }));
    expect(response.status).toBe(400);
    expect(await response.text()).toMatch(/categor/i);
  });
  it('rejects unknown category paths on create with a 400 field error', async () => {
    const response = await post(await sellerA(), payload({ slug: 'e2e-unknown-category', category: 'Unknown category', subcategory: 'Unknown subcategory' }));
    expect(response.status).toBe(400);
    expect(await response.text()).toMatch(/categor/i);
  });
  it('seller B PUT returns 403 for a product owned by seller A', async () => { expect((await put(productId, await sellerB(), payload())).status).toBe(403); });
  it('unauthenticated PUT returns 401', async () => { expect((await put(productId, undefined, payload())).status).toBe(401); });
  it('rejects MRP below sale price with a 400 field error', async () => { const response = await put(productId, await sellerA(), payload({ sale_price: 150, regular_price: 100 })); expect(response.status).toBe(400); expect(await response.text()).toMatch(/price|MRP/i); });
  it('soft-deleted product returns 404 and is restored for cleanup', async () => {
    const session = await sellerA();
    expect((await fetch(`${gateway}/product/api/delete-product/${productId}`, { method: 'DELETE', headers: { origin: 'http://localhost:3001', cookie: session.cookie } })).status).toBe(200);
    expect((await put(productId, session, payload())).status).toBe(404);
    expect((await fetch(`${gateway}/product/api/restore-product/${productId}`, { method: 'PUT', headers: { origin: 'http://localhost:3001', cookie: session.cookie } })).status).toBe(200);
  });
  it('cleans citation markers and mid-word line breaks before public GET', async () => {
    expect((await put(productId, await sellerA(), payload({ detailed_description: 'Pepsi is refresh\ning. [1, 2]', short_description: 'A clean fixture short description with enough detail.' }))).status).toBe(200);
    const product = await (await fetch(`${gateway}/product/api/products/${productSlug}`)).json();
    expect(product.product.detailed_description).toContain('refreshing.');
    expect(product.product.detailed_description).not.toMatch(/\[\d/);
  });
  it.each([
    ['more than 5 highlights', { highlights: ['1','2','3','4','5','6'] }],
    ['more than 20 attributes', { attributes: Array.from({ length: 21 }, (_, index) => ({ key: `Key${index}`, value: 'ok' })) }],
    ['attribute key over 40 characters', { attributes: [{ key: 'k'.repeat(41), value: 'ok' }] }],
    ['attribute value over 120 characters', { attributes: [{ key: 'Volume', value: 'v'.repeat(121) }] }],
  ])('rejects %s with 400', async (_name, override) => { expect((await put(productId, await sellerA(), payload(override))).status).toBe(400); });
  it.skip('ImageKit deletion failure does not fail an edit (boundary mock unavailable through real gateway)', async () => {
    // ImageKit is an external boundary and cannot be mocked inside a real gateway process.
    expect(true).toBe(true);
  });
});
