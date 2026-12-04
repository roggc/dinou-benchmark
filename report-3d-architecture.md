# Three-Dimensional Caching & Streaming in RSC: Client-Addressable Isolation (Dinou 10) vs. Route-Coupled Server Caching (Next.js 16)

> **Summary:** Both **Dinou `10.0.11`** and **Next.js `16.5.0`** (`cacheComponents: true`, `reactCompiler: true`) address the same three axes of modern React Server Components (RSC) rendering — **Horizontal Route Segmentation (`X`)**, **Vertical Subtree Caching (`Y`)**, and **Temporal Streaming / PPR (`Z`)** — but embody two different architectural models. Dinou exposes all three axes end-to-end across Server, Network, and Client; Next.js keeps caching transparent on the server and uses route-wide invalidation on the client. This report documents both models, their design tradeoffs, the distinction between intentional API differences and objective bugs, and their measured production impact.  
> **Companion Reports:** [`results_dinou_10.0.11_nextjs_16.5.0/REPORT.md`](./results_dinou_10.0.11_nextjs_16.5.0/REPORT.md) *(Raw Official Results)* · [`report-verify-structure.md`](./report-verify-structure.md) · [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) · [`report-bench-structure.md`](./report-bench-structure.md) · [`report-infra.md`](./report-infra.md) · [`report-timeouts-diagnosis.md`](./report-timeouts-diagnosis.md) · [`report-timeouts-diagnosis-for-dumbs.md`](./report-timeouts-diagnosis-for-dumbs.md) · [`report-deep-dive-investigation.md`](./report-deep-dive-investigation.md)

---

## 1. The 3D Caching & Streaming Matrix (`X`, `Y`, `Z`)

Rather than benchmarking caching primitives only in isolation, `dinou-benchmark` models modern RSC rendering as a three-axis matrix — the **3D Caching & Streaming Cube** — and evaluates all $2^3 - 1 = 7$ non-empty combinations:

```text
                 Z-Axis: Temporal Segmentation (PPR)
              (t = 0 Static Shell vs. t > 0 Suspense Holes)
                                   ▲
                                   │         /rigorous/hs-ppr (X ∩ Z)
                     /rigorous/ppr ●───────────────────────●
                                  /│                      /│
                                 / │                     / │
     /rigorous/ppr-cache-slot   ●───────────────────────●  │  ◄── /rigorous/triple (X ∩ Y ∩ Z)
                  (Y ∩ Z)       │  │                    │  │      Dinou 10.0.11: 221.4 req/s (p99 5.85 s)
                                │  ●────────────────────│──●      Next  16.5.0:  115.2 req/s (p99 17.53 s)
                                │ /  (Baseline Origin)  │ /        /rigorous/hs (X-Axis)
                                │/                      │/
  /rigorous/cache-slot (Y-Axis) ●───────────────────────●────────► X-Axis: Horizontal Segmentation (HS)
                               /           ▲                       (Root → L1 → L2 → Page + @slots)
                              /            └── /rigorous/hs-cache-slot (X ∩ Y)
                             ▼
            Y-Axis: Vertical Segmentation (Cache-Slot / "use cache")
                (Cached Component Subtrees Inside Layouts & Pages)
```

### The Three Axes

1. **X-Axis — Horizontal Segmentation (*Route Hierarchy / `HS`*):**
   Separates nested layouts and leaf pages (`Root → L1 → L2 → Page` plus parallel `@slots`) so layouts and pages can have distinct lifetimes, TTLs, and invalidation scopes without re-executing unchanged ancestors or descendants.
2. **Y-Axis — Vertical Segmentation (*Subtree Caching / `Cache-Slot` vs. `"use cache"`*):**
   Caches individual component subtrees inside a layout, page, or streaming `<Suspense>` boundary independently of the surrounding host's freshness.
3. **Z-Axis — Temporal Segmentation (*Partial Prerendering / `PPR`*):**
   Splits a single HTTP response across time: flushing a pre-rendered static shell immediately at `t = 0` while streaming request-dependent `<Suspense>` holes at `t > 0`.

The benchmark tests these 7 vertices under two complementary lenses:
- **Behavioral correctness (`scripts/verify.mjs`):** `100` `1:1 Parity` checks (`#1–#100`) × `5` passes = `500` executions/framework covering baseline routes, the 3D Cube intersections, and production security/protocol hardening.
- **Production load (`scripts/load.mjs`):** `12` routes (`5` baseline + `7` Cube vertices) at `200` concurrent connections (`5 × 30s` rounds, `5s` warmup, `60s` timeout, `0` errors) on a dedicated 4-vCPU Intel Xeon droplet running Node.js `v24.23.0` LTS.

