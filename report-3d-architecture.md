# True End-to-End Orthogonal 3D Architecture (Dinou) vs. Server-Only Coupled Caching (Next.js)

> **Core Thesis**: **Next.js 16** implements 3D caching at server render time, but collapses into **1D (full-route) invalidation** on the client and suffers monolithic route-cache write races (`RC-14` in `16.5.0`). **Dinou 10** is a **True End-to-End Orthogonal 3D Framework** across **Server, Network, and Client**: every one of the three axes (Horizontal Layout/Page Segmentation, Vertical Cache-Slots, and Temporal PPR Streaming) can be cached, streamed, and surgically invalidated without dragging down or re-executing the other two.  
> **Companion Reports:** [`results_dinou_10.0.11_nextjs_16.5.0/REPORT.md`](./results_dinou_10.0.11_nextjs_16.5.0/REPORT.md) *(Current Official Results)* · [`report-verify-structure.md`](./report-verify-structure.md) · [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) · [`report-bench-structure.md`](./report-bench-structure.md) · [`report-infra.md`](./report-infra.md) · [`report-timeouts-diagnosis.md`](./report-timeouts-diagnosis.md) · [`report-timeouts-diagnosis-for-dumbs.md`](./report-timeouts-diagnosis-for-dumbs.md) · [`report-deep-dive-investigation.md`](./report-deep-dive-investigation.md) · Archived Run 1/2: [`previous/report-run2-results.md`](./previous/report-run2-results.md) · [`previous/report-run1-results.md`](./previous/report-run1-results.md) · [`previous/report-run1-run2-comparison.md`](./previous/report-run1-run2-comparison.md) · [`previous/report-verify.md`](./previous/report-verify.md)

---

## 1. How the 3D Cube Architecture Emerged

Modern React Server Components (RSC) frameworks face a three-dimensional caching and rendering problem. Rather than treating these features as isolated marketing checkboxes, `dinou-benchmark` was designed around a strict geometric matrix — the **3D Caching & Streaming Cube** — testing:
1. Each of the **3 individual axes** in isolation (`HS`, `Cache-Slot`, `PPR`),
2. All **3 pairwise axis intersections** (`PPR + Cache-Slot`, `HS + Cache-Slot`, `HS + PPR`), and
3. The **Triple Synergy vertex** (`HS + Cache-Slot + PPR` simultaneously).

By subjecting every vertex of this cube (and the surrounding production-hardening surface) to **100 end-to-end `1:1 Parity` Playwright & HTTP behavioral checks × `5` passes = `500` executions/framework** (`scripts/verify.mjs`) and **12 high-concurrency HTTP load routes** (`scripts/load.mjs`), **Dinou `10.0.11`** achieves **complete mathematical orthogonality** across both the server cache engine and the client DOM reconciler.

---

## 2. What Defines a True "3D Framework"? The Principle of Axis Orthogonality `(X, Y, Z)`

In geometry and systems engineering, three dimensions only constitute a true **3D space** if its three axes are **orthogonal (independent of one another)**: moving, expiring, or mutating a coordinate along one axis **must not destroy or force the recomputation of the other two axes**.

```text
                 Z-Axis: Temporal Segmentation (PPR)
              (t = 0 Static Shell vs. t > 0 Suspense Holes)
                                   ▲
                                   │         /rigorous/hs-ppr (X ∩ Z)
                     /rigorous/ppr ●───────────────────────●
                                  /│                      /│
                                 / │                     / │
     /rigorous/ppr-cache-slot   ●───────────────────────●  │  ◄── /rigorous/triple (X ∩ Y ∩ Z)
                  (Y ∩ Z)       │  │                    │  │      [TRIPLE SYNERGY VERTEX]
                                │  │                    │  │      • Dinou 10.0.11: 221.4 req/s (100/100 PASS · 500/500)
                                │  ●────────────────────│──●      • Next 16.5.0:   115.2 req/s (66/100 + 2 flaky · 337/500)
                                │ /  (Baseline Origin)  │ /        /rigorous/hs (X-Axis)
                                │/                      │/
  /rigorous/cache-slot (Y-Axis) ●───────────────────────●────────► X-Axis: Horizontal Segmentation (HS)
                               /           ▲                       (Root → L1 → L2 → Page + @slots)
                              /            └── /rigorous/hs-cache-slot (X ∩ Y)
                             ▼
            Y-Axis: Vertical Segmentation (Cache-Slot)
           (Isolated <DinouCacheSlot id / tags> Subtrees)
```

