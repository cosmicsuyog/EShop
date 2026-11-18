# Seller API

Seller account, shop, and Stripe Connect routes are served by Auth Service under /api. Seller product, image, and discount routes are served by Product Service under /product/api.

## Shop and Stripe Connect

| Method | Route | Purpose |
| --- | --- | --- |
| POST | /api/create-shop | Create the authenticated seller's shop |
| POST | /api/create-stripe-link | Create a Stripe Connect onboarding link |
| GET | /api/stripe-account-status | Read connected account and onboarding status |
| POST | /api/create-stripe-dashboard-link | Create a Stripe Express dashboard login link |
| POST | /api/stripe-webhook | Receive signed Stripe events |

Shop and account routes require a seller session. The webhook is verified using STRIPE_WEBHOOK_SECRET; configure the provider webhook to reach this route where events are required.

## Product lifecycle

| Method | Route | Purpose |
| --- | --- | --- |
| POST | /product/api/create-product | Create |
| PUT | /product/api/seller/products/:productId | Update an owned active product |
| GET | /product/api/get-shop-products | List owned products |
| DELETE | /product/api/delete-product/:productId | Soft-delete |
| PUT | /product/api/restore-product/:productId | Restore |

Product and image authorization derives seller identity from verified middleware state. Seller IDs supplied by a client are not used as the ownership authority.

The update payload uses the same validation as create. It supports category, subcategory, brand, descriptions, highlights (up to five), attributes (up to twenty `{ key, value }` pairs), tags, prices, stock, and ordered ImageKit file IDs. MRP must be at least the sale price. Deleted products return 404.

## Discounts

| Method | Route | Purpose |
| --- | --- | --- |
| POST | /product/api/create-discount-code | Create |
| GET | /product/api/get-discount-codes | List the authenticated seller's codes |
| DELETE | /product/api/delete-discount-code/:id | Delete an owned code |

Discount types are percentage and flat. Percentage values are 1–100; flat values must be at least 1. Titles are limited to 100 characters, codes to 2–30 alphanumeric/underscore/hyphen characters, and each seller can create up to eight codes. Codes are globally unique. There is no update route. During checkout, a valid code applies only to products owned by its seller.

See [authentication API](authentication-api.md) and [product API](product-api.md).
