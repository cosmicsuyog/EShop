import { request, type Server } from 'node:http';
import prisma from '@packages/libs/prisma/index.js';
import { createApp } from '../app.js';

describe('catalog query routes', () => {
  let server: Server;
  let port: number;

  beforeAll(async () => {
    server = createApp().listen(0);
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind.');
    port = address.port;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  });

  beforeEach(() => {
    jest.mocked(prisma.products.findMany).mockReset();
    jest.mocked(prisma.products.count).mockReset();
    jest.mocked(prisma.shops.findMany).mockReset();
    jest.mocked(prisma.shops.count).mockReset();
    jest.mocked(prisma.orderItems.groupBy).mockReset();
  });

  const get = (path: string) =>
    new Promise<{ statusCode: number; body: string }>((resolve, reject) => {
      const req = request({ hostname: '127.0.0.1', port, path, method: 'GET' }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (body += chunk));
        res.on('end', () => resolve({ statusCode: res.statusCode ?? 0, body }));
      });
      req.on('error', reject);
      req.end();
    });

  it('filters regular products and returns pagination', async () => {
    jest.mocked(prisma.products.findMany).mockResolvedValue([]);
    jest.mocked(prisma.products.count).mockResolvedValue(25);

    const response = await get('/api/get-filtered-products?priceRange=10,100&categories=Kitchen&colors=green&sizes=M&page=2&limit=12');
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).pagination).toEqual({ total: 25, page: 2, totalPages: 3 });
    expect(jest.mocked(prisma.products.findMany)).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ category: { in: ['Kitchen'] }, colors: { hasSome: ['green'] }, sizes: { hasSome: ['M'] }, sale_price: { gte: 10, lte: 100 } }),
      skip: 12,
      take: 12,
    }));
  });

  it('returns paginated active events separately from regular products', async () => {
    jest.mocked(prisma.products.findMany).mockResolvedValue([]);
    jest.mocked(prisma.products.count).mockResolvedValue(13);

    const response = await get('/api/get-all-events?page=2&limit=6');
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).pagination).toEqual({ total: 13, page: 2, totalPages: 3 });
    expect(JSON.parse(response.body).events).toEqual([]);
    expect(jest.mocked(prisma.products.findMany)).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ starting_date: { not: null }, isDeleted: false, status: 'Active' }),
      skip: 6,
      take: 6,
    }));
  });

  it('rejects an invalid search request', async () => {
    const response = await get('/api/search-products');
    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body).message).toContain('Search query');
  });

  it('returns top shops in descending paid sales order', async () => {
    jest.mocked(prisma.orderItems.groupBy).mockResolvedValue([
      { sellerId: 'seller-a', _sum: { subtotalCents: 1000 } },
      { sellerId: 'seller-b', _sum: { subtotalCents: 2500 } },
    ] as never);
    jest.mocked(prisma.shops.findMany).mockResolvedValue([
      { id: 'shop-a', sellerId: 'seller-a', name: 'A', category: 'Kitchen', bio: null, website: null, address: null, opening_hours: null },
      { id: 'shop-b', sellerId: 'seller-b', name: 'B', category: 'Kitchen', bio: null, website: null, address: null, opening_hours: null },
    ] as never);

    const response = await get('/api/top-shops');
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).shops.map((shop: { name: string }) => shop.name)).toEqual(['B', 'A']);
  });
});
