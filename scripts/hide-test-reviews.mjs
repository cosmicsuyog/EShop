import 'dotenv/config';
import { PrismaClient } from '../generated/prisma/index.js';
import { requireLocalReviewDatabase, summarizeRatings } from './review-maintenance.mjs';

requireLocalReviewDatabase();
const args = process.argv.slice(2);
if (args.length > 1 || args.some(arg => !['--dry-run', '--apply'].includes(arg))) {
  throw new Error('Use --dry-run (default) or --apply.');
}
const apply = args.includes('--apply');
const db = new PrismaClient();
try {
  await db.$transaction(async tx => {
    const rows = await tx.review.findMany({
      where: { user: { email: { endsWith: '@example.invalid', mode: 'insensitive' } } },
      select: { id: true, productId: true, rating: true, status: true, user: { select: { email: true } }, product: { select: { slug: true } } },
      orderBy: { createdAt: 'asc' },
    });
    console.table(rows.map(row => ({ id: row.id, product: row.product.slug, email: row.user.email, rating: row.rating, status: row.status })));
    for (const productId of new Set(rows.filter(row => row.status !== 'HIDDEN').map(row => row.productId))) {
      const candidates = rows.filter(row => row.productId === productId).map(row => row.id);
      const product = await tx.products.findUniqueOrThrow({ where: { id: productId }, select: { slug: true, ratingCount: true, ratingAverage: true, ratingDistribution: true } });
      const remaining = await tx.review.findMany({ where: { productId, status: 'PUBLISHED', id: { notIn: candidates } }, select: { rating: true } });
      const summary = summarizeRatings(remaining);
      console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', before: product, after: summary }));
      if (apply) {
        await tx.review.updateMany({ where: { productId, id: { in: candidates }, status: { not: 'HIDDEN' } }, data: { status: 'HIDDEN' } });
        await tx.products.update({ where: { id: productId }, data: summary });
      }
    }
  });
} finally { await db.$disconnect(); }