### The Three Axes Defined

1. **X-Axis — Horizontal Segmentation (*Structural Route Hierarchy / `HS`*)**:
   - Separates nested route segments (`RootLayout` → `L1 Layout` → `L2 Layout` → `Page` + parallel `@slots`) so that each segment maintains its own lifecycle, its own TTL, and its own surgical invalidation path without re-executing its ancestor layouts or descendant pages.
2. **Y-Axis — Vertical Segmentation (*Component Subtree Isolation / `Cache-Slot`*)**:
   - Separates arbitrary component islands (`<DinouCacheSlot id="..." tags={[...]}>`) *inside* a single Layout or Page (whether static, dynamic, or nested inside a streaming `<Suspense>` hole) so they can be cached, expired, or live-refreshed in the browser without re-executing the host Layout or host Page.
3. **Z-Axis — Temporal Segmentation (*Partial Prerendering & Streaming / `PPR`*)**:
   - Separates delivery across the time dimension within a single HTTP/RSC response: delivering the pre-rendered **Static Shell** instantaneously at `t = 0` (`~2.4 ms` TTFB from RAM) while streaming **Dynamic `<Suspense>` Holes** asynchronously at `t > 0` as they resolve.

---

## 3. Why Dinou 10.0.11 Is a True End-to-End Orthogonal 3D Framework

In **Dinou 10.0.11**, the three axes exist as first-class citizens **both in the server caching engine and in the browser router/reconciler**:

### 3.1 Orthogonal X-Axis (Horizontal Segmentation)
- **Server-Side Independence & Lazy HTML Re-Composition**:
  - Dinou provides distinct primitives for `revalidatePage()` and `revalidateLayout()`, plus independent clock-based TTLs for layouts and pages.
  - When `revalidateLayout("/rigorous/hs")` invalidates an ancestor layout (`L1`), Dinou lazily re-composes the full `index.html` document by combining the freshly rendered `L1` layout with the **already-cached RSC payload of the child page** — achieving **zero child page re-executions** and **zero React hydration errors** on hard navigation (`F5`).
- **Client-Side Independence**:
  - Calling `router.refresh()` in Dinou performs a **surgical page-only refresh** (re-fetching only the active page leaf while preserving the mounted Layout RSC tree and client state).
  - If the developer explicitly wants to refresh the layout hierarchy as well, Dinou provides `router.refresh({ layout: true })`.
  - Forward `<Link>` navigations deduplicate requests via the client `pageCache` (0 network fetches on repeat visits) while `<Link fresh>` bypasses the page cache without disturbing ancestor layouts.

### 3.2 Orthogonal Y-Axis (Vertical Segmentation via `<DinouCacheSlot>`)
- **End-to-End Addressable Boundaries (Not Just Server Memoization)**:
  - In Dinou, `<DinouCacheSlot id="..." tags={[...]}>` is not an invisible server-only function wrapper; it is an **addressable boundary across Server, Network, and Client DOM**.
  - When client code calls `refreshSlot("alpha")`, `refreshSlot("*", { fresh: true })`, or refreshes a tag-only slot, Dinou's client router requests **only that slot's RSC payload** from the server and patches it directly into the live React tree **without ever re-executing the host Layout or host Page**.
