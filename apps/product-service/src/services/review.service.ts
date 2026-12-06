import prisma from '@packages/libs/prisma/index.js';
import type { Prisma } from '@packages/libs/prisma/index.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@packages/error-handler/index.js';
import type { ReviewInput } from '@packages/types/review.schema.js';

const stripMarkup = (value: string) => Array.from(value.replace(/<[^>]*>/g, '')).filter(character => character.charCodeAt(0) >= 32).join('').trim();

export function calculateRatingSummary(ratings: number[]) {
  const distribution = [1, 2, 3, 4, 5].map((rating) => ratings.filter((value) => value === rating).length);
  return {
    average: ratings.length === 0 ? 0 : ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length,
    count: ratings.length,
    distribution,
  };
}

const assertObjectId = (value: string, label: string) => {
  if (!/^[a-f\d]{24}$/i.test(value)) throw new ValidationError(`${label} is invalid.`);
};

export const assertReviewOwner = (reviewUserId: string, userId: string) => {
  if (reviewUserId !== userId) throw new ForbiddenError('You can only manage your own review.');
};

async function refreshProductRating(tx: Prisma.TransactionClient, productId: string) {
  const reviews = await tx.review.findMany({ where: { productId, status: 'PUBLISHED' }, select: { rating: true } });
  const { average, count, distribution } = calculateRatingSummary(reviews.map((review) => review.rating));
  await tx.products.update({ where: { id: productId }, data: { ratingAverage: average, ratingCount: count, ratingDistribution: distribution, rattings: average } });
  return { average, count, distribution };
}

export async function listProductReviews(productId: string, options: { sort: 'recent' | 'helpful'; rating?: number; page: number; limit: number; userId?: string }) {
  assertObjectId(productId, 'Product ID');
  const product = await prisma.products.findUnique({ where: { id: productId }, select: { id: true } });
  if (!product) throw new NotFoundError('Product not found.');
  const where = { productId, status: 'PUBLISHED' as const, ...(options.rating ? { rating: options.rating } : {}) };
  const [items, total, summary, myReview] = await Promise.all([
    prisma.review.findMany({ where, orderBy: options.sort === 'helpful' ? { helpfulCount: 'desc' } : { createdAt: 'desc' }, skip: (options.page - 1) * options.limit, take: options.limit }),
    prisma.review.count({ where }),
    prisma.products.findUnique({ where: { id: productId }, select: { ratingAverage: true, ratingCount: true, ratingDistribution: true } }),
    options.userId ? prisma.review.findUnique({ where: { productId_userId: { productId, userId: options.userId } } }) : Promise.resolve(null),
  ]);
  const votedIds = options.userId ? new Set((await prisma.reviewHelpfulVote.findMany({ where: { userId: options.userId, reviewId: { in: items.map((item) => item.id) } }, select: { reviewId: true } })).map((vote) => vote.reviewId)) : new Set<string>();
  const responseItems = items.map((item) => ({ ...item, viewerHasVoted: votedIds.has(item.id) }));
  const distribution = summary?.ratingDistribution?.length === 5 ? summary.ratingDistribution : [0, 0, 0, 0, 0];
  const viewerUserId = options.userId ?? null;
  return { items: responseItems, total, myReview, viewerUserId, summary: { average: summary?.ratingAverage ?? 0, count: summary?.ratingCount ?? 0, distribution } };
}

export async function toggleHelpfulVote(reviewId: string, userId: string, voted?: boolean) {
  assertObjectId(reviewId, 'Review ID');
  return prisma.$transaction(async (tx) => {
    const review = await tx.review.findUnique({ where: { id: reviewId, status: 'PUBLISHED', product: { isDeleted: false } }, select: { id: true, userId: true, helpfulCount: true } });
    if (!review) throw new NotFoundError('Review not found.');
    if (review.userId === userId) throw new ValidationError('You cannot vote on your own review.');
    const existing = await tx.reviewHelpfulVote.findUnique({ where: { reviewId_userId: { reviewId, userId } } });
    if (voted !== undefined && Boolean(existing) === voted) return { voted, helpfulCount: review.helpfulCount };
    if (existing) {
      await tx.reviewHelpfulVote.delete({ where: { id: existing.id } });
      const updated = await tx.review.update({ where: { id: reviewId }, data: { helpfulCount: { decrement: 1 } }, select: { helpfulCount: true } });
      return { voted: false, helpfulCount: Math.max(0, updated.helpfulCount) };
    }
    await tx.reviewHelpfulVote.create({ data: { reviewId, userId } });
    const updated = await tx.review.update({ where: { id: reviewId }, data: { helpfulCount: { increment: 1 } }, select: { helpfulCount: true } });
    return { voted: true, helpfulCount: updated.helpfulCount };
  });
}

