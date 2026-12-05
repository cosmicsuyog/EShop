# Repository Guidelines

## Project Structure & Module Organization

EShop is an Nx monorepo. Applications live in `apps/`: Next.js storefronts are `user-ui`, `seller-ui`, and `admin-ui`; Express services include `api-gateway`, `auth-service`, `product-service`, `order-service`, `chatting-service`, and supporting services. Shared server code belongs in `Packages/` (for example `Packages/libs/prisma` and `Packages/middleware`). Prisma schema and generated client configuration are in `prisma/`. Keep UI components near their routes under `apps/*/src/app`, and place shared user UI components in `apps/user-ui/src/shared`.

## Build, Test, and Development Commands

Run commands from the repository root, using the `rtk` command wrapper:

```powershell
rtk npm run dev                         # Serve all Nx projects
rtk npx nx build user-ui                # Build one application
rtk npx nx test auth-service            # Run one Jest suite
rtk npx nx run-many --target=test --all # Run all test targets
rtk npx prisma validate --schema=prisma/schema.prisma
rtk npx prisma generate --schema=prisma/schema.prisma
rtk npx nx sync:check                  # Verify Nx project configuration
```

Use the root `.env` for local configuration. Do not commit secrets or replace it with production/Atlas values. Start local dependencies (MongoDB replica set, Redis, Kafka, Stripe test configuration) before integration testing.

## Coding Style & Naming Conventions

Use TypeScript with strict types; avoid `any` unless an external boundary requires it. Follow existing two-space indentation and single quotes. Name React components in `PascalCase`, functions and variables in `camelCase`, and route/controller files as `*.controller.ts` and `*.router.ts`. Use `next(error)` for Express errors and shared error classes from `Packages/error-handler`. Prefer shared helpers over duplicated authentication, Redis-key, or Prisma-query logic.

## Testing Guidelines

Jest is the primary unit/integration test runner; Playwright projects cover E2E flows. Co-locate tests as `*.spec.ts` or `*.spec.tsx`. Add focused tests for regressions, authorization boundaries, validation, and error responses. Before submitting, run the affected Nx test/build targets and `git diff --check`.

## Testing notes

- React component specs (`*.spec.tsx`) in `user-ui` and `seller-ui` must begin with the `@jest-environment jsdom` docblock and `import '@testing-library/jest-dom'`. Copy an established component-spec setup before writing a new test. Do not leave a new spec unrun: if it cannot be run, report it as NOT VERIFIED and provide the command.

## Commit & Pull Request Guidelines

Use scoped conventional commits, such as `feat(seller): add discount management` or `fix(chat): preserve unread counts`. Keep commits cohesive. Pull requests should describe behavior changes, validation run, relevant issue links, environment/configuration changes, and screenshots for UI changes. Do not include generated runtime artifacts, `.next`, `dist`, or secret files.

## Dev server and build safety

- Never run `next build` or the Nx `build` target for `user-ui` or `seller-ui` while their dev servers are running; both share the `.next` cache.
- Before a production build, stop the relevant dev server and remove its `.next` directory afterward. Prefer `tsc --noEmit` and lint for quick validation.
- Do not run Prisma `generate` while services are running because Windows can lock the query-engine DLL.

## Design references (verbatim port method)

When a design reference file exists (docs/design/eshop_improved.html), it is the source of truth, not inspiration.

- Port it, do not reinterpret it: copy the reference's CSS for a section verbatim into a scoped stylesheet (keep class names), convert its HTML to JSX one-to-one (same element order and classes), and convert its script to React hooks one-to-one (same timelines, durations, eases, staggers, ScrollTrigger settings, numbers).
- Only after it looks identical, replace hardcoded data with real data. Allowed differences: real data and images, ₹ instead of $, real routes and cart/wishlist behaviour, server rendering, reduced-motion and no-JS fallbacks.
- Do not use Tailwind defaults, generic card layouts or "cleaner" spacing as a substitute for the reference. If you believe the reference is wrong, list it in the report; do not change it.
- Where the reference assumes more data than we have (for example 10 departments in the ticker), build the section so it still fills the layout with less data: repeat items until the track is wider than the viewport, fill tiles with category tiles, and never show the same product twice in a row.
- Every section needs a visual diff against a render of the reference (same viewport, same scroll position, loader skipped, data regions masked). Non-data regions must be under 3% mismatch. Use viewport screenshots, not full-page captures (fixed elements and pin spacers distort them).
- A section is not done until its animations are proven with numbers or frame captures, and the test fails on any console error.
