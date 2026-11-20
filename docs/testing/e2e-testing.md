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
