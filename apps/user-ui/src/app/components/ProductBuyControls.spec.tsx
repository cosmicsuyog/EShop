/** @jest-environment jsdom */
import { fireEvent, render, screen, cleanup, waitFor } from '@testing-library/react';
import { ProductBuyControls } from './ProductBuyControls';
import { StarRating } from './ProductRatingBreakdown';
import { toast } from 'sonner';

const addToCart = jest.fn();
const push = jest.fn();
jest.mock('./AuthProvider', () => ({ useAuth: () => ({ addToCart, status: 'authenticated' }) }));
jest.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
jest.mock('../lib/authApi', () => ({ getApiErrorMessage: () => 'Request failed' }));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
afterEach(() => { cleanup(); jest.clearAllMocks(); });

describe('product quantity', () => {
  it.each([[3, 3], [25, 10], [0, 1]])('limits stock %i to %i options', (stock, count) => {
    render(<ProductBuyControls productId="id" productSlug="slug" stock={stock} />);
    expect(screen.getAllByRole('option')).toHaveLength(count);
    expect((screen.getByRole('combobox') as HTMLSelectElement).disabled).toBe(stock === 0);
    expect((screen.getByRole('button', { name: 'Add to cart' }) as HTMLButtonElement).disabled).toBe(stock === 0);
  });
  it('submits the selected quantity', async () => {
    addToCart.mockResolvedValue(undefined);
    render(<ProductBuyControls productId="id" productSlug="slug" stock={4} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to cart' }));
    await waitFor(() => expect(addToCart).toHaveBeenCalledWith('id', 3));
  });
  it('opens the cart after Buy now succeeds', async () => {
    addToCart.mockResolvedValue(undefined);
    render(<ProductBuyControls productId="id" productSlug="slug" stock={4} />);
    fireEvent.click(screen.getByRole('button', { name: 'Buy now' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/cart'));
    expect(toast.success).toHaveBeenCalledWith('Added to your cart', expect.objectContaining({ action: expect.objectContaining({ label: 'View cart' }) }));
  });
  it.each([[401, undefined], [429, '24']])('handles HTTP %i', async (status, retry) => {
    addToCart.mockRejectedValue({ isAxiosError: true, response: { status, headers: { 'retry-after': retry } } });
    render(<ProductBuyControls productId="id" productSlug="slug" stock={4} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add to cart' }));
    if (status === 401) await waitFor(() => expect(push).toHaveBeenCalledWith('/login?returnUrl=%2Fproduct%2Fslug'));
    else await waitFor(() => expect(toast.error).toHaveBeenCalledWith("You're doing that too fast. Try again in 24 seconds"));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('StarRating', () => {
  it('does not show stars without ratings', () => {
    const { container } = render(<StarRating value={0} count={0} />);
    expect(container.querySelector('svg')).toBeNull();
  });
  it.each([[0, ['0%', '0%', '0%', '0%', '0%']], [0.5, ['50%', '0%', '0%', '0%', '0%']], [4.5, ['100%', '100%', '100%', '100%', '50%']], [5, ['100%', '100%', '100%', '100%', '100%']]])('renders %s correctly', (value, widths) => {
    const { container } = render(<StarRating value={Number(value)} count={2} />);
    expect(Array.from(container.querySelectorAll<HTMLElement>('.product-rating-star-fill')).map(element => element.style.width)).toEqual(widths);
  });
});