---

## 2. Two Architectural Models and Their Design Tradeoffs

The central architectural difference between **Dinou `10.0.11`** and **Next.js `16.5.0`** is **where caching boundaries stop**:

### 2.1 Dinou `10.0.11` — End-to-End Client-Addressable Caching

In Dinou, all three axes remain independently addressable across the **server cache**, the **network protocol**, and the **client router**:

- **Horizontal (`X`):** Layouts and pages are persisted separately (`layout.rsc` vs. `page.rsc`). `revalidateLayout()` updates only the layout and lazily recomposes `index.html` / `shell.html` using the cached child RSC payload (`0` child page re-executions). On the client, `router.refresh()` fetches only `/____rsc_page____` (leaving dynamic ancestor layouts untouched), while `router.refresh({ layout: true })` explicitly refreshes the layout chain.
- **Vertical (`Y`):** `<DinouCacheSlot id="..." tags={[...]}>` is an addressable boundary across server and client. Calling `refreshSlot(idOrTag, { fresh })` fetches only `/____rsc_slot____/<id>` and reconciles that fiber subtree in place without re-executing the host layout, dynamic host page, or enclosing PPR dynamic hole. Client-side monotonic sequence tokens + `AbortController` enforce Last-Write-Wins (LWW) ordering under concurrent refreshes, `slotOverrideCache` patches slots on unmounted pages without evicting their `pageCache` entries, and server-side `slotBackups` roll back atomically if a slot throws during revalidation.
- **Temporal (`Z`):** Per-segment `export const ppr = true` composes with both `HS` and `<DinouCacheSlot>` (in both static shells and dynamic holes), and `dinou/core/csp-nonce.js` stamps fresh per-request CSP nonces onto cached PPR/SSG `<script>` tags at HTTP delivery time without fragmenting caches.

