# Next.js 16.4.6 (`cacheComponents: true`) — Documented Benchmark Failure Reasons

This living technical log tracks the concrete, verified root causes behind Next.js `16.4.6` (`cacheComponents: true`) check failures in the Dinou vs. Next.js 3D Caching Cube benchmark (`scripts/verify.mjs`).

> **Scope & Ordering Note:** Entries are recorded incrementally starting from **Phase 7 (`Check #85`)** onward. Failures from earlier phases (`#1–#84`) will be backfilled into the dedicated section below once the full phase rollout finishes and a complete end-to-end `verify.mjs` pass is executed.

---

## Summary Table (Recorded So Far)

| Check | Suite / Test Name | Status on Next.js `16.4.6` | Primary Root Cause Category |
|---|---|---|---|
| `#85` | `rigorous-cube-85-mid-isr-status` | **FAIL** | Streaming PPR `<Suspense>` `200 OK` status lock on short-TTL `notFound()` + missing custom HTTP status (`410`) API in App Router pages |

---

## Detailed Failure Analyses

### Check `#85` — `rigorous-cube-85-mid-isr-status` (Phase 7, Stage 1: Mid-ISR Non-200 Outcome Transitions)

- **Observed Failure Output:**
  `TTL=1s Mid-ISR 200->404 expected 404 + cube-mis-404-view, got status=200`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/mid-isr-status/to-not-found-ttl/[slug]/page.tsx`
  - `apps/next/src/app/rigorous/cube/mid-isr-status/to-gone-410/page.tsx`
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeMisNotFoundTtlState`, `getCubeMisGone410State`)
  - `scripts/verify.mjs` (Check `#85`)

#### Root Cause 1 — Short-TTL (`expire < 300`) `"use cache"` Forced Inside `<Suspense>` Prevents Real HTTP `404` Mid-ISR
1. Under Next.js 16 `cacheComponents: true`, any `"use cache"` function with a short expiration window (`cacheLife({ stale: 0, revalidate: 1, expire: 1 })`, i.e., `expire < 300`) is rejected at build/prerender time unless awaited inside a `<Suspense>` boundary.
2. Wrapping the cached route body (`MisNotFoundTtlBody`) in `<Suspense>` causes Next.js PPR to **flush the static shell and HTTP `200 OK` response headers immediately** before evaluating the short-TTL cached body.
3. When the 1-second TTL expires and `getCubeMisNotFoundTtlState("flash-sale")` re-executes with `cubeMisTriggerNotFoundTtl: true`, calling `notFound()` inside the suspended subtree can no longer alter the HTTP status code already sent on the wire. Next.js streams the `not-found.tsx` UI (with `<meta name="robots" content="noindex">`), but the HTTP status remains **`200 OK`** instead of **`404 Not Found`**.
4. **Contrast with Dinou:** Dinou evaluates route-level `revalidate = 1` and `validateParams()` / dynamic tombstones before committing response headers (and transitions the route via `transitionPageToDynamicTombstone({ notFound: true })`), returning a genuine HTTP **`404 Not Found`** with `not_found.tsx` both on explicit `revalidatePage()` and after clock-based `revalidate = 1` expiration.

#### Root Cause 2 — No Server Component Page API for Custom Non-200 HTTP Status Codes (e.g., `410 Gone`)
1. Even if Check `#85` progressed past the `TTL=1s` `200 → 404` sub-case, the immediately following sub-case tests a previously cached `200` route transitioning mid-ISR to **`410 Gone`** with a custom `"Product Permanently Retired"` body (`/rigorous/cube/mid-isr-status/to-gone-410`).
2. Next.js App Router Server Component pages (`page.tsx`) do **not** expose a response status mutation API (no `res.status(410)` equivalent — `next/navigation` only exposes `notFound()` for `404` and `redirect()` / `permanentRedirect()` for `307`/`308`, while `forbidden()` / `unauthorized()` are experimental auth-specific helpers for `403`/`401`).
3. Consequently, an App Router page rendering a retired-product view cannot emit a real HTTP **`410 Gone`** status code mid-ISR; it returns **`200 OK`** unless offloaded outside React page rendering to a Route Handler or Proxy/Middleware rewrite that duplicates application data/state logic.
4. **Contrast with Dinou:** `getContext().res.status(410)` works directly inside a Server Component page; `cache-revalidate.js` detects any non-200 status (`hasNon200Status`), transitions the cached route to a dynamic tombstone so the `410` response is never mistakenly cached as `200 OK`, serves real HTTP `410` on subsequent requests, and recovers cleanly back to cached `200 OK` once the route is re-enabled and revalidated.

---

## Backlog (To Be Completed After Full `verify.mjs` Pass)

- **Checks `#1–#84`:** To be populated with verified failure reasons after all remaining phases are implemented and a full end-to-end `node scripts/verify.mjs` run completes.
