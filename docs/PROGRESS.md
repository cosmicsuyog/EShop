# Homepage redesign progress (branch: homepage-redesign)

Reference: docs/design/eshop_improved.html (verbatim port method, see AGENTS.md).

## Done and verified

- Test-data exclusion (isTestData, SHOW_TEST_DATA), category taxonomy in Packages/types/categories.ts
- Stage 1: floating nav, footer with wordmark, bag drawer, theme toggle, tokens, Geist font
- Stage 2: loader (runtime bug fixed: strict-mode context TDZ), hero, ticker, stats ported; GSAP via gsap + @gsap/react
- Test infra: user-ui Playwright on port 3100 (.next-e2e), fails on console errors, ESLint ignores build output

## Not done

- Ticker fix and hero tile dedupe + category-tile fallback: code written, NOT verified (user checks in browser)
- Shop section ("Featured products": sidebar, cards, filters, quick-add, tilt, reveals) and reuse on /products
- Statement banner, Just in (pinned horizontal scroll), CTA, wordmark rise, cursor ring, progress bar
- Visual diff gate (prototype vs app) for all sections; animation proofs

## Rules that keep failing

- No PASS without running it; view screenshots; viewport shots not full-page
- Do not run git add/commit (index.lock); user commits
- Do not touch the real "pepsi-coke" and "t-shirt" products
- Keep reports under 12 lines

## Known data issues (user fixes in seller-ui)

- Only 2 public products, wrong legacy categories (Kitchen, Accessories)
