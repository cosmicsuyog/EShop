'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Camera, LoaderCircle, PenLine, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useAuth } from '../../../components/AuthProvider';
import { reviewsApi } from '../../../../lib/api/reviews';
import { reviewInputSchema, type ReviewInput } from '@packages/types/review.schema';
import { StarPicker } from '../../../components/StarPicker';

type ExistingReview = Partial<ReviewInput> & { id?: string };

export default function ReviewForm({ slug, productId, existingReview }: { slug: string; productId: string; existingReview: unknown }) {
  const router = useRouter();
  const { user, status } = useAuth();
  const existing = (existingReview && typeof existingReview === 'object' ? existingReview : null) as ExistingReview | null;
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [ratingTouched, setRatingTouched] = useState(Boolean(existing?.rating));
  const editMode = Boolean(existing?.id);
  const { register, handleSubmit, setError, setValue, reset, formState: { errors, isValid }, watch } = useForm<ReviewInput>({ resolver: zodResolver(reviewInputSchema), mode: 'onChange', defaultValues: { rating: existing?.rating ?? 0, title: existing?.title ?? '', body: existing?.body ?? '', displayName: existing?.displayName ?? '', images: [] } });
  useEffect(() => { if (!existing?.displayName && user?.name) reset((current) => ({ ...current, displayName: user.name })); }, [existing?.displayName, reset, user?.name]);
  useEffect(() => { if (status === 'unauthenticated') router.replace(`/login?returnUrl=${encodeURIComponent(`/product/${slug}/review`)}`); }, [router, slug, status]);
  const bodyLength = watch('body')?.length ?? 0;
  const canSubmit = rating > 0 && isValid && !submitting && status !== 'loading';
  const fileHint = useMemo(() => files.length ? `${files.length} photo${files.length === 1 ? '' : 's'} selected` : 'Photo upload coming soon', [files.length]);

  const onSubmit = async (values: ReviewInput) => {
    if (!rating) { setError('rating' as keyof ReviewInput, { message: 'Choose a rating.' }); return; }
    if (!user) { router.push(`/login?returnUrl=${encodeURIComponent(`/product/${slug}/review`)}`); return; }
    setSubmitting(true);
    try {
      const payload = { ...values, rating, images: [] };
      if (editMode && existing?.id) await reviewsApi.update(existing.id, payload);
      else await reviewsApi.create(productId, payload);
      toast.success('Thanks for your review');
      router.push(`/product/${encodeURIComponent(slug)}#reviews`);
      router.refresh();
    } catch (error: unknown) {
      const response = (error as { response?: { status?: number; data?: { message?: string } } }).response;
      if (response?.status === 401) router.push(`/login?returnUrl=${encodeURIComponent(`/product/${slug}/review`)}`);
      else if (response?.status === 409) toast.error('You already reviewed this product.');
      else if (response?.status === 429) toast.error('Too many reviews, try again later');
      else if (response?.status === 400) toast.error(response.data?.message ?? 'Check the review fields.');
      else toast.error('We could not save your review. Please try again.');
    } finally { setSubmitting(false); }
  };

  const validateFile = (file: File) => ['image/png', 'image/jpeg', 'image/webp'].includes(file.type) && file.size <= 5 * 1024 * 1024;
  return (
    <form className="review-form" onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="review-form-section"><h2>{editMode ? 'Edit your review' : 'Rate this item'}</h2><StarPicker value={rating} onChange={(value) => { setRatingTouched(true); setRating(value); setValue('rating', value, { shouldValidate: true, shouldDirty: true }); }} />{ratingTouched && !rating && <p className="review-field-error">Choose a rating to continue.</p>}</div>
      <label htmlFor="review-body">Write a review</label><textarea id="review-body" maxLength={2000} placeholder="What should other customers know?" {...register('body')} aria-invalid={Boolean(errors.body)} aria-describedby={errors.body ? 'review-body-error' : undefined} /><div className="review-field-hint">At least 10 characters</div><div className="review-counter">{bodyLength}/2000</div>{errors.body && <p id="review-body-error" className="review-field-error">{errors.body.message}</p>}
      {/* TODO Phase 4: connect selected files to the ImageKit upload endpoint. */}
      <div className="review-photo-dropzone" aria-disabled="true"><Camera aria-hidden="true" /><span>{fileHint}</span><small>PNG, JPEG or WebP, up to 5 MiB each</small><input type="file" accept="image/png,image/jpeg,image/webp" multiple disabled onChange={(event) => setFiles(Array.from(event.target.files ?? []).filter(validateFile).slice(0, 5))} />{files.length > 0 && <div className="review-photo-list">{files.map((file) => <button type="button" key={file.name} aria-label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((item) => item !== file))}><span>{file.name}</span><X aria-hidden="true" /></button>)}</div>}</div>
      <label htmlFor="review-title">Title your review</label><span className="review-field-hint">Summarize your experience in a few words.</span><input id="review-title" {...register('title')} aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? 'review-title-error' : undefined} />{errors.title && <p id="review-title-error" className="review-field-error">{errors.title.message}</p>}
      <label htmlFor="review-name">What’s your public name?</label><input id="review-name" {...register('displayName')} aria-invalid={Boolean(errors.displayName)} />{errors.displayName && <p className="review-field-error">{errors.displayName.message}</p>}
      <button className="review-submit-button" disabled={!canSubmit} type="submit">{submitting ? <LoaderCircle className="review-spinner" aria-hidden="true" /> : <PenLine aria-hidden="true" />} {editMode ? 'Save review' : 'Submit review'}</button>
      {editMode && existing?.id && <button className="review-delete-button" type="button" onClick={async () => { if (!window.confirm('Delete your review?')) return; if (!existing?.id) return; await reviewsApi.delete(existing.id); toast.success('Review deleted'); router.push(`/product/${encodeURIComponent(slug)}#reviews`); }}>Delete review</button>}
    </form>
  );
}