- **Client Concurrency & Unmounted Route Synchronization**:
  - **Last-Write-Wins (LWW) Concurrency Guard**: Each slot tracks a monotonic sequence counter on both server and client. If a slow `refreshSlot` (`250 ms`) resolves *after* a newer fast `refreshSlot` (`10 ms`), Dinou discards the late stale payload so the DOM and server cache both retain the newer state.
  - **Unmounted Slot Patching (`slotOverrideCache`)**: If a slot belonging to `Page A` is refreshed while the user is currently viewing `Page B`, Dinou surgically updates the slot override in memory without evicting `Page A` from the client `pageCache`. Navigating back to `Page A` renders the updated slot immediately with **0 page RSC network re-fetches**.

### 3.3 Orthogonal Z-Axis (Temporal Segmentation & Triple Synergy)
- In Dinou, `<DinouCacheSlot>` boundaries can be placed simultaneously inside the **`t = 0` PPR Static Shell** and inside **`t > 0` Dynamic `<Suspense>` Holes**, nested underneath a **Horizontally Segmented (`HS`) PPR Layout** with parallel `@sidebar` holes.
- Across all **100 `1:1 Parity` verification checks × 5 full runs (`500 / 500` check executions = `100.0%` PASS, `0` flaky)**, Dinou `10.0.11` maintains strict isolation across all three axes and every asymmetric intersection (`S→D→S→D`, nested slots in PPR holes, parallel `@slots`, route groups, catch-all ISG, and strict per-request CSP nonces over cached PPR shells).

---

## 4. Why Next.js 16.5.0 Is "2.5D": Server-Only Coupled Caching

**Next.js 16.5.0** (with `cacheComponents: true`, `reactCompiler: true`, `"use cache"`, `cacheLife`, `cacheTag`, and PPR) attempts to cover the three dimensions on the server, but suffers from a fundamental architectural limitation: **its segmentation exists during server rendering, but collapses into a single coupled pipeline whenever the client refreshes or invalidates state — and in `16.5.0` also suffers monolithic route-cache stale-write-wins poisoning (`RC-14`) under back-to-back invalidations**.

Across the **100-check `1:1 Parity` suite (`5` runs = `500` executions/framework)**, Next.js `16.5.0` achieves **`66 / 100` PASS (`5/5`)**, **`2` FLAKY checks (`#66` `3/5`, `#78` `4/5`)**, and **`32` deterministic failures (`0/5`)** — **`337 / 500` executions (`67.4%`)** across `14` unique root causes (`RC-01` – `RC-14`; full source-verified audit in [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md)). Under `200`-connection production load, Dinou `10.0.11` outperforms Next.js `16.5.0` across **all `7 / 7` vertices of the 3D Cube** (`1.30×` to `2.07×` higher throughput and up to `3.40×` lower `p99` tail latency):

### 4.1 Fracture #1: Next.js's Vertical Axis (`"use cache"`) Is Blind from the Client (`RC-01`, `11` Primary + `1` Underlying Failures)
- In Next.js, `"use cache"` is purely **server-side function memoization**; it has no addressable slot identity in the client DOM or network protocol:
  - When you invalidate a `"use cache"` boundary from the client (via a Server Action calling `updateTag()` or `revalidateTag()`), Next.js **cannot request or re-render just that cached component**. Instead, Next.js is forced to **re-execute the entire route hierarchy top-down** (re-running enclosing dynamic Layouts, dynamic Pages, and PPR dynamic `<Suspense>` holes) just to encounter the `"use cache"` function call during route rendering. *To move along the Vertical Axis (Y) in Next.js, you are forced to destroy the Horizontal Axis (X) and Temporal Axis (Z).*
  - **Empirical proof (`0/5` deterministic failures):** Checks `#27` (wildcard `refreshSlot('*')`), `#33` (tag-only slot), `#41` (slot inside PPR hole), `#44` & `#45` (3D Triple Synergy slots), `#56` (slot inside dynamic L2), `#59` (nested slot inside PPR hole), `#63` (`@sidebar` slot across `S→D→S`), `#68` (plugin/proxy context slot), plus `#60` underlying.

