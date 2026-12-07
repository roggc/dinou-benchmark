# Three-Dimensional Caching & Streaming in RSC: Client-Addressable Isolation (Dinou 10) vs. Route-Coupled Server Caching (Next.js 16)

> **Summary:** Both **Dinou `10.0.15`** and **Next.js `16.5.1`** (`cacheComponents: true`, `reactCompiler: true`, `compress: false`) address the same three axes of modern React Server Components (RSC) rendering — **Horizontal Route Segmentation (`X`)**, **Vertical Subtree Caching (`Y`)**, and **Temporal Streaming / PPR (`Z`)** — but embody two different architectural models. Dinou exposes all three axes end-to-end across Server, Network, and Client; Next.js keeps caching transparent on the server and uses route-wide invalidation on the client. This report documents both models, their design tradeoffs, the distinction between intentional API differences and objective bugs, and their measured production impact.  
> **Companion Reports:** [`results_dinou_10.0.15_nextjs_16.5.1/REPORT.md`](./results_dinou_10.0.15_nextjs_16.5.1/REPORT.md) *(Raw Official Results)* · [`report-verify-structure.md`](./report-verify-structure.md) · [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) · [`report-bench-structure.md`](./report-bench-structure.md) · [`report-infra.md`](./report-infra.md) · [`report-timeouts-diagnosis.md`](./report-timeouts-diagnosis.md) · [`report-timeouts-diagnosis-for-dumbs.md`](./report-timeouts-diagnosis-for-dumbs.md) · [`report-deep-dive-investigation.md`](./report-deep-dive-investigation.md)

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
                  (Y ∩ Z)       │  │                    │  │      Dinou 10.0.15: 224.1 req/s (p99 5.77 s)
                                │  ●────────────────────│──●      Next  16.5.1:  160.3 req/s (p99 10.41 s)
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

The central architectural difference between **Dinou `10.0.15`** and **Next.js `16.5.1`** is **where caching boundaries stop**:

### 2.1 Dinou `10.0.15` — End-to-End Client-Addressable Caching

In Dinou, all three axes remain independently addressable across the **server cache**, the **network protocol**, and the **client router**:

- **Horizontal (`X`):** Layouts and pages are persisted separately (`layout.rsc` vs. `page.rsc`). `revalidateLayout()` updates only the layout and lazily recomposes `index.html` / `shell.html` using the cached child RSC payload (`0` child page re-executions). On the client, `router.refresh()` fetches only `/____rsc_page____` (leaving dynamic ancestor layouts untouched), while `router.refresh({ layout: true })` explicitly refreshes the layout chain.
- **Vertical (`Y`):** `<DinouCacheSlot id="..." tags={[...]}>` is an addressable boundary across server and client. Calling `refreshSlot(idOrTag, { fresh })` fetches only `/____rsc_slot____/<id>` and reconciles that fiber subtree in place without re-executing the host layout, dynamic host page, or enclosing PPR dynamic hole. Client-side monotonic sequence tokens + `AbortController` enforce Last-Write-Wins (LWW) ordering under concurrent refreshes, `slotOverrideCache` patches slots on unmounted pages without evicting their `pageCache` entries, and server-side `slotBackups` roll back atomically if a slot throws during revalidation.
- **Temporal (`Z`):** Per-segment `export const ppr = true` composes with both `HS` and `<DinouCacheSlot>` (in both static shells and dynamic holes), and `dinou/core/csp-nonce.js` stamps fresh per-request CSP nonces onto cached PPR/SSG `<script>` tags at HTTP delivery time without fragmenting caches.

