# Dinou v10.0.10 Regression Brief (`Check #87`) — Stale Client Router Cache (`pageCache` / `layoutCache`) on Explicit `revalidate = 0` Re-Visits

> **Audience:** `dinou-e2e` Agent (TDD reproduction, regression test authoring, and core fix verification for Dinou `10.0.10`)  
> **Discovered In:** `dinou-benchmark` Phase 8 — **Check `#87`** (`rigorous-cube-87-router-coherence`) against Dinou `10.0.9` (Node.js AOT Dual-Bundle)  
> **Files Affected:** `dinou/core/handler.js`, `dinou/core/client.jsx`, `dinou/core/client-webpack.jsx`

---

## 1. Executive Summary of the Bug

On Dinou `10.0.9`, consider a route whose `page_functions.ts` **explicitly opts out of caching**:

```ts
// src/router-coherence/dyn-c/page_functions.ts
export const revalidate = 0;
```

Perform a standard forward `<Link>` round-trip without `fresh`:

1. Click `<Link href="/.../dyn-c">` → renders fresh **`100`** (stored in client `pageCache`).
2. Click `<Link href="/.../static-b">` → renders sibling route.
3. Server data for `dyn-c` changes (`100 → 876`, e.g., out-of-band DB update, another user, or webhook — **no** Server Function on the current tab).
4. Click normal `<Link href="/.../dyn-c">` (no `fresh` prop):
   - **Expected (`y-phase8-cube-tests.md` Check `#87`):** Client bypasses stale `pageCache` and renders fresh **`876`** (matching PPR routes and Next.js 16 `staleTimes.dynamic = 0`).
   - **Actual on Dinou `10.0.9`:** Client reuses the frozen visit #1 promise from `pageCache` and renders stale **`100`** indefinitely until hard reload or `<Link fresh>`!

The same staleness occurred when:
- The user first landed on a `revalidate = 0` page via direct SSR (`window.__DINOU_INLINE_RSC__ = true`), navigated away, and returned via `<Link>`.
- The user exited an explicit `revalidate = 0` nested layout (`nextLayoutKey !== prevLayoutKey`) and later re-entered it via `<Link>`.

---

## 2. Exact Root Cause & Critical Non-Regression Constraint

### Why Dinou `10.0.9` Froze `dyn-c`

In `dinou/core/handler.js`, the server already emits `X-Dinou-Cache-Mode: dynamic` (at line `4390`) and `window.__DINOU_PAGE_CACHE_MODE__ = "dynamic"` (at line `6498`). However, both `dinou/core/client.jsx` and `dinou/core/client-webpack.jsx` explicitly excluded `"dynamic"` from volatility:

```js
// Dinou 10.0.9 — client.jsx & client-webpack.jsx (lines 911, 1016–1021, 1214–1219)
if (initPageMode === "ppr") {
  volatilePageCacheKeys.add(url);
}

const cacheMode = (res.headers.get("x-dinou-cache-mode") || "").toLowerCase();
if (cacheMode === "ppr") {
  volatilePageCacheKeys.add(url);
} else if (cacheMode === "static" || cacheMode === "dynamic") {
  volatilePageCacheKeys.delete(url); // ❌ Froze explicit revalidate = 0 routes!
}
```

### Why Naively Marking ALL `cacheMode === "dynamic"` Volatile Breaks Existing Invariants!

When we initially changed `if (cacheMode === "ppr" || cacheMode === "dynamic")`, Check `#87` turned green — **but full regression testing caught a critical failure on Check `#31` (`rigorous-hs-cache-slot-unmounted`)**!

Why did Check `#31` fail?
- In Check `#31`, Page A (`/rigorous/hs-cache-slot`) explicitly declares **`export const revalidate = 3600;`** in `page_functions.ts` (`isDynamicConfig === false`), **not** `revalidate = 0`.
- Inside `page.tsx` (a non-PPR page), it embeds a `<DinouCacheSlot id="hscs-page-a-dyn-slot" revalidate={0}>`, which causes an **implicit** dynamic bailout (`rscDynamicState.value = true`), making `X-Dinou-Cache-Mode` equal `"dynamic"` even though the page itself is configured as a 3600s host!
- Check `#31` verifies that when the user navigates `Page A → Page B`, refreshes Page A's unmounted slot via `refreshSlot("hscs-tag-page-a-slot", { fresh: true })`, and navigates back to Page A via normal `<Link>`, Dinou serves Page A from client `pageCache` (`0` page RSC fetches, host stays `100`) and overlays the refreshed slot from `slotOverrideCache` (`410`).

Therefore, **volatility must distinguish explicit `revalidate = 0` routes/layouts from implicit dynamic bailouts**!

---

## 3. Exact Fix (Minimal, Backwards-Compatible Signal)

Keep `X-Dinou-Cache-Mode` (`"static" | "ppr" | "dynamic"`) **100% unchanged**, and emit a dedicated explicit volatility signal for PPR and explicit `revalidate = 0` segments only:

