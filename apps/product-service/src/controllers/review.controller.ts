import type { NextFunction, Request, Response } from 'express';
import { ValidationError } from '@packages/error-handler/index.js';
import { reviewInputSchema } from '@packages/types/review.schema.js';
import { createProductReview, deleteProductReview, listProductReviews, reportReview, toggleHelpfulVote, updateProductReview } from '../services/review.service.js';

const parsePage = (value: unknown, fallback: number) => {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) throw new ValidationError('Page and limit must be positive integers.');
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new ValidationError('Page and limit must be positive integers.');
  return parsed;
};

const parseReviewId = (req: Request) => {
  const id = req.params.id ?? req.params.reviewId;
  if (!id) throw new ValidationError('Review ID is required.');
  return id;
};

export const getProductReviews = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sort = req.query.sort === 'helpful' ? 'helpful' : 'recent';
    const rating = req.query.rating === undefined ? undefined : parsePage(req.query.rating, 0);
    if (rating !== undefined && (rating < 1 || rating > 5)) throw new ValidationError('Rating must be between 1 and 5.');
    const page = parsePage(req.query.page, 1);
    const limit = Math.min(parsePage(req.query.limit, 10), 50);
    const result = await listProductReviews(req.params.id, { sort, rating, page, limit, userId: req.authenticatedUser?.id });
    return res.status(200).json({ success: true, ...result, pagination: { page, limit, total: result.total, totalPages: Math.ceil(result.total / limit) } });
  } catch (error) { return next(error); }
};

export const createReview = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.authenticatedUser?.id;
    if (!userId) throw new ValidationError('Authenticated user is required.');
    const parsed = reviewInputSchema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Review data is invalid.', parsed.error.flatten());
    const result = await createProductReview(req.params.id, userId, parsed.data);
    return res.status(201).json({ success: true, ...result });
  } catch (error) { return next(error); }
};

export const updateReview = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.authenticatedUser?.id;
    if (!userId) throw new ValidationError('Authenticated user is required.');
    const parsed = reviewInputSchema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Review data is invalid.', parsed.error.flatten());
    const result = await updateProductReview(parseReviewId(req), userId, parsed.data);
    return res.status(200).json({ success: true, ...result });
  } catch (error) { return next(error); }
};

export const deleteReview = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.authenticatedUser?.id;
    if (!userId) throw new ValidationError('Authenticated user is required.');
    const summary = await deleteProductReview(parseReviewId(req), userId);
    return res.status(200).json({ success: true, summary });
  } catch (error) { return next(error); }
};

export const helpfulReview = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.authenticatedUser?.id;
    if (!userId) throw new ValidationError('Authenticated user is required.');
    if (req.body?.voted !== undefined && typeof req.body.voted !== 'boolean') throw new ValidationError('voted must be a boolean.');
    return res.status(200).json({ success: true, ...(await toggleHelpfulVote(parseReviewId(req), userId, req.body?.voted)) });
  } catch (error) { return next(error); }
};

export const reportReviewController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.authenticatedUser?.id;
    if (!userId) throw new ValidationError('Authenticated user is required.');
    const reason = req.body?.reason;
    if (!['SPAM', 'OFFENSIVE', 'FAKE', 'IRRELEVANT', 'OTHER'].includes(reason)) throw new ValidationError('A valid report reason is required.');
    if (req.body?.note !== undefined && (typeof req.body.note !== 'string' || req.body.note.length > 300)) throw new ValidationError('Report note must be 300 characters or fewer.');
    return res.status(201).json({ success: true, ...(await reportReview(parseReviewId(req), userId, reason, req.body?.note)) });
  } catch (error) { return next(error); }
};