### 4.2 Fracture #2: Next.js's Horizontal Axis Collapses on `router.refresh()` (`RC-01`) & Coarse `revalidatePath()` (`RC-04`)
- Although Next.js segments Layouts and Pages during forward `<Link>` transitions, calling `router.refresh()` on the client **unconditionally invalidates and re-executes the entire route hierarchy from the Root Layout down to the Page leaf** — with no page-only refresh scope distinct from layout refresh:
  - **Check `#24` (`0/5` FAIL):** `router.refresh()` re-executed the parent dynamic layout (`expected 100, got 270`).
  - **Check `#69` (`0/5` FAIL):** `router.refresh()` re-executed the ancestor L1 PPR dynamic hole (`expected 100, got 815`).
- On the server, native `revalidatePath(leafPath)` purges ancestor layouts (`Check #80`, `0/5` FAIL) and collides outer layouts with 0-segment optional catch-all `[[...slug]]/layout.tsx` (`Check #75`, `0/5` FAIL).

### 4.3 Fracture #3: Missing Client Slot Lifecycle (`RC-02`), Atomic Rollback (`RC-03`) & `16.5.0` Route-Cache Poisoning (`RC-14`)
Because Next.js lacks an addressable client slot runtime and packs all static segments into a monolithic PPR route cache:
1. **Out-of-Order Concurrency Race (`RC-02`, Check `#29` — `0/5` FAIL):** No per-slot monotonic generation counter or `AbortController`; a late slow `250 ms` slot refresh (`401/stale-slow`) overwrites a newer fast `10 ms` refresh (`402/fresh-fast`).
2. **Unmounted Route Eviction & Wildcard Leakage (`RC-02`, Checks `#31` & `#64` — `0/5` FAIL):** Refreshing an unmounted slot purges the client Router Cache globally (forcing network `_rsc` refetches on return in `#31` and corrupting `Back` history in `#64`).
3. **No Atomic Last-Known-Good Rollback (`RC-03`, Checks `#53` & `#76` — `0/5` FAIL):** A slot throwing during revalidation evicts the previously valid cache entry (`100`) instead of rolling back atomically.
4. **NEW in Next.js `16.5.0` — Stale-Write-Wins Route-Cache Poisoning (`RC-14`, `5` checks: `#42`, `#60`, `#86` `0/5` FAIL; `#66` `3/5` & `#78` `4/5` FLAKY):** Confirmed via `NEXT_PRIVATE_DEBUG_CACHE=1` traces, Next.js `16.5.0`'s `ResponseCache.revalidateBatcher` batches post-invalidation refreshes onto an already-in-flight pre-invalidation render, and `FileSystemCache.set()` stamps `lastModified` at *write-completion time* (`T_write > expiredAt`) — permanently poisoning monolithic route shells & embedded Resume Data Caches at `"100"` even across full `F5` reloads.

### 4.4 Fracture #4: Server-Side Throughput & Tail-Latency Gap Across All 7 Vertices of the 3D Cube
Under high concurrency (`200` connections on the 4-vCPU dedicated production droplet, `5 × 30s` rounds, `0` errors across all routes; [`results_dinou_10.0.11_nextjs_16.5.0/REPORT.md`](./results_dinou_10.0.11_nextjs_16.5.0/REPORT.md)), **Dinou `10.0.11` beats Next.js `16.5.0` on every single one of the `7 / 7` 3D Cube vertices** (and `12 / 12` routes overall):
- **On `/rigorous/hs` (`X-Axis`, Pure HS):** Dinou delivers **`1,713.9 req/s`** with a **sub-millisecond TTFB (`0.95 ms`)** and **`146 ms` `p99`** vs. Next.js's `1,288.8 req/s` (`1.92 ms` TTFB, `205 ms` `p99`) — **`1.33×` faster throughput and `2.02×` faster TTFB**.
- **On `/rigorous/hs-cache-slot` (`X ∩ Y`):** Dinou leads by **`2.07×` in throughput** (`212.7` vs. `102.7 req/s`), **`2.99×` lower `p50`** (`366` vs. `1,093 ms`), and **`3.21×` lower `p99`** (`6.20 s` vs. `19.92 s`).
- **At `/rigorous/triple` (`X ∩ Y ∩ Z`, Triple Synergy Vertex):** Dinou leads by **`1.92×` in throughput** (`221.4` vs. `115.2 req/s`), **`3.56×` lower `p50`** (`386` vs. `1,375 ms`), and **`2.99×` lower `p99`** (`5.85 s` vs. `17.53 s`).

