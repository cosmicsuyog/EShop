import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '../generated/prisma/index.js';

const prefix = 'e2e-';
const databaseUrl = process.env.DATABASE_URL ?? '';
if (!databaseUrl.includes('127.0.0.1:27018') || !databaseUrl.includes('eshop_development') || !databaseUrl.includes('replicaSet=eshop-dev')) {
  throw new Error('Refusing to modify a non-local EShop database.');
}

const prisma = new PrismaClient();
const password = process.env.E2E_FIXTURE_PASSWORD ?? 'local-e2e-password';
const sellerAEmail = process.env.E2E_SELLER_A_EMAIL ?? 'e2e-seller-a@example.test';
const sellerBEmail = process.env.E2E_SELLER_B_EMAIL ?? 'e2e-seller-b@example.test';
const customerEmail = process.env.E2E_CUSTOMER_EMAIL ?? 'e2e-customer-c@example.test';

async function cleanup() {
  const sellers = await prisma.sellers.findMany({ where: { email: { startsWith: prefix } }, select: { id: true } });
  const shops = await prisma.shops.findMany({ where: { sellerId: { in: sellers.map(({ id }) => id) } }, select: { id: true } });
  await prisma.images.deleteMany({ where: { file_id: { startsWith: prefix } } });
  await prisma.products.deleteMany({ where: { slug: { startsWith: prefix } } });
  await prisma.shops.deleteMany({ where: { id: { in: shops.map(({ id }) => id) } } });
  await prisma.sellers.deleteMany({ where: { id: { in: sellers.map(({ id }) => id) } } });
  await prisma.users.deleteMany({ where: { email: { startsWith: prefix } } });
}

try {
  if (process.argv.includes('--cleanup')) {
    await cleanup();
    console.log('Removed only e2e fixture records.');
  } else {
    const hash = await bcrypt.hash(password, 10);
    const sellerA = await prisma.sellers.upsert({ where: { email: sellerAEmail }, update: { password: hash }, create: { email: sellerAEmail, password: hash, name: 'E2E Seller A', phone_number: '0000000001', country: 'IN' } });
    const sellerB = await prisma.sellers.upsert({ where: { email: sellerBEmail }, update: { password: hash }, create: { email: sellerBEmail, password: hash, name: 'E2E Seller B', phone_number: '0000000002', country: 'IN' } });
    const shopA = await prisma.shops.upsert({ where: { sellerId: sellerA.id }, update: { name: 'E2E Seller A Shop', category: 'Beverages' }, create: { sellerId: sellerA.id, name: 'E2E Seller A Shop', category: 'Beverages' } });
    await prisma.shops.upsert({ where: { sellerId: sellerB.id }, update: { name: 'E2E Seller B Shop', category: 'Beverages' }, create: { sellerId: sellerB.id, name: 'E2E Seller B Shop', category: 'Beverages' } });
    await prisma.users.upsert({ where: { email: customerEmail }, update: { password: hash }, create: { email: customerEmail, password: hash, name: 'E2E Customer C', following: [] } });
    const product = await prisma.products.upsert({ where: { slug: 'e2e-test-product' }, update: { shopId: shopA.id, isDeleted: false, status: 'Active', isTestData: true }, create: { title: 'E2E Test Product', slug: 'e2e-test-product', category: 'Beverages', subcategory: 'Soft Drinks', short_description: 'An isolated fixture product for local end-to-end verification.', detailed_description: 'This product is created only by the local E2E fixture script.', highlights: [], stock: 10, sale_price: 100, regular_price: 150, shopId: shopA.id, isTestData: true } });
    const imageEndpoint = (process.env.E2E_IMAGEKIT_URL_ENDPOINT ?? 'https://ik.imagekit.io/uqyhcdusj').replace(/\/+$/, '');
    const fixtureImages = [1, 2].map((index) => `${imageEndpoint}/e2e/test-product-${index}.jpg`);
    for (const [index, url] of fixtureImages.entries()) await prisma.images.upsert({ where: { file_id: `${prefix}test-product-${index + 1}` }, update: { productId: product.id, sellerId: sellerA.id, url }, create: { file_id: `${prefix}test-product-${index + 1}`, url, productId: product.id, sellerId: sellerA.id } });
    console.log(JSON.stringify({ sellerAEmail, sellerBEmail, customerEmail, password, productId: product.id, slug: product.slug }));
  }
} finally { await prisma.$disconnect(); }
