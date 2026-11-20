/** @jest-environment jsdom */
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import ProductImages from './ProductImages';
jest.mock('next/image', () => ({ __esModule: true, default: ({ fill, unoptimized, ...props }: { fill?: boolean; unoptimized?: boolean; src: string; alt: string }) => {
  void fill; void unoptimized;
  // Native image makes gallery selection observable without Next's image loader.
  return <img {...props} alt={props.alt} />;
} }));
beforeEach(() => { window.matchMedia = jest.fn().mockReturnValue({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() }); });
afterEach(cleanup);
const images = [{ url: 'https://ik.imagekit.io/test/one.jpg' }, { url: 'https://ik.imagekit.io/test/two.jpg' }];
it('hides thumbnails for one image', () => {
  render(<ProductImages images={images.slice(0, 1)} title="Product" fallbackLabel="P" variant="detail" />);
  expect(screen.queryByLabelText('Product images')).toBeNull();
});
it('renders a neutral accessible placeholder when no image exists', () => {
  render(<ProductImages images={[]} title="Product" fallbackLabel="P" variant="detail" />);
  expect(screen.getByRole('img', { name: 'Product: No image available' })).toBeTruthy();
  expect(screen.getByText('No image available')).toBeTruthy();
});
it('switches thumbnails with click and hover and swipes on mobile', () => {
  const { container } = render(<ProductImages images={images} title="Product" fallbackLabel="P" variant="detail" />);
  fireEvent.click(screen.getByLabelText('Show product image 2'));
  expect(screen.getByAltText('Product').getAttribute('src')).toContain('two.jpg');
  fireEvent.mouseEnter(screen.getByLabelText('Show product image 1'));
  expect(screen.getByAltText('Product').getAttribute('src')).toContain('one.jpg');
  const gallery = container.querySelector('.product-image-gallery');
  if (!gallery) throw new Error('Gallery did not render');
  fireEvent.touchStart(gallery, { touches: [{ clientX: 220 }] });
  fireEvent.touchEnd(gallery, { changedTouches: [{ clientX: 80 }] });
  expect(screen.getByAltText('Product').getAttribute('src')).toContain('two.jpg');
  expect(screen.getByAltText('Product').getAttribute('src')).toContain('tr=w-800');
});
it('distinguishes a network error from an empty gallery and retries the same photo', () => {
  const { container } = render(<ProductImages images={images.slice(0, 1)} title="Product" fallbackLabel="P" variant="detail" />);
  fireEvent.error(screen.getByAltText('Product'));
  expect(container.querySelector('[data-state="error"]')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Retry image' }));
  expect(screen.getByAltText('Product').getAttribute('src')).toContain('one.jpg');
});