| 3D Cube Route / Vertex | Dinou `10.0.11` (`req/s` · `p50` / `p99` · `TTFB`) | Next.js `16.5.0` (`req/s` · `p50` / `p99` · `TTFB`) | Dinou `10.0.11` Advantage |
| :--- | :---: | :---: | :--- |
| **`/rigorous/hs`** *(X-Axis)* | **`1,713.9 req/s`** · **`106` / `146 ms`** · **`0.95 ms`** | `1,288.8 req/s` · `139` / `205 ms` · `1.92 ms` | **`1.33×` req/s · `2.02×` faster TTFB · `1.40×` lower `p99`** |
| **`/rigorous/cache-slot`** *(Y-Axis)* | **`245.3 req/s`** · **`354` / `5,209 ms`** · `4.70 ms` | `150.4 req/s` · `898` / `17,720 ms` · `2.68 ms` | **`1.63×` req/s · `2.54×` lower `p50` · `3.40×` lower `p99`** |
| **`/rigorous/ppr`** *(Z-Axis)* | **`241.4 req/s`** · **`668` / `10,486 ms`** · **`2.59 ms`** | `186.4 req/s` · `994` / `9,975 ms` · `2.87 ms` | **`1.30×` req/s · `1.49×` lower `p50` · faster TTFB** |
| **`/rigorous/ppr-cache-slot`** *(Y ∩ Z)* | **`214.3 req/s`** · **`397` / `6,222 ms`** · `3.01 ms` | `149.9 req/s` · `1,214` / `12,333 ms` · `2.79 ms` | **`1.43×` req/s · `3.06×` lower `p50` · `1.98×` lower `p99`** |
| **`/rigorous/hs-cache-slot`** *(X ∩ Y)* | **`212.7 req/s`** · **`366` / `6,202 ms`** · `4.52 ms` | `102.7 req/s` · `1,093` / `19,916 ms` · `3.49 ms` | **`2.07×` req/s · `2.99×` lower `p50` · `3.21×` lower `p99`** |
| **`/rigorous/hs-ppr`** *(X ∩ Z)* | **`274.7 req/s`** · **`541` / `8,639 ms`** · **`2.71 ms`** | `152.7 req/s` · `1,099` / `13,976 ms` · `3.14 ms` | **`1.80×` req/s · `2.03×` lower `p50` · `1.62×` lower `p99`** |
| **`/rigorous/triple`** *(X ∩ Y ∩ Z)* | **`221.4 req/s`** · **`386` / `5,854 ms`** · `3.22 ms` | `115.2 req/s` · `1,375` / `17,527 ms` · `3.02 ms` | **`1.92×` req/s · `3.56×` lower `p50` · `2.99×` lower `p99`** |

---

## 5. Side-by-Side Architectural Summary: Dinou 10.0.11 vs. Next.js 16.5.0

