# EShop user-ui — Homepage Audit

**Scope:** `apps/user-ui/src/app/page.tsx`, `StoreHeader.tsx`, `HomepageDiscoverySections.tsx`,
`ProductImages.tsx`, `CatalogProductListing.tsx` (`ProductCard`), `DynamicHeroBanner.tsx`,
`AuthProvider.tsx`, `layout.tsx`, `global.css`.
**Against:** `design.md` (proposal v1, uploaded).
**Date:** 2026-11-15.

---

## Priority legend
| Mark | Meaning |
|------|---------|
| **P0** | Incorrect behaviour; ships a bug |
| **P1** | Design spec violation; measurably harms UX |
| **P2** | Polish / alignment gap; low user impact |

---

## 1. Auth / Header

### 1.1 Session source — ✅ single source
`AuthProvider.tsx:44–216` owns all auth state; `StoreHeader.tsx:24` reads via `useAuth()`.
design.md §8 — satisfied.

### 1.2 Flash of wrong state — **P1**
`StoreHeader.tsx:230–233`: loading renders `<span>Checking account…</span>` (plain text, unstable width).
design.md §5.1 requires a **32 px skeleton circle, no text, no flash**.

### 1.3 "Sign out" safety — ✅
Rendered only inside `user ?` branch (`StoreHeader.tsx:234`). Never shown while signed out.

### 1.4 Account menu missing — **P1**
Signed-in shows a profile link + standalone Sign out button.
design.md §5.1: a **menu** with Orders, Account, Sign out; must have `aria-expanded`, focus trap, Esc close.
**Files:** `StoreHeader.tsx:235–253`.

### 1.5 Cart badge not hidden at zero — **P2**
`StoreHeader.tsx:223`: badge span always rendered.
design.md §5.1: "Badge hidden at 0."

### 1.6 Raw `<img>` for logo and banner — **P1**
- `StoreHeader.tsx:184`: raw `<img>` for the logo.
- `DynamicHeroBanner.tsx:9`: raw `<img>` for hero banner (no width/height/priority).
design.md §7: `next/image` everywhere.

---

## 2. Data fetching

### 2.1 Main catalog — ✅ server-fetched
`page.tsx:199–237`: `async` server function awaited before render. First paint contains product titles.
design.md §7 — satisfied.

### 2.2 Discovery sections all client-side — **P1**
`HomepageDiscoverySections.tsx`: `'use client'` with `useQuery`; all four sections load after hydration.
"Latest products" and "Top offers" have no personalisation requirement and should be server-fetched.
design.md §7: "Fetch homepage data on the server so the first paint contains products."

### 2.3 Discovery loading = plain text — **P1**
`HomepageDiscoverySections.tsx:40`: `<p>Loading {title}…</p>` causes layout shift.
design.md §5.5: skeleton cards, same dimensions as real cards.

### 2.4 Discovery error — no retry — **P1**
`HomepageDiscoverySections.tsx:41`: error shows text only.
design.md §5.5: "plain cause + retry button."

### 2.5 Suggested section error hardcoded off — **P0**
`HomepageDiscoverySections.tsx:80`: `error={false}` is hardcoded. API failures are silently swallowed.

### 2.6 Discovery empty — no action — **P2**
`HomepageDiscoverySections.tsx:42`: "Nothing is available here yet." with no link.
design.md §5.5: "one sentence + one action."

---

## 3. State coverage matrix

| Section | Loading | Empty | Error | Retry |
|---------|---------|-------|-------|-------|
| Main catalog | ✅ (server) | ✅ `page.tsx:562` | ✅ `page.tsx:554` | ❌ no retry |
| Discovery — suggested | text spinner | text, no action | ❌ hardcoded off | ❌ |
| Discovery — latest | text spinner | text, no action | text only | ❌ |
| Discovery — shops | text spinner | text, no action | text only | ❌ |
| Discovery — offers | text spinner | text, no action | text only | ❌ |

---

## 4. Accessibility

| # | Issue | Priority | File | Line |
|---|-------|----------|------|------|
| A1 | No skip-to-content link | **P0** | `layout.tsx` | — |
| A2 | Two `<main>` elements: `page.tsx` + `CatalogProductListing.tsx` | **P0** | `CatalogProductListing.tsx` | 154 |
| A3 | All-caps eyebrow text (`A MARKETPLACE FOR…`, `JUST IN`, etc.) | **P1** | `page.tsx:371,442`; `HomepageDiscoverySections.tsx:36` | |
| A4 | Hero feature card uses `<h2>` before catalog section `<h2>` | **P1** | `page.tsx` | 420 |
| A5 | No seller name link on product card | **P1** | `page.tsx:580`; `CatalogProductListing.tsx:60` | |
| A6 | Ratings shown at `0.0` with no review count | **P1** | `CatalogProductListing.tsx` | 77 |
| A7 | No `:focus-visible` ring definitions | **P2** | `global.css` | — |
| A8 | No `prefers-reduced-motion` media query | **P2** | `global.css` | — |

---

## 5. Performance

