import { authApi } from '../../app/lib/authApi';
import type { ReviewInput } from '@packages/types/review.schema';

export type Review = ReviewInput & {
  id: string; userId: string; createdAt: string; verifiedPurchase: boolean;
  helpfulCount: number; viewerHasVoted: boolean;
};
export type ReviewSummary = { average: number; count: number; distribution: number[] };
export type ReviewPage = {
  items: Review[]; summary: ReviewSummary; myReview: Review | null; viewerUserId: string | null;
  pagination: { page: number; limit: number; total: number; totalPages: number };
};
export const reviewPaths = {
  list: (productId: string) => `/product/api/products/${encodeURIComponent(productId)}/reviews`,
  item: (id: string) => `/product/api/reviews/${encodeURIComponent(id)}`,
};
const authenticated = { requireAuth: true };
export const reviewsApi = {
  list: async (productId: string, params: { sort?: 'recent' | 'helpful'; rating?: number; page?: number; limit?: number } = {}) =>
    (await authApi.get<ReviewPage>(reviewPaths.list(productId), { params, redirectOnAuthFailure: false })).data,
  create: async (productId: string, input: ReviewInput) =>
    (await authApi.post<{ review: Review; summary: ReviewSummary }>(reviewPaths.list(productId), input, authenticated)).data,
  update: async (id: string, input: ReviewInput) =>
    (await authApi.put<{ review: Review; summary: ReviewSummary }>(reviewPaths.item(id), input, authenticated)).data,
  delete: async (id: string) => (await authApi.delete(reviewPaths.item(id), authenticated)).data,
  helpful: async (id: string, voted: boolean) =>
    (await authApi.post<{ voted: boolean; helpfulCount: number }>(`${reviewPaths.item(id)}/helpful`, { voted }, authenticated)).data,
  report: async (id: string, reason: string) =>
    (await authApi.post(`${reviewPaths.item(id)}/report`, { reason }, authenticated)).data,
};
