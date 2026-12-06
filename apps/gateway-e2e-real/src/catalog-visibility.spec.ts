import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const gateway = process.env.E2E_GATEWAY_URL ?? 'http://localhost:8000';
const fixture = 'e2e-test-product';
const get = async (route: string, base = gateway) => {
  const response = await fetch(base + '/product/api/' + route);
  expect(response.status).toBe(200);
  return response.json();
};

it('public detail by slug and ID includes the flagged fixture', async () => {
  const { product } = await get('products/' + fixture);
  expect(product).toMatchObject({ slug: fixture, isTestData: true, category: 'Beverages', subcategory: 'Soft Drinks' });
  expect((await get('products/' + product.id)).product.slug).toBe(fixture);
});

it('default discovery excludes flagged products from list and pagination', async () => {
  const result = await get('products?q=E2E%20Test%20Product');
  expect(result.products).toEqual([]);
  expect(result.pagination.total).toBe(0);
  expect((await get('get-filtered-products?limit=100')).products)
    .not.toContainEqual(expect.objectContaining({ isTestData: true }));
});

it('search suggestions exclude the fixture', async () => {
  expect((await get('search-products?q=E2E%20Test%20Product')).products).toEqual([]);
});

it('related products by category exclude the fixture', async () => {
  const { products } = await get('products?category=Beverages&limit=100');
  expect(products).not.toContainEqual(expect.objectContaining({ slug: fixture }));
});

it('category counts match active non-test products including legacy documents', async () => {
  const { PrismaClient } = await import('../../../generated/prisma/index.js');
  const db = new PrismaClient();
  try {
    const products = await db.products.findMany({
      where: { status: 'Active', isDeleted: false },
      select: { category: true, isTestData: true },
    });
    const counts: Record<string, number> = {};
    for (const product of products) {
      if (!product.isTestData) counts[product.category] = (counts[product.category] ?? 0) + 1;
    }
    const result = await get('categories');
    expect(result.categoryCounts).toEqual(counts);
    expect(result.categories.sort()).toEqual(Object.keys(counts).sort());
  } finally {
    await db.$disconnect();
  }
});

async function freePort() {
  const server = createServer();
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected a TCP port');
  await new Promise<void>(resolve => server.close(() => resolve()));
  return address.port;
}

async function startService(app: string, file: string, health: string, env: NodeJS.ProcessEnv, children: ChildProcess[]) {
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  const child = spawn(process.execPath, [resolve(__dirname, '../../', app, 'dist', file)], {
    env: { ...process.env, ...env, PORT: String(port) }, windowsHide: true, stdio: 'ignore',
  });
  children.push(child);
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw new Error(app + ' exited before health check. Build its Nx target first.');
    if (await fetch(base + health).then(r => r.ok, () => false)) return base;
    await delay(100);
  }
  throw new Error(app + ' did not respond to its health check');
}

it('SHOW_TEST_DATA=true includes the fixture through an isolated real gateway', async () => {
  const children: ChildProcess[] = [];
  try {
    const productService = await startService('product-service', 'main.cjs', '/health-check', { SHOW_TEST_DATA: 'true' }, children);
    const enabled = await startService('api-gateway', 'main.js', '/gateway-health', { PRODUCT_SERVICE_URL: productService }, children);
    const result = await get('products?q=E2E%20Test%20Product', enabled);
    expect(result.products).toContainEqual(expect.objectContaining({ slug: fixture }));
  } finally {
    for (const child of children.reverse()) child.kill();
  }
}, 30000);
