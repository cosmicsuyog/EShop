import prisma from '@packages/libs/prisma/index.js';
import { getCategoryNames, getSubcategoryNames } from '@packages/types/categories.js';

export const publicProductFilter = async () => {
  if (process.env.SHOW_TEST_DATA === 'true') return {};
  // MongoDB does not backfill a new Prisma default into existing documents.
  // Match future writes by flag and include only legacy IDs missing that field.
  const rows = await prisma.products.findRaw({
    filter: { isTestData: { $exists: false } }, options: { projection: { _id: 1 } },
  });
  if (!Array.isArray(rows)) throw new Error('Invalid MongoDB product projection');
  const legacyIds: string[] = rows.map(row => {
    const id: unknown = row?._id?.$oid;
    if (typeof id !== 'string') throw new Error('Invalid MongoDB product ID');
    return id;
  });
  return { AND: [{ OR: [{ isTestData: false }, { id: { in: legacyIds } }] }] };
};

const catalogProductSelect = {
  id: true,
  title: true,
  slug: true,
  category: true,
  subcategory: true,
  highlights: true,
  short_description: true,
  detailed_description: true,
  video_url: true,
  tags: true,
  brand: true,
  colors: true,
  sizes: true,
  stock: true,
  sale_price: true,
  regular_price: true,
  rattings: true,
  ratingAverage: true,
  ratingCount: true,
  ratingDistribution: true,
  warranty: true,
  attributes: true,
  images: {
    select: {
      url: true,
    },
  },
  createdAt: true,
} as const;

const catalogProductDetailSelect = {
  ...catalogProductSelect,
  isTestData: true,
  shops: {
    select: {
      id: true,
      name: true,
      bio: true,
      category: true,
      website: true,
      address: true,
      opening_hours: true,
      sellers: {
        select: {
          id: true,
          name: true,
          createdAt: true,
        },
      },
    },
  },
  reviews: {
    where: { status: 'PUBLISHED' },
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: { id: true, rating: true, title: true, body: true, displayName: true, verifiedPurchase: true, helpfulCount: true, createdAt: true },
  },
} as const;

export const listCatalogProducts = async (
  category: string | undefined,
  subcategory: string | undefined,
  searchTerm: string | undefined,
  page: number,
  limit: number
) => {
  const where = {
    isDeleted: false,
    status: 'Active' as const,
    ...await publicProductFilter(),
    ...(category ? { category } : {}),
    ...(subcategory ? { subcategory } : {}),
    ...(searchTerm
      ? {
          OR: [
            {
              title: {
                contains: searchTerm,
                mode: 'insensitive' as const,
              },
            },
            {
              short_description: {
                contains: searchTerm,
                mode: 'insensitive' as const,
              },
            },
            {
              detailed_description: {
                contains: searchTerm,
                mode: 'insensitive' as const,
              },
            },
            {
              brand: {
                contains: searchTerm,
                mode: 'insensitive' as const,
              },
            },
          ],
        }
      : {}),
  };

  return Promise.all([
    prisma.products.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      select: catalogProductSelect,
    }),
    prisma.products.count({ where }),
  ]);
};

export const listCatalogCategories = async () => {
  const groups = await prisma.products.groupBy({
    by: ['category'],
    where: { isDeleted: false, status: 'Active', ...await publicProductFilter() },
    _count: { _all: true },
  });
  const counts = new Map(groups.map(({ category, _count }) => [category, _count._all]));
  return getCategoryNames().filter(category => counts.has(category))
    .map(category => ({ category, count: counts.get(category)! }));
};

export const listCatalogSubcategories = async (category: string) => {
  const groups = await prisma.products.groupBy({
    by: ['subcategory'],
    where: { category, isDeleted: false, status: 'Active', ...await publicProductFilter() },
  });
  const available = new Set(groups.map(group => group.subcategory));
  return getSubcategoryNames(category).filter(name => available.has(name))
    .map(subcategory => ({ subcategory }));
};

const isPublicImageUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') {
    return false;
  }

  try {
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.hostname.length > 0 &&
      url.username.length === 0 &&
      url.password.length === 0
    );
  } catch {
    return false;
  }
};

export const toCatalogProductResponse = <
  T extends { images: { url: string }[] }
>(
  product: T
): T & Record<string, unknown> => {
  const rated = product as T & {
    ratingAverage?: number;
    ratingCount?: number;
    ratingDistribution?: number[];
    reviews?: Array<{ id: string; displayName: string; rating: number; title: string | null; body: string; verifiedPurchase: boolean; helpfulCount: number; createdAt: Date }>;
  };
  return {
  ...product,
  ...(rated.ratingAverage !== undefined ? {
    rattings: rated.ratingAverage,
    reviewCount: rated.ratingCount ?? 0,
    ratingBreakdown: (rated.ratingDistribution ?? [0, 0, 0, 0, 0]).map((count: number, index: number) => ({
      rating: index + 1,
      count,
      percentage: rated.ratingCount ? (count / rated.ratingCount) * 100 : 0,
    })),
    reviews: (rated.reviews ?? []).map((review) => ({
      ...review,
      authorName: review.displayName,
      createdAt: review.createdAt.toISOString(),
    })),
  } : {}),
  images: product.images
    .filter(({ url }) => isPublicImageUrl(url))
    .map(({ url }) => ({ url })),
};
};

export const getCatalogProductBySlug = async (slug: string) => {
  const product = await prisma.products.findFirst({
    where: {
      ...(/^[a-f0-9]{24}$/.test(slug) ? { OR: [{ slug }, { id: slug }] } : { slug }),
      isDeleted: false,
      status: 'Active',
    },
    select: catalogProductDetailSelect,
  });
  if (product) {
    try {
      await prisma.productAnalytics.upsert({
        where: { productId: product.id },
        update: { views: { increment: 1 } },
        create: { productId: product.id, views: 1 },
      });
    } catch (error) {
      console.error('Could not update product view analytics:', error);
    }
  }
  return product;
};