export async function reportReview(reviewId: string, userId: string, reason: 'SPAM' | 'OFFENSIVE' | 'FAKE' | 'IRRELEVANT' | 'OTHER', note?: string) {
  assertObjectId(reviewId, 'Review ID');
  return prisma.$transaction(async (tx) => {
    const review = await tx.review.findUnique({ where: { id: reviewId, status: 'PUBLISHED', product: { isDeleted: false } }, select: { id: true, userId: true, productId: true } });
    if (!review) throw new NotFoundError('Review not found.');
    if (review.userId === userId) throw new ValidationError('You cannot report your own review.');
    try { await tx.reviewReport.create({ data: { reviewId, userId, reason, note: note?.trim() || null } }); }
    catch (error) { if ((error as { code?: string }).code === 'P2002') throw new ConflictError('You have already reported this review.'); throw error; }
    const reportCount = await tx.reviewReport.count({ where: { reviewId } });
    if (reportCount >= 3) {
      await tx.review.update({ where: { id: reviewId }, data: { status: 'HIDDEN' } });
      await refreshProductRating(tx, review.productId);
    }
    return { reported: true };
  });
}

export async function createProductReview(productId: string, userId: string, input: ReviewInput) {
  assertObjectId(productId, 'Product ID');
  const product = await prisma.products.findUnique({ where: { id: productId }, select: { id: true, shops: { select: { sellerId: true } } } });
  if (!product) throw new NotFoundError('Product not found.');
  const user = await prisma.users.findUnique({ where: { id: userId }, select: { email: true, role: true } });
  if (user && product.shops.sellerId) {
    const seller = await prisma.sellers.findUnique({ where: { email: user.email }, select: { id: true } });
    if (seller?.id === product.shops.sellerId) throw new ValidationError('You cannot review your own product.');
  }
  const existing = await prisma.review.findUnique({ where: { productId_userId: { productId, userId } }, select: { id: true } });
  if (existing) throw new ConflictError('You have already reviewed this product.');
  return prisma.$transaction(async (tx) => {
    const review = await tx.review.create({ data: { productId, userId, rating: input.rating, title: stripMarkup(input.title), body: stripMarkup(input.body), displayName: stripMarkup(input.displayName), images: input.images, verifiedPurchase: false } });
    const summary = await refreshProductRating(tx, productId);
    return { review, summary };
  });
}

export async function updateProductReview(reviewId: string, userId: string, input: ReviewInput) {
  assertObjectId(reviewId, 'Review ID');
  const current = await prisma.review.findUnique({ where: { id: reviewId }, select: { id: true, userId: true, productId: true, status: true } });
  if (!current || (current.status === 'HIDDEN' && current.userId !== userId)) throw new NotFoundError('Review not found.');
  assertReviewOwner(current.userId, userId);
  return prisma.$transaction(async (tx) => {
    const review = await tx.review.update({ where: { id: reviewId }, data: { rating: input.rating, title: stripMarkup(input.title), body: stripMarkup(input.body), displayName: stripMarkup(input.displayName), images: input.images } });
    const summary = await refreshProductRating(tx, current.productId);
    return { review, summary };
  });
}

export async function deleteProductReview(reviewId: string, userId: string) {
  assertObjectId(reviewId, 'Review ID');
  const current = await prisma.review.findUnique({ where: { id: reviewId }, select: { id: true, userId: true, productId: true, status: true } });
  if (!current || (current.status === 'HIDDEN' && current.userId !== userId)) throw new NotFoundError('Review not found.');
  assertReviewOwner(current.userId, userId);
  return prisma.$transaction(async (tx) => {
    await tx.reviewHelpfulVote.deleteMany({ where: { reviewId } });
    await tx.reviewReport.deleteMany({ where: { reviewId } });
    await tx.review.delete({ where: { id: reviewId } });
    return refreshProductRating(tx, current.productId);
  });
}
