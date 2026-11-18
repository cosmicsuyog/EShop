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
  const images = [
    'https://images.unsplash.com/photo-1544145945-f90425340c7e?w=900&q=80',
    'https://images.unsplash.com/photo-1622597467836-f3285f2131b8?w=900&q=80',
    'https://images.unsplash.com/photo-1621939514649-280e2aa1f44d?w=900&q=80',
    'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=900&q=80',
    'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=900&q=80',
    'https://images.unsplash.com/photo-1556911220-bff31c812dba?w=900&q=80',
  ];
  for (const [index, [category, subcategory]] of categories.entries()) {
    const slug = `category-seed-${category.toLowerCase().replace(/[^a-z]+/g, '-')}-${subcategory.toLowerCase().replace(/[^a-z]+/g, '-')}`;
    const product = await prisma.products.upsert({ where: { slug }, update: { category, subcategory, isDeleted: false, status: 'Active' }, create: { title: `Category seed: ${category} ${subcategory}`, slug, category, subcategory, short_description: 'Local category seed record.', detailed_description: 'Local category seed record.', stock: 1, sale_price: 1, regular_price: 1, shopId: shop.id } });
    await prisma.images.upsert({ where: { file_id: `category-seed-image-${index}` }, update: { url: images[index], productId: product.id, sellerId: null }, create: { file_id: `category-seed-image-${index}`, url: images[index], productId: product.id } });
  }
  const after = await prisma.products.count({ where: { slug: { startsWith: 'category-seed-' } } });
  console.log(JSON.stringify({ before, after, expected: categories.length }));
} finally { await prisma.$disconnect(); }
