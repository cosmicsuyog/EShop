import prisma from '@packages/libs/prisma/index.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '@packages/error-handler/index.js';
import {
  getSellerImageIds,
  validateProductImageIds,
  deleteImageKitFile,
} from './product-image.service.js';
import { sanitizeDescription } from '@packages/utils/sanitizeDescription.js';
import { isValidCategoryPath } from '@packages/types/categories.js';

const sellerProductSelect = {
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
  warranty: true,
  attributes: true,
  isDeleted: true,
  deletedAt: true,
  images: {
    select: {
      url: true,
    },
  },
  createdAt: true,
} as const;

const requiredText = (value: unknown, label: string, maxLength: number) => {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.trim().length > maxLength
  ) {
    throw new ValidationError(
      `${label} must be a non-empty string of at most ${maxLength} characters.`
    );
  }

  return value.trim();
};

const optionalText = (
  value: unknown,
  label: string,
  maxLength: number
): string | undefined => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  if (typeof value !== 'string' || value.trim().length > maxLength) {
    throw new ValidationError(
      `${label} must be a string of at most ${maxLength} characters.`
    );
  }

  return value.trim();
};

const stringList = (
  value: unknown,
  label: string,
  maximumItems: number,
  maximumLength: number
) => {
  const values =
    typeof value === 'string'
      ? value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      : value === undefined
      ? []
      : value;

  if (
    !Array.isArray(values) ||
    values.length > maximumItems ||
    !values.every(
      (item) =>
        typeof item === 'string' &&
        item.trim().length > 0 &&
        item.trim().length <= maximumLength
    )
  ) {
    throw new ValidationError(
      `${label} must contain at most ${maximumItems} strings, each no longer than ${maximumLength} characters.`
    );
  }

  return values.map((item) => item.trim());
};

const nonNegativeNumber = (value: unknown, label: string) => {
  if (typeof value === 'string' && value.trim().length === 0) {
    throw new ValidationError(`${label} must be a non-negative number.`);
  }
  const parsed =
    typeof value === 'number' || typeof value === 'string'
      ? Number(value)
      : Number.NaN;
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new ValidationError(`${label} must be a non-negative number.`);
  }
  return parsed;
};

const nonNegativeInteger = (value: unknown, label: string) => {
  const parsed = nonNegativeNumber(value, label);
  if (!Number.isSafeInteger(parsed) || parsed > 2_147_483_647) {
    throw new ValidationError(`${label} must be a non-negative integer.`);
  }
  return parsed;
};

type ProductAttribute = { key: string; value: string };

// Curated, royalty-free Unsplash images keep new products from appearing as empty
// letter cards when a seller has not uploaded a photo yet. Sellers can replace
// this image later through the normal ImageKit upload flow.
const DEFAULT_PRODUCT_IMAGES: Record<string, string> = {
  Beverages: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?w=1200&q=85',
  Electronics: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=1200&q=85',
  Groceries: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=1200&q=85',
  Snacks: 'https://images.unsplash.com/photo-1621939514649-280e2aa1f44?w=1200&q=85',
  'Home & Kitchen': 'https://images.unsplash.com/photo-1556911220-bff31c812dba?w=1200&q=85',
};

const attributes = (value: unknown): ProductAttribute[] => {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20 || !value.every((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const { key, value: attributeValue } = item as Record<string, unknown>;
    return typeof key === 'string' && key.trim().length > 0 && key.trim().length <= 40 &&
      typeof attributeValue === 'string' && attributeValue.trim().length > 0 && attributeValue.trim().length <= 120;
  })) {
    throw new ValidationError('Attributes must contain at most 20 key/value pairs (key 40 chars, value 120 chars).');
  }
  return value.map((item) => ({
    key: (item as ProductAttribute).key.trim(),
    value: (item as ProductAttribute).value.trim(),
  }));
};

const getProductInput = (body: unknown) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('Product details are required.');
  }

  const input = body as Record<string, unknown>;
  const slug = requiredText(input.slug, 'Slug', 200);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new ValidationError(
      'Slug must contain lowercase letters, numbers, and single hyphens.'
    );
  }

  const videoUrl = optionalText(input.video_url, 'Video URL', 2048);
  const brand = optionalText(input.brand, 'Brand', 100);
  const warranty = optionalText(input.warranty, 'Warranty', 500);
  const imageIds = validateProductImageIds(input.images);
  const cashOnDelivery = optionalText(
    input.cash_on_delivery,
    'Cash on delivery',
    100
  );

  const salePrice = nonNegativeNumber(input.sale_price, 'Sale price');
  const regularPrice = nonNegativeNumber(input.regular_price, 'Regular price');
  if (regularPrice < salePrice) {
    throw new ValidationError('MRP must be greater than or equal to sale price.');
  }

  const category = requiredText(input.category, 'Category', 100);
  const subcategory = requiredText(input.subcategory, 'Subcategory', 100);
  if (!isValidCategoryPath(category, subcategory)) {
    throw new ValidationError('Category and subcategory must be selected from the catalog taxonomy.');
  }

  return {
    title: requiredText(input.title, 'Title', 200),
    slug,
    short_description: sanitizeDescription(requiredText(
      input.short_description,
      'Short description',
      500
    )),
    detailed_description: sanitizeDescription(requiredText(
      input.detailed_description,
      'Detailed description',
      10_000
    )),
    category,
    subcategory,
    highlights: stringList(input.highlights, 'Highlights', 5, 120).map(sanitizeDescription),
    attributes: attributes(input.attributes),
    tags: stringList(input.tags, 'Tags', 50, 100),
    colors: stringList(input.colors, 'Colors', 50, 100),
    sizes: stringList(input.sizes, 'Sizes', 50, 100),
    stock: nonNegativeInteger(input.stock, 'Stock'),
    sale_price: salePrice,
    regular_price: regularPrice,
    ...(videoUrl ? { video_url: videoUrl } : {}),
    ...(brand ? { brand } : {}),
    ...(warranty ? { warranty } : {}),
    ...(cashOnDelivery ? { cashOnDelivery } : {}),
    imageIds,
  };
};