| Architectural Capability Across the 3D Cube | Dinou `10.0.11` (True End-to-End 3D) | Next.js `16.5.0` (Server-Coupled 2.5D) |
| :--- | :--- | :--- |
| **X-Axis: Surgical Server Invalidation** | Separate `revalidateLayout()` and `revalidatePage()` + leaf-scoped `revalidatePath()` with lazy `index.html` re-composition (0 child re-executions) | Coupled `revalidatePath()` blasts ancestor layouts & collides on `[[...slug]]` (**FAIL `0/5`** on `#75`, `#80`) |
| **X-Axis: Surgical Client Refresh** | `router.refresh()` (page-only) vs. `router.refresh({ layout: true })` (**PASS `5/5`**) | `router.refresh()` always re-executes Root Layout → Page (**FAIL `0/5`** on `#24`, `#69`) |
| **Y-Axis: Addressable Client Slot Refresh** | `refreshSlot(idOrTag)` fetches & patches *only* the slot RSC subtree without running host Layout, Page, or PPR hole (**PASS `5/5`**) | `"use cache"` has no client identity; `updateTag() + router.refresh()` re-executes dynamic hosts (**FAIL `0/5`** across `9` primary checks) |
| **Y-Axis: Per-Slot Concurrency Ordering (LWW)** | Monotonic per-slot sequence guard + `AbortController` prevents slow stale refreshes from overwriting newer fast refreshes (**PASS `5/5`**) | Out-of-order Server Action responses overwrite fresh DOM state (**FAIL `0/5`** on `#29`) |
| **Y-Axis: Unmounted Route Slot Patching & Rollback** | `slotOverrideCache` patches unmounted pages with `0` page RSC fetches + atomic `slotBackups` rollback on throw (**PASS `5/5`**) | Evicts Router Cache globally & drops valid cache on throw (**FAIL `0/5`** on `#31`, `#53`, `#64`, `#76`) |
| **3D Concurrency Safety (`RC-14` Route-Cache Races)** | Independent per-slot storage + monotonic invalidation epochs (**PASS `5/5`**, `0` flaky across all `100` checks) | `ResponseCache.revalidateBatcher` + post-render `FileSystemCache.set()` poisons route caches at `"100"` (**FAIL `0/5`** on `#42`, `#60`, `#86`; **FLAKY** on `#66` `3/5`, `#78` `4/5`) |
| **X ∩ Y Server Isolation (`HS + Dynamic Slot`)** | **`212.7 req/s`** (`p50 = 366 ms`, `p99 = 6.20 s`) | `102.7 req/s` (`p50 = 1,093 ms`, `p99 = 19.92 s` — **`2.07×` slower**) |
| **X ∩ Y ∩ Z Intersection (`Triple Synergy`)** | **`221.4 req/s`** (`p50 = 386 ms`, `p99 = 5.85 s`) | `115.2 req/s` (`p50 = 1,375 ms`, `p99 = 17.53 s` — **`1.92×` slower**) |
| **Overall Standard `1:1 Parity` Verification Score** | **`100 / 100` PASS (`500 / 500` executions — `100.0%`, `0` flaky)** | **`66 / 100` PASS · `2` flaky · `32` FAIL (`337 / 500` executions — `67.4%`)** |

---

## 6. The Broader Ecosystem: Why Dinou 10 Is Currently the Only Pure 3D Framework in the World

Evaluating the current web framework landscape against the three orthogonal axes `(X, Y, Z)` reveals a striking conclusion: **as of today, Dinou 10 is objectively the only framework in the world that implements a complete, end-to-end orthogonal 3D architecture.**

A survey of every major category in the ecosystem shows why no other framework currently spans all three dimensions:

### 6.1 Traditional SSR & Island Frameworks (Remix / React Router v7, SvelteKit, Nuxt, SolidStart, Astro)
- **Remix / React Router v7, SvelteKit, Nuxt, SolidStart**:
  - Support nested routing (an X-Axis concept during navigation) and basic promise streaming (`defer` / `<Await>`), but **do not implement React Server Components (RSC)**, true **Partial Prerendering (`PPR`)** from a pre-rendered static shell, or server-rendered **Cache-Slots** that can be surgically refreshed and reconciled in the live DOM without shipping component code to the browser.
