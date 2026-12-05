from pathlib import Path
p=Path('apps/user-ui/src/app/components/ProductReviews.tsx');s=p.read_text().replace("import { authApi } from '../lib/authApi';", "import { reviewsApi } from '../../lib/api/reviews';")
a=s.index('  const loadReviews =');b=s.index('  const toggleRating',a)
s=s[:a]+'''  const [hasMore, setHasMore] = useState(initialItems.length >= 10);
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
''' + s[b:]
s=s.replace(', useTransition','').replace("  const [isPending, startTransition] = useTransition();\n",'').replace('  const sortInitialized = useRef(false);\n','').replace('  const hasInitialReview = Boolean(initialMyReview?.id);\n','')
s=s.replace("await authApi.delete(`/product/api/reviews/${id}`, { requireAuth: true })",'await reviewsApi.delete(id)').replace("await authApi.post(`/product/api/reviews/${review.id}/helpful`, {}, { requireAuth: true })",'await reviewsApi.helpful(review.id, !previous)').replace("await authApi.post(`/product/api/reviews/${id}/report`, { reason }, { requireAuth: true })",'await reviewsApi.report(id, reason)')
s=s.replace('hasInitialReview ?', 'myReview?.id ?').replace('items.length >= 10 &&', 'hasMore &&').replace('disabled={isPending}','disabled={loading}').replace("{isPending ? 'Loading…'", "{loading ? 'Loading…'")
p.write_text(s)
p=Path('apps/user-ui/src/app/product/[slug]/review/ReviewForm.tsx');s=p.read_text().replace("import { authApi } from '../../../lib/authApi';", "import { reviewsApi } from '../../../../lib/api/reviews';");s=s.replace("await authApi.put(`/product/api/reviews/${existing.id}`, payload, { requireAuth: true })",'await reviewsApi.update(existing.id, payload)').replace("await authApi.post(`/product/api/products/${productId}/reviews`, payload, { requireAuth: true })",'await reviewsApi.create(productId, payload)').replace("await authApi.delete(`/product/api/reviews/${existing.id}`, { requireAuth: true })",'await reviewsApi.delete(existing.id)');p.write_text(s)
