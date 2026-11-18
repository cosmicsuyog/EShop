'use client';

import Link from 'next/link';
import { Flag, MessageSquare, PenLine, Pencil, ThumbsUp, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { StarRating } from './ProductRatingBreakdown';
import { reviewsApi } from '../../lib/api/reviews';

type Review = { id: string; displayName?: string; authorName?: string; rating: number; title: string | null; body: string; createdAt: string; verifiedPurchase: boolean; helpfulCount?: number; viewerHasVoted?: boolean; userId?: string };
type Summary = { average: number; count: number; distribution: number[] };

const dateFormatter = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

function ReviewCard({ review, slug, viewerUserId, onDelete, onHelpful, onReport }: { review: Review; slug: string; viewerUserId: string | null; onDelete: (id: string) => void; onHelpful: (review: Review) => void; onReport: (id: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const long = review.body.length > 420;
  return <article className="product-review-card">
    <div className="review-card-author"><span className="review-avatar" aria-hidden="true">{(review.displayName ?? review.authorName ?? 'C').slice(0, 1).toUpperCase()}</span><strong>{review.displayName ?? review.authorName ?? 'Customer'}</strong></div>
    <div className="review-card-rating"><StarRating value={review.rating} count={1} /><strong>{review.title}</strong></div>
    <p className="review-card-date">Reviewed on {dateFormatter.format(new Date(review.createdAt))}</p>
    {review.verifiedPurchase && <span className="product-review-verified">Verified Purchase</span>}
    <p className={expanded || !long ? 'review-body' : 'review-body is-clamped'}>{review.body}</p>
    {long && <button className="review-read-more" type="button" onClick={() => setExpanded((value) => !value)}>{expanded ? 'Show less' : 'Read more'}</button>}
    {(review.helpfulCount ?? 0) > 0 && <p className="review-helpful-count">{review.helpfulCount} people found this helpful</p>}
    <div className="review-card-actions"><button aria-pressed={review.viewerHasVoted ?? false} className={review.viewerHasVoted ? 'is-voted' : ''} type="button" onClick={() => onHelpful(review)}><ThumbsUp aria-hidden="true" /> Helpful</button>{viewerUserId !== review.userId && <button type="button" onClick={() => onReport(review.id)}><Flag aria-hidden="true" /> Report</button>}</div>
    {viewerUserId && viewerUserId === review.userId && <div className="review-owner-actions"><Link href={`/product/${encodeURIComponent(slug)}/review`}><Pencil aria-hidden="true" /> Edit</Link><button type="button" onClick={() => { if (window.confirm('Delete your review?')) onDelete(review.id); }}><Trash2 aria-hidden="true" /> Delete</button></div>}
  </article>;
}

export function ProductReviews({ productId, slug, initialItems, initialSummary, initialMyReview }: { productId: string; slug: string; initialItems: Review[]; initialSummary: Summary; initialMyReview?: Review | null }) {
  const [items, setItems] = useState(initialItems);
  const [summary, setSummary] = useState(initialSummary);
  const [sort, setSort] = useState<'recent' | 'helpful'>('recent');
  const [rating, setRating] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [viewerUserId, setViewerUserId] = useState<string | null>(null);

  const [hasMore, setHasMore] = useState(initialItems.length >= 10);
  const [myReview, setMyReview] = useState(initialMyReview);
  const [loading, setLoading] = useState(false);
  const requestVersion = useRef(0);
  const loadReviews = async (nextPage = 1, replace = true, nextSort = sort, nextRating = rating) => {
    const version = ++requestVersion.current;
    setLoading(true);
    try {
      const data = await reviewsApi.list(productId, { sort: nextSort, page: nextPage, limit: 10, ...(nextRating ? { rating: nextRating } : {}) });
      if (version !== requestVersion.current) return;
      setItems(current => replace ? data.items : [...current, ...data.items]);
      setSummary(data.summary); setPage(nextPage); setViewerUserId(data.viewerUserId); setMyReview(data.myReview);
      setHasMore(nextPage < data.pagination.totalPages);
      const url = new URL(window.location.href);
      url.searchParams.set('sort', nextSort);
      if (nextRating) url.searchParams.set('rating', String(nextRating)); else url.searchParams.delete('rating');
      window.history.replaceState(null, '', url);
    } catch { toast.error('Could not load reviews. Please try again.'); }
    finally { if (version === requestVersion.current) setLoading(false); }
  };
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextSort = params.get('sort') === 'helpful' ? 'helpful' : 'recent';
    const value = Number(params.get('rating'));
    const nextRating = value >= 1 && value <= 5 ? value : null;
    setSort(nextSort); setRating(nextRating); void loadReviews(1, true, nextSort, nextRating);
  }, [productId]);
  const toggleRating = (value: number) => { const nextRating = rating === value ? null : value; setRating(nextRating); setPage(1); loadReviews(1, true, sort, nextRating); };
  const deleteReview = async (id: string) => { try { await reviewsApi.delete(id); toast.success('Review deleted'); loadReviews(1, true); } catch { toast.error('Could not delete the review.'); } };
  const toggleHelpful = async (review: Review) => { const previous = review.viewerHasVoted ?? false; setItems((current) => current.map((item) => item.id === review.id ? { ...item, viewerHasVoted: !previous, helpfulCount: Math.max(0, (item.helpfulCount ?? 0) + (previous ? -1 : 1)) } : item)); try { await reviewsApi.helpful(review.id, !previous); } catch { setItems((current) => current.map((item) => item.id === review.id ? { ...item, viewerHasVoted: previous, helpfulCount: review.helpfulCount } : item)); toast.error('Sign in to vote helpful.'); } };
  const reportReview = async (id: string) => { const reason = window.prompt('Reason: SPAM, OFFENSIVE, FAKE, IRRELEVANT or OTHER', 'OTHER'); if (!reason) return; try { await reviewsApi.report(id, reason); toast.success('Thanks for helping keep reviews useful.'); } catch { toast.error('Could not report this review.'); } };
const writeLabel = myReview?.id ? 'Edit your review' : 'Write a product review';
  return <section className="product-reviews-section product-reviews-amazon" id="reviews" aria-labelledby="product-reviews-title">
    <aside className="product-reviews-sidebar"><h2 id="product-reviews-title">Customer reviews</h2>{summary.count > 0 ? <><div className="reviews-average"><StarRating value={summary.average} count={summary.count} size="lg" /><strong>{summary.average.toFixed(1)} out of 5</strong><span>{summary.count.toLocaleString()} global ratings</span></div><div className="reviews-histogram">{[5,4,3,2,1].map((value) => { const count = summary.distribution[value - 1] ?? 0; const percentage = summary.count ? Math.round((count / summary.count) * 100) : 0; const active = rating === value; return <button aria-label={`Show ${value} star reviews, ${percentage} percent`} aria-pressed={active} className={active ? 'is-active' : ''} key={value} type="button" onClick={() => toggleRating(value)}><span>{value} star</span><i><b style={{ width: `${percentage}%` }} /></i><span>{percentage}%</span></button>; })}</div></> : <p className="reviews-no-rating">No ratings yet</p>}<div className="reviews-write"><h3>Review this product</h3><p>Share your thoughts with other customers</p><Link href={`/product/${encodeURIComponent(slug)}/review`}><PenLine aria-hidden="true" /> {writeLabel}</Link></div></aside>
    <div className="product-reviews-results"><div className="reviews-results-header"><h2>Top reviews <span className="review-result-count">{summary.count} reviews</span></h2><label htmlFor="review-sort">Sort by<select id="review-sort" value={sort} onChange={(event) => { const next = event.target.value as 'recent' | 'helpful'; setSort(next); setPage(1); loadReviews(1, true, next, rating); }}><option value="recent">Most recent</option><option value="helpful">Most helpful</option></select></label></div>{rating && <button className="review-filter-chip" type="button" onClick={() => { setRating(null); loadReviews(1, true, sort, null); }}>{rating} star ×</button>}{items.length ? items.map((review) => <ReviewCard key={review.id} review={review} slug={slug} viewerUserId={viewerUserId} onDelete={deleteReview} onHelpful={toggleHelpful} onReport={reportReview} />) : <div className="product-review-empty"><MessageSquare aria-hidden="true" /><h3>{summary.count ? 'No reviews match this filter' : 'No reviews yet'}</h3><p>{summary.count ? 'Clear the filter to see all reviews.' : 'Be the first to review this product.'}</p>{summary.count > 0 && rating ? <button type="button" onClick={() => { setRating(null); loadReviews(1, true, sort, null); }}>Clear filter</button> : <Link href={`/product/${encodeURIComponent(slug)}/review`}><PenLine aria-hidden="true" /> {writeLabel}</Link>}</div>}{hasMore && <button className="reviews-more-button" disabled={loading} type="button" onClick={() => loadReviews(page + 1, false)}>{loading ? 'Loading…' : 'See more reviews'}</button>}</div>
  </section>;
}
