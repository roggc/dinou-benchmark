# Three-Dimensional Caching & Streaming in RSC: Client-Addressable Isolation (Dinou 10) vs. Route-Coupled Server Caching (Next.js 16)

> **Summary:** Both **Dinou `10.1.0`** and **Next.js `16.5.1`** (`cacheComponents: true`, `reactCompiler: true`, `compress: false`) target the three axes of modern React Server Components (RSC) rendering — **Horizontal Route Segmentation (`X`)**, **Vertical Subtree Caching (`Y`)**, and **Temporal Segmentation / PPR (`Z`)** — but only Dinou achieves a **true orthogonal 3D architecture** end-to-end across Server, Network, and Client. Next.js 16 delivers a **route-coupled 2.5D model**: server-side `"use cache"` is globally coupled to PPR and collapses back to route-wide refreshes on the client. This report documents both architectures, separates architectural gaps from objective bugs, and presents their measured production impact.  
> **Companion Reports:** [`results_dinou_10.1.0_nextjs_16.5.1/REPORT.md`](./results_dinou_10.1.0_nextjs_16.5.1/REPORT.md) *(Raw Official Results)* · [`report-verify-structure.md`](./report-verify-structure.md) · [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) · [`report-bench-structure.md`](./report-bench-structure.md) · [`report-infra.md`](./report-infra.md) · [`report-timeouts-diagnosis.md`](./report-timeouts-diagnosis.md) · [`report-timeouts-diagnosis-for-dumbs.md`](./report-timeouts-diagnosis-for-dumbs.md) · [`report-deep-dive-investigation.md`](./report-deep-dive-investigation.md)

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
                  (Y ∩ Z)       │  │                    │  │      Dinou 10.1.0: 222.4 req/s (p99 5.59 s)
                                │  ●────────────────────│──●      Next  16.5.1: 167.7 req/s (p99 10.52 s)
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

## 2. True Orthogonal 3D Architecture (Dinou 10) vs. Route-Coupled 2.5D Caching (Next.js 16)

The central architectural difference between **Dinou `10.1.0`** and **Next.js `16.5.1`** is **orthogonality** — whether the three axes (`X`, `Y`, `Z`) remain genuinely independent across the server cache, the network protocol, and the client router, or collapse back into route-level coupling:

### 2.1 Dinou `10.1.0` — True Orthogonal 3D Architecture (End-to-End Across Server, Network & Client)

In Dinou, all three axes are decoupled by design and remain independently addressable across the **server cache**, the **network wire protocol**, and the **client router**:

- **Horizontal (`X`):** Layouts and pages are persisted separately (`layout.rsc` vs. `page.rsc`). `revalidateLayout()` updates only the layout and lazily recomposes `index.html` / `shell.html` using the cached child RSC payload (`0` child page re-executions). On the client, `router.refresh()` fetches only `/____rsc_page____` (leaving dynamic ancestor layouts untouched), while `router.refresh({ layout: true })` explicitly refreshes the layout chain.
- **Vertical (`Y`):** `<DinouCacheSlot id="..." tags={[...]}>` is an addressable boundary across server, network, and client. Calling `refreshSlot(idOrTag, { fresh })` fetches only `/____rsc_slot____/<id>` and reconciles that fiber subtree in place without re-executing the host layout, dynamic host page, or enclosing PPR dynamic hole. Client-side monotonic sequence tokens + `AbortController` enforce Last-Write-Wins (LWW) ordering under concurrent refreshes, `slotOverrideCache` patches slots on unmounted pages without evicting their `pageCache` entries, and server-side `slotBackups` roll back atomically if a slot throws during revalidation.
- **Temporal (`Z`):** Per-segment `export const ppr = true` is completely independent of `X` and `Y` — routes can use `HS`, `<DinouCacheSlot>`, or both *without* PPR, or opt individual layouts/pages into PPR (including slots inside both static shells and dynamic holes). On top of that, `dinou/core/csp-nonce.js` stamps fresh per-request CSP nonces onto cached PPR/SSG `<script>` tags at HTTP delivery time without fragmenting caches.

