/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { ProductTileImage } from './ProductTileImage';

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />,
}));

describe('ProductTileImage', () => {
  it('renders the stored product image or an accessible placeholder', () => {
    const { rerender } = render(
      <ProductTileImage image={{ url: 'https://ik.imagekit.io/example/products/test.jpg' }} sizes="320px" title="Test product" />
    );

    expect(screen.getByAltText('Test product')).toHaveAttribute('src', 'https://ik.imagekit.io/example/products/test.jpg');

    rerender(<ProductTileImage image={undefined} sizes="320px" title="No-photo product" />);
    expect(screen.getByRole('img', { name: 'No-photo product: No image available' })).toBeInTheDocument();
  });
});
