import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '../generated/prisma/index.js';

const dbUrl = new URL(process.env.DATABASE_URL ?? '');
if (dbUrl.protocol !== 'mongodb:' || dbUrl.host !== '127.0.0.1:27018' ||
    dbUrl.pathname !== '/eshop_development' || dbUrl.searchParams.get('replicaSet') !== 'eshop-dev') {
  throw new Error('Sample Goods seeding requires the local EShop database.');
}
const shopId = process.env.SAMPLE_GOODS_SHOP_ID;
if (!shopId || !/^[a-f\d]{24}$/i.test(shopId)) throw new Error('Set SAMPLE_GOODS_SHOP_ID to the intended local shop.');
const samples = JSON.parse(await readFile(new URL('./sample-goods.json', import.meta.url), 'utf8'));
const db = new PrismaClient();
try {
  await db.$transaction(async tx => {
    await tx.shops.findUniqueOrThrow({ where: { id: shopId }, select: { id: true } });
    for (const sample of samples) {
      await tx.products.upsert({
        where: { slug: sample.slug, shopId, brand: 'Sample Goods', tags: { has: 'demo' } },
        create: { ...sample, shopId, brand: 'Sample Goods', isTestData: true },
        update: { isTestData: true },
      });
    }
  });
} finally {
  await db.$disconnect();
}
