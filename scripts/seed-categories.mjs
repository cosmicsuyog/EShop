import 'dotenv/config';
import { PrismaClient } from '../generated/prisma/index.js';

const url = process.env.DATABASE_URL ?? '';
if (!url.includes('127.0.0.1:27018') || !url.includes('eshop_development') || !url.includes('replicaSet=eshop-dev')) {
  throw new Error('Refusing to clean category fixtures outside the local database.');
}

const prisma = new PrismaClient();
try {
  const shop = await prisma.shops.findFirst({
    where: { sellerId: { not: null }, name: 'E2E Seller A Shop' },
    select: { id: true },
  });
  if (!shop) throw new Error('E2E shop is missing; run node scripts/seed-e2e-fixtures.mjs first.');

  const seeded = await prisma.products.findMany({
    where: { shopId: shop.id, slug: { startsWith: 'category-seed-' } },
    select: { id: true },
  });
  const before = seeded.length;
  if (seeded.length > 0) {
    const ids = seeded.map(({ id }) => id);
    await prisma.images.deleteMany({ where: { productId: { in: ids } } });
    await prisma.products.deleteMany({ where: { id: { in: ids } } });
  }
  const after = await prisma.products.count({ where: { shopId: shop.id, slug: { startsWith: 'category-seed-' } } });
  console.log(JSON.stringify({ before, after, removed: before - after, message: 'Category taxonomy is now owned by Packages/types/categories.ts; no placeholder products are created.' }));
} finally {
  await prisma.$disconnect();
}