**Tradeoffs of Dinou's model:**
- **Explicit API surface:** Developers opt into surgical granularity using explicit primitives (`<DinouCacheSlot id tags>`, `refreshSlot()`, `revalidateLayout()` vs. `revalidatePage()`, `router.refresh({ layout: true })`).
- **Client router state complexity:** Supporting `slotOverrideCache`, mounted-slot registries, and per-slot LWW ordering requires a dedicated client slot runtime (though Dinou's total client JS remains smaller: `123.0 KiB` vs. `238.2 KiB` gzip).
- **Eager `dev` compilation:** On this benchmark app (`167` pages / `551` source files in Dinou vs. `161` pages / `314` source files in Next.js), `dinou dev` compiles routes eagerly at startup, making cold dev start (`6.61 s` vs. `3.28 s` after wiping build caches) and HMR (`554 ms` vs. `336 ms`) slower than Next.js's lazy Turbopack pipeline — in exchange for near-instant cold first visits to unvisited routes once started (`34 ms` vs. `1,260 ms` on `/items/42`, and `73 ms` vs. `2,201 ms` on `/rigorous/triple`).

### 2.2 Next.js `16.5.1` (`cacheComponents: true`) — Transparent Server Caching + Route-Wide Client Refresh

In Next.js 16, `"use cache"` + `cacheTag` / `cacheLife` + PPR operate primarily as **server-side rendering optimizations**, while the client router remains deliberately route-oriented:

- **Horizontal (`X`):** Forward `<Link>` navigations preserve mounted layouts, but client-side `router.refresh()` always re-evaluates the active route from the root layout downward. Native `revalidatePath(leafPath)` invalidates the full route tree including ancestor layouts.
- **Vertical (`Y`):** `"use cache"` is an opaque server-side memoization boundary with no addressable identity in the browser DOM or network protocol. Triggering a live update from the client uses a Server Action (`updateTag`) followed by `router.refresh()`, which re-executes enclosing dynamic layouts, dynamic pages, and PPR holes on the way down to the cached function.
- **Temporal (`Z`):** `cacheComponents: true` enables PPR globally; cached subtrees collapse into a monolithic route-level prerendered shell + embedded Resume Data Cache (`RDC`), while request-dependent boundaries (`connection()`, `cookies()`, `headers()`) stream dynamically.

**Strengths & rationale of Next.js's model:**
- **Smaller client caching mental model:** Developers do not assign client-visible IDs to cached subtrees or manage slot-level client refresh APIs; calling `router.refresh()` prioritizes global route consistency from a single server render pass.
- **Fast cold `dev` boot & HMR on large apps:** Turbopack compiles routes lazily on demand in development, keeping cold `dev-start` fast (`3.28 s`) and HMR fast (`336 ms`) even on a 161-page app (paying the compilation cost on first visit to each unvisited route: `1,260 ms` on `/items/42` and `2,201 ms` on `/rigorous/triple`).
- **Ecosystem maturity:** Broad third-party library compatibility, documentation, and managed hosting integrations.

**Costs of Next.js's model when axes intersect:**
- Refreshing a cached island live from the client cannot avoid re-executing enclosing dynamic layouts, dynamic pages, or PPR dynamic holes (applications needing isolated live islands alongside dynamic hosts typically fall back to client-side fetching via React Query/SWR rather than RSC).
- Bundling multiple independent cached segments into a monolithic PPR route cache introduces write-amplification and concurrency hazards when tags invalidate back-to-back (as exposed by `RC-14` in `16.5.x`).

---

## 3. Separating Documented Limitations / Dinou Advantages from Genuine Next.js Bugs (`#1–#100`)

Across the standard **`100`-check `1:1 Parity` suite (`5` runs = `500` executions/framework)** executed directly on the dedicated 4-vCPU Linux droplet (`results_dinou_10.0.15_nextjs_16.5.1/verify.json`), Dinou `10.0.15` passes **`100 / 100` (`500 / 500`, `100.0%`, `0` flaky)** while Next.js `16.5.1` passes **`65 / 100` (`5/5`)**, flakes on **`4 / 100`** (`#32` `3/5`, `#42` `1/5`, and `#66` `1/5` — all driven by the `RC-14` route-cache race condition — plus `#70` `4/5`, which missed the `800 ms` streaming window once on Run 5, likely a transient timing/GC flake rather than a Next.js defect), and fails **`31 / 100` (`0/5`)** (`334 / 500`, `66.8%`).

For an honest engineering comparison, it is essential **not to label documented Next.js design boundaries or stronger Dinou defense-in-depth defaults as "bugs"**. Applying a strict triage test (*"would Next.js triage this as an objective bug/regression, or as documented by-design behavior / deployment assumption?"*) across [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) cleanly splits the `34` framework-attributed non-passing checks (`14` root causes) into **`26` deterministic checks driven by `11` documented Next.js limitations / Dinou advantages** and **`8` checks (`5` deterministic `0/5` + `3` `RC-14` race-flaky) driven by `3` genuine Next.js bugs/regressions** (plus `1` unrelated Playwright timing flake on `#70`):

### 3.1 Category A — Documented Next.js Limitations & Dinou Architectural / Defense-in-Depth Advantages (`11` Root Causes · `26` Primary Checks)

In all of these cases, Next.js officially documents the limitation, deployment assumption, or design boundary — Dinou explicitly solves them out of the box as architectural, DX, or secure-by-default capabilities:

| Root Cause | Primary Checks | Documented Next.js Behavior vs. Dinou Advantage |
| :---: | :---: | :--- |
| **`RC-01`** | **12** | `router.refresh()` is intentionally route-wide. **Dinou:** page-only `router.refresh()` (`#24`, `#69`) and isolated client `refreshSlot()` without re-executing dynamic hosts (`#27`, `#33`, `#41`, `#44`, `#45`, `#56`, `#59`, `#60`, `#63`, `#68`). |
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

### 3.2 Category B — Genuine Next.js Bugs, Regressions & HTTP Protocol Defects (`3` Root Causes · `8` Primary Checks)

Unlike Category A, these `8` checks (`5` deterministic `0/5` + `3` `RC-14` race-flaky) reflect unambiguous bugs, regressions, or RFC HTTP protocol defects verified directly in Next.js `16.5.1`'s source code and server traces:

| Root Cause | Primary Checks | Verified Bug / Defect in Next.js `16.5.1` |
| :---: | :---: | :--- |
| **`RC-14`** *(`16.5.x` regression)* | **4** (`#32` `3/5`, `#42` `1/5`, `#66` `1/5`, `#86` `0/5`) | **Stale-write-wins route-cache poisoning** (`NEXT_PRIVATE_DEBUG_CACHE=1` traced; passed on `16.4.6`): `ResponseCache.revalidateBatcher` batches post-invalidation refreshes onto an already-in-flight pre-invalidation render, and `FileSystemCache.set()` stamps `lastModified` at *write-completion time* (`T_write > expiredAt`) — poisoning the route cache with stale values even across full `F5` reloads. Because the race depends on whether the pre-invalidation render finishes before the invalidation call, `#32` (`3/5`), `#42` (`1/5`), and `#66` (`1/5`) flake across runs on the Linux droplet while `#86` fails `0/5`. |
| **`RC-10`** | **3** (`#85`, `#95`, `#99`; `+1` sec. `#87`) | **HTTP protocol bugs:** `handleAction()` returns `HTTP 500` on `4/4` malformed Server Action payloads (`#99`) and `>1 MB` bodies (`#87`, instead of `413`); static handler crashes with `HTTP 500` on `OPTIONS` (`#95`) and unsatisfiable `Range` (`#87`, instead of `416`); custom `Vary` headers from `proxy.ts` are overwritten (`#85`). |
| **`RC-07`** | **1** (`#84`) | **Runtime `params` encoding inconsistency:** `generateStaticParams()` expects decoded UTF-8 (`"café"`), while runtime `await params` delivers raw percent-encoded strings (`"caf%C3%A9"`), causing rendered content and cache-tag drift. |

*(The remaining non-passing check in the 5-run telemetry — `#70` `4/5` — missed the `800 ms` streaming window once on Run 5, likely a transient timing/GC flake rather than a Next.js defect; see [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md).)*

---

## 4. Measured Production Impact Across All 7 Vertices of the 3D Cube

Recorded on the dedicated 4-vCPU Intel Xeon droplet (**Node.js `v24.23.0` LTS**, full `12/12` inline RSC parity, uncompressed HTTP parity via `compress: false` + `Accept-Encoding: identity`, `200` connections, `5 × 30s` rounds, `5s` warmup, `60s` timeout, **`0` errors across all routes**; raw data in [`results_dinou_10.0.15_nextjs_16.5.1/REPORT.md`](./results_dinou_10.0.15_nextjs_16.5.1/REPORT.md)):

| 3D Cube Route / Vertex | Dinou `10.0.15` (`req/s` · `p50` / `p99` · `TTFB`) | Next.js `16.5.1` (`req/s` · `p50` / `p99` · `TTFB`) | Dinou `10.0.15` Delta |
| :--- | :---: | :---: | :--- |
| **`/rigorous/hs`** *(X-Axis)* | **`2,459.3 req/s`** · **`71` / `122 ms`** · **`0.85 ms`** | `1,218.0 req/s` · `139` / `203 ms` · `1.32 ms` | **`2.02×` req/s · `1.96×` lower `p50` · `1.66×` lower `p99`** |
| **`/rigorous/cache-slot`** *(Y-Axis)* | **`258.7 req/s`** · **`327` / `4,761 ms`** · `3.96 ms` | `210.0 req/s` · `772` / `12,106 ms` · `1.54 ms` | **`1.23×` req/s · `2.36×` lower `p50` · `2.54×` lower `p99`** |
| **`/rigorous/ppr`** *(Z-Axis)* | **`248.2 req/s`** · **`636` / `9,169 ms`** · `2.41 ms` | `218.3 req/s` · `832` / `7,341 ms` · `2.21 ms` | **`1.14×` req/s · `1.31×` lower `p50` · `1.06×` lower `p97.5`** *(Next `19.9%` lower `p99`)* |
| **`/rigorous/ppr-cache-slot`** *(Y ∩ Z)* | **`217.7 req/s`** · **`408` / `5,789 ms`** · `2.81 ms` | `171.1 req/s` · `1,050` / `10,344 ms` · `2.23 ms` | **`1.27×` req/s · `2.57×` lower `p50` · `1.79×` lower `p99`** |
| **`/rigorous/hs-cache-slot`** *(X ∩ Y)* | **`227.5 req/s`** · **`346` / `5,768 ms`** · `4.45 ms` | `195.0 req/s` · `802` / `13,477 ms` · `2.07 ms` | **`1.17×` req/s · `2.32×` lower `p50` · `2.34×` lower `p99`** |
| **`/rigorous/hs-ppr`** *(X ∩ Z)* | **`300.1 req/s`** · **`508` / `7,449 ms`** · `2.51 ms` | `204.3 req/s` · `922` / `8,067 ms` · `2.30 ms` | **`1.47×` req/s · `1.81×` lower `p50` · `1.35×` lower `p97.5` · `1.08×` lower `p99`** |
| **`/rigorous/triple`** *(X ∩ Y ∩ Z)* | **`224.1 req/s`** · **`399` / `5,766 ms`** · `3.20 ms` | `160.3 req/s` · `1,084` / `10,405 ms` · `2.18 ms` | **`1.40×` req/s · `2.72×` lower `p50` · `1.80×` lower `p99`** |

### Key Patterns in the Numbers

1. **Consistent throughput, `p50`, and `p97.5` advantage across all 7 Cube vertices:** With Next.js's `"use cache"` helpers strictly minimized to return only rendered fields (preventing Resume Data Cache bloat), full `12/12` inline RSC parity, and HTTP compression disabled symmetrically on both servers (`compress: false`), Dinou `10.0.15` leads throughput on all `7 / 7` Cube routes (`1.14×` to `2.02×` req/s, with non-overlapping 5-run observed `[min–max]` ranges across every route), leads **`p50` (`327–636 ms` vs. `772–1,084 ms` on the 6 non-static vertices, `1.31×–2.72×` lower)** and **`p97.5` on all `7 / 7` Cube routes**, and records markedly lower `p99` (`4.76–5.79 s` vs. `10.34–13.48 s`, `1.79×–2.54×` lower) across all four Cache-Slot Cube routes as well as `/rigorous/hs-ppr` (`7.45 s` vs. `8.07 s`).
2. **Upper-tail `p99` nuance on `/rigorous/ppr` (diagnostic trace in `diagnose-ppr.log`):** `/rigorous/ppr` is the sole route where Next.js `16.5.1` records lower `p99` (`7.34 s` vs. `9.17 s`), while Dinou sustains higher throughput (`1.14×`), lower `p50` (`636 vs. 832 ms`), and lower `p97.5` (`969 vs. 1,029 ms`). Direct socket instrumentation on `/rigorous/ppr` on the exact same droplet ([`results_dinou_10.0.15_nextjs_16.5.1/diagnose-ppr.log`](./results_dinou_10.0.15_nextjs_16.5.1/diagnose-ppr.log)) measured **`0` requests exceeding `1 s` inside Dinou (`max 903 ms`, avg `497.54 ms`)** in the clean 200-connection burst (`Latest socket accepted at: +25.886s`), `4` requests barely over `1 s` (`max 1,006 ms`, client `p99 = 2.57 s`) in the `load.mjs` replica, and **`282.4 req/s` with `p50 = 168 ms` / `p99 = 255 ms`** (`0` reqs `> 1 s`) at `50` connections — suggesting the `~9–11 s` `p99` originates before Node's request-processing path under 200-connection burst saturation.
3. **Unloaded TTFB nuance & orthogonal vs. coupled axes (uncompressed `Accept-Encoding: identity` parity):** On pure static/HS routes (`/rigorous/hs`), Dinou records `1.55×` lower unloaded TTFB (`0.85 ms` vs. `1.32 ms`). On the two non-PPR Cache-Slot routes (`/rigorous/cache-slot`, `/rigorous/hs-cache-slot`), Dinou's 3 axes are genuinely decoupled (orthogonal), so both routes run without PPR or `<Suspense>`, resolving slots in memory and sending the complete HTML document in one shot (`3.96–4.45 ms` TTFB, while completing the full response significantly faster under concurrency: `1.17×–1.23×` higher `req/s`, `2.32×–2.36×` lower `p50`, `2.34×–2.54×` lower `p99`); in Next.js 16, by contrast, global `cacheComponents: true` couples `"use cache"` and PPR across the entire app and requires `<Suspense>` around `connection()` and `expire < 300s` slots, automatically turning even those non-PPR vertices into partial `◐` PPR shells that flush early (`1.54–2.07 ms`) before streaming the rest. On the PPR routes `/rigorous/ppr-cache-slot` and `/rigorous/triple` (`2.18–2.23 ms` vs. `2.81–3.20 ms`), both frameworks stream PPR shells; Dinou serves the cached shell with background SWR on `1s`-TTL expiry, adding a brief pre-flush `inspectSlotsFreshness` metadata check and causal pre-SWR shell snapshot before flushing `shell.html`, while Next.js defers `expire < 300s` slots outside the initial shell behind `<Suspense>`.
4. **Short-TTL `1s` slots & Next.js's `MIN_PRERENDERABLE_EXPIRE = 300s` rule:** In Next.js `16.5.1`, `"use cache"` entries with `expire < 300` seconds (`MIN_PRERENDERABLE_EXPIRE = 300` in `use-cache/constants.js`) cannot be prerendered into the static shell and must sit inside `<Suspense>` as runtime-streamed holes (`◐`). This affects only **`expire`**, not `revalidate` (so `/items/42` with `revalidate: 60, expire: 3600` stays `○` static). On the 4 Cube routes that include `1s` TTL slots (`/rigorous/cache-slot`, `/rigorous/ppr-cache-slot`, `/rigorous/hs-cache-slot`, `/rigorous/triple`), both frameworks declare identical `revalidate: 1` and `revalidate: 0` boundaries — for example, `/rigorous/hs-cache-slot` drops from `2,459.3 req/s` (`/rigorous/hs`) to `227.5 req/s` in Dinou because Dinou likewise resolves the uncached `revalidate={0}` and `1s` TTL slots dynamically per request, yet still sustains `1.17×` higher throughput, `2.32×` lower `p50`, `4.72×` lower `p97.5`, and `2.34×` lower `p99` than Next.js (`195.0 req/s`, `p99 = 13.48 s`).

---

## 5. Balanced Summary: Dinou `10.0.15` vs. Next.js `16.5.1`

| Dimension | Dinou `10.0.15` | Next.js `16.5.1` |
| :--- | :--- | :--- |
| **Caching & Invalidation Model** | Client-addressable 3D boundaries (`revalidateLayout`/`Page`, `refreshSlot`, page-only `router.refresh`, `slotOverrideCache`, LWW, rollback) | Server-side transparent `"use cache"` + route-wide `router.refresh()` and `revalidatePath()` |
| **`1:1 Parity` Verification (`100` checks × `5`, droplet)** | **`100 / 100` PASS** (`500 / 500`, `0` flaky) | **`65 / 100` PASS** · `4` flaky (`#32`/`#42`/`#66` `RC-14`, `#70` timing) · `31` FAIL (`334 / 500`: `26` checks from `11` documented limitations / Dinou advantages, `8` checks from `3` genuine Next.js bugs/regressions) |
| **Production Load — Node.js 1:1 (`12` routes, `200` conn)** | **Leads `12 / 12` routes in `req/s`, `p50` & `p97.5`** (`1.14×` to `2.57×` req/s, `0` errors; leads `p99` on `11 / 12`) | Lower throughput, `p50`, and `p97.5` on all `12 / 12` routes (`0` errors; lower `p99` on `/rigorous/ppr`; lower unloaded TTFB on `/ppr` & 6 dynamic/PPR Cube routes) |
| **Cold Build Time & Disk Output (`167` / `161` pages)** | **`15.74 s`** cold (`15.9 s` clean rebuild) · **`28.9 MB`** total (**`8.17 MB`** runtime only) | `25.71 s` cold (**`10.1 s`** warm cached rebuild via `.next/cache`) · `172.9 MB` total (`80.40 MB` runtime only) |
| **Client JS (`42` vs `42` browser files)** | **`123.0 KiB` gzip** (`107.4 KiB` brotli) | `238.2 KiB` gzip (`205.6 KiB` brotli) |
| **Memory Footprint (RSS, Node.js)** | **`180.2 MB` idle** · **`536.1 MB` peak** | `224.2 MB` idle · `756.5 MB` peak |
| **Dev Cold Start, First Visit & HMR (`167` / `161` pages)** | `6.61 s` cold start · **`34 ms` / `73 ms` first visit** · `554 ms` HMR *(eager startup compile)* | **`3.28 s` cold start** · `1,260 ms` / `2,201 ms` first visit · **`336 ms` HMR** *(lazy on-demand Turbopack)* |
| **Built-in Standalone Compiled Executable (Bonus, non-1:1 runtime)** | **`dinou build:bun:pure:compile` (`./dist/server`)**: `87.4 MB` idle / `262.7 MB` peak, up to `5,710.3 req/s`, all `12/12` routes `p99 <= 1.284 s` ([`bench-bun-load.log`](./results_dinou_10.0.15_nextjs_16.5.1/bench-bun-load.log)) | Not built in (standard Node.js `next start` / standalone server) |
| **Ecosystem & Maturity** | Smaller, focused RSC framework | Vast ecosystem, tooling, and managed platform integrations |

---

## 6. Scope & Limitations

- **Scope:** This analysis strictly compares the two frameworks actually implemented and measured in `dinou-benchmark` (**Dinou `10.0.15`** and **Next.js `16.5.1`**). It makes no claims about other frameworks (such as React Router v7, TanStack Start, Waku, Astro, or SvelteKit), which were not benchmarked in this suite.
- **When each model fits best:**
  - **Next.js `16.5.1`** optimizes for minimal client-side caching API surface, fast cold `dev` startup, HMR, and warm cached incremental rebuilds on large apps, and deep ecosystem/platform integration — provided the application can tolerate route-wide client refreshes (or offloads live islands to client fetching) and accounts for the documented limitations and `16.5.x` bugs tracked in [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) (notably the `RC-14` route-cache poisoning regression, `RC-10` HTTP `500`s, and `RC-07` encoded `params`).
  - **Dinou `10.0.15`** optimizes for surgical end-to-end cache isolation across layouts, slots, and PPR streams, strict standalone HTTP/CSP/env security defaults, smaller client/server footprints (`8.17 MB` runtime build output), higher single-process production throughput (plus an optional standalone compiled Bun executable requiring no external runtime or `node_modules` to run), accepting explicit slot/refresh primitives, eager `dev` startup, and clean (non-incremental) production rebuilds as deliberate tradeoffs.