- **Astro**:
  - Offers *Server Islands* (`server:defer`), which approximate a deferred hole on initial page load, but lacks a persistent nested RSC layout tree with client state preservation across soft navigations (X-Axis) as well as live addressable RSC slot patching (`refreshSlot`) without page reloads (Y-Axis).

### 6.2 Emerging RSC Frameworks (Waku, TanStack Start, RedwoodSDK)
- While these frameworks embrace React Server Components or nested layouts, none of them simultaneously implement:
  1. **X-Axis (`HS`)**: Independent server and client caching of Layouts vs. Pages with distinct clock-based TTLs, separate `revalidateLayout()` vs. `revalidatePage()` primitives, lazy `index.html` re-composition without child re-execution, and surgical page-only `router.refresh()` vs. `router.refresh({ layout: true })`.
  2. **Y-Axis (`Cache-Slot`)**: End-to-end addressable `<DinouCacheSlot>` subtrees with live client `refreshSlot()`, atomic tag invalidation with singleflight stampede coalescing, per-slot Last-Write-Wins (LWW) concurrency ordering, and unmounted route slot patching (`slotOverrideCache`).
  3. **Z-Axis (`PPR`)**: Full Partial Prerendering across both Layouts and Pages, composable with both Horizontal Segmentation and Vertical Cache-Slots.

### 6.3 Next.js 16 (The Only Other Contender Attempting the 3D Cube)
- Vercel's **Next.js 15/16** is the **only other framework in the world** that attempted to assemble all three pieces (`App Router` nested layouts + `"use cache"` / `cacheComponents` + `PPR`).
- However, as proven empirically by [`scripts/verify.mjs`](./scripts/verify.mjs) and [`scripts/load.mjs`](./scripts/load.mjs) in [`results_dinou_10.0.11_nextjs_16.5.0/REPORT.md`](./results_dinou_10.0.11_nextjs_16.5.0/REPORT.md):
  - In Next.js `16.5.0`, `"use cache"` is an opaque server-only directive with no identity in the browser DOM: refreshing a cached slot from the client forces Next.js to re-execute enclosing dynamic Layouts, dynamic Pages, and PPR dynamic holes (`RC-01`).
  - Its client `router.refresh()` destroys Horizontal Segmentation by unconditionally re-executing ancestor layouts (`#24`, `#69`), and server `revalidatePath()` blasts ancestor layouts (`#75`, `#80`).
  - It lacks per-slot LWW concurrency protection (`#29`), evicts unmounted route caches (`#31`, `#64`), drops valid caches on throw (`#53`, `#76`), and in `16.5.0` introduces `ResponseCache.revalidateBatcher` + `FileSystemCache.set()` stale-write-wins route-cache poisoning (`RC-14`, failing `#42`, `#60`, `#86` deterministically and flaking `#66` `3/5` & `#78` `4/5`).
  - Under production load, Dinou `10.0.11` leads Next.js `16.5.0` across **all `7 / 7` vertices of the 3D Cube** (`1.30×` to `2.07×` higher throughput — including `2.07×` on `/rigorous/hs-cache-slot` and `1.92×` on `/rigorous/triple` — with up to `3.56×` lower `p50` and `3.40×` lower `p99`).

### Conclusion
This is not a marketing claim, but a reproducible engineering measurement: **`dinou-benchmark` defines a public, automated `100`-check `1:1 Parity` end-to-end verification suite and `12`-route stress test across all `7` vertices of the 3D Caching & Streaming Cube, and Dinou `10.0.11` achieves `100 / 100` (`500 / 500` across `5` runs — `100.0%`, `0` flaky) while outperforming Next.js `16.5.0` (`66 / 100` + `2` flaky, `337 / 500`) across all `12 / 12` production routes.**