| # | Issue | Priority | File | Line |
|---|-------|----------|------|------|
| P1 | Raw `<img>` for logo | **P1** | `StoreHeader.tsx` | 184 |
| P2 | Raw `<img>` for hero banner | **P1** | `DynamicHeroBanner.tsx` | 9 |
| P3 | `ProductImages` passes `unoptimized` — no optimization | **P1** | `ProductImages.tsx` | 48, 75 |
| P4 | `ProductImages sizes` don't match 2→3→4→5 column grid | **P2** | `ProductImages.tsx` | 44 |
| P5 | No `priority` on above-the-fold first row cards | **P2** | `page.tsx` | 580 |
| P6 | `force-dynamic` + `cache:'no-store'` — zero caching | **P2** | `page.tsx` | 64 |
| P7 | No `next/font/google` — system stack used | **P1** | `layout.tsx` | — |

---

## 6. Visual consistency / design token gaps

### 6.1 No design tokens — **P1**
`global.css` uses raw hex values; no CSS custom property (`--ink`, `--primary`, etc.) definitions.
design.md §3.1 specifies the full token set.

### 6.2 Color discrepancies vs design.md tokens
| Current hex | Nearest token | Token value |
|-------------|--------------|-------------|
| `#faf9f6` (body bg) | `--surface` | `#F4F6F8` |
| `#24231f` (body text) | `--ink` | `#14181F` |
| `#315744` (brand mark) | `--primary` | `#0F6B6B` |

### 6.3 `formatPrice` inconsistency — **P1**
- `page.tsx:165–169`: outputs `1,299.00` (no currency symbol).
- `CatalogProductListing.tsx:77`: outputs `$1,299.00` (USD).
Two different formats in the same app. design.md says `₹1,299` as example but opens question #1.
**A single shared util is needed; currency must be decided.**

### 6.4 Homepage layout vs design.md wireframe — **P1**
Current page has a full 12-item paginated catalog on the homepage.
design.md §4.1 shows two curated 5-card rows ("New arrivals", "Popular right now") and a deals band.
Missing: featured-deals band (`--deal` background), "Shop by category" image tiles, "Sell on EShop" slim band.
Extra: paginated catalog with filters.

### 6.5 Footer bare — **P2**
`page.tsx:698–701`: only "EShop" + prices note.
design.md §4.1: "Help · Returns · Sell on EShop · Legal" links.

### 6.6 Sticky header shadow missing — **P2**
design.md §3.3: shadow after scrolling 8 px. `StoreHeader` has no scroll listener.

---

## 7. Conflicts: code vs design.md — which wins

| Conflict | Winner | Reason |
|----------|--------|--------|
| Homepage has paginated catalog; design.md has two 5-card rows | **Code wins (flag for redesign)** | Removing the catalog is out of scope for a homepage-only audit. |
| `formatPrice` inconsistency | **design.md wins** | Bug regardless — must be unified. |
| System font stack | **design.md wins** | Fonts are explicitly specified; `next/font` has no layout shift risk. |
| All-caps eyebrow labels | **design.md wins** | design.md §3.2 is explicit; all-caps also has screen reader concerns. |
| `unoptimized` on `next/image` | **design.md wins** | Bypasses optimization entirely; must be removed and hostname configured. |

---

## 8. Summary — all issues ranked

| # | Issue | Priority |
|---|-------|----------|
| 1 | No skip-to-content link | **P0** |
| 2 | Two `<main>` elements | **P0** |
| 3 | Discovery suggested section swallows errors silently | **P0** |
| 4 | Auth loading = text flash (not skeleton) | **P1** |
| 5 | Signed-in account has no dropdown menu | **P1** |
| 6 | Discovery sections fully client-side | **P1** |
| 7 | Discovery loading = plain text, no skeleton | **P1** |
| 8 | Discovery error = no retry button | **P1** |
| 9 | Ratings shown at 0.0, no review count guard | **P1** |
| 10 | No design tokens (CSS custom properties) | **P1** |
| 11 | No custom fonts via `next/font/google` | **P1** |
| 12 | Raw `<img>` for logo + banner | **P1** |
| 13 | `ProductImages unoptimized` bypasses optimization | **P1** |
| 14 | `formatPrice` inconsistency / no currency symbol | **P1** |
| 15 | Homepage layout doesn't match design.md wireframe | **P1** |
| 16 | All-caps eyebrow labels | **P1** |
| 17 | No seller name link on product card | **P1** |
| 18 | Hero feature card `<h2>` before catalog `<h2>` | **P1** |
| 19 | No focus-visible ring definitions | **P2** |
| 20 | Cart badge shown at 0 | **P2** |
| 21 | Sticky header no scroll shadow | **P2** |
| 22 | Discovery empty states have no action | **P2** |
| 23 | Footer bare (no Help / Legal links) | **P2** |
| 24 | `force-dynamic` + `cache:'no-store'` — no caching | **P2** |
| 25 | `ProductImages sizes` don't match grid | **P2** |
| 26 | No `prefers-reduced-motion` rule | **P2** |

---

## 9. Open questions answered (design.md §10)

| Q | Answer |
|---|--------|
| **Currency?** | Code splits between USD (`CatalogProductListing`) and no symbol (`page.tsx`). **Needs product owner decision before `formatPrice` is unified.** |
| **Ratings + discount fields?** | `rattings` (float) exists, defaults to 0. No review count field. **Guard: hide stars when `rattings <= 0`.** |
| **Real category list + images?** | Categories are dynamic strings from API; no images. "Shop by category" must use text-only tiles. |
| **Brand logo?** | Path `/brand/eshop-logo.svg` hardcoded but file existence not confirmed. A fallback wordmark is needed. |
