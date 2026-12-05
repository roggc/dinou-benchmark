# Dinou vs. Next.js: A Comprehensive Benchmark Comparison (Dinou 10.0.12 vs. Next.js 16.5.0)

Hi everyone!

Full disclosure up front: I'm the creator of **Dinou**, a full-stack React 19 framework ([dinou.dev](https://dinou.dev) · [GitHub](https://github.com/roggc/dinou)). I ran a comprehensive benchmark comparing **Dinou `10.0.12`** (official npm package) and **Next.js `16.5.0`** (`cacheComponents: true`, `reactCompiler: true`) on **React `19.3.1`** and **Node.js `24.23.0` LTS**, running the exact same application (identical components, local JSON data, CSS, `167` pages, and `96` layouts).

The benchmark has **two separate components** (plus a **Bonus** section at the bottom testing Dinou's built-in standalone compiled Bun binary on the exact same droplet):

1. **Performance & footprint suite (`dev-start`, `hmr`, `build`, `bundle`, `load`, `memory`)** — executed on a dedicated **DigitalOcean CPU-Optimized droplet** (**4 Dedicated Intel Xeon Platinum 8168 vCPUs / 8 GB RAM**, Ubuntu 24.04 LTS, `n = 5` passes per metric, `200` concurrent connections, `30s` per round, `5s` warmup, `60s` timeout).
2. **Functional verification & capability matrix (`scripts/verify.mjs`)** — an automated 100-check Playwright/HTTP suite run against both apps (`5` passes each) to ensure both benchmarked apps implement real rendering, caching, streaming, hydration, middleware, and Server Actions, and to map concrete architectural differences side by side.

---

## Droplet Performance Results — Node.js 1:1 Comparison (Raw Output)

```text
▶ dev-start
Dinou 10.0.12: dev cold start 6.45 / 6.42 / 6.29 / 6.21 / 6.46 s (median 6.42 s)
Next.js 16.5.0: dev cold start 3.25 / 3.26 / 3.17 / 3.24 / 3.33 s (median 3.25 s)

▶ hmr
Dinou 10.0.12: HMR 521 / 555 / 553 / 589 / 596 ms (median 555 ms)
Next.js 16.5.0: HMR 345 / 286 / 370 / 331 / 345 ms (median 345 ms)

▶ build
Dinou 10.0.12: build 15.8 / 15.7 / 15.7 / 15.6 / 15.7 s · output 35.4 MB
Next.js 16.5.0: build 25.8 / 26 / 25.6 / 25.6 / 25.8 s · output 173.3 MB

▶ bundle
Dinou 10.0.12: 42 client JS files · 354.4 KiB raw · 121.1 KiB gzip · 105.8 KiB brotli
Next.js 16.5.0: 42 client JS files · 721 KiB raw · 238.2 KiB gzip · 205.6 KiB brotli

▶ load

=== load: Dinou 10.0.12 ===
  /                          ttfb    1.54 ms ·  1422.4 req/s · p50 126 / p99 183 ms · 0 errors (100% OK)
  /items/42                  ttfb    1.16 ms ·  1760.1 req/s · p50 103 / p99 173 ms · 0 errors (100% OK)
  /dashboard                 ttfb    3.93 ms ·   288.8 req/s · p50 646 / p99 2416 ms · 0 errors (100% OK)
  /ppr                       ttfb    2.71 ms ·   472.3 req/s · p50 403 / p99 562 ms · 0 errors (100% OK)
  /messages                  ttfb    2.97 ms ·   377.9 req/s · p50 500 / p99 2529 ms · 0 errors (100% OK)
  /rigorous/hs               ttfb    1.07 ms ·  1730.4 req/s · p50 103 / p99 147 ms · 0 errors (100% OK)
  /rigorous/cache-slot       ttfb    4.38 ms ·   239.2 req/s · p50 350 / p99 5157 ms · 0 errors (100% OK)
  /rigorous/ppr              ttfb    2.64 ms ·   238.1 req/s · p50 634 / p99 10371 ms · 0 errors (100% OK)
  /rigorous/ppr-cache-slot   ttfb     2.8 ms ·   205.9 req/s · p50 412 / p99 6215 ms · 0 errors (100% OK)
  /rigorous/hs-cache-slot    ttfb    4.68 ms ·   212.5 req/s · p50 372 / p99 6269 ms · 0 errors (100% OK)
  /rigorous/hs-ppr           ttfb    2.64 ms ·   270.7 req/s · p50 488 / p99 9339 ms · 0 errors (100% OK)
  /rigorous/triple           ttfb    3.12 ms ·   217.7 req/s · p50 396 / p99 6256 ms · 0 errors (100% OK)

=== load: Next.js 16.5.0 ===
  /                          ttfb     7.9 ms ·   688.9 req/s · p50 208 / p99 387 ms · 0 errors (100% OK)
  /items/42                  ttfb    2.17 ms ·  1086.4 req/s · p50 162 / p99 202 ms · 0 errors (100% OK)
  /dashboard                 ttfb    6.85 ms ·   253.5 req/s · p50 758 / p99 3566 ms · 0 errors (100% OK)
  /ppr                       ttfb     2.5 ms ·   285.7 req/s · p50 664 / p99 1744 ms · 0 errors (100% OK)
  /messages                  ttfb    5.55 ms ·   278.7 req/s · p50 682 / p99 3221 ms · 0 errors (100% OK)
  /rigorous/hs               ttfb    1.88 ms ·  1269.3 req/s · p50 141 / p99 203 ms · 0 errors (100% OK)
  /rigorous/cache-slot       ttfb    2.56 ms ·     190 req/s · p50 785 / p99 13716 ms · 0 errors (100% OK)
  /rigorous/ppr              ttfb    2.65 ms ·   219.5 req/s · p50 846 / p99 7492 ms · 0 errors (100% OK)
  /rigorous/ppr-cache-slot   ttfb    2.51 ms ·     168 req/s · p50 1072 / p99 10484 ms · 0 errors (100% OK)
  /rigorous/hs-cache-slot    ttfb    2.24 ms ·     190 req/s · p50 811 / p99 14324 ms · 0 errors (100% OK)
  /rigorous/hs-ppr           ttfb    2.55 ms ·   203.2 req/s · p50 902 / p99 8478 ms · 0 errors (100% OK)
  /rigorous/triple           ttfb    2.65 ms ·     163 req/s · p50 1103 / p99 10940 ms · 0 errors (100% OK)

▶ memory
Dinou 10.0.12: RSS idle 186.2 MB · peak 568.4 MB · post-load 566.1 MB
Next.js 16.5.0: RSS idle 224.9 MB · peak 696.2 MB · post-load 695 MB
```

---

## How to Read the Load Test Metrics

If you want to interpret the `load` numbers quickly:

- **`req/s` (Throughput — higher is better):** Median requests per second across **5 independent `30s` `autocannon` rounds** at **200 concurrent HTTP/1.1 Keep-Alive connections** (after a `5s` full-load warmup). Both frameworks run as a single Node.js production process (`dinou start` / `next start`).
- **`ttfb` (Unloaded Time to First Byte — lower is better):** Median time until the first HTML chunk arrives across **30 sequential requests (`c = 1`)** taken right after warmup. It measures baseline server processing / shell flush speed without concurrent queueing. *(Note: Node.js `fetch()` sends `Accept-Encoding: gzip, deflate, br`, so Next.js applies on-the-fly `gzip` by default during `ttfb` sampling — e.g., `74.1 KB → 6.6 KB` on `/` — whereas Dinou serves uncompressed HTML, delegating compression to a reverse proxy/CDN. By contrast, `autocannon` sends no `Accept-Encoding`, so all `req/s`, `p50`, `p97.5`, and `p99` metrics are uncompressed on both frameworks.)*
- **`p50` (Median Latency Under Load — lower is better):** The full-response latency experienced by the typical (50th-percentile) request while the server is sustaining 200 concurrent connections. Note that `/dashboard` and `/ppr` include intentional `200 ms` `sleep()` delays and the `/rigorous/*` PPR routes include `5–30 ms` `sleep()` delays to simulate async DB/API waits.
- **`p97.5` (97.5th-Percentile Latency Under Load — lower is better):** The highest latency percentile `autocannon` exposes below `p99` (`autocannon` does not report exact `p95`; `load.json` records `p50`, `p97.5`, and `p99`). Showing `p97.5` alongside `p99` makes it easier to distinguish sustained load behavior from sharp top-1% tail spikes.
- **`p99` (99th-Percentile Tail Latency Under Load — lower is better):** Worst-case latency for 99% of requests under 200-connection saturation, capturing both Event Loop queueing and initial burst tails.
- **`0 errors (100% OK)`:** Zero non-2xx responses, socket errors, or timeouts across all 5 rounds (`timeout = 60s = 2 × duration`, avoiding `autocannon`'s teardown-window timeout race).
- **The 12 routes:** 5 baseline rendering modes (`/`, `/items/42`, `/dashboard`, `/ppr`, `/messages`) + the 7 non-empty combinations of the **3D Caching & Streaming Cube**: Horizontal Layout/Page Segmentation (`hs`), Vertical Subtree Caching (`cache-slot` / `"use cache"`), Temporal Streaming (`ppr`), their 3 pairwise combinations, and all 3 combined (`/rigorous/triple`).

---

## Load Test Comparison Table (Node.js 1:1)

| Route | Dinou `10.0.12` (`req/s` · `p97.5` · `p99`) | Next.js `16.5.0` (`req/s` · `p97.5` · `p99`) | Throughput Ratio |
| --- | :---: | :---: | :---: |
| `/` (SSG · 50 cards) | `1,422.4` · `161 ms` · `183 ms` | `688.9` · `303 ms` · `387 ms` | Dinou `2.06×` |
| `/items/42` (ISR) | `1,760.1` · `135 ms` · `173 ms` | `1,086.4` · `200 ms` · `202 ms` | Dinou `1.62×` |
| `/dashboard` (SSR) | `288.8` · `851 ms` · `2.42 s` | `253.5` · `849 ms` · `3.57 s` | Dinou `1.14×` |
| `/ppr` (PPR) | `472.3` · `510 ms` · `562 ms` | `285.7` · `792 ms` · `1.74 s` | Dinou `1.65×` |
| `/messages` (SSR) | `377.9` · `585 ms` · `2.53 s` | `278.7` · `782 ms` · `3.22 s` | Dinou `1.36×` |
| `/rigorous/hs` (HS · static) | `1,730.4` · `136 ms` · `147 ms` | `1,269.3` · `201 ms` · `203 ms` | Dinou `1.36×` |
| `/rigorous/cache-slot` | `239.2` · `513 ms` · `5.16 s` | `190.0` · `2.69 s` · `13.72 s` | Dinou `1.26×` |
| `/rigorous/ppr` | `238.1` · `1.11 s` · `10.37 s` | `219.5` · `1.03 s` · `7.49 s` | Dinou `1.08×` |
| `/rigorous/ppr-cache-slot` | `205.9` · `1.03 s` · `6.22 s` | `168.0` · `2.97 s` · `10.48 s` | Dinou `1.23×` |
| `/rigorous/hs-cache-slot` | `212.5` · `552 ms` · `6.27 s` | `190.0` · `2.74 s` · `14.32 s` | Dinou `1.12×` |
| `/rigorous/hs-ppr` | `270.7` · `926 ms` · `9.34 s` | `203.2` · `1.37 s` · `8.48 s` | Dinou `1.33×` |
| `/rigorous/triple` | `217.7` · `954 ms` · `6.26 s` | `163.0` · `3.47 s` · `10.94 s` | Dinou `1.34×` |

*(Under closed-loop fixed concurrency, average latency scales roughly as `connections / throughput` via Little's Law, so the ratio column compares `req/s` only to avoid double-counting; raw `p97.5` and `p99` are kept side by side to show tail dispersion. Alongside production load: Dinou `10.0.12` also builds `1.65×` faster at `15.67 s` vs `25.82 s`, produces a `4.90×` smaller build output at `35.4 MB` vs `173.3 MB`, ships `~2×` less client JS at `121.1 KiB` vs `238.2 KiB` gzip / `105.8` vs `205.6 KiB` brotli — `42` emitted client JS files each — and uses `~17–18%` less RAM at `186.2 MB` idle / `568.4 MB` peak vs `224.9 MB` / `696.2 MB`.)*

### Tail Behavior & Direct Diagnostic Proof on `/rigorous/ppr`

Dinou `10.0.12` leads throughput (`req/s`) and median latency (`p50`) on all `12 / 12` routes and `p97.5`/`p99` on `10 / 12` routes. Next.js `16.5.0` posts lower upper-tail latency on `/rigorous/ppr` (`7.1%` lower `p97.5` at `1.03 s` vs `1.11 s` and `27.8%` lower `p99` at `7.49 s` vs `10.37 s`), on `/rigorous/hs-ppr` (`9.2%` lower `p99` at `8.48 s` vs `9.34 s`, while Dinou leads `req/s`, `p50`, and `p97.5`), and a virtual tie on `/dashboard` `p97.5` (`849 ms` vs `851 ms`, `0.2%`, while Dinou leads `req/s`, `p50`, and `p99`):

| Metric on `/rigorous/ppr` | Dinou `10.0.12` | Next.js `16.5.0` |
| --- | :---: | :---: |
| **`req/s` (median)** | **`238.1`** (`35,290` reqs) | `219.5` (`32,588` reqs) |
| **TTFB (`p50` / `p95`)** | **`2.64` / `3.11 ms`** | `2.65` / `18.35 ms` |
| **`p50` (median)** | **`634 ms`** | `846 ms` |
| **`p97.5`** | `1,106 ms` (`1.11 s`) | **`1,027 ms` (`1.03 s`)** |
| **`p99`** | `10,371 ms` (`10.37 s`) | **`7,492 ms` (`7.49 s`)** |

Notice the sharp jump between `p97.5` and `p99` on the non-static 3D Cube routes under Node.js (e.g., `1.11 s → 10.37 s` in Dinou and `1.03 s → 7.49 s` in Next.js on `/rigorous/ppr`). To test whether `/rigorous/ppr`'s `p99` tail comes from slow server rendering / GC pauses or from Linux `accept()` queue waiting under a 200-connection Keep-Alive burst, we ran an instrumented socket & request trace (`/__stats`) directly on `/rigorous/ppr` on the exact same droplet ([`diagnose-ppr.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.12_nextjs_16.5.0/diagnose-ppr.log)):

- **Clean `200`-connection burst (`30s`, `20`-req sequential warmup):** `234.67 req/s`, `p50 = 624 ms`, `p99 = 11,192 ms`, `0` errors — yet **inside Node.js, average render time was `490.46 ms`, max was `996 ms`, and `0` requests exceeded `1 s`**. Meanwhile, `Latest socket accepted at: +26.286s` (`Max wait accept() -> 1st req: 0.433s`), directly proving the `10–11 s` `p99` happens while sockets wait in the kernel `accept()` queue under Keep-Alive monopolization.
- **Moderate concurrency (`50` connections, `30s`):** Throughput actually increased slightly to **`241.94 req/s`**, while **`p50` dropped to `198 ms` and `p99` collapsed `36×` to `305 ms`** (`max 294 ms` inside Node.js, `0` requests `> 1 s`, all `50/50` sockets accepted by `+1.570 s`).

---

## Why `dev-start` and `hmr` Are Slower in Dinou on Large Apps

On the droplet measurements, Next.js `16.5.0` clearly wins `dev-start` (`3.25 s` vs `6.42 s`, `1.98×` faster) and `hmr` (`345 ms` vs `555 ms`, `1.61×` faster). As the benchmark apps grew to `167` pages / `551` files, Dinou's dev startup scaled with project size because **Dinou performs eager compilation** of all routes up front, whereas **Next.js (Turbopack) uses lazy, on-demand compilation**.

You can see that Dinou's slower `dev-start` is an eager-vs-lazy tradeoff rather than a slower whole-app compiler in the `build` numbers: when both frameworks have to compile all `167` pages up front for production, **Dinou is `1.65×` faster** (`15.67 s` vs `25.82 s` median). In development, the tradeoff is direct: in Dinou, all pages are already compiled and ready immediately once the dev server starts, whereas in Next.js the first visit to each uncompiled route incurs on-demand compilation time.

---

## Bonus: Built-in Standalone Compiled Binary (`dinou build:bun:pure:compile`)

> **Fairness note:** Everything above is a strict **1:1 Node.js `24.23.0` comparison**. What follows is **not** a 1:1 runtime comparison against Next.js (which was benchmarked on standard `next start` / Node.js) — it is a **built-in deployment option Dinou ships out of the box**.

With zero application code changes — simply setting `"build": "dinou build:bun:pure:compile"` and `"start": "./dist/server"` — Dinou compiles the entire `167`-page React 19 application into a **single standalone native Linux executable** backed by `Bun.serve` (no `node_modules` required at runtime).

Running the exact same `load` (`200` connections, `5 × 30s`, `0` errors) and `memory` scripts against `./dist/server` on the **exact same droplet** ([`bench-bun-load.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.12_nextjs_16.5.0/bench-bun-load.log) · [`bench-bun-memory.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.12_nextjs_16.5.0/bench-bun-memory.log)):

- **Memory footprint:** **`89.0 MB` idle RSS · `294.4 MB` peak RSS · `274.8 MB` post-load** (`2.09×` less idle / `1.93×` less peak RAM than Dinou on Node.js; `2.53×` less idle / `2.36×` less peak RAM than Next.js on Node.js).

| Route | Dinou `10.0.12` Bun Binary (`req/s` · TTFB · `p50` / `p99`) | vs. Dinou Node.js | vs. Next.js Node.js |
| --- | :---: | :---: | :---: |
| `/` (SSG · 50 cards) | **`4,331.7 req/s`** · `1.05 ms` · `41` / `80 ms` | `3.05×` | `6.29×` |
| `/items/42` (ISR) | **`4,557.7 req/s`** · `0.76 ms` · `40` / `73 ms` | `2.59×` | `4.20×` |
| `/dashboard` (SSR) | **`395.9 req/s`** · `3.87 ms` · `486` / `693 ms` | `1.37×` | `1.56×` |
| `/ppr` (PPR) | **`664.3 req/s`** · `1.97 ms` · `289` / `371 ms` | `1.41×` | `2.33×` |
| `/messages` (SSR) | **`476.6 req/s`** · `2.23 ms` · `401` / `521 ms` | `1.26×` | `1.71×` |
| `/rigorous/hs` (HS · static) | **`3,984.3 req/s`** · `0.67 ms` · `47` / `75 ms` | `2.30×` | `3.14×` |
| `/rigorous/cache-slot` | **`277.1 req/s`** · `3.74 ms` · `702` / `1,088 ms` | `1.16×` | `1.46×` |
| `/rigorous/ppr` | **`319.8 req/s`** · `1.94 ms` · `583` / `876 ms` | `1.34×` | `1.46×` |
| `/rigorous/ppr-cache-slot` | **`275.2 req/s`** · `1.98 ms` · `663` / `1,355 ms` | `1.34×` | `1.64×` |
| `/rigorous/hs-cache-slot` | **`247.4 req/s`** · `3.92 ms` · `789` / `1,226 ms` | `1.16×` | `1.30×` |
| `/rigorous/hs-ppr` | **`369.1 req/s`** · `1.73 ms` · `497` / `794 ms` | `1.36×` | `1.82×` |
| `/rigorous/triple` | **`278.9 req/s`** · `1.72 ms` · `657` / `1,389 ms` | `1.28×` | `1.71×` |

Notice the tail latency column: **every single route stays under `1.39 s` `p99` even at `200` concurrent connections** (e.g., `/rigorous/ppr` drops from `10.37 s` on Node.js to **`876 ms`** on `./dist/server`, and `/rigorous/cache-slot` drops from `5.16 s` to **`1.09 s`**), with `0` errors (`100% OK`). That also independently corroborates the `diagnose-ppr.log` finding above: the `5–14 s` `p99` tails observed on both frameworks under Node.js stem from single-threaded Node/`libuv` `accept()` queueing rather than application/framework stalls.

---

## Capability Comparison & Functional Verification

Both benchmarked apps are backed by an automated 100-check Playwright/HTTP suite (`scripts/verify.mjs`, `5` runs per framework) to verify that caching, streaming, hydration, middleware, and Server Actions actually work rather than cutting corners. Because I wrote that suite around Dinou's feature matrix, presenting a raw pass-rate score for Next.js would be circular (many checks test primitives Next.js does not aim to provide, such as client-side `refreshSlot()`). Instead, here is the capability matrix observed across both apps, followed by the specific Next.js `16.5.0` runtime issues encountered:

| Capability | Dinou `10.0.12` | Next.js `16.5.0` | Notes |
| --- | :---: | :---: | --- |
| **SSG, ISR, Streaming SSR, PPR, Server Functions, `use(promise)`, `React.lazy`, React Compiler, Middleware Auth** | Yes | Yes | Core parity verified on both frameworks |
| **Isolated client slot refresh (`refreshSlot` + LWW / unmounted cache / mounted registry)** | Yes | No | Next.js emulates via `updateTag() + router.refresh()`, which re-executes enclosing dynamic layouts/holes |
| **Page-only `router.refresh()` vs. layout-inclusive refresh** | Yes | No | Next.js `router.refresh()` always refreshes the active route tree from root downward |
| **Atomic last-known-good cache rollback on slot throw** | Yes | No | Throwing during revalidation evicts the cached entry into the Error Boundary in Next.js |
| **Leaf-scoped & relative `revalidatePath()` (`./`, `../`)** | Yes | Partial | Next.js supports `revalidatePath()`, but purges ancestor layouts and does not resolve relative paths |
| **Mid-ISR dynamic bailout & `1s`-TTL HTTP `404` status transition** | Yes | No | Documented `"use cache"` boundaries disallow `headers()`/`cookies()`, and `expire < 300s` requires `<Suspense>` (locking HTTP `200 OK`) |
| **Server Component response mutation (`res.cookie()`, `res.status(410)`, `res.setHeader()`)** | Yes | No | Next.js intentionally restricts cookie/header mutations to Server Actions, Route Handlers, and Proxy/Middleware |
| **Strict per-request CSP `nonce` on cached SSG / PPR shells** | Yes | No *(dynamic only)* | Documented Next.js limitation; Dinou stamps fresh nonces onto `<script>` tags at HTTP delivery time |
| **Standalone defaults (`trustProxy: false`, `Sec-Fetch-Site`, SSR `process.env` isolation)** | Yes | Partial | Next.js strips non-`NEXT_PUBLIC_*` from client bundles, but assumes a proxy for `X-Forwarded-Host` and evaluates `"use client"` SSR against live `process.env` |
| **Deferred `#hash` scroll for async `<Suspense>` & in-place mid-SPA `503` recovery** | Yes | No | Next.js checks `#hash` synchronously on commit and falls back to hard reload on `503` |
| **Standalone compiled native binary (`Bun.serve`, single executable)** | Yes | No | Built into Dinou via `dinou build:bun:pure:compile` |

### Observed Next.js `16.5.0` Runtime Issues

While running the 5-pass verification suite, we also ran into three concrete Next.js `16.5.0` behaviors worth noting (full code references and `NEXT_PRIVATE_DEBUG_CACHE=1` traces are documented in [`report-reasons-nextjs-fails.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-reasons-nextjs-fails.md); if any of these turns out to be a configuration mistake on my side, please let me know):

- **Route-cache poisoning race in `16.5.0` (`RC-14`):** Under back-to-back `updateTag() + router.refresh()` calls, an in-flight `ResponseCache.handleRevalidate()` can commit via `FileSystemCache.set()` with a post-render `lastModified` newer than the subsequent tag invalidation, leaving stale prerendered Resume Data Cache values stuck across reloads (`4` deterministic `0/5` failures in the latest 5-pass run: `#42`, `#60`, `#66`, `#86`; passed on `16.4.6`). *(Note: the latest 5-pass telemetry also recorded `1` unrelated scheduling flake on `#70` `4/5` where Playwright asserted the staggered slow-hole fallback after the hole had already resolved — documented transparently as a test-timing flake rather than a Next.js bug.)*
- **HTTP `500` responses & `Vary` overwrite in standalone `next start` (`RC-10`):** Malformed Server Action payloads (truncated JSON, corrupt multipart, binary/empty bodies), `>1 MB` action bodies, `OPTIONS` on `public/` static files, and unsatisfiable `Range` headers returned HTTP `500`, and custom `Vary` headers from `proxy.ts` were overwritten.
- **Percent-encoded runtime `params` mismatch (`RC-07`):** Runtime `params` arrive percent-encoded (e.g., `caf%C3%A9`) while `generateStaticParams()` expects decoded UTF-8 (a known App Router quirk requiring manual `decodeURIComponent()`).

### Repository & Full Reports

Everything is open and reproducible in [`dinou-benchmark`](https://github.com/roggc/dinou-benchmark):

- **Raw, untouched official results** (JSON telemetry, `bench.log`, `env.txt`, `diagnose-ppr.log`, `bench-bun-*.log`, auto-generated `REPORT.md`, SVG charts): [`results_dinou_10.0.12_nextjs_16.5.0/`](https://github.com/roggc/dinou-benchmark/tree/master/results_dinou_10.0.12_nextjs_16.5.0)
- **Detailed Next.js `16.5.0` check-by-check analysis & traces:** [`report-reasons-nextjs-fails.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-reasons-nextjs-fails.md)
- **Full `scripts/verify.mjs` catalog:** [`report-verify-structure.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-verify-structure.md)
- **Engineering reports:** architectural tradeoffs ([`report-3d-architecture.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-3d-architecture.md)), pipeline methodology ([`report-bench-structure.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-bench-structure.md)), hardware sizing ([`report-infra.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-infra.md)), and socket/timeout diagnostics ([`report-timeouts-diagnosis.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-timeouts-diagnosis.md), [`report-deep-dive-investigation.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-deep-dive-investigation.md)).

---

## Methodology Limitations

- **Single process:** Both frameworks run as a single production process (`dinou start` / `next start`, and `./dist/server` in the Bun bonus) with no clustering or reverse proxy in front, to measure pure per-process runtime overhead.
- **Closed-loop fixed concurrency (`autocannon -c 200`):** Under fixed concurrency with zero think-time, throughput and average latency are coupled by Little's Law (`W ≈ C / λ`), which measures saturated throughput rather than sub-saturation open-loop latency. We did not run fixed arrival-rate tests (e.g., `k6` `constant-arrival-rate` or `wrk2` at 50% / 80% capacity) or gradual connection ramp-ups across all 12 routes (beyond the targeted `50`-connection diagnostic run on `/rigorous/ppr`).
- **Colocated `autocannon` over loopback (`127.0.0.1`):** The load generator runs on the same 4-vCPU dedicated droplet as the server. While both frameworks are tested under the same setup and ~1.5–2 vCPUs remain free for loopback networking, `libuv`, and V8 GC, shared CPU/cache/memory interference is non-zero and not guaranteed to affect both frameworks identically (higher throughput increases `autocannon` overhead, while heavier memory/GC footprint increases shared-cache contention).
- **Synthetic delays & local JSON:** Artificial `sleep()` delays and local JSON files are used instead of external databases/APIs to eliminate network jitter and isolate framework performance.

---

## Transparency Note

This benchmark suite, the accompanying analysis reports (`report-*.md`), and this write-up were developed with the assistance of **Gemini / Antigravity** (while all raw JSON files, logs, and `REPORT.md` inside `results_dinou_10.0.12_nextjs_16.5.0/` are untouched outputs directly generated by the benchmark scripts).

If you spot anything that looks off, unfair, or needs correction, please let me know — feedback and independent reproductions are very welcome.

Thanks!
