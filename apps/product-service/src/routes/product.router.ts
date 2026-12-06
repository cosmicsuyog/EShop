import { Router, type RequestHandler } from 'express';
import {
  getCatalogCategories,
  getCatalogProduct,
  getCatalogProducts,
  getCatalogSubcategories,
  getFilteredOffers,
  getFilteredProducts,
  getFilteredShops,
  getAllEvents,
  getProductDetails,
  getTopShops,
  getPublicShop,
  searchProducts,
} from '../controllers/product.controller.js';
import {
  createSellerProduct,
  deleteSellerProduct,
  getSellerProducts,
  updateSellerProduct,
  restoreSellerProduct,
} from '../controllers/seller-product.controller.js';
import {
  createDiscountCodes,
  deleteDiscountCodes,
  getDiscountCodes,
} from '../controllers/seller-discount.controller.js';
import {
  deleteSellerProductImage,
  uploadSellerProductImage,
} from '../controllers/product-image.controller.js';
import { requireAuthenticatedSeller } from '@packages/middleware/seller-auth.middleware.js';
import { optionallyAuthenticatedUser, requireAuthenticatedUser } from '@packages/middleware/user-auth.middleware.js';
import { createReview, deleteReview, getProductReviews, helpfulReview, reportReviewController, updateReview } from '../controllers/review.controller.js';

const router = Router();

// The authenticated seller form needs the full taxonomy to list new kinds of products.
const optionalSeller: RequestHandler = (req, res, next) => {
  if (!req.cookies?.['seller-access-token']) return next();
  void requireAuthenticatedSeller(req, res, () => next());
};

router.get('/categories', optionalSeller, getCatalogCategories);
router.get('/get-categories', getCatalogCategories);
router.get('/subcategories', optionalSeller, getCatalogSubcategories);
router.get('/get-filtered-products', getFilteredProducts);
router.get('/get-filtered-offers', getFilteredOffers);
router.get('/get-all-events', getAllEvents);
router.get('/get-filtered-shops', getFilteredShops);
router.get('/search-products', searchProducts);
router.get('/top-shops', getTopShops);
router.get('/shop/:id', getPublicShop);
router.get('/get-product/:slug', getProductDetails);
router.get('/products/:id/reviews', optionallyAuthenticatedUser, getProductReviews);
router.post('/products/:id/reviews', requireAuthenticatedUser, createReview);
router.put('/reviews/:reviewId', requireAuthenticatedUser, updateReview);
router.delete('/reviews/:reviewId', requireAuthenticatedUser, deleteReview);
router.post('/reviews/:reviewId/helpful', requireAuthenticatedUser, helpfulReview);
router.post('/reviews/:reviewId/report', requireAuthenticatedUser, reportReviewController);
router.get('/products', getCatalogProducts);
router.get('/products/:slug', getCatalogProduct);
router.post('/create-product', requireAuthenticatedSeller, createSellerProduct);
router.get('/get-shop-products', requireAuthenticatedSeller, getSellerProducts);
router.put('/seller/products/:productId', requireAuthenticatedSeller, updateSellerProduct);
router.delete(
  '/delete-product/:productId',
  requireAuthenticatedSeller,
  deleteSellerProduct
);
router.put(
  '/restore-product/:productId',
  requireAuthenticatedSeller,
  restoreSellerProduct
);
router.post(
  '/upload-product-image',
  requireAuthenticatedSeller,
  uploadSellerProductImage
);
router.delete(
  '/delete-product-image',
  requireAuthenticatedSeller,
  deleteSellerProductImage
);
router.post(
  '/create-discount-code',
  requireAuthenticatedSeller,
  createDiscountCodes
);
router.get(
  '/get-discount-codes',
  requireAuthenticatedSeller,
  getDiscountCodes
);
router.delete(
  '/delete-discount-code/:id',
  requireAuthenticatedSeller,
  deleteDiscountCodes
);

export default router;
