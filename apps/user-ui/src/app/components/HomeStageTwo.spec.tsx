import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import HomeStageTwo, { getTickerRepeatCount } from './HomeStageTwo';

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ alt }: { alt: string }) => React.createElement('img', { alt }),
}));

jest.mock('./ProductImagePlaceholder', () => ({
  ProductImagePlaceholder: ({ title }: { title: string }) => React.createElement('span', null, `No image for ${title}`),
}));

describe('HomeStageTwo', () => {
  const product = {
    id: 'p-1', slug: 'tea', title: 'Green tea', category: 'Beverages', subcategory: 'Tea', sale_price: 100, regular_price: 125,
    images: [{ url: 'https://ik.imagekit.io/example/tea.jpg' }],
  };

  it('renders only real supplied catalog data and exposes counter targets', () => {
    const html = renderToStaticMarkup(React.createElement(HomeStageTwo, { data: { products: [product], categories: ['Beverages'] } }));

    expect(html).toContain('Green tea');
    expect(html).toContain('data-to="1"');
    expect(html).toContain('data-to="20"');
    expect(html).toContain('aria-label="Find something worth keeping."');
  });

  it('keeps the hero usable when the public catalog is empty', () => {
    const html = renderToStaticMarkup(React.createElement(HomeStageTwo, { data: { products: [], categories: [] } }));

    expect(html).toContain('Explore the collection');
    expect(html).not.toContain('undefined');
    expect(html).not.toContain('NaN');
  });

  it('repeats a sparse department ticker until it exceeds the viewport', () => {
    expect(getTickerRepeatCount(390, 130)).toBe(4);
    expect(getTickerRepeatCount(390, 600)).toBe(1);
  });
});
