import type { NextFunction, Request, Response } from 'express';
import {
  NotFoundError,
  ValidationError,
} from '@packages/error-handler/index.js';
import { getCategoryNames, getSubcategoryNames } from '@packages/types/categories.js';
import prisma from '@packages/libs/prisma/index.js';
import {
  getCatalogProductBySlug,
  listCatalogCategories,
  listCatalogProducts,
  listCatalogSubcategories,
  toCatalogProductResponse,
  publicProductFilter,
} from '../services/product.service.js';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 100;
const FILTER_DEFAULT_LIMIT = 12;
const FILTER_MAX_LIMIT = 100;

type ProductWhere = NonNullable<Parameters<typeof prisma.products.findMany>[0]>['where'];
type ShopWhere = NonNullable<Parameters<typeof prisma.shops.findMany>[0]>['where'];

const parsePositiveInteger = (value: unknown) => {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
};

type Pagination = {
  page: number;
  limit: number;
  skip: number;
};

const parsePagination = (query: Request['query']): Pagination => {
  const pageValue = query.page;
  const limitValue = query.limit;
  const page = pageValue === undefined ? 1 : parsePositiveInteger(pageValue);
  const limit =
    limitValue === undefined
      ? FILTER_DEFAULT_LIMIT
      : parsePositiveInteger(limitValue);

  if (
    page === undefined ||
    limit === undefined ||
    limit > FILTER_MAX_LIMIT ||
    !Number.isSafeInteger((page - 1) * limit)
  ) {
    throw new ValidationError(
      `Page must be a positive integer and limit must be a positive integer no greater than ${FILTER_MAX_LIMIT}.`
    );
  }

  return { page, limit, skip: (page - 1) * limit };
};

const parseCsv = (value: unknown, name: string): string[] | undefined => {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length > 1_000) {
    throw new ValidationError(`${name} must be a comma-separated string.`);
  }

  const values = [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))];
  return values.length > 0 ? values : undefined;
};

const parsePriceRange = (value: unknown) => {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new ValidationError('Price range must use the format min,max.');
  }

  const parts = value.split(',').map((item) => item.trim());
  if (parts.length !== 2 || parts.some((item) => item.length === 0)) {
    throw new ValidationError('Price range must use the format min,max.');
  }

  const min = Number(parts[0]);
  const max = Number(parts[1]);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min) {
    throw new ValidationError('Price range must contain valid non-negative bounds.');
  }

  return { gte: min, lte: max };
};

const parseSearchTerm = (value: unknown) => {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length > MAX_SEARCH_LENGTH) {
    throw new ValidationError(`Search query must be at most ${MAX_SEARCH_LENGTH} characters.`);
  }
  const query = value.trim();
  return query || undefined;
};

const buildProductFilters = async (
  query: Request['query'],
  offers: boolean,
): Promise<ProductWhere> => {
  const categories = parseCsv(query.categories, 'Categories');
  const colors = parseCsv(query.colors, 'Colors');
  const sizes = parseCsv(query.sizes, 'Sizes');
  const priceRange = parsePriceRange(query.priceRange);
  const searchTerm = parseSearchTerm(query.q);

  const filters: ProductWhere = {
    isDeleted: false,
    status: 'Active',
    ...await publicProductFilter(),
  };

  if (offers) filters.starting_date = { not: null };

  if (categories) filters.category = { in: categories };
  if (colors) filters.colors = { hasSome: colors };
  if (sizes) filters.sizes = { hasSome: sizes };
  if (priceRange) filters.sale_price = priceRange;
  if (searchTerm) {
    filters.OR = [
      { title: { contains: searchTerm, mode: 'insensitive' } },
      { short_description: { contains: searchTerm, mode: 'insensitive' } },
      { detailed_description: { contains: searchTerm, mode: 'insensitive' } },
      { brand: { contains: searchTerm, mode: 'insensitive' } },
    ];
  }

  return filters;
};

const buildShopFilters = (query: Request['query']): ShopWhere => {
  const categories = parseCsv(query.categories, 'Categories');
  const countries = parseCsv(query.countries, 'Countries');
  const filters: ShopWhere = {};

  if (categories) filters.category = { in: categories };
  // The schema has no dedicated country column; address is the closest persisted field.
  if (countries) {
    filters.OR = countries.map((country) => ({
      address: { contains: country, mode: 'insensitive' },
    }));
  }

  return filters;
};

