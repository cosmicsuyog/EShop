import 'dotenv/config';
import { PrismaClient } from '../generated/prisma/index.js';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fs from 'node:fs/promises';

export const fixtureFile = join(tmpdir(), 'eshop-phase5b-fixtures.json');
export async function fixtures() {
  const url = new URL(process.env.DATABASE_URL ?? '');
  if (url.hostname !== '127.0.0.1' || url.port !== '27018' || url.pathname !== '/eshop_development') throw new Error('Local test database required');
  const db = new PrismaClient();
  try {
    let saved;
    try { saved = JSON.parse(await fs.readFile(fixtureFile, 'utf8')); } catch { saved = { password: randomBytes(24).toString('hex') }; }
    const password = await bcrypt.hash(saved.password, 10);
    const users = [];
    for (let i = 0; i < 16; i++) {
      const email = `phase5b-${i}@example.invalid`;
      users.push(await db.users.upsert({ where: { email }, update: { password }, create: { email, password, name: `Test customer ${i}`, googleId: `phase5b-${i}`, following: [] } }));
    }
    const seller = await db.sellers.upsert({ where: { email: users[15].email }, update: { password }, create: { email: users[15].email, password, name: 'Phase 5B test seller', phone_number: '0000000000', country: 'India' } });
    const shop = await db.shops.upsert({ where: { sellerId: seller.id }, update: {}, create: { sellerId: seller.id, name: 'Phase 5B test shop', category: 'Beverages' } });
    const existing = await db.products.findUnique({ where: { slug: 'phase5b-test-drink' } });
    if (existing && (!existing.isTestData || existing.shopId !== shop.id)) throw new Error('Fixture slug belongs to a non-fixture product');
    const product = await db.products.upsert({ where: { slug: 'phase5b-test-drink' }, update: {}, create: { title: 'Phase 5B test drink', slug: 'phase5b-test-drink', category: 'Beverages', subcategory: 'Soft Drinks', short_description: 'A test drink for local integration checks.', detailed_description: 'Only used for local automated tests.', stock: 10, sale_price: 15, regular_price: 20, shopId: shop.id, isTestData: true } });
    const result = { password: saved.password, users: users.map(({ id, email, name }) => ({ id, email, name })), productId: product.id, slug: product.slug, sellerId: seller.id, shopId: shop.id };
    await fs.writeFile(fixtureFile, JSON.stringify(result), { mode: 0o600 });
    return result;
  } finally { await db.$disconnect(); }
}
