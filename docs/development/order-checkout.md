# Order checkout in local development

EShop accepts card payments through Stripe PaymentElement (with the existing hosted Checkout endpoint retained as a compatibility fallback). The browser sends a checkout request through API Gateway to Order Service; the service reads the authenticated customer's cart, verifies product stock and seller Connect IDs, applies an eligible seller coupon, calculates the total in cents, reserves stock, and creates a PaymentIntent. The browser confirms the intent and redirects to `/payment-success`; only the signed Stripe webhook marks an order paid.

The order service listens on port 6004. Browser endpoints are proxied through the gateway under `/order/api/`. Stripe sends webhook requests **directly** to `http://localhost:6004/api/create-order` so the raw request body remains intact. Do not route this webhook through the customer authentication middleware.

Set these values in the private root `.env`:

| Variable | Purpose |
| --- | --- |
| `STRIPE_SECRET_KEY` | Stripe test-mode secret for Checkout Sessions and seller transfers |
| `ORDER_STRIPE_WEBHOOK_SECRET` | Signing secret for the direct order webhook (recommended) |
| `STRIPE_WEBHOOK_SECRET` | Accepted as an order-webhook alias; keep the Auth Service Connect secret separate when both services run |
| `STRIPE_WEBHOOK_SECRET` | Separate signing secret for Auth Service's Connect webhook |
| `ORDER_SERVICE_URL` | Gateway upstream, normally `http://127.0.0.1:6004` |
| `PLATFORM_FEE_BPS` | Optional platform fee in basis points; default is `0` |
| `USER_UI_ORIGIN` | Customer storefront origin used for Stripe return URLs |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe test-mode publishable key exposed to the customer UI for PaymentElement |

Run `.\tools\Invoke-LocalPrisma.ps1 db push` against the isolated local MongoDB replica set before starting services. This also installs partial unique indexes for optional Stripe IDs. Start Auth, Product, Order, and Gateway with the guarded Nx wrapper described in [How to run EShop](how-to-run.md).

If a Next.js page reports missing `_next/static` chunks or an Nx route appears stale after changing this flow, stop the dev servers, run `npx nx reset`, and start the affected app again. Do not delete environment files.

For local webhook testing, use the Stripe CLI in test mode and forward events to port 6004:

```powershell
stripe listen --forward-to localhost:6004/api/create-order
```

Copy the CLI's **order endpoint** signing secret into `ORDER_STRIPE_WEBHOOK_SECRET` in the private root `.env`, then restart Order Service. Do not reuse the Connect endpoint secret. Keep the `stripe listen` terminal running; without it, Stripe can approve a payment while EShop never receives the event that creates the paid order. Test card: `4242 4242 4242 4242`, any future expiry, any CVC. A successful webhook records the payment, updates sales analytics, creates seller and admin alert records, transfers each seller's net share to their connected account, and sends a receipt if SMTP is configured.

If the order service behaves strangely after moving the receipt template or changing a route, stop Nx and remove the generated `.nx` and `dist` directories before restarting the dev command. Never delete `.env` files.

Transfers use Stripe's separate charges and transfers flow. Stripe Connect must be enabled on the platform, each seller must have a usable connected account, and the platform and connected accounts must meet Stripe's regional rules. Stripe fees, refunds, disputes, taxes, shipping charges, and payout reconciliation are not yet automated. Cash on delivery is not supported. If the webhook cannot complete a transfer, it returns an error for Stripe to retry; investigate the Order Service logs and Stripe Dashboard before treating the order as fully settled.