const catalogResult = (products: unknown[], total: number, page: number, limit: number) => ({
  success: true,
  products,
  pagination: { total, page, totalPages: Math.ceil(total / limit) },
});

/** Return active regular products with optional price, category, color, and size filters. */
export const getFilteredProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const where = await buildProductFilters(req.query, false);
    const [products, total] = await Promise.all([
      prisma.products.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: { images: { select: { file_id: true, url: true } } },
      }),
      prisma.products.count({ where }),
    ]);

    return res.status(200).json(catalogResult(products, total, page, limit));
  } catch (error) {
    return next(error);
  }
};

/** Return active events/offers using the same filters as regular products. */
export const getFilteredOffers = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const where = await buildProductFilters(req.query, true);
    const [products, total] = await Promise.all([
      prisma.products.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ starting_date: 'asc' }, { createdAt: 'desc' }],
        include: { images: { select: { file_id: true, url: true } } },
      }),
      prisma.products.count({ where }),
    ]);

    return res.status(200).json(catalogResult(products, total, page, limit));
  } catch (error) {
    return next(error);
  }
};

/** Return active event/offer records with pagination for homepage discovery. */
export const getAllEvents = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const where: ProductWhere = {
      isDeleted: false,
      status: 'Active',
      starting_date: { not: null },
      ...await publicProductFilter(),
    };
    const [events, total] = await Promise.all([
      prisma.products.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ starting_date: 'asc' }, { createdAt: 'desc' }],
        include: { images: { select: { file_id: true, url: true } } },
      }),
      prisma.products.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      events,
      pagination: { total, page, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

/** Return shops filtered by category and country text contained in their address. */
export const getFilteredShops = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const where = buildShopFilters(req.query);
    const [shops, total] = await Promise.all([
      prisma.shops.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
      prisma.shops.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      shops,
      pagination: { total, page, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

/** Search product titles and short descriptions for the search dropdown. */
export const searchProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!query) throw new ValidationError('Search query q is required.');
    if (query.length > MAX_SEARCH_LENGTH) {
      throw new ValidationError(`Search query must be at most ${MAX_SEARCH_LENGTH} characters.`);
    }

    const products = await prisma.products.findMany({
      where: {
        isDeleted: false,
        status: 'Active',
        ...await publicProductFilter(),
        OR: [
          { title: { contains: query, mode: 'insensitive' } },
          { short_description: { contains: query, mode: 'insensitive' } },
        ],
      },
      take: 10,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        slug: true,
        sale_price: true,
        images: { take: 1, select: { url: true } },
      },
    });

    return res.status(200).json({
      success: true,
      products: products.map((product) => ({
        id: product.id,
        name: product.title,
        title: product.title,
        slug: product.slug,
        price: product.sale_price,
        image: product.images[0]?.url ?? null,
      })),
    });
  } catch (error) {
    return next(error);
  }
};

/** Return the ten shops with the highest paid order-item sales. */
export const getTopShops = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const sales = await prisma.orderItems.groupBy({
      by: ['sellerId'],
      where: { order: { is: { status: 'Paid' } }, product: { is: await publicProductFilter() } },
      _sum: { subtotalCents: true },
    });
    const rankedSales = sales
      .map((entry) => ({
        sellerId: entry.sellerId,
        totalSalesCents: entry._sum.subtotalCents ?? 0,
      }))
      .sort((left, right) => right.totalSalesCents - left.totalSalesCents)
      .slice(0, 10);
    const shops = rankedSales.length
      ? await prisma.shops.findMany({
          where: { sellerId: { in: rankedSales.map((entry) => entry.sellerId) } },
        })
      : [];
    const shopsBySellerId = new Map(shops.map((shop) => [shop.sellerId, shop]));

    return res.status(200).json({
      success: true,
      shops: rankedSales
        .map((entry) => {
          const shop = shopsBySellerId.get(entry.sellerId);
          return shop ? { ...shop, totalSalesCents: entry.totalSalesCents } : null;
        })
        .filter((shop): shop is NonNullable<typeof shop> => shop !== null),
    });
  } catch (error) {
    return next(error);
  }
};

