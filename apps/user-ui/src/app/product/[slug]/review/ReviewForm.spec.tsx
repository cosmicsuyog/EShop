/** @jest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ReviewForm from './ReviewForm';
import { reviewsApi } from '../../../../lib/api/reviews';

const push = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: jest.fn(), refresh: jest.fn() }) }));
jest.mock('../../../components/AuthProvider', () => ({ useAuth: () => ({ user: { name: 'Customer' }, status: 'authenticated' }) }));
jest.mock('../../../../lib/api/reviews', () => ({ reviewsApi: { create: jest.fn().mockResolvedValue({}), update: jest.fn(), delete: jest.fn() } }));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
afterEach(() => { cleanup(); jest.clearAllMocks(); });

it('validates the selected rating with the text fields and submits it', async () => {
  render(<ReviewForm productId="product" slug="phase5b-test-drink" existingReview={null} />);
  const submit = screen.getByRole('button', { name: 'Submit review' }) as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Write a review'), { target: { value: 'A detailed customer review.' } });
  fireEvent.change(screen.getByLabelText('Title your review'), { target: { value: 'Good product' } });
  expect(submit.disabled).toBe(true);
  fireEvent.click(screen.getAllByRole('radio')[4]);
  await waitFor(() => expect(submit.disabled).toBe(false));
  fireEvent.click(submit);
  await waitFor(() => expect(reviewsApi.create).toHaveBeenCalledWith('product', expect.objectContaining({ rating: 5, title: 'Good product', displayName: 'Customer' })));
  expect(push).toHaveBeenCalledWith('/product/phase5b-test-drink#reviews');
});
