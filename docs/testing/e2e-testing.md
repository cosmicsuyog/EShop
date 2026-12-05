# E2E testing

The workspace has five E2E projects:

| Project | Boundary exercised |
| --- | --- |
| api-gateway-e2e | Gateway HTTP routing, cookies, customer/seller CORS |
| auth-service-e2e | Customer session rotation/revocation and seller account/shop flows with mocked provider behavior |
| product-service-e2e | Seller product ownership/lifecycle and discount ownership |
| user-ui-e2e | Customer password recovery and cart browser workflows |
| seller-ui-e2e | Seller login and protected dashboard browser behavior |

These tests use HTTP tests or Playwright Chromium. Provider integrations are mocked where appropriate; E2E results do not verify live Stripe, ImageKit, SMTP, or database-provider accounts.

## Run

Install dependencies and ensure the root `.env` points only to the isolated local database. The Nx wrapper checks the URL before launching tests.

~~~powershell
npx playwright install chromium
./tools/Invoke-LocalNx.ps1 run api-gateway-e2e:e2e '--runInBand'
./tools/Invoke-LocalNx.ps1 run auth-service-e2e:e2e '--runInBand'
./tools/Invoke-LocalNx.ps1 run product-service-e2e:e2e '--runInBand'
./tools/Invoke-LocalNx.ps1 run seller-ui-e2e:e2e
./tools/Invoke-LocalNx.ps1 run user-ui-e2e:e2e
~~~

UI E2E targets build and start their Next.js app through Playwright configuration. Reports are generated under the E2E project and ignored by Git.

See the [testing guide](testing-guide.md) for unit, build, lint, and typecheck commands.
# Local E2E fixtures

Run `node scripts/seed-e2e-fixtures.mjs` only against the local Mongo replica set. It creates idempotent `e2e-*` seller, shop, customer, product and image records. Defaults are `e2e-seller-a@example.test`, `e2e-seller-b@example.test`, `e2e-customer-c@example.test`, and password `local-e2e-password`; override them with `E2E_SELLER_A_EMAIL`, `E2E_SELLER_B_EMAIL`, `E2E_CUSTOMER_EMAIL`, and `E2E_FIXTURE_PASSWORD`. Remove only fixture data with `node scripts/seed-e2e-fixtures.mjs --cleanup`.

Run the real gateway tests with services running: `node scripts/seed-e2e-fixtures.mjs`, then `npm run test:gateway-e2e-real`. Set `E2E_GATEWAY_URL` to override `http://localhost:8000`. The suite fails clearly if gateway health or the fixture product is missing.
### Test data visibility

Fixture and sample products are marked `isTestData=true` and are excluded from public catalog, search, counts, related products, and homepage data by default. Only the exact value `SHOW_TEST_DATA=true` enables discovery, including in development. Restart product-service after changing it. Direct product detail by slug or ID remains accessible and test product pages use noindex. Seller routes and explicit fixture routes can still access them.

Category migration is read-only by default: run `node scripts/migrate-categories.mjs` to inspect the mapping table, and use `--apply` only after reviewing it. `pepsi-coke` is never changed by that script.

The Sample Goods seed is local-only. Set SAMPLE_GOODS_SHOP_ID explicitly and run node scripts/seed-sample-goods.mjs to create or flag the six demo records. Conflicting slugs belonging to other products abort the transaction.

Run the storefront suite with npm run test:e2e:user-ui. Its development server uses
port 3100 and NEXT_DIST_DIR=.next-e2e. The real gateway must be running on port 8000.
This configuration does not require a production build.

### Isolated storefront smoke and review actions

Start the real local Mongo replica set, Redis, auth-service, product-service and api-gateway (:8000). Seed fixtures beforehand; these tests never use Pepsi for writes.
Set E2E_USER_UI_ORIGIN=http://localhost:3100 for auth-service and api-gateway, and LOCAL_HTTP_COOKIES=true for auth-service before starting them. Both options are ignored in production; the extra origin must be loopback. The same origin is accepted by session refresh/logout. Cookies are host-only (ports share localhost), HttpOnly and SameSite=Lax for explicitly enabled local HTTP.

Run npm run test:e2e:user-ui -- isolated-smoke.spec.ts. Playwright starts Next dev on localhost:3100 with NEXT_DIST_DIR=.next-e2e and the real E2E_GATEWAY_URL (default http://localhost:8000). It never runs next start/build. Only port 3100 can be reused; the normal :3000 dev server can remain running. E2E_MAIN_UI_URL optionally configures the normal dev URL for the concurrent-server smoke assertion.

Screenshot specs use helpers/screenshot-images.ts: ik.imagekit.io and its Next image-optimizer requests return fixtures/product.jpg, a small copy of an existing catalog image. Screenshot reports must state **images were stubbed**. Auth and product APIs are never mocked by this helper. Do not use it for real image-delivery checks.

### Homepage motion diagnostics

In a development or test server only, `?motion=force` overrides the browser reduced-motion preference and `?loader=1` forces the homepage loader even after it has run in that tab. Production builds ignore both flags. Run `node scripts/diagnose-home-anim.mjs` against the isolated storefront (`E2E_USER_UI_ORIGIN=http://localhost:3100`) to write frames and measured state to `test-output/home-anim/`.

Focused HTTP command: npx nx test gateway-e2e-real --runInBand --testPathPattern=review-actions --skipNxCache (Jest's installed version uses singular testPathPattern). Load the repository local DB environment first via tools/Set-LocalDatabaseEnvironment.ps1. The test checks isTestData, creates dedicated temporary fixture customers/reviews, removes only those records, and restores the fixture product's original aggregate/deletion fields after each test and afterAll.