/** Return a public shop profile with its active catalog for SEO-friendly storefront pages. */
export const getPublicShop = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) return next(new ValidationError('Shop ID is invalid.'));
    const shop = await prisma.shops.findUnique({
      where: { id: req.params.id },
      include: {
        sellers: { select: { id: true, name: true, createdAt: true } },
        products: {
          where: { isDeleted: false, status: 'Active', ...await publicProductFilter() },
          orderBy: { createdAt: 'desc' },
          take: 24,
          include: { images: { take: 1, select: { file_id: true, url: true } } },
        },
      },
    });
    if (!shop) return next(new NotFoundError('Shop not found.'));
    const followersCount = await prisma.users.count({ where: { following: { has: shop.id } } });
    return res.json({ success: true, shop, followersCount });
  } catch (error) { return next(error); }
};

export const getCatalogCategories = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    res.vary('Cookie');
    const categories = await listCatalogCategories();

    return res.status(200).json({
      success: true,
      message: 'Categories fetched successfully!',
      categoryCounts: Object.fromEntries(categories.map(({ category, count }) => [category, count])),
      categories: req.authenticatedSeller ? getCategoryNames() : categories.map(({ category }) => category),
    });
  } catch (error) {
    return next(error);
  }
};

export const getCatalogSubcategories = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const { category } = req.query;

  if (
    typeof category !== 'string' ||
    category.trim().length === 0 ||
    category.length > 100
  ) {
    return next(
      new ValidationError(
        'Category must be a non-empty string of at most 100 characters.'
      )
    );
  }

  try {
    res.vary('Cookie');
    const subcategories = req.authenticatedSeller
      ? getSubcategoryNames(category.trim())
      : (await listCatalogSubcategories(category.trim())).map(({ subcategory }) => subcategory);

    return res.status(200).json({
      success: true,
      message: 'Subcategories fetched successfully!',
      subcategories,
    });
  } catch (error) {
    return next(error);
  }
};

export const getCatalogProducts = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const category = req.query.category;
    const subcategory = req.query.subcategory;
    const searchParam = req.query.q;
    const page =
      req.query.page === undefined
        ? DEFAULT_PAGE
        : parsePositiveInteger(req.query.page);
    const limit =
      req.query.limit === undefined
        ? DEFAULT_LIMIT
        : parsePositiveInteger(req.query.limit);

    if (
      category !== undefined &&
      (typeof category !== 'string' ||
        category.trim().length === 0 ||
        category.length > 100)
    ) {
      return next(
        new ValidationError(
          'Category must be a non-empty string of at most 100 characters.'
        )
      );
    }

    if (
      subcategory !== undefined &&
      (typeof subcategory !== 'string' ||
        subcategory.trim().length === 0 ||
        subcategory.length > 100)
    ) {
      return next(
        new ValidationError(
          'Subcategory must be a non-empty string of at most 100 characters.'
        )
      );
    }

    if (
      searchParam !== undefined &&
      (typeof searchParam !== 'string' ||
        searchParam.length > MAX_SEARCH_LENGTH)
    ) {
      return next(
        new ValidationError(
          `Search query must be a string of at most ${MAX_SEARCH_LENGTH} characters.`
        )
      );
    }

    if (page === undefined || limit === undefined || limit > MAX_LIMIT) {
      return next(
        new ValidationError(
          `Page must be a positive integer and limit must be a positive integer no greater than ${MAX_LIMIT}.`
        )
      );
    }

    if (!Number.isSafeInteger((page - 1) * limit)) {
      return next(new ValidationError('The requested page is too large.'));
    }

    const [products, total] = await listCatalogProducts(
      typeof category === 'string' ? category.trim() : undefined,
      typeof subcategory === 'string' ? subcategory.trim() : undefined,
      typeof searchParam === 'string' && searchParam.trim().length > 0
        ? searchParam.trim()
        : undefined,
      page,
      limit
    );

    return res.status(200).json({
      success: true,
      message: 'Products fetched successfully!',
      products: products.map(toCatalogProductResponse),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getCatalogProduct = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const { slug } = req.params;

  if (
    slug.trim().length === 0 ||
    slug.length > 200 ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  ) {
    return next(
      new ValidationError(
        'Product slug must contain lowercase letters, numbers, and single hyphens.'
      )
    );
  }

  try {
    const product = await getCatalogProductBySlug(slug);

    if (!product) {
      return next(new NotFoundError('Product not found.'));
    }

    return res.status(200).json({
      success: true,
      message: 'Product fetched successfully!',
      product: toCatalogProductResponse(product),
    });
  } catch (error) {
    return next(error);
  }
};

// Public alias used by the product-details page. The catalog controller keeps
// the same validation and active/non-deleted safeguards for both routes.
export const getProductDetails = getCatalogProduct;