**Tradeoffs of Dinou's model:**
- **Explicit API surface:** Developers opt into surgical granularity using explicit primitives (`<DinouCacheSlot id tags>`, `refreshSlot()`, `revalidateLayout()` vs. `revalidatePage()`, `router.refresh({ layout: true })`).
- **Client router state complexity:** Supporting `slotOverrideCache`, mounted-slot registries, and per-slot LWW ordering requires a dedicated client slot runtime (though Dinou's total client JS remains smaller: `120.9 KiB` vs. `238.2 KiB` gzip).
- **Eager `dev` compilation:** On this 167-page / 551-file benchmark app, `dinou dev` compiles all routes eagerly at startup, making dev cold start (`6.15 s` vs. `3.21 s`) and HMR (`552 ms` vs. `334 ms`) slower than Next.js's lazy Turbopack pipeline (in exchange for instant navigation to all 167 routes once started).

### 2.2 Next.js `16.5.0` (`cacheComponents: true`) — Transparent Server Caching + Route-Wide Client Refresh

In Next.js 16, `"use cache"` + `cacheTag` / `cacheLife` + PPR operate primarily as **server-side rendering optimizations**, while the client router remains deliberately route-oriented:

- **Horizontal (`X`):** Forward `<Link>` navigations preserve mounted layouts, but client-side `router.refresh()` always re-evaluates the active route from the root layout downward. Native `revalidatePath(leafPath)` invalidates the full route tree including ancestor layouts.
- **Vertical (`Y`):** `"use cache"` is an opaque server-side memoization boundary with no addressable identity in the browser DOM or network protocol. Triggering a live update from the client uses a Server Action (`updateTag`) followed by `router.refresh()`, which re-executes enclosing dynamic layouts, dynamic pages, and PPR holes on the way down to the cached function.
- **Temporal (`Z`):** `cacheComponents: true` enables PPR globally; cached subtrees collapse into a monolithic route-level prerendered shell + embedded Resume Data Cache (`RDC`), while request-dependent boundaries (`connection()`, `cookies()`, `headers()`) stream dynamically.

**Strengths & rationale of Next.js's model:**
- **Smaller client caching mental model:** Developers do not assign client-visible IDs to cached subtrees or manage slot-level client refresh APIs; calling `router.refresh()` prioritizes global route consistency from a single server render pass.
- **Superior large-app `dev` DX:** Turbopack compiles routes lazily on demand in development, keeping `dev-start` nearly flat (`3.21 s`) and HMR fast (`334 ms`) even as the benchmark grew to 167 pages.
- **Ecosystem maturity:** Broad third-party library compatibility, documentation, and managed hosting integrations.

**Costs of Next.js's model when axes intersect:**
- Refreshing a cached island live from the client cannot avoid re-executing enclosing dynamic layouts, dynamic pages, or PPR dynamic holes (applications needing isolated live islands alongside dynamic hosts typically fall back to client-side fetching via React Query/SWR rather than RSC).
- Bundling multiple independent cached segments into a monolithic PPR route cache introduces write-amplification and concurrency hazards when tags invalidate back-to-back (as exposed by `RC-14` in `16.5.0`).

---

## 3. Separating Documented Limitations / Dinou Advantages from Genuine Next.js Bugs (`#1–#100`)

Across the standard **`100`-check `1:1 Parity` suite (`5` runs = `500` executions/framework)**, Dinou `10.0.11` passes **`100 / 100` (`500 / 500`, `100.0%`, `0` flaky)** while Next.js `16.5.0` passes **`66 / 100` (`5/5`)**, flakes on **`2 / 100`** (`#66` `3/5`, `#78` `4/5`), and fails **`32 / 100` (`0/5`)** (`337 / 500`, `67.4%`).

For an honest engineering comparison, it is essential **not to label documented Next.js design boundaries or stronger Dinou defense-in-depth defaults as "bugs"**. Applying a strict triage test (*"would Next.js triage this as an objective bug/regression, or as documented by-design behavior / deployment assumption?"*) across [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) cleanly splits the `34` non-passing checks (`14` root causes) into **`25` checks driven by `11` documented Next.js limitations / Dinou advantages** and **`9` checks failing due to `3` genuine Next.js bugs/regressions**:

### 3.1 Category A — Documented Next.js Limitations & Dinou Architectural / Defense-in-Depth Advantages (`11` Root Causes · `25` Primary Checks)

In all of these cases, Next.js officially documents the limitation, deployment assumption, or design boundary — Dinou explicitly solves them out of the box as architectural, DX, or secure-by-default capabilities:

| Root Cause | Primary Checks | Documented Next.js Behavior vs. Dinou Advantage |
| :---: | :---: | :--- |
| **`RC-01`** | **11** (`+1` underlying `#60`) | `router.refresh()` is intentionally route-wide. **Dinou:** page-only `router.refresh()` (`#24`, `#69`) and isolated client `refreshSlot()` without re-executing dynamic hosts (`#27`, `#33`, `#41`, `#44`, `#45`, `#56`, `#59`, `#63`, `#68`). |
| **`RC-02`** | **3** (`#29`, `#31`, `#64`) | No client-side slot runtime. **Dinou:** mounted-slot registry, `slotOverrideCache` (`0` route fetches on return), and per-slot LWW abort/generation guard. |
| **`RC-03`** | **2** (`#53`, `#76`) | Cache entry is evicted on revalidation throw. **Dinou:** atomic `slotBackups` rollback to last-known-good value. |
| **`RC-04`** | **2** (`#75`, `#80`; `+1` sec. `#84`) | `revalidatePath()` is documented as route-tree scoped (purges ancestors; no relative paths). **Dinou:** leaf-scoped `revalidatePath()`, separate `revalidateLayout`/`revalidatePage`, and relative `./` / `../` paths. |
| **`RC-05`** | **2** (`#79`, `#81`) | Next.js documents that `"use cache"` forbids `headers()`/`cookies()` and that `expire < 300s` requires `<Suspense>` (committing `200 OK` before `notFound()`). **Dinou:** seamless mid-ISR dynamic bailout and genuine `200 → 404` status transitions after 1s TTL. |
| **`RC-06`** | **1** (`#65`; `+2` sec. `#81`, `#85`) | Next.js documents that Server Components cannot call `cookies().set()` or mutate HTTP status/headers (`410 Gone`, `setHeader`). **Dinou:** exposes `getContext().res` directly inside Server Components and PPR holes. |
| **`RC-08`** | **0** (`2` und./sec.: `#86`, `#95`) | Next.js documents that unmatched URLs render root `not-found.tsx` and that `error.tsx` must be `"use client"`. **Dinou:** nearest-segment `not_found.tsx` and Server Component `error.tsx` (supporting slots and clean `<title>` hoisting). |
| **`RC-09`** | **1** (`#87`) | **Secure-by-default hardening:** Next.js assumes a trusted reverse proxy sets `X-Forwarded-Host` (and permits missing-`Origin` POSTs with a warning, since standard browsers always send `Origin` on `POST` and cannot spoof `X-Forwarded-Host` cross-origin) and leaves Open-Redirect validation in `redirect()` to app code. **Dinou:** requires explicit `security.trustProxy: true` before trusting `X-Forwarded-Host`, rejects `Sec-Fetch-Site: cross-site` even without `Origin`, and sanitizes `//` & `/\` redirects by default. *(Note: the secondary `HTTP 500`s inside `#87` on `>1 MB` & `Range: 416` are genuine protocol bugs tracked under `RC-10`.)* |
| **`RC-11`** | **1** (`#90`) | Next.js documents that `"use client"` components execute in Node during SSR (relying on opt-in `server-only`; `.next/static/` bundles stay clean). **Dinou:** compile-time defense-in-depth (`defineProcessEnvObject: true`) restricts Pass B SSR `process.env` to `DINOU_PUBLIC_*` only — preventing accidental secret leaks and `#418` hydration mismatches even if `"use client"` code references a private key. |
| **`RC-12`** | **1** (`#91`) | Next.js falls back to hard MPA reload on mid-SPA `503` (by design for skew recovery) and checks `#hash` only synchronously on commit. **Dinou:** deferred `#hash` `MutationObserver` for async `<Suspense>` + in-place `503` recovery preserving SPA state. |
| **`RC-13`** | **1** (`#100`) | Next.js officially documents that strict per-request CSP `nonce` is incompatible with SSG/ISR/PPR static shells (`11/17` `<script>` tags un-nonced on PPR `◐`, forcing dynamic rendering). **Dinou:** `dinou/core/csp-nonce.js` streams fresh per-request nonces onto `100%` of `<script>` tags over cached SSG/ISR/PPR shells with `0` Chromium violations and `0` cache fragmentation. |

> **Fair Interpretation:** Category A reflects concrete capabilities where Dinou offers finer-grained isolation or stronger out-of-the-box security defaults (`refreshSlot`, `trustProxy: false` / Fetch Metadata / redirect hardening, `process.env` Pass B isolation, CSP `nonce` over cached PPR), rather than undocumented bugs in Next.js.

### 3.2 Category B — Genuine Next.js Bugs, Regressions & HTTP Protocol Defects (`3` Root Causes · `9` Primary Checks)

Unlike Category A, these `9` checks (`7` deterministic `0/5` + `2` flaky) reflect unambiguous bugs, regressions, or RFC HTTP protocol defects verified directly in Next.js `16.5.0`'s source code and server traces:

| Root Cause | Primary Checks | Verified Bug / Defect in Next.js `16.5.0` |
| :---: | :---: | :--- |
| **`RC-14`** *(NEW `16.5.0` regression)* | **5** (`#42`, `#60`, `#86` `0/5`; `#66` `3/5`, `#78` `4/5`) | **Stale-write-wins route-cache poisoning** (`NEXT_PRIVATE_DEBUG_CACHE=1` traced; passed on `16.4.6`): `ResponseCache.revalidateBatcher` batches post-invalidation refreshes onto an already-in-flight pre-invalidation render, and `FileSystemCache.set()` stamps `lastModified` at *write-completion time* (`T_write > expiredAt`) — permanently serving stale `"100"` even across full `F5` reloads. |
| **`RC-10`** | **3** (`#85`, `#95`, `#99`; `+1` sec. `#87`) | **HTTP protocol bugs:** `handleAction()` returns `HTTP 500` on `4/4` malformed Server Action payloads (`#99`) and `>1 MB` bodies (`#87`, instead of `413`); static handler crashes with `HTTP 500` on `OPTIONS` (`#95`) and unsatisfiable `Range` (`#87`, instead of `416`); custom `Vary` headers from `proxy.ts` are overwritten (`#85`). |
| **`RC-07`** | **1** (`#84`) | **Runtime `params` encoding inconsistency:** `generateStaticParams()` expects decoded UTF-8 (`"café"`), while runtime `await params` delivers raw percent-encoded strings (`"caf%C3%A9"`), causing rendered content and cache-tag drift. |

---

## 4. Measured Production Impact Across All 7 Vertices of the 3D Cube

Recorded on the dedicated 4-vCPU Intel Xeon droplet (**Node.js `v24.23.0` LTS**, `200` connections, `5 × 30s` rounds, `5s` warmup, `60s` timeout, **`0` errors across all routes**; raw data in [`results_dinou_10.0.11_nextjs_16.5.0/REPORT.md`](./results_dinou_10.0.11_nextjs_16.5.0/REPORT.md)):

| 3D Cube Route / Vertex | Dinou `10.0.11` (`req/s` · `p50` / `p99` · `TTFB`) | Next.js `16.5.0` (`req/s` · `p50` / `p99` · `TTFB`) | Dinou `10.0.11` Delta |
| :--- | :---: | :---: | :--- |
| **`/rigorous/hs`** *(X-Axis)* | **`1,713.9 req/s`** · **`106` / `146 ms`** · **`0.95 ms`** | `1,288.8 req/s` · `139` / `205 ms` · `1.92 ms` | **`1.33×` req/s · `2.02×` faster TTFB · `1.40×` lower `p99`** |
| **`/rigorous/cache-slot`** *(Y-Axis)* | **`245.3 req/s`** · **`354` / `5,209 ms`** · `4.70 ms` | `150.4 req/s` · `898` / `17,720 ms` · `2.68 ms` | **`1.63×` req/s · `2.54×` lower `p50` · `3.40×` lower `p99`** |
| **`/rigorous/ppr`** *(Z-Axis)* | **`241.4 req/s`** · **`668` / `10,486 ms`** · **`2.59 ms`** | `186.4 req/s` · `994` / `9,975 ms` · `2.87 ms` | **`1.30×` req/s · `1.49×` lower `p50`** *(Next `5%` lower `p99`)* |
| **`/rigorous/ppr-cache-slot`** *(Y ∩ Z)* | **`214.3 req/s`** · **`397` / `6,222 ms`** · `3.01 ms` | `149.9 req/s` · `1,214` / `12,333 ms` · `2.79 ms` | **`1.43×` req/s · `3.06×` lower `p50` · `1.98×` lower `p99`** |
| **`/rigorous/hs-cache-slot`** *(X ∩ Y)* | **`212.7 req/s`** · **`366` / `6,202 ms`** · `4.52 ms` | `102.7 req/s` · `1,093` / `19,916 ms` · `3.49 ms` | **`2.07×` req/s · `2.99×` lower `p50` · `3.21×` lower `p99`** |
| **`/rigorous/hs-ppr`** *(X ∩ Z)* | **`274.7 req/s`** · **`541` / `8,639 ms`** · **`2.71 ms`** | `152.7 req/s` · `1,099` / `13,976 ms` · `3.14 ms` | **`1.80×` req/s · `2.03×` lower `p50` · `1.62×` lower `p99`** |
| **`/rigorous/triple`** *(X ∩ Y ∩ Z)* | **`221.4 req/s`** · **`386` / `5,854 ms`** · `3.22 ms` | `115.2 req/s` · `1,375` / `17,527 ms` · `3.02 ms` | **`1.92×` req/s · `3.56×` lower `p50` · `2.99×` lower `p99`** |

### Key Patterns in the Numbers

1. **The throughput gap widens as caching axes combine:** On isolated single axes (`/rigorous/ppr`, `/rigorous/hs`), Dinou leads by `1.30×–1.33×`. When `HS` combines with `PPR` (`/rigorous/hs-ppr`), `Cache-Slot` (`/rigorous/hs-cache-slot`), or all three (`/rigorous/triple`), Dinou's throughput advantage grows to **`1.80×–2.07×`**, while Next.js's median latency (`p50`) climbs above `1.0–1.37 seconds` and `p99` reaches `14.0–19.9 seconds` (vs. `366–541 ms` `p50` and `5.85–8.64 s` `p99` in Dinou).
2. **Unloaded TTFB nuance:** On cached/PPR routes without `1s` TTL slots (`/rigorous/hs`, `/rigorous/ppr`, `/rigorous/hs-ppr`), Dinou records lower unloaded TTFB (down to `0.95 ms` on `/rigorous/hs`). On routes containing `revalidate: 1` / `revalidate: 0` slots (`/rigorous/cache-slot`, `/rigorous/hs-cache-slot`), Next.js flushes initial streaming headers slightly earlier (`2.68–3.49 ms` vs. `4.52–4.70 ms`), while Dinou completes the full response significantly faster under concurrency (`1.63×–2.07×` higher req/s, `2.5×–3.0×` lower `p50`).
3. **Short-TTL `1s` slots & Next.js's `MIN_PRERENDERABLE_EXPIRE = 300s` rule:** In Next.js `16.5.0`, `"use cache"` entries with `expire < 300` seconds (`MIN_PRERENDERABLE_EXPIRE = 300` in `use-cache/constants.js`) cannot be prerendered into the static shell and must sit inside `<Suspense>` as runtime-streamed holes (`◐`). This affects only **`expire`**, not `revalidate` (so `/items/42` with `revalidate: 60, expire: 3600` stays `○` static). On the 4 Cube routes that include `1s` TTL slots (`/rigorous/cache-slot`, `/rigorous/ppr-cache-slot`, `/rigorous/hs-cache-slot`, `/rigorous/triple`), both frameworks declare identical `revalidate: 1` and `revalidate: 0` boundaries — for example, `/rigorous/hs-cache-slot` drops from `1,713.9 req/s` (`/rigorous/hs`) to `212.7 req/s` in Dinou because Dinou likewise resolves the uncached `revalidate={0}` and `1s` TTL slots dynamically per request, yet sustains `2.07×` higher throughput and `3.21×` lower `p99` than Next.js (`102.7 req/s`, `p99 = 19.92 s`).

---

## 5. Balanced Summary: Dinou `10.0.11` vs. Next.js `16.5.0`

| Dimension | Dinou `10.0.11` | Next.js `16.5.0` |
| :--- | :--- | :--- |
| **Caching & Invalidation Model** | Client-addressable 3D boundaries (`revalidateLayout`/`Page`, `refreshSlot`, page-only `router.refresh`, `slotOverrideCache`, LWW, rollback) | Server-side transparent `"use cache"` + route-wide `router.refresh()` and `revalidatePath()` |
| **`1:1 Parity` Verification (`100` checks × `5`)** | **`100 / 100` PASS** (`500 / 500`, `0` flaky) | **`66 / 100` PASS** · `2` flaky · `32` FAIL (`337 / 500`: `25` checks from `11` documented limitations / Dinou advantages, `9` checks from `3` genuine Next.js bugs/regressions) |
| **Production Load (`12` routes, `200` conn)** | **Leads `12 / 12` routes** (`1.13×` to `2.08×` req/s, `0` errors) | Lower throughput & higher tail latency on dynamic/3D routes (`0` errors) |
| **Build Time & Disk Output (`167` pages)** | **`15.68 s`** · **`35.3 MB`** | `26.00 s` · `173.6 MB` |
| **Client JS (`42` vs `42` browser files)** | **`120.9 KiB` gzip** (`105.6 KiB` brotli) | `238.2 KiB` gzip (`205.6 KiB` brotli) |
| **Memory Footprint (RSS)** | **`180.6 MB` idle** · **`549.7 MB` peak** | `224.5 MB` idle · `685.7 MB` peak |
| **Dev Cold Start & HMR (`167` pages)** | `6.15 s` cold start · `552 ms` HMR *(eager full-app compile)* | **`3.21 s` cold start · `334 ms` HMR** *(lazy on-demand Turbopack)* |
| **Ecosystem & Maturity** | Smaller, focused RSC framework | Vast ecosystem, tooling, and managed platform integrations |

---

## 6. Scope & Limitations

- **Scope:** This analysis strictly compares the two frameworks actually implemented and measured in `dinou-benchmark` (**Dinou `10.0.11`** and **Next.js `16.5.0`**). It makes no claims about other frameworks (such as React Router v7, TanStack Start, Waku, Astro, or SvelteKit), which were not benchmarked in this suite.
- **When each model fits best:**
  - **Next.js `16.5.0`** optimizes for minimal client-side caching API surface, fast lazy dev compilation on large apps, and deep ecosystem/platform integration — provided the application can tolerate route-wide client refreshes (or offloads live islands to client fetching) and accounts for the documented limitations and `16.5.0` bugs tracked in [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) (notably the `RC-14` route-cache poisoning regression, `RC-10` HTTP `500`s, and `RC-07` encoded `params`).
  - **Dinou `10.0.11`** optimizes for surgical end-to-end cache isolation across layouts, slots, and PPR streams, strict standalone HTTP/CSP/env security defaults, smaller client/server footprints, and higher single-process production throughput — accepting explicit slot/refresh primitives and eager `dev` startup on large multi-route projects as deliberate tradeoffs.