const getOwnedShopId = async (sellerId: string) => {
  const shop = await prisma.shops.findUnique({
    where: { sellerId },
    select: { id: true },
  });

  if (!shop) {
    throw new ConflictError('Create your shop before managing products.');
  }

  return shop.id;
};

const getProductId = (value: string) => {
  if (!/^[a-f\d]{24}$/i.test(value)) {
    throw new ValidationError('Product ID is invalid.');
  }
  return value;
};

const throwProductStateError = (
  product: { isDeleted: boolean } | null,
  deletedState: boolean
) => {
  if (!product) {
    throw new NotFoundError('Product not found.');
  }
  throw new ConflictError(
    deletedState ? 'Product is already deleted.' : 'Product is not deleted.'
  );
};

const getUpdatedProduct = async (id: string, shopId: string) => {
  const product = await prisma.products.findFirst({
    where: { id, shopId },
    select: sellerProductSelect,
  });
  if (!product) {
    throw new NotFoundError('Product not found.');
  }
  return product;
};

const isUniqueConstraintError = (error: unknown) =>
  Boolean(
    error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'P2002'
  );

export const createSellerProduct = async (sellerId: string, body: unknown) => {
  const input = getProductInput(body);
  const shopId = await getOwnedShopId(sellerId);
  const { imageIds, ...productInput } = input;
  const existingProduct = await prisma.products.findUnique({
    where: { slug: input.slug },
    select: { id: true },
  });

  if (existingProduct) {
    throw new ConflictError('Slug already exists.');
  }

  try {
    const images = await getSellerImageIds(sellerId, imageIds);
    const defaultImage = DEFAULT_PRODUCT_IMAGES[productInput.category] ??
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=1200&q=85';
    return await prisma.products.create({
      data: {
        ...productInput,
        shopId,
        images: images.length > 0
          ? { connect: images.map(({ id }: { id: string }) => ({ id })) }
          : {
              create: {
                file_id: `default-product-${input.slug}`,
                url: defaultImage,
                sellerId,
              },
            },
      },
      select: sellerProductSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ConflictError('Slug already exists.');
    }
    throw error;
  }
};

export const listSellerProducts = async (sellerId: string) => {
  const shopId = await getOwnedShopId(sellerId);
  return prisma.products.findMany({
    where: { shopId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: sellerProductSelect,
  });
};

/** Update an active product owned by the authenticated seller. */
export const updateSellerProduct = async (
  sellerId: string,
  productId: string,
  body: unknown
) => {
  const id = getProductId(productId);
  const shopId = await getOwnedShopId(sellerId);
  const current = await prisma.products.findUnique({
    where: { id },
    select: { id: true, slug: true, images: { select: { id: true, file_id: true } } },
  });
  if (!current) throw new NotFoundError('Product not found.');
  const owned = await prisma.products.findFirst({ where: { id, shopId }, select: { id: true, isDeleted: true } });
  if (!owned) throw new ForbiddenError('You can only edit products from your own shop.');
  if (owned.isDeleted) throw new NotFoundError('Product not found.');

  const input = getProductInput(body);
  if (input.slug !== current.slug) {
    const duplicate = await prisma.products.findFirst({ where: { slug: input.slug, NOT: { id } }, select: { id: true } });
    if (duplicate) throw new ConflictError('Slug already exists.');
  }
  const { imageIds, ...productInput } = input;
  const images = await getSellerImageIds(sellerId, imageIds);
  const retained = new Set(images.map(({ id: imageId }) => imageId));
  const removed = current.images.filter(({ id: imageId }) => !retained.has(imageId));
  await Promise.all(removed.map(async ({ file_id: fileId }) => {
    try { await deleteImageKitFile(fileId); } catch (error) { console.warn(`ImageKit delete failed for ${fileId}; continuing product update.`, error); }
  }));
  const product = await prisma.products.update({
    where: { id },
    data: {
      ...productInput,
      images: { set: images.map(({ id: imageId }) => ({ id: imageId })) },
    },
    select: sellerProductSelect,
  });
  // Existing product images remain owned by the product. Their remote deletion is
  // deliberately deferred: ImageKit failures must not roll back a valid edit.
  return product;
};

export const softDeleteSellerProduct = async (
  sellerId: string,
  productId: string
) => {
  const id = getProductId(productId);
  const shopId = await getOwnedShopId(sellerId);
  const updated = await prisma.products.updateMany({
    where: { id, shopId, isDeleted: false },
    data: {
      isDeleted: true,
      deletedAt: new Date(),
    },
  });

  if (updated.count !== 1) {
    const product = await prisma.products.findFirst({
      where: { id, shopId },
      select: { isDeleted: true },
    });
    throwProductStateError(product, true);
  }

  return getUpdatedProduct(id, shopId);
};

export const restoreSellerProduct = async (
  sellerId: string,
  productId: string
) => {
  const id = getProductId(productId);
  const shopId = await getOwnedShopId(sellerId);
  const updated = await prisma.products.updateMany({
    where: { id, shopId, isDeleted: true },
    data: {
      isDeleted: false,
      deletedAt: null,
    },
  });

  if (updated.count !== 1) {
    const product = await prisma.products.findFirst({
      where: { id, shopId },
      select: { isDeleted: true },
    });
    throwProductStateError(product, false);
  }

  return getUpdatedProduct(id, shopId);
};
