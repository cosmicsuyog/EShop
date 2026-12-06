import 'dotenv/config';
import { PrismaClient } from '../generated/prisma/index.js';

import { requireLocalReviewDatabase, summarizeRatings } from './review-maintenance.mjs';

requireLocalReviewDatabase();
const prisma = new PrismaClient();
try {
  const product = await prisma.products.findUniqueOrThrow({ where: { slug: 'phase5b-test-drink' }, select: { id: true, isTestData: true } });
  if (!product.isTestData) throw new Error('Sample reviews require isTestData=true.');
  const users = await prisma.users.findMany({
    where: { email: { in: ['phase5b-0@example.invalid', 'phase5b-1@example.invalid', 'phase5b-2@example.invalid'] } },
    orderBy: { email: 'asc' }, select: { id: true, name: true },
  });
  if (users.length !== 3) throw new Error('Phase 5B fixture customers required.');
  const samples = [
    ['Great everyday drink', 'Refreshing and easy to enjoy chilled.', 5],
    ['Good value', 'Tastes consistent and arrived well packed.', 4],
    ['Nice flavour', 'A reliable choice for a quick cold drink.', 3],
  ];
  for (const [index, user] of users.entries()) {
    const [title, body, rating] = samples[index];
    await prisma.review.upsert({
      where: { productId_userId: { productId: product.id, userId: user.id } },
      update: { title, body, rating, displayName: user.name },
      create: { productId: product.id, userId: user.id, title, body, rating, displayName: user.name },
    });
  }
  const reviews = await prisma.review.findMany({ where: { productId: product.id, status: 'PUBLISHED' }, select: { rating: true } });
  await prisma.products.update({ where: { id: product.id }, data: summarizeRatings(reviews) });
  console.log(`Seeded ${users.length} idempotent reviews for ${product.id}.`);
} finally {
  await prisma.$disconnect();
}