### 3.1 `dinou/core/handler.js`
1. **RSC endpoint (`/____rsc_page____` & `/____rsc_layout____`, right after setting `X-Dinou-Cache-Mode`):**
   ```js
   const hasExplicitDynamicSegment = isLayoutReq
     ? Boolean(
         layoutConfig?.isDynamic ||
           perimeterLayoutChain.some((entry) => entry?._layoutConfig?.isDynamic)
       )
     : Boolean(pageConfig?.isDynamicConfig);
   if (isRoutePpr || hasExplicitDynamicSegment) {
     bridge.setHeader("X-Dinou-Cache-Volatile", "1");
   }
   ```
2. **Initial SSR inline RSC bootstrap (`canUseInlineRsc` block):**
   ```js
   const initialPageVolatile = Boolean(
     isPprConfig || isPagePprConfig || isDynamicConfig
   );
   const initialLayoutVolatile = Boolean(
     isPprConfig || hasDynamicLayoutConfig
   );
   bootstrapScriptContent +=
     "window.__DINOU_INLINE_RSC__ = true;\n" +
     `window.__DINOU_PAGE_CACHE_MODE__="${initialPageCacheMode}";\n` +
     `window.__DINOU_PAGE_VOLATILE__=${initialPageVolatile ? "true" : "false"};\n` +
     `window.__DINOU_LAYOUT_VOLATILE__=${initialLayoutVolatile ? "true" : "false"};\n` +
     "window.__DINOU_RSC_P__ = window.__DINOU_RSC_P__ || [];\n" +
     "window.__DINOU_RSC_L__ = window.__DINOU_RSC_L__ || [];\n";
   ```

### 3.2 `dinou/core/client.jsx` & `dinou/core/client-webpack.jsx` (Identical in Both)
1. **Initial inline page hydration:**
   ```js
   const inlineRes = isInitialHydration && !version ? consumeInlineRscResponse("P") : null;
   if (inlineRes && typeof window !== "undefined") {
     const initPageMode = String(window.__DINOU_PAGE_CACHE_MODE__ || "").toLowerCase();
     const initPageVolatile = Boolean(window.__DINOU_PAGE_VOLATILE__);
     window.__DINOU_PAGE_CACHE_MODE__ = null;
     window.__DINOU_PAGE_VOLATILE__ = false;
     if (initPageMode === "ppr" || initPageVolatile) {
       volatilePageCacheKeys.add(url);
     }
   }
   ```
2. **RSC page fetch response:**
   ```js
   const cacheMode = (res.headers.get("x-dinou-cache-mode") || "").toLowerCase();
   const isExplicitVolatile = res.headers.get("x-dinou-cache-volatile") === "1";
   if (cacheMode === "ppr" || isExplicitVolatile) {
     volatilePageCacheKeys.add(url);
   } else if (cacheMode === "static" || cacheMode === "dynamic") {
     volatilePageCacheKeys.delete(url);
   }
   ```
3. **Initial inline layout hydration:**
   ```js
   const inlineRes = isInitialHydration && !version ? consumeInlineRscResponse("L") : null;
   if (inlineRes && typeof window !== "undefined") {
     const initLayoutVolatile = Boolean(window.__DINOU_LAYOUT_VOLATILE__);
     window.__DINOU_LAYOUT_VOLATILE__ = false;
     if (initLayoutVolatile) {
       volatileLayoutCacheKeys.add(cacheKey);
     }
   }
   ```
4. **RSC layout fetch response:**
   ```js
   const layoutCacheMode = (res.headers.get("x-dinou-cache-mode") || "").toLowerCase();
   const isLayoutExplicitVolatile = res.headers.get("x-dinou-cache-volatile") === "1";
   if (layoutCacheMode === "ppr" || isLayoutExplicitVolatile) {
     volatileLayoutCacheKeys.add(cacheKey);
   } else if (layoutCacheMode === "static" || layoutCacheMode === "dynamic") {
     volatileLayoutCacheKeys.delete(cacheKey);
   }
   ```

---

## 4. Behavioral Matrix After Fix

| Route / Segment Kind | `X-Dinou-Cache-Mode` | `X-Dinou-Cache-Volatile` | Forward `<Link>` Re-Visit | `<Link fresh>` | `Back` / `Forward` (`popstate`) |
|---|---|---|---|---|---|
| Static / ISR (`revalidate = 3600` or `false`) | `static` | *(absent)* | Cached (`0` reqs) | Fresh fetch | Instant from cache |
| Static host (`revalidate = 3600`) with `<DinouCacheSlot revalidate={0}>` (implicit bailout) | `dynamic` | *(absent)* | Cached (`0` reqs) + `slotOverrideCache` | Fresh fetch | Instant from cache |
| PPR (`ppr = true`) | `ppr` | `1` | Fresh dynamic holes (static shell cached on server) | Fresh fetch | Instant from cache |
| Explicit `revalidate = 0` page (`isDynamicConfig = true`) | `dynamic` | `1` | Always fresh fetch (`0` stale data) | Fresh fetch | Instant from cache |
| Explicit `revalidate = 0` layout (`hasDynamicLayoutConfig = true`) | `dynamic` | `1` | Shared siblings stay mounted; re-entering from outside fetches fresh layout | Fresh fetch | Instant from cache |