Because each axis owns its own storage key, wire endpoint, and client reconciliation boundary, combining all three introduces zero hidden cross-axis coupling — and Dinou ships this full end-to-end 3D runtime in **`123.0 KiB` gzip** of client JS (nearly half of Next.js's `238.2 KiB`).

### 2.2 Next.js `16.5.1` (`cacheComponents: true`) — Route-Coupled 2.5D Caching

In Next.js 16, `"use cache"` + `cacheTag` / `cacheLife` + PPR remain server-centric optimizations that do not achieve full 3D orthogonality across the stack:

- **Horizontal (`X` — Incomplete on Client & Revalidation):** Forward `<Link>` navigations preserve mounted layouts, but client-side `router.refresh()` always re-evaluates the active route from the root layout downward (no page-only refresh scope), and native `revalidatePath(leafPath)` invalidates the full route tree including ancestor layouts.
- **Vertical (`Y` — Server-Only, Invisible to Network & Client):** `"use cache"` is an opaque server-side memoization boundary with no addressable identity in the browser DOM or network protocol. Triggering a live update from the client requires a Server Action (`updateTag`) followed by route-wide `router.refresh()`, collapsing the `Y` axis back into a full-route render that re-executes enclosing dynamic layouts, dynamic pages, and PPR holes on the way down to the cached function.
- **Temporal (`Z` — Globally Coupled to `Y`):** `cacheComponents: true` enables PPR globally across the entire app and requires `<Suspense>` around `connection()` and any `"use cache"` entry with `expire < 300s`, turning even non-PPR Cache-Slot routes into monolithic route-level prerendered shells (`◐`) with an embedded Resume Data Cache (`RDC`).

**Structural consequences when the axes intersect:**
- **No isolated client-side island refresh:** Refreshing a cached subtree live from the client cannot avoid re-executing enclosing dynamic layouts, dynamic pages, or PPR dynamic holes — pushing applications that need live isolated islands alongside dynamic hosts out of RSC and back to client-side fetching (React Query/SWR).
- **No decoupled non-PPR subtree caching:** Enabling `"use cache"` forces global PPR semantics across the app, coupling temporal streaming (`Z`) to vertical caching (`Y`) and locking short-TTL (`expire < 300s`) subtrees inside `<Suspense>` after HTTP `200 OK` headers have already flushed.
- **Monolithic route-cache write amplification & concurrency hazards:** Collapsing multiple independent cached segments into a single route-level PPR shell + embedded RDC amplifies invalidation work (blocking full-shell regeneration on tag expiry) and creates stale-write-wins concurrency windows when tags invalidate back-to-back (as exposed by `RC-14` in `16.5.0–16.5.1`).

---

## 3. Separating Documented Limitations / Dinou Advantages from Genuine Next.js Bugs (`#1–#100`)

Across the standard **`100`-check `1:1 Parity` suite (`5` runs = `500` executions/framework)** executed directly on the dedicated 4-vCPU Linux droplet (`results_dinou_10.1.0_nextjs_16.5.1/verify.json`), Dinou `10.1.0` passes **`100 / 100` (`500 / 500`, `100.0%`, `0` flaky)** while Next.js `16.5.1` passes **`66 / 100` (`5/5`)**, flakes on **`2 / 100`** (`#42` `2/5` driven by the `RC-14` route-cache race condition + `#70` `4/5`, which missed the `800 ms` streaming window once on Run 2, likely a transient timing/GC flake rather than a Next.js defect), and fails **`32 / 100` (`0/5`)** (`336 / 500`, `67.2%`; `#66` and `#86` failed `0/5` on `RC-14` in this run while `#32` passed `5/5`).

For an honest engineering comparison, it is essential **not to label documented Next.js design boundaries or stronger Dinou defense-in-depth defaults as "bugs"**. Applying a strict triage test (*"would Next.js triage this as an objective bug/regression, or as documented/known behavior or deployment assumption?"*) across [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) cleanly splits the `33` framework-attributed non-passing checks (`14` root causes) into **`27` deterministic checks driven by `12` documented/known Next.js limitations & Dinou advantages** and **`6` checks (`5` deterministic `0/5` + `1` `RC-14` race-flaky) driven by `2` genuine Next.js bugs/regressions** (plus `1` likely transient timing/GC flake on `#70`):

### 3.1 Category A — Documented / Known Next.js Limitations & Dinou Architectural / Defense-in-Depth Advantages (`12` Root Causes · `27` Primary Checks)

In all of these cases, Next.js officially documents the limitation, deployment assumption, or known App Router behavior — Dinou explicitly solves them out of the box as architectural, DX, or secure-by-default capabilities:

| Root Cause | Primary Checks | Documented / Known Next.js Behavior vs. Dinou Advantage |
| :---: | :---: | :--- |
| **`RC-01`** | **12** | `router.refresh()` is intentionally route-wide. **Dinou:** page-only `router.refresh()` (`#24`, `#69`) and isolated client `refreshSlot()` without re-executing dynamic hosts (`#27`, `#33`, `#41`, `#44`, `#45`, `#56`, `#59`, `#60`, `#63`, `#68`). |
| **`RC-02`** | **3** (`#29`, `#31`, `#64`) | No client-side slot runtime. **Dinou:** mounted-slot registry, `slotOverrideCache` (`0` route fetches on return), and per-slot LWW abort/generation guard. |
| **`RC-03`** | **2** (`#53`, `#76`) | Cache entry is evicted on revalidation throw. **Dinou:** atomic `slotBackups` rollback to last-known-good value. |
| **`RC-04`** | **2** (`#75`, `#80`; `+1` sec. `#84`) | `revalidatePath()` is documented as route-tree scoped (purges ancestors; no relative paths). **Dinou:** leaf-scoped `revalidatePath()`, separate `revalidateLayout`/`revalidatePage`, and relative `./` / `../` paths. |
| **`RC-05`** | **2** (`#79`, `#81`) | Next.js documents that `"use cache"` forbids `headers()`/`cookies()` and that `expire < 300s` requires `<Suspense>` (committing `200 OK` before `notFound()`). **Dinou:** seamless mid-ISR dynamic bailout and genuine `200 → 404` status transitions after 1s TTL. |
| **`RC-06`** | **1** (`#65`; `+2` sec. `#81`, `#85`) | Next.js documents that Server Components cannot call `cookies().set()` or mutate HTTP status/headers (`410 Gone`, `setHeader`). **Dinou:** exposes `getContext().res` directly inside Server Components and PPR holes. |
| **`RC-07`** | **1** (`#84`) | **Known App Router `params` encoding behavior:** App Router passes percent-encoded runtime `params` (`"caf%C3%A9"`) while `generateStaticParams()` expects decoded UTF-8 (`"café"`), requiring manual `decodeURIComponent()` to prevent rendered content and cache-tag drift. **Dinou:** canonically decodes UTF-8 `params` across SSG, ISG, SSR, RSC endpoints, and revalidation paths automatically. |
| **`RC-08`** | **0** (`2` und./sec.: `#86`, `#95`) | Next.js documents that unmatched URLs render root `not-found.tsx` and that `error.tsx` must be `"use client"`. **Dinou:** nearest-segment `not_found.tsx` and Server Component `error.tsx` (supporting slots and clean `<title>` hoisting). |
| **`RC-09`** | **1** (`#87`) | **Secure-by-default hardening:** Next.js assumes a trusted reverse proxy sets `X-Forwarded-Host` (and permits missing-`Origin` POSTs with a warning, since standard browsers always send `Origin` on `POST` and cannot spoof `X-Forwarded-Host` cross-origin) and leaves Open-Redirect validation in `redirect()` to app code. **Dinou:** requires explicit `security.trustProxy: true` before trusting `X-Forwarded-Host`, rejects `Sec-Fetch-Site: cross-site` even without `Origin`, and sanitizes `//` & `/\` redirects by default. *(Note: the secondary `HTTP 500`s inside `#87` on `>1 MB` & `Range: 416` are genuine protocol bugs tracked under `RC-10`.)* |
| **`RC-11`** | **1** (`#90`) | Next.js documents that `"use client"` components execute in Node during SSR (relying on opt-in `server-only`; `.next/static/` bundles stay clean). **Dinou:** compile-time defense-in-depth (`defineProcessEnvObject: true`) restricts Pass B SSR `process.env` to `DINOU_PUBLIC_*` only — preventing accidental secret leaks and `#418` hydration mismatches even if `"use client"` code references a private key. |
| **`RC-12`** | **1** (`#91`) | Next.js falls back to hard MPA reload on mid-SPA `503` (by design for skew recovery) and checks `#hash` only synchronously on commit. **Dinou:** deferred `#hash` `MutationObserver` for async `<Suspense>` + in-place `503` recovery preserving SPA state. |
| **`RC-13`** | **1** (`#100`) | Next.js officially documents that strict per-request CSP `nonce` is incompatible with SSG/ISR/PPR static shells (`11/17` `<script>` tags un-nonced on PPR `◐`, forcing dynamic rendering). **Dinou:** `dinou/core/csp-nonce.js` streams fresh per-request nonces onto `100%` of `<script>` tags over cached SSG/ISR/PPR shells with `0` Chromium violations and `0` cache fragmentation. |

> **Fair Interpretation:** Category A reflects concrete capabilities where Dinou offers finer-grained isolation, canonical DX defaults, or stronger out-of-the-box security defaults (`refreshSlot`, decoded `params`, `trustProxy: false` / Fetch Metadata / redirect hardening, `process.env` Pass B isolation, CSP `nonce` over cached PPR), rather than undocumented bugs in Next.js.

### 3.2 Category B — Genuine Next.js Bugs, Regressions & HTTP Protocol Defects (`2` Root Causes · `6` Primary Checks)

Unlike Category A, these `6` checks (`5` deterministic `0/5` + `1` `RC-14` race-flaky) reflect unambiguous bugs, regressions, or RFC HTTP protocol defects verified directly in Next.js `16.5.1`'s source code and server traces:

| Root Cause | Primary Checks | Verified Bug / Defect in Next.js `16.5.1` |
| :---: | :---: | :--- |
| **`RC-14`** *(`16.5.0–16.5.1` regression)* | **3** (`#42` `2/5`, `#66` `0/5`, `#86` `0/5`) | **Stale-write-wins route-cache poisoning** (`NEXT_PRIVATE_DEBUG_CACHE=1` traced; passed on `16.4.6`): `ResponseCache.revalidateBatcher` batches post-invalidation refreshes onto an already-in-flight pre-invalidation render, and `FileSystemCache.set()` stamps `lastModified` at *write-completion time* (`T_write > expiredAt`) — poisoning the route cache with stale values even across full `F5` reloads. Because the race depends on whether the pre-invalidation render finishes before the invalidation call, `#42` (`2/5`) flakes while `#66` and `#86` fail `0/5` in this 5-run droplet pass (and `#32`, `#60`, `#78` have also hit `RC-14` intermittently in other `16.5.0–16.5.1` runs). |
| **`RC-10`** | **3** (`#85`, `#95`, `#99`; `+1` sec. `#87`) | **HTTP protocol bugs:** `handleAction()` returns `HTTP 500` on `4/4` malformed Server Action payloads (`#99`) and `>1 MB` bodies (`#87`, instead of `413`); static handler crashes with `HTTP 500` on `OPTIONS` (`#95`) and unsatisfiable `Range` (`#87`, instead of `416`); custom `Vary` headers from `proxy.ts` are overwritten (`#85`). |

*(The remaining non-passing check in the 5-run telemetry — `#70` `4/5` — missed the `800 ms` streaming window once on Run 2, likely a transient timing/GC flake rather than a Next.js defect; see [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md).)*

---

## 4. Measured Production Impact Across All 7 Vertices of the 3D Cube

Recorded on the dedicated 4-vCPU Intel Xeon droplet (**Node.js `v24.23.0` LTS**, full `12/12` inline RSC parity, static/ISR HTML `ETag` active on both frameworks, uncompressed HTTP parity via `compress: false` + `Accept-Encoding: identity`, `200` connections, `5 × 30s` rounds, `5s` warmup, `60s` timeout, **`0` errors across all routes**; raw data in [`results_dinou_10.1.0_nextjs_16.5.1/REPORT.md`](./results_dinou_10.1.0_nextjs_16.5.1/REPORT.md)):

| 3D Cube Route / Vertex | Dinou `10.1.0` (`req/s` · `p50` / `p99` · `TTFB`) | Next.js `16.5.1` (`req/s` · `p50` / `p99` · `TTFB`) | Dinou `10.1.0` Delta |
| :--- | :---: | :---: | :--- |
| **`/rigorous/hs`** *(X-Axis)* | **`2,439.7 req/s`** · **`73` / `113 ms`** · **`1.01 ms`** | `1,218.3 req/s` · `142` / `206 ms` · `1.25 ms` | **`2.00×` req/s · `1.95×` lower `p50` · `1.82×` lower `p99`** |
| **`/rigorous/cache-slot`** *(Y-Axis)* | **`258.5 req/s`** · **`331` / `4,765 ms`** · `4.50 ms` | `206.7 req/s` · `761` / `12,203 ms` · `1.55 ms` | **`1.25×` req/s · `2.30×` lower `p50` · `2.56×` lower `p99`** |
| **`/rigorous/ppr`** *(Z-Axis)* | **`257.0 req/s`** · **`586` / `8,660 ms`** · **`2.27 ms`** | `218.8 req/s` · `843` / `7,337 ms` · `2.31 ms` | **`1.17×` req/s · `1.44×` lower `p50` · `1.01×` lower `p97.5`** *(Next `15.3%` lower `p99`)* |
| **`/rigorous/ppr-cache-slot`** *(Y ∩ Z)* | **`218.2 req/s`** · **`403` / `5,988 ms`** · `2.65 ms` | `168.0 req/s` · `1,074` / `10,386 ms` · `2.34 ms` | **`1.30×` req/s · `2.67×` lower `p50` · `1.73×` lower `p99`** |
| **`/rigorous/hs-cache-slot`** *(X ∩ Y)* | **`227.4 req/s`** · **`361` / `5,659 ms`** · `4.41 ms` | `187.0 req/s` · `810` / `14,519 ms` · `1.90 ms` | **`1.22×` req/s · `2.24×` lower `p50` · `2.57×` lower `p99`** |
| **`/rigorous/hs-ppr`** *(X ∩ Z)* | **`286.9 req/s`** · **`509` / `8,722 ms`** · **`2.51 ms`** | `203.1 req/s` · `899` / `8,446 ms` · `2.53 ms` | **`1.41×` req/s · `1.77×` lower `p50` · `1.38×` lower `p97.5`** *(Next `3.2%` lower `p99`)* |
| **`/rigorous/triple`** *(X ∩ Y ∩ Z)* | **`222.4 req/s`** · **`380` / `5,592 ms`** · `3.00 ms` | `167.7 req/s` · `1,101` / `10,521 ms` · `2.21 ms` | **`1.33×` req/s · `2.90×` lower `p50` · `1.88×` lower `p99`** |

### Key Patterns in the Numbers

1. **Consistent throughput, `p50`, and `p97.5` advantage across all 7 Cube vertices:** With Next.js's `"use cache"` helpers strictly minimized to return only rendered fields (preventing Resume Data Cache bloat), full `12/12` inline RSC parity, static/ISR HTML `ETag` active on both frameworks, and HTTP compression disabled symmetrically on both servers (`compress: false`), Dinou `10.1.0` leads throughput on all `7 / 7` Cube routes (`1.17×` to `2.00×` req/s, with non-overlapping 5-run observed `[min–max]` ranges across every route), leads **`p50` (`331–586 ms` vs. `761–1,101 ms` on the 6 non-static vertices, `1.44×–2.90×` lower)** and **`p97.5` on all `7 / 7` Cube routes**, and records markedly lower `p99` (`4.77–5.99 s` vs. `10.39–14.52 s`, `1.73×–2.57×` lower) across all four Cache-Slot Cube routes.
2. **Upper-tail `p99` nuance on `/rigorous/ppr` & `/rigorous/hs-ppr` (diagnostic trace in `diagnose-ppr.log`):** `/rigorous/ppr` (`7.34 s` vs. `8.66 s`) and `/rigorous/hs-ppr` (`8.45 s` vs. `8.72 s`) are the two routes where Next.js `16.5.1` records slightly lower `p99`, while Dinou sustains higher throughput (`1.17×` / `1.41×`), lower `p50` (`586 vs. 843 ms` and `509 vs. 899 ms`), lower `p97.5` (`1,022 vs. 1,033 ms` and `946 vs. 1,310 ms`), and lower unloaded TTFB (`2.27 vs. 2.31 ms` and `2.51 vs. 2.53 ms`). Direct socket instrumentation on `/rigorous/ppr` on the exact same droplet ([`results_dinou_10.1.0_nextjs_16.5.1/diagnose-ppr.log`](./results_dinou_10.1.0_nextjs_16.5.1/diagnose-ppr.log)) measured **`0` requests exceeding `1 s` inside Dinou across all 3 scenarios** (`max 891 ms`, avg `508.74 ms` in the clean 200-connection burst; `max 964 ms` in the `load.mjs` replica; and **`250.6 req/s` with `p50 = 195 ms` / `p99 = 295 ms`** at `50` connections) — suggesting the `~7–9 s` `p99` originates before Node's request-processing path under 200-connection burst saturation.
3. **Unloaded TTFB nuance & orthogonal vs. coupled axes (uncompressed `Accept-Encoding: identity` parity):** On pure static/HS routes (`/rigorous/hs`, both with HTML `ETag` active) as well as `/rigorous/ppr` and `/rigorous/hs-ppr`, Dinou records lower unloaded TTFB (`1.01 vs. 1.25 ms`, `2.27 vs. 2.31 ms`, `2.51 vs. 2.53 ms`). On the two non-PPR Cache-Slot routes (`/rigorous/cache-slot`, `/rigorous/hs-cache-slot`), Dinou's 3 axes are genuinely decoupled (orthogonal), so both routes run without PPR or `<Suspense>`, resolving slots in memory and sending the complete HTML document in one shot (`4.41–4.50 ms` TTFB, while completing the full response significantly faster under concurrency: `1.22×–1.25×` higher `req/s`, `2.24×–2.30×` lower `p50`, `2.56×–2.57×` lower `p99`); in Next.js 16, by contrast, global `cacheComponents: true` couples `"use cache"` and PPR across the entire app and requires `<Suspense>` around `connection()` and `expire < 300s` slots, automatically turning even those non-PPR vertices into partial `◐` PPR shells that flush early (`1.55–1.90 ms`) before streaming the rest. On the PPR routes `/rigorous/ppr-cache-slot` and `/rigorous/triple` (`2.21–2.34 ms` vs. `2.65–3.00 ms`), both frameworks stream PPR shells; Dinou serves the cached shell with background SWR on `1s`-TTL expiry, adding a brief pre-flush `inspectSlotsFreshness` metadata check and causal pre-SWR shell snapshot before flushing `shell.html`, while Next.js defers `expire < 300s` slots outside the initial shell behind `<Suspense>`.
4. **Short-TTL `1s` slots & Next.js's `MIN_PRERENDERABLE_EXPIRE = 300s` rule:** In Next.js `16.5.1`, `"use cache"` entries with `expire < 300` seconds (`MIN_PRERENDERABLE_EXPIRE = 300` in `use-cache/constants.js`) cannot be prerendered into the static shell and must sit inside `<Suspense>` as runtime-streamed holes (`◐`). This affects only **`expire`**, not `revalidate` (so `/items/42` with `revalidate: 60, expire: 3600` stays `○` static). On the 4 Cube routes that include `1s` TTL slots (`/rigorous/cache-slot`, `/rigorous/ppr-cache-slot`, `/rigorous/hs-cache-slot`, `/rigorous/triple`), both frameworks declare identical `revalidate: 1` and `revalidate: 0` boundaries — for example, `/rigorous/hs-cache-slot` drops from `2,439.7 req/s` (`/rigorous/hs`) to `227.4 req/s` in Dinou because Dinou likewise resolves the uncached `revalidate={0}` and `1s` TTL slots dynamically per request, yet still sustains `1.22×` higher throughput, `2.24×` lower `p50`, `5.46×` lower `p97.5`, and `2.57×` lower `p99` than Next.js (`187.0 req/s`, `p99 = 14.52 s`).

---

## 5. Balanced Summary: Dinou `10.1.0` vs. Next.js `16.5.1`

| Dimension | Dinou `10.1.0` | Next.js `16.5.1` |
| :--- | :--- | :--- |
| **Caching & Invalidation Model** | Client-addressable 3D boundaries (`revalidateLayout`/`Page`, `refreshSlot`, page-only `router.refresh`, `slotOverrideCache`, LWW, rollback) + precomputed HTML `ETag` | Server-side transparent `"use cache"` + route-wide `router.refresh()` and `revalidatePath()` + per-request `fnv1a52` HTML `ETag` |
| **`1:1 Parity` Verification (`100` checks × `5`, droplet)** | **`100 / 100` PASS** (`500 / 500`, `0` flaky) | **`66 / 100` PASS** · `2` flaky (`#42` `2/5` `RC-14`, `#70` `4/5` timing) · `32` FAIL (`336 / 500`: `27` checks from `12` documented/known limitations & Dinou advantages, `6` checks from `2` genuine Next.js bugs/regressions) |
| **Production Load — Node.js 1:1 (`12` routes, `200` conn)** | **Leads `12 / 12` routes in `req/s`, `p50` & `p97.5`** (`1.17×` to `2.35×` req/s, `0` errors; leads `p99` on `10 / 12` & TTFB on `7 / 12`) | Lower throughput, `p50`, and `p97.5` on all `12 / 12` routes (`0` errors; lower `p99` on `/rigorous/ppr` & `/rigorous/hs-ppr`; lower unloaded TTFB on `/ppr` & 4 `*-cache-slot` routes) |
| **Cold Build Time & Disk Output (`167` / `161` pages)** | **`15.88 s`** cold (`15.9 s` clean rebuild) · **`28.9 MB`** total (**`8.18 MB`** runtime only) | `25.88 s` cold (**`10.2 s`** warm cached rebuild via `.next/cache`) · `173.0 MB` total (`80.40 MB` runtime only) |
| **Client JS (`42` vs `42` browser files)** | **`123.0 KiB` gzip** (`107.4 KiB` brotli) | `238.2 KiB` gzip (`205.5 KiB` brotli) |
| **Memory Footprint (RSS, Node.js)** | **`180.3 MB` idle** · **`539.5 MB` peak** | `224.6 MB` idle · `694.6 MB` peak |
| **Dev Cold Start, First Visit & HMR (`167` / `161` pages)** | `6.58 s` cold start · **`47 ms` / `72 ms` first visit** · `557 ms` HMR *(eager startup compile)* | **`3.31 s` cold start** · `1,275 ms` / `2,196 ms` first visit · **`318 ms` HMR** *(lazy on-demand Turbopack)* |
| **Built-in Standalone Compiled Executable (Bonus, non-1:1 runtime)** | **`dinou build:bun:pure:compile` (`./dist/server`)**: `87.5 MB` idle / `257.4 MB` peak, up to `5,611.1 req/s`, all `12/12` routes `p99 <= 1.292 s` ([`bench-bun-load.log`](./results_dinou_10.1.0_nextjs_16.5.1/bench-bun-load.log)) | Not built in (standard Node.js `next start` / standalone server) |
| **Ecosystem & Maturity** | Smaller, focused RSC framework | Vast ecosystem, tooling, and managed platform integrations |

---

## 6. Scope & Limitations

- **Scope:** This analysis strictly compares the two frameworks actually implemented and measured in `dinou-benchmark` (**Dinou `10.1.0`** and **Next.js `16.5.1`**). It makes no claims about other frameworks (such as React Router v7, TanStack Start, Waku, Astro, or SvelteKit), which were not benchmarked in this suite.
- **When each model fits best:**
  - **Next.js `16.5.1`** optimizes for minimal client-side caching API surface, fast cold `dev` startup, HMR, and warm cached incremental rebuilds on large apps, and deep ecosystem/platform integration — provided the application can tolerate route-wide client refreshes (or offloads live islands to client fetching) and accounts for the documented/known limitations and `16.5.0–16.5.1` bugs tracked in [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) (notably the `RC-14` route-cache poisoning regression and `RC-10` HTTP `500`s / `Vary` overwrite).
  - **Dinou `10.1.0`** optimizes for surgical end-to-end cache isolation across layouts, slots, and PPR streams, strict standalone HTTP/CSP/env security defaults, precomputed zero-overhead HTML `ETag`/`304`, smaller client/server footprints (`8.18 MB` runtime build output), higher single-process production throughput (plus an optional standalone compiled Bun executable requiring no external runtime or `node_modules` to run), accepting explicit slot/refresh primitives, eager `dev` startup, and clean (non-incremental) production rebuilds as deliberate tradeoffs.
