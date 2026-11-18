import 'dotenv/config';
import { PrismaClient } from '../generated/prisma/index.js';

const url = process.env.DATABASE_URL ?? '';
if (!url.includes('127.0.0.1:27018') || !url.includes('eshop_development') || !url.includes('replicaSet=eshop-dev')) throw new Error('Refusing to seed categories outside the local database.');
const prisma = new PrismaClient();
const categories = [['Beverages', 'Soft Drinks'], ['Beverages', 'Juices'], ['Snacks', 'Chips'], ['Groceries', 'Staples'], ['Electronics', 'Accessories'], ['Home & Kitchen', 'Storage']];
try {
  const shop = await prisma.shops.findFirst({ where: { sellerId: { not: null }, name: 'E2E Seller A Shop' }, select: { id: true } });
  if (!shop) throw new Error('E2E shop is missing; run node scripts/seed-e2e-fixtures.mjs first.');
  const before = await prisma.products.count({ where: { slug: { startsWith: 'category-seed-' } } });
  for (const [category, subcategory] of categories) {
    await prisma.products.upsert({ where: { slug: `category-seed-${category.toLowerCase().replace(/[^a-z]+/g, '-')}-${subcategory.toLowerCase().replace(/[^a-z]+/g, '-')}` }, update: { category, subcategory, isDeleted: false, status: 'Active' }, create: { title: `Category seed: ${category} ${subcategory}`, slug: `category-seed-${category.toLowerCase().replace(/[^a-z]+/g, '-')}-${subcategory.toLowerCase().replace(/[^a-z]+/g, '-')}`, category, subcategory, short_description: 'Local category seed record.', detailed_description: 'Local category seed record.', stock: 1, sale_price: 1, regular_price: 1, shopId: shop.id } });
  }
  const after = await prisma.products.count({ where: { slug: { startsWith: 'category-seed-' } } });
  console.log(JSON.stringify({ before, after, expected: categories.length }));
} finally { await prisma.$disconnect(); }