---

## 5. TDD Reproduction Recipe for `dinou-e2e`

### Fixtures
Under your test route branch (e.g., `src/t-3d-cube/router-coherence/`):
1. `layout.tsx` + `layout_functions.ts` (`ppr = true`, `revalidate = 3600`): renders normal `<Link>`s (no `fresh` prop) to `static-b`, `ppr-a`, `dyn-c`, and `dyn-sub/leaf`.
2. `static-b/page.tsx` + `page_functions.ts` (`revalidate = 3600`): renders `staticBSeq`.
3. `dyn-c/page.tsx` + `page_functions.ts` (**`export const revalidate = 0;`**): renders `dynCSeq`.
4. `dyn-sub/layout.tsx` + `layout_functions.ts` (**`export const revalidate = 0;`**): renders `dynSubL2Seq`, plus `dyn-sub/leaf/page.tsx` (`revalidate = 3600`).
5. An implicit-bailout host (`revalidate = 3600` page containing `<DinouCacheSlot revalidate={0}>` + a cached `<DinouCacheSlot revalidate={3600}>`, identical to Check `#31`).

### Assertions (Run Across Esbuild, Rollup & Webpack; Chromium, Firefox & WebKit)
1. **Explicit `revalidate = 0` page forward re-visit (`C → B → C`):**
   - Start from `/static-b`, click normal `<Link href="/.../dyn-c">` → assert `dynCSeq === "100"` and response headers carry `X-Dinou-Cache-Mode: dynamic` + `X-Dinou-Cache-Volatile: 1`.
   - Click `<Link href="/.../static-b">`.
   - Mutate `dynCSeq = 876` on the server (out-of-band / without calling any `revalidate*()`).
   - Click normal `<Link href="/.../dyn-c">` → **RED on `10.0.9` (`100`), GREEN on `10.0.10` (`876`)**.
2. **Initial SSR inline hydration → away → back (`SSR dyn-c → B → dyn-c`):**
   - `page.goto("/.../dyn-c")` (`100`, verifies `window.__DINOU_PAGE_VOLATILE__ === true`).
   - Click `<Link href="/.../static-b">`, mutate `dynCSeq = 877`, click `<Link href="/.../dyn-c">` → renders **`877`**.
3. **Explicit `revalidate = 0` layout re-entry (`dyn-sub/leaf → static-b → dyn-sub/leaf`):**
   - Visit `dyn-sub/leaf` (`dynSubL2Seq = 100`), navigate to `static-b`, mutate `dynSubL2Seq = 878`, navigate back to `dyn-sub/leaf` → `dynSubL2Seq` updates to **`878`**.
4. **Non-regression assertions:**
   - **Static `<Link>` vs `<Link fresh>` (Check `#23`):** Visiting `static-b` (`100`) → `ppr-a` → out-of-band server revalidation to `260` → normal `<Link href="/.../static-b">` serves **`100`** with `0` network requests, while `<Link href="/.../static-b" fresh>` fetches **`260`**.
   - **Static-configured host with `<DinouCacheSlot revalidate={0}>` (Check `#31`):** Visiting Page A (`revalidate = 3600` + `<DinouCacheSlot revalidate={0}>`) → Page B → `refreshSlot()` for Page A's slot (`410`) with host poisoned (`999`) → normal `<Link>` back to Page A serves host **`100`** with `0` `/____rsc_page____` fetches and applies slot override **`410`**.
   - **History `Back` (`popstate`):** Navigating `dyn-c (876) → static-b` and calling `page.goBack()` restores `dyn-c` cleanly without hydration or router errors.

> **Migration Note for `dinou-e2e` Legacy Tests:** If any pre-Phase-8 test in `dinou-e2e` tested client `pageCache` deduplication (`<Link>` vs `<Link fresh>`) on a route with explicit `export const revalidate = 0;`, update that test to target a static/ISR route (`revalidate = 3600` or `false`, matching Check `#23`), because explicit `revalidate = 0` routes now faithfully deliver fresh data on forward `<Link>` navigations.

---

## 6. Verification Evidence in `dinou-benchmark`

- `node scripts/verify.mjs --only=dinou --skip-build --checks=23,31,87` → **`3 / 3` (100% PASS)**
- `node scripts/verify.mjs --only=dinou --skip-build --checks=87-90` → **`4 / 4` (100% PASS)**
- `node scripts/verify.mjs --only=dinou --skip-build --checks=1-90` → **`90 / 90` (100% PASS)** — zero hydration errors, zero router errors, 0 `export-static` internal leaks (`#74`), and 3/3 compiled standalone Node/Bun/Deno binaries passing (`#78`).
