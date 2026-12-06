import 'dotenv/config';
import { PrismaClient } from '../generated/prisma/index.js';

const databaseUrl = process.env.DATABASE_URL ?? '';
if (!databaseUrl.includes('127.0.0.1:27018') || !databaseUrl.includes('eshop_development') || !databaseUrl.includes('replicaSet=eshop-dev')) {
  throw new Error('Refusing to inspect or migrate categories outside the local EShop database.');
}

const mapping = new Map([
  ['Beverages/Soft Drinks', ['Beverages', 'Soft Drinks']],
  ['Beverages/Juices', ['Beverages', 'Juices']],
  ['Snacks/Chips', ['Snacks', 'Chips']],
  ['Groceries/Staples', ['Groceries', 'Staples']],
  ['Electronics/Accessories', ['Electronics', 'Accessories']],
  ['Home & Kitchen/Storage', ['Home & Kitchen', 'Storage']],
  ['Accessories/Bags', ['Accessories', 'Bags']],
  ['Personal Care/Hand Care', ['Personal Care', 'Hand Care']],
  ['Home & Living/Soft Furnishings', ['Home & Living', 'Soft Furnishings']],
  ['Home & Living/Lighting', ['Home & Living', 'Lighting']],
  ['Home & Living/Drinkware', ['Home & Living', 'Drinkware']],
  ['Fashion/Bags', ['Fashion', 'Bags']],
  ['Sports & Fitness/Accessories', ['Sports & Fitness', 'Accessories']],
]);

const prisma = new PrismaClient();
try {
  const products = await prisma.products.findMany({
    where: { isDeleted: false },
    orderBy: { slug: 'asc' },
    select: { id: true, slug: true, title: true, category: true, subcategory: true },
  });
  const rows = products.map((product) => {
    const key = `${product.category}/${product.subcategory}`;
    const proposed = mapping.get(key);
    return { product: product.slug, title: product.title, old: key, proposed: proposed ? proposed.join(' / ') : null, status: proposed ? 'MAPPED' : 'UNMAPPED' };
  });
  console.table(rows);
  const unmapped = rows.filter((row) => row.status === 'UNMAPPED');
  if (process.argv.includes('--apply')) {
    const updates = rows.filter((row) => row.proposed && row.product !== 'pepsi-coke');
    for (const row of updates) {
      const [category, subcategory] = mapping.get(row.old) ?? [];
      await prisma.products.update({ where: { slug: row.product }, data: { category, subcategory } });
    }
    console.log(JSON.stringify({ applied: updates.length, skippedPepsi: rows.some((row) => row.product === 'pepsi-coke'), unmapped: unmapped.length }));
  } else {
    console.log(JSON.stringify({ dryRun: true, mapped: rows.length - unmapped.length, unmapped: unmapped.length, message: 'No rows changed. Review UNMAPPED rows, then rerun with --apply.' }));
  }
} finally { await prisma.$disconnect(); }
