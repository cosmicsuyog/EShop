# Feature inventory

This inventory reflects implemented local source and inspected reference scope. It separates local additions and known gaps from reference features.

## Implemented

- Customer registration, OTP verification, login, password recovery, profile lookup, session refresh, and logout.
- Public catalog categories, subcategories, product list/search/pagination, and product detail.
- Customer cart with add, quantity update, item removal, and clear operations.
- Stripe-hosted card checkout with server-calculated multi-seller totals, seller-owned coupons, signed payment webhooks, order status, seller transfers, receipt email, and sales analytics.
- Seller paid-order feed and persisted seller/admin order notifications.
- Seller registration, verification, login, logout, profile, and shop creation.
- Seller product create/list/soft-delete/restore.
- Seller-owned product image upload/removal through ImageKit.
- Seller-owned discount create/list/delete.
- Seller Stripe Connect onboarding link, account status, dashboard link, and signed webhook endpoint.
- Separate customer and seller Next.js applications.
- API Gateway and five E2E Nx projects.

## Local additions and reference notes

The reference shared components package is not present as a separate local package; form controls are implemented in the applications. Product custom specifications beyond the current Prisma model have not been invented. Stripe Checkout is used for payment rather than a separate client-facing PaymentIntent route; a live provider transaction was not completed during local validation.

The reference E2E projects were mostly scaffold-level checks. Local suites exercise HTTP and browser workflows with provider mocks.

## Not implemented

Cash on delivery, refunds, disputes, shipping charges, payout reconciliation, push delivery of order notifications, an admin order UI, and a general product edit route are absent. See [known limitations](known-limitations.md).
