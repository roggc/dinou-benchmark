# Next.js 16.4.6 (`cacheComponents: true`) — Documented Benchmark Failure Reasons

This living technical log tracks the concrete, verified root causes behind Next.js `16.4.6` (`cacheComponents: true`) check failures in the Dinou vs. Next.js 3D Caching Cube benchmark (`scripts/verify.mjs`).

> **Scope & Ordering Note:** Entries are recorded incrementally starting from **Phase 7 (`Check #85`)** onward. Failures from earlier phases (`#1–#84`) will be backfilled into the dedicated section below once the full phase rollout finishes and a complete end-to-end `verify.mjs` pass is executed.

---

## Summary Table (Recorded So Far)

| Check | Suite / Test Name | Status on Next.js `16.4.6` | Primary Root Cause Category |
|---|---|---|---|
| `#85` | `rigorous-cube-85-mid-isr-status` | **FAIL** | Streaming PPR `<Suspense>` `200 OK` status lock on short-TTL `notFound()` + missing custom HTTP status (`410`) API in App Router pages |
| `#88` | `rigorous-cube-88-encoded-params` | **FAIL** | App Router passes undecoded percent-encoded `params` (`caf%C3%A9`) + cache-tag/path drift + no relative `revalidatePath("./")` |
| `#89` | `rigorous-cube-89-http-head-headers` | **FAIL** | Next.js overwrites/clobbers custom `Vary: Accept-Language` set in `proxy.ts` + no page-level `res.setHeader()` / `410` status API |
| `#90` | `rigorous-cube-90-edge-races-slots-cache` | **FAIL** | Nested `not-found.tsx` ignored on unmatched URLs (falls back to global `/_not-found`) + `error.tsx` is Client-only (cannot host Server Component cache slots) |
| `#91` | `rigorous-z-91-http-security` | **FAIL** | Spoofed `X-Forwarded-Host` & missing-`Origin` `Sec-Fetch-Site: cross-site` CSRF bypasses execute Server Actions (`200 OK`) + Open Redirects (`//`, `/\`) + `500` on `>1MB` body & unsatisfiable `Range` (`416`) |
| `#94` | `rigorous-z-94-env-secret-isolation` | **FAIL** | Client Component Pass B SSR runs against live Node `process.env`, leaking private secrets into initial SSR HTML (`CANARY_PRIVATE_*`) and causing React `#418` hydration mismatch |
| `#95` | `rigorous-z-95-router-ux-resilience` | **FAIL** | App Router does not observe/scroll to `#hash` anchors streamed inside async `<Suspense>` boundaries (`scrollY = 0`) + mid-SPA `503` triggers hard MPA reload wiping SPA state |
| `#98` | `rigorous-z-98-storage-fault-tolerance` | **FAIL** | `Dinou-Core` capability — built-in distributed storage adapters with timeout guards (`RedisStorage`, `CloudflareKVStorage`, `DenoKVStorage`) not included in Next.js core |
| `#100` | `rigorous-z-100-http-etag-options-errtitle` | **FAIL** | `OPTIONS` on `public/` static file returns HTTP `500` + Client-only `error.tsx` `<title>` leaves duplicate root metadata `<title>` first so `document.title` does not update |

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

### Check `#88` — `rigorous-cube-88-encoded-params` (Phase 8, Stage 2: Unicode, Spaces & Percent-Encoded Dynamic Parameters)

- **Observed Failure Output:**
  `Encoded SSR café/crème brûlée expected 200 + decoded params, got status=200`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/encoded-params/[category]/layout.tsx`
  - `apps/next/src/app/rigorous/cube/encoded-params/[category]/[slug]/page.tsx`
  - `apps/next/src/app/rigorous/cube/encoded-params/actions.ts`
  - `scripts/verify.mjs` (Check `#88`)

#### Root Cause 1 — App Router Passes Undecoded Percent-Encoded Strings in `params`
1. When requesting `GET /rigorous/cube/encoded-params/caf%C3%A9/cr%C3%A8me%20br%C3%BBl%C3%A9e`, Next.js `16.4.6` passes raw percent-encoded strings to both `layout.tsx` and `page.tsx` via `await params`:
   - `params.category === "caf%C3%A9"` (instead of `"café"`)
   - `params.slug === "cr%C3%A8me%20br%C3%BBl%C3%A9e"` (instead of `"crème brûlée"`)
2. This directly contradicts the decoded UTF-8 values returned by `generateStaticParams()` (`{ category: "café", slug: "crème brûlée" }`), forcing every page, layout, and cached helper to manually call `decodeURIComponent()` on every param.

#### Root Cause 2 — Cache Tag / Revalidation Key Drift & No Relative `revalidatePath("./")`
1. Because runtime `params` remain percent-encoded, tags derived from `params` (e.g., `enc-cat-${category}`, `page:/.../caf%C3%A9/...`) do not match decoded invalidation calls (`enc-cat-café`, `page:/.../café/...`) unless developers manually normalize every segment.
2. Additionally, Next.js `revalidatePath("./")` does not resolve relative paths against the active request URL inside Server Actions.
3. **Contrast with Dinou:** Dinou decodes dynamic route segments canonically across SSG, ISG, Direct SSR, `/____rsc_page____`, `/____rsc_layout____`, `/____rsc_slot____`, and `normalizeRevalidatePath()` — supporting encoded, decoded, trailing-slash, and relative `"./"` revalidations identically with zero duplicate shadow cache directories.

---

### Check `#89` — `rigorous-cube-89-http-head-headers` (Phase 8, Stage 3: HTTP `HEAD` Semantics & Custom Headers)

- **Observed Failure Output:**
  `GET dynamic-vary missing Vary: Accept-Language, got "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/proxy.ts` (`res.headers.set("Vary", "Accept-Language")`)
  - `apps/next/src/app/rigorous/cube/http-head-headers/dynamic-vary/page.tsx`
  - `scripts/verify.mjs` (Check `#89`)

#### Root Cause 1 — Next.js Clobbers Custom `Vary` Headers Set in `proxy.ts`
1. In `apps/next/src/proxy.ts`, the proxy explicitly sets `res.headers.set("Vary", "Accept-Language")` on `/rigorous/cube/http-head-headers/dynamic-vary` (while successfully preserving `X-Cube-Plugin-Hdr`, `X-Cube-Dyn-Hdr`, and `Cache-Control` on sibling routes).
2. During App Router rendering, Next.js `16.4.6` unconditionally **overwrites** the `Vary` header with its internal RSC negotiation list (`"rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"`), silently dropping `Accept-Language` instead of merging it.

#### Root Cause 2 — Missing Server Component Response Header / `410` Status APIs
1. Next.js App Router pages (`page.tsx`) have no `res.setHeader(...)` primitive to emit route-specific response headers (like `X-Cube-Page-Dyn` or `Vary`) directly from server-rendered page logic.
2. In the tombstoned `HEAD` sub-cases of `#89`, Next.js also cannot return HTTP `410` for `HEAD /rigorous/cube/mid-isr-status/to-gone-410` (same App Router limitation documented in Check `#85`).
3. **Contrast with Dinou:** Dinou preserves custom `Cache-Control`, `Vary`, and `X-*` headers set in both `plugin.onRequest` and `getContext().res.setHeader(...)` across static cache hits, Pure PPR streaming (`handlePprResume`), dynamic routes, and `revalidatePage()`, and serves RFC 9110-compliant empty-body `HEAD` responses across Static, Pure PPR (without executing dynamic holes), Asymmetric 3D PPR, Dynamic, `404`, `410`, and `302` routes.

---

### Check `#90` — `rigorous-cube-90-edge-races-slots-cache` (Phase 8, Stage 4: Edge Races, Multi-Slot Tags, Slot Edge Placements & `React.cache()`)

- **Observed Failure Output:**
  `not_found.tsx slot baseline expected 404 + slot seq 100, got status=404 seq=null`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/edge-races/not-found.tsx`
  - `apps/next/src/app/rigorous/cube/edge-races/error.tsx`
  - `scripts/verify.mjs` (Check `#90`)

#### Root Cause 1 — Nested `not-found.tsx` Ignored on Unmatched URLs
1. Requesting `GET /rigorous/cube/edge-races/missing-leaf` (an unmatched URL inside the `/rigorous/cube/edge-races/` layout segment) returns HTTP `404` rendered by the **global root `/_not-found`**, completely bypassing `apps/next/src/app/rigorous/cube/edge-races/not-found.tsx` (`has cube-er-404-view: false`, `has cube-er-nf-slot-seq: false`).
2. In Next.js App Router, segment-scoped `not-found.tsx` boundaries are only invoked when a matched `page.tsx` explicitly calls `notFound()` — unmatched sub-paths under a nested route tree cannot render their segment's `not-found.tsx` without introducing a catch-all `[...notFound]` workaround.

#### Root Cause 2 — `error.tsx` Must Be a Client Component (Cannot Host Server-Cached Slots)
1. Even if Check `#90` progressed past `not-found.tsx`, the next sub-case verifies a cached server slot rendered inside `error.tsx` and invalidated via `revalidateTag("er-err-slot-tag")`.
2. Next.js enforces `"use client"` on every `error.tsx` boundary, making it structurally impossible to render a Server Component (`"use cache"` slot) directly inside `error.tsx`.
3. **Contrast with Dinou:** Dinou resolves the nearest segment `not_found.tsx` automatically for any unmatched sub-path AND supports Server Component `error.tsx` boundaries — allowing `<DinouCacheSlot>` inside both `not_found.tsx` and `error.tsx` with full `revalidateTag()` support and zero tag leakage into healthy sibling routes.

---

### Check `#91` — `rigorous-z-91-http-security` (Series Z, Tanda Z-A: HTTP Security & Hardening)

- **Observed Failure Output:**
  `CSRF spoofed X-Forwarded-Host must reject (>=400) without executing action: status=200, pingCount=3 (expected 2)`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/z/security/page.tsx`
  - `apps/next/src/app/rigorous/z/security/actions.ts`
  - `apps/next/public/z-range-sample.txt`
  - `scripts/verify.mjs` (Check `#91`)

#### Root Cause 1 — Spoofed `X-Forwarded-Host` Bypasses Server Action CSRF Protection by Default
1. When replaying a Server Action `POST` against standalone `next start` with `X-Forwarded-Host: evil.invalid` and `Origin: https://evil.invalid`, Next.js `16.4.6` blindly trusts `X-Forwarded-Host` as the expected host, considers `Origin` to match, returns **`200 OK`**, and **executes the Server Action** (`z91PingCount` incremented from `2 → 3`).
2. Next.js relies on an external reverse proxy unconditionally stripping/overwriting `X-Forwarded-Host`; in standalone Node/Docker deployments without such proxy normalization, any client can spoof `X-Forwarded-Host` to bypass Server Action Origin checks.

#### Root Cause 2 — `Sec-Fetch-Site: cross-site` Without `Origin` Executes Server Action (`200 OK`)
1. Sending `Sec-Fetch-Site: cross-site` without an `Origin` header also returned **`200 OK`** and **executed the Server Action** (`2 → 3`), because Next.js `16.4.6` does not enforce Fetch Metadata (`Sec-Fetch-Site`) rejection when `Origin` is absent.

#### Root Cause 3 — Open Redirects via Protocol-Relative `//` and Backslash `/\` Payloads
1. Invoking Next.js `redirect("//evil.invalid/pwn")` or `redirect("/\\evil.invalid/pwn")` from a Server Action causes the browser to attempt direct navigation to `http://evil.invalid/pwn` with no internal-path sanitization against protocol-relative or backslash-normalized redirect targets. (Next.js did block `javascript:` redirects.)

#### Root Cause 4 — Non-Standard `500` Status Codes on `>1 MB` Server Action Bodies & Unsatisfiable `Range` Headers
1. Sending a `1.25 MB` Server Action payload exceeding Next.js's default `1 MB` `bodySizeLimit` prevents execution (`executed=false`), but returns HTTP **`500`** (with a Flight error digest) instead of RFC 9110 **`413 Payload Too Large`**.
2. Sending an out-of-bounds `Range: bytes=99999-100000` header on `public/z-range-sample.txt` (100 bytes) returns HTTP **`500 Internal Server Error`** instead of RFC 9110 **`416 Range Not Satisfiable`**. (Valid `Range: bytes=0-9` does return `206`.)
3. **Contrast with Dinou:** Dinou ignores untrusted `X-Forwarded-Host` unless `security.trustProxy: true` is explicitly configured, blocks `Sec-Fetch-Site: cross-site` even without `Origin`, returns RFC **`413 Payload Too Large`** with `Connection: close` (RFC 9112 §9.6), sanitizes `//`, `/\`, and `javascript:` redirects to `/`, and returns spec-compliant **`206`** and **`416`** responses for byte-range requests.

---

### Check `#94` — `rigorous-z-94-env-secret-isolation` (Series Z, Tanda Z-B: Env & Secret Isolation in Production)

- **Observed Failure Output:**
  `SECRET LEAKED in SSR HTML (Pass B client SSR leaked Node process.env!): CANARY_PRIVATE_9F8E7D6C`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/.env`
  - `apps/next/src/app/rigorous/z/env-isolation/env-client.tsx`
  - `apps/next/src/app/rigorous/z/env-isolation/page.tsx`
  - `scripts/verify.mjs` (Check `#94`)

#### Root Cause — Client Component SSR Evaluates Against Live Node `process.env` (Secret Leak + React `#418`)
1. Next.js `16.4.6` keeps `.next/static/` browser bundles free of private env vars (and passed all 8 anti-bot `.env` probes and `/rigorous/z/docs/env`).
2. However, when server-rendering `"use client"` components (`Z94EnvClient`) to HTML during SSR, Next.js executes them against Node.js's live `process.env`. Any direct, destructured, bracket, or aliased `process.env` access to a non-`NEXT_PUBLIC_*` variable evaluates to the **real server secret** (`CANARY_PRIVATE_9F8E7D6C` and `CANARY_SECRET_1A2B3C`), embedding private secrets directly into the SSR HTML response!
3. When the browser hydrates the same component, client `process.env` returns `undefined`, immediately triggering **`Minified React error #418`** hydration mismatch.
4. **Contrast with Dinou:** Dinou's Dual-Engine compiles Pass B (`ssr-engine`) with `defineProcessEnvObject: true`, statically replacing `process.env` inside Client Component SSR with ONLY `DINOU_PUBLIC_*` keys — guaranteeing **0 private secret leaks in SSR HTML** and **0 `#418` hydration mismatches** across direct, destructured, bracket, and aliased reads, while Pass A Server Components (`rsc-engine`) still read full server secrets cleanly.

---

### Check `#95` — `rigorous-z-95-router-ux-resilience` (Series Z, Tanda Z-B: Advanced Client Router UX & Resilience)

- **Observed Failure Output:**
  `Async <Suspense> #hash failed to scroll down to #z95-anchor-bottom (scrollY=0)`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/z/router-ux/tall-a/tall-a-client.tsx`
  - `apps/next/src/app/rigorous/z/router-ux/tall-b/page.tsx`
  - `apps/next/src/app/rigorous/z/router-ux/flaky/page.tsx`
  - `scripts/verify.mjs` (Check `#95`)

#### Root Cause 1 — No Deferred `#hash` Anchor Scrolling for Async `<Suspense>` Boundaries
1. Next.js `16.4.6` passed rapid slow-redirect cancellation, `<Link scroll={false}>`, `router.push({ scroll: false })`, and `Back`/`Forward` scroll restoration.
2. However, when soft-navigating to `/rigorous/z/router-ux/tall-b#z95-anchor-bottom` where `#z95-anchor-bottom` streams in after `350ms` inside a `<Suspense>` boundary, App Router checks for the target anchor synchronously on commit before the boundary resolves and never retries on DOM insertion, leaving the user stranded at `window.scrollY === 0`.

#### Root Cause 2 — Mid-SPA `503` Recovery Falls Back to Hard MPA Browser Reload
1. In the mid-SPA outage sub-check (first soft-navigation fetch to `/rigorous/z/router-ux/flaky` returns HTTP `503`), Next.js's App Router abandons the SPA session and triggers a full MPA browser navigation, wiping in-memory SPA/layout state (`window.__Z95_SPA_ALIVE__ === undefined`).
2. **Contrast with Dinou:** Dinou's `scheduleHashScroll()` observes async `<Suspense>` / PPR hole DOM insertions via a bounded `MutationObserver` and scrolls accurately to `#z95-anchor-bottom`, and mid-SPA `503`/network failures evict the failed cache entry without reloading the page so subsequent soft-navigations recover cleanly in-place with full SPA state intact.

---

### Check `#98` — `rigorous-z-98-storage-fault-tolerance` (Series Z, Tanda Z-C: Remote Storage Outage & Timeouts — `Dinou-Core`)

- **Observed Failure Output:**
  `built-in distributed storage adapters with per-operation timeout guards (RedisStorage, CloudflareKVStorage, DenoKVStorage) are not included in Next.js core — requires custom cacheHandlers`
- **Root Cause (`Dinou-Core` Scope):**
  1. Like Checks `#63` and `#68`, Check `#98` validates built-in distributed cache storage adapters (`RedisStorage`, `CloudflareKVStorage`, `DenoKVStorage`) and their per-operation `timeoutMs` guards, `ECONNREFUSED` live SSR degradation, and intermittent flap recovery.
  2. Next.js core ships only an in-memory/filesystem cache handler by default; distributed Redis/KV outage resilience requires authoring and maintaining custom `cacheHandlers` outside core.

---

### Check `#100` — `rigorous-z-100-http-etag-options-errtitle` (Series Z, Tanda Z-C: Static `ETag`/`304`, `OPTIONS` & `error.tsx` `<title>`)

- **Observed Failure Output:**
  `OPTIONS /z-range-sample.txt returned 500`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/public/z-range-sample.txt`
  - `apps/next/src/app/rigorous/z/err-title/a/page.tsx`
  - `apps/next/src/app/rigorous/z/err-title/crash/error.tsx`
  - `scripts/verify.mjs` (Check `#100`)

#### Root Cause 1 — `OPTIONS` on `public/` Static Assets Crashes With HTTP `500`
1. Next.js `16.4.6` passed `ETag` / `If-None-Match` → `304 Not Modified` (0 bytes) and returned `405 Method Not Allowed` for `OPTIONS /rigorous/z/err-title/a`.
2. However, sending `OPTIONS /z-range-sample.txt` (a static file in `public/`) crashes Next.js's static file handler with HTTP **`500 Internal Server Error`** (mirroring the `500` crash on unsatisfiable `Range: 416` observed in Check `#91`).

#### Root Cause 2 — Duplicate `<title>` on `error.tsx` Prevents `document.title` Update
1. Because Next.js enforces `"use client"` on `error.tsx`, an error boundary cannot export Next.js's `metadata` object and must rely on React 19 `<title>Z100 Crash Recovery</title>` hoisting.
2. When soft-navigating into `/rigorous/z/err-title/crash`, Next.js leaves the root layout's metadata `<title>Next.js 16.4.6 · benchmark</title>` first in `<head>`, producing **two `<title>` tags** (`["Next.js 16.4.6 · benchmark", "Z100 Crash Recovery"]`) so `document.title` remains `"Next.js 16.4.6 · benchmark"` instead of `"Z100 Crash Recovery"`. (Pressing `Back` did restore `"Z100 Title A"` cleanly.)
3. **Contrast with Dinou:** Dinou serves `ETag` / `304` (0B), handles `OPTIONS` cleanly without `500`s, and cleanly hoists `<title>Z100 Crash Recovery</title>` inside `error.tsx` and restores `<title>Z100 Title A</title>` (single `<title>` tag) on `Back`.

---

## Backlog (To Be Completed After Full `verify.mjs` Pass)

- **Checks `#1–#84`:** To be populated with verified failure reasons after all remaining phases are implemented and a full end-to-end `node scripts/verify.mjs` run completes.
