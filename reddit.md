# I benchmarked Dinou 10.0.13 vs. Next.js 16.5.0 on a 160+-page React 19.3.1 app — raw data, methodology, and limitations

Hi everyone!

Full disclosure up front: I'm the creator of **Dinou**, a full-stack React 19 framework ([dinou.dev](https://dinou.dev) · [GitHub](https://github.com/roggc/dinou)). I benchmarked **Dinou `10.0.13`** (official npm package) against **Next.js `16.5.0`** (`cacheComponents: true`, `reactCompiler: true`, `compress: false`) on **React `19.3.1`** and **Node.js `24.23.0` LTS**, running the same **160+-page** application (`167` pages / `96` layouts / `551` source files in Dinou — which separates route configs into `238` `page_functions.ts`/`layout_functions.ts` files plus `5` opt-in `static-export` routes — vs. `161` pages / `90` layouts / `314` source files in Next.js; identical UI components, local JSON data, and CSS) on a dedicated **DigitalOcean CPU-Optimized droplet** (**4 Dedicated Intel Xeon Platinum 8168 vCPUs / 8 GB RAM**, Ubuntu 24.04 LTS, `n = 5` passes per metric).

## TL;DR

- **Development DX (eager vs. lazy):** Next.js starts faster (`3.24 s` vs. `6.69 s`) and has faster HMR (`320 ms` vs. `531 ms`), while Dinou's eager compilation makes first visits to unvisited routes near-instant (`31 ms` on `/items/42`, `76 ms` on `/rigorous/triple` vs. `1,285 ms` and `2,179 ms` on Next.js).
- **Production builds & disk output:** Dinou's **cold** production build is **`1.61×` faster** (`15.85 s` vs. `25.57 s`, wiping `.dinou`/`.next` before each pass), emits **`4.88×` smaller** total build directories (`35.4 MB` vs. `172.7 MB`), and **`5.48×` smaller** runtime-only artifacts (`14.7 MB` vs. `80.4 MB`, excluding build caches like `.next/cache` and `.dinou/dist1`). On a warm cached no-op rebuild with `.next/cache` persisted (as seen in `verify.log`), Next.js drops to `10.1 s` vs. Dinou's clean `16.1 s`.
- **Client JavaScript & RAM:** Dinou ships **`49.2%` less gzipped client JS** (`121.1` vs. `238.2 KiB`, `42` files each) and uses **`16.8%` less idle / `20.4%` less peak RSS** (`186.2 / 550.2 MB` vs. `224.0 / 691.6 MB`).
- **Production throughput (Node.js 1:1):** Dinou records higher median throughput on all `12 / 12` routes (`1.09×`–`2.09×`, `0` errors), though three routes sit in a narrow `9–11%` band (`/rigorous/ppr`, `/dashboard`, `/rigorous/hs-cache-slot`). Next.js posts lower `p99` on `/rigorous/ppr` and `/rigorous/hs-ppr`, lower `p97.5` on `/dashboard` and `/rigorous/ppr`, and lower unloaded TTFB on `/ppr` and the 6 non-static 3D Cube routes.
- **Functional verification (`scripts/verify.mjs`):** 100 automated Playwright/HTTP checks (`5` passes each on the same droplet) mapping architectural tradeoffs in caching/refresh granularity, plus two concrete behaviors observed on Next.js `16.5.0` in our environment.
- **Bonus (Dinou standalone compiled executable via Bun):** Compiling the same 167-page app with `dinou build:bun:pure:compile` drops idle RSS to **`86.9 MB`** (`331.4 MB` peak), reaches **`3,965–4,136 req/s`** on static/ISR routes, and keeps all 12 routes under **`1.43 s` `p99`** at `200` connections.

This is a synthetic benchmark on a single application and machine, not a universal ranking. Every raw JSON, log, diagnostic trace, and script is open in [`dinou-benchmark`](https://github.com/roggc/dinou-benchmark) so anyone can reproduce or challenge the findings.

---

## Build, Footprint & Development DX (`167` Dinou / `161` Next.js Pages)

| Metric (`n = 5` medians) | Dinou `10.0.13` | Next.js `16.5.0` | Comparison |
| --- | :---: | :---: | :--- |
| **Dev cold start `/`** | `6.69 s` | **`3.24 s`** | Next.js **`2.06×` faster** *(lazy on-demand compile)* |
| **Dev first visit `/items/42`** *(0 ms sleep)* | **`31 ms`** | `1,285 ms` | Dinou **`41.5×` faster** *(already compiled)* |
| **Dev first visit `/rigorous/triple`** *(25 ms sleep)* | **`76 ms`** | `2,179 ms` | Dinou **`28.7×` faster** *(already compiled)* |
| **HMR edit → DOM** *(real Chromium)* | `531 ms` | **`320 ms`** | Next.js **`1.66×` faster** *(Turbopack incremental graph)* |
| **Production build time (cold)** | **`15.85 s`** | `25.57 s` | Dinou **`1.61×` faster** *(clean build, caches wiped)* |
| **Build dir — total on disk** *(`.dinou` vs `.next`)* | **`35.4 MB`** | `172.7 MB` | Dinou **`4.88×` smaller** |
| **Build dir — runtime artifacts only** | **`14.7 MB`** | `80.4 MB` | Dinou **`5.48×` smaller** |
| **Client JS (`42` vs `42` files — gzip / brotli)** | **`121.1` / `105.8 KiB`** | `238.2` / `205.6 KiB` | Dinou **`49.2%` less gzip** (`1.97×`) |
| **Server RSS (idle / peak under load, Node.js)** | **`186.2` / `550.2 MB`** | `224.0` / `691.6 MB` | Dinou **`16.8%` / `20.4%` less RAM** |

- **Eager vs. lazy in `dev`:** `dev-start.mjs` wipes `.dinou`/`.next` before each of the 5 cold starts. Next.js boots `/` in `3.24 s`, but visiting just `/items/42` (`+1.29 s`) and `/rigorous/triple` (`+2.18 s`) brings cumulative cold time to `6.71 s` — roughly equal to Dinou's upfront `6.69 s` (+ `0.03 s` + `0.08 s` = `6.80 s`) with all 167 routes already compiled. Next.js still clearly leads HMR (`320 ms` vs. `531 ms`).
- **Cold vs. warm builds & output breakdown ([`build.json`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.13_nextjs_16.5.0/build.json)):** `build.mjs` wipes `.dinou`/`.next` before each of the 5 runs (measuring clean CI cold builds); when `.next/cache` (`91.9 MB`) is left warm with no source changes (as in [`verify.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.13_nextjs_16.5.0/verify.log)), Next.js completes a cached rebuild in `10.1 s` vs. Dinou's clean `16.1 s`. Sizes are measured recursively via `fs.stat` (not a compressed container image): excluding build-only caches/types/diagnostics (`.next/cache`, `types`, `diagnostics`, `trace` on Next.js; `.dinou/dist1` `16.0 MB`, `netlify` `3.0 MB`, `routes`, `types` on Dinou), runtime-required artifacts are **`14.7 MB`** (`.dinou/dist2` + `node` + `dist3`) vs. **`80.4 MB`** (`.next/server` + `static` + manifests).

---

## Production Load — Node.js 1:1 Comparison (`dinou start` vs. `next start`)

**Setup:** Single Node.js process per framework (`12` routes: `5` baseline + all `7` combinations of Horizontal Layout/Page Segmentation `hs`, Vertical Subtree Caching `cache-slot`/`"use cache"`, and Temporal Streaming `ppr`). Each route runs a `5s` warmup at `200` connections, **`30` sequential unloaded TTFB probes (`c = 1`, `Accept-Encoding: identity` + `compress: false` on Next.js for exact uncompressed parity)**, and **`5 × 30s` `autocannon` rounds** at `200` HTTP/1.1 Keep-Alive connections (`timeout = 60s = 2 × duration`, **`0` errors / `100% OK`** on all 12 routes; raw output in [`bench.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.13_nextjs_16.5.0/bench.log)). Latency columns show the median across the 5 rounds of each percentile (`p97.5` is the highest percentile `autocannon` exposes below `p99`; `/dashboard` and `/ppr` include `200 ms` `sleep()`, and `/rigorous/*` PPR holes include `5–30 ms` `sleep()`).

| Route | Dinou `10.0.13` (`req/s` · TTFB · `p97.5` · `p99`) | Next.js `16.5.0` (`req/s` · TTFB · `p97.5` · `p99`) | Throughput Ratio |
| --- | :---: | :---: | :---: |
| `/` (SSG · 50 cards) | `1,378.5` · `1.44 ms` · `180 ms` · `226 ms` | `660.7` · `2.03 ms` · `329 ms` · `489 ms` | Dinou `2.09×` |
| `/items/42` (ISR `60s`) | `1,763.2` · `1.06 ms` · `141 ms` · `181 ms` | `1,186.8` · `1.18 ms` · `201 ms` · `216 ms` | Dinou `1.49×` |
| `/dashboard` (SSR) | `286.2` · `4.02 ms` · `884 ms` · `2.09 s` | `258.3` · `6.20 ms` · `840 ms` · `3.60 s` | Dinou `1.11×` |
| `/ppr` (PPR) | `446.9` · `2.58 ms` · `505 ms` · `578 ms` | `279.7` · `2.26 ms` · `837 ms` · `1.97 s` | Dinou `1.60×` |
| `/messages` (SSR) | `381.3` · `3.16 ms` · `587 ms` · `2.48 s` | `285.3` · `5.25 ms` · `781 ms` · `2.94 s` | Dinou `1.34×` |
| `/rigorous/hs` (HS · static) | `1,657.0` · `1.00 ms` · `139 ms` · `161 ms` | `1,284.2` · `1.04 ms` · `200 ms` · `202 ms` | Dinou `1.29×` |
| `/rigorous/cache-slot` | `237.4` · `4.46 ms` · `500 ms` · `5.48 s` | `205.0` · `2.13 ms` · `1.81 s` · `12.27 s` | Dinou `1.16×` |
| `/rigorous/ppr` | `237.6` · `2.52 ms` · `1.12 s` · `10.95 s` | `218.4` · `2.44 ms` · `1.04 s` · `7.24 s` | Dinou `1.09×` |
| `/rigorous/ppr-cache-slot` | `208.1` · `3.00 ms` · `1.01 s` · `5.90 s` | `173.3` · `2.27 ms` · `2.66 s` · `9.71 s` | Dinou `1.20×` |
| `/rigorous/hs-cache-slot` | `208.2` · `4.79 ms` · `553 ms` · `6.33 s` | `188.3` · `1.57 ms` · `2.66 s` · `13.74 s` | Dinou `1.11×` |
| `/rigorous/hs-ppr` | `269.7` · `2.82 ms` · `906 ms` · `8.77 s` | `203.2` · `2.29 ms` · `1.21 s` · `8.50 s` | Dinou `1.33×` |
| `/rigorous/triple` | `209.2` · `3.41 ms` · `992 ms` · `6.21 s` | `165.8` · `2.36 ms` · `3.07 s` · `10.88 s` | Dinou `1.26×` |

*(Ratio column compares `req/s` only to avoid double-counting latency coupled via Little's Law `W ≈ C / λ`; full `p50`, `p97.5`, `p99`, and `min`/`max` are in [`load.json`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.13_nextjs_16.5.0/load.json).)*

**Notes on observed ranges, TTFB, and `p99` tails:**
- **Observed 5-run dispersion:** In our five observed runs, all `12 / 12` routes showed non-overlapping `min–max` throughput ranges, though three sit in a narrow `9–11%` band (`/rigorous/ppr`: `222.5–245.6` vs. `215.1–220.7`; `/dashboard`: `275.4–296.0` vs. `253.3–266.8`; `/rigorous/hs-cache-slot`: `206.6–214.3` vs. `186.7–190.0`). These ranges are descriptive, not confidence intervals or a formal statistical significance test.
- **Where Next.js leads:** Lower unloaded TTFB on `/ppr` and all 6 non-static 3D Cube routes (`1.57–2.44 ms` vs. `2.52–4.79 ms`), lower `p97.5`/`p99` on `/rigorous/ppr` (`1.04 s` / `7.24 s` vs. `1.12 s` / `10.95 s`), lower `p99` on `/rigorous/hs-ppr` (`8.50 s` vs. `8.77 s`), and lower `p97.5` on `/dashboard` (`840 ms` vs. `884 ms`).
- **Extreme `p99` values (`5–14 s`) on saturated 3D routes:** Our droplet instrumentation on `/rigorous/ppr` ([`diagnose-ppr.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.13_nextjs_16.5.0/diagnose-ppr.log)) measured **`0` requests taking `> 1 s` inside Node.js** across all 3 scenarios (`max 872–878 ms` at `200` connections, latest socket accepted at `+25.4 s`; `p99 = 319 ms` at `50` connections). Our diagnostics suggest that much of the extreme `p99` latency on **both** frameworks originates before requests enter Node's request-processing path, particularly during the initial `200`-connection burst — though we have not established that this is exclusively an `accept()` queueing issue. Accordingly, `p99` differences in either direction on those routes are less informative than `req/s`, `p50`, and `p97.5`.

---

## Bonus: Dinou Standalone Compiled Executable (`dinou build:bun:pure:compile`)

> **Fairness note:** Everything above is a strict **1:1 Node.js `24.23.0` comparison**. What follows is **not** a 1:1 runtime comparison against Next.js (benchmarked on standard `next start` / Node.js) — it demonstrates a **built-in deployment option Dinou ships out of the box**.

With zero application code changes — setting `"build": "dinou build:bun:pure:compile"` and `"start": "./dist/server"` — Dinou packages the entire `167`-page React 19 app into a **standalone compiled executable** backed by `Bun.serve` (no external Node.js or Bun installation or `node_modules` is required to run the executable; it serves prebuilt client/cache assets from `.dinou/`).

Tested with the exact same `load` (`200` connections, `5 × 30s`, `0` errors) and `memory` scripts on the **exact same droplet** ([`bench-bun-load.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.13_nextjs_16.5.0/bench-bun-load.log) · [`bench-bun-memory.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.13_nextjs_16.5.0/bench-bun-memory.log) · [`bun-load.json`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.13_nextjs_16.5.0/bun-load.json)):

- **Memory:** **`86.9 MB` idle RSS · `331.4 MB` peak RSS · `282.0 MB` post-load** (`2.14×` less idle / `1.66×` less peak than Dinou Node.js; `2.58×` less idle / `2.09×` less peak than Next.js Node.js).

| Route | Dinou `10.0.13` Bun Executable (`req/s` · TTFB · `p50` / `p99`) | vs. Dinou Node.js | vs. Next.js Node.js |
| --- | :---: | :---: | :---: |
| `/` (SSG · 50 cards) | **`3,965.3 req/s`** · `1.09 ms` · `45` / `90 ms` | `2.88×` | `6.00×` |
| `/items/42` (ISR `60s`) | **`4,136.4 req/s`** · `0.71 ms` · `42` / `83 ms` | `2.35×` | `3.49×` |
| `/dashboard` (SSR) | **`384.5 req/s`** · `3.77 ms` · `495` / `725 ms` | `1.34×` | `1.49×` |
| `/ppr` (PPR) | **`637.8 req/s`** · `1.83 ms` · `307` / `405 ms` | `1.43×` | `2.28×` |
| `/messages` (SSR) | **`451.8 req/s`** · `2.41 ms` · `431` / `563 ms` | `1.18×` | `1.58×` |
| `/rigorous/hs` (HS · static) | **`3,646.9 req/s`** · `0.73 ms` · `49` / `82 ms` | `2.20×` | `2.84×` |
| `/rigorous/cache-slot` | **`266.5 req/s`** · `3.86 ms` · `735` / `1,146 ms` | `1.12×` | `1.30×` |
| `/rigorous/ppr` | **`304.8 req/s`** · `1.76 ms` · `635` / `909 ms` | `1.28×` | `1.40×` |
| `/rigorous/ppr-cache-slot` | **`267.7 req/s`** · `2.25 ms` · `689` / `1,404 ms` | `1.29×` | `1.54×` |
| `/rigorous/hs-cache-slot` | **`231.2 req/s`** · `4.45 ms` · `843` / `1,323 ms` | `1.11×` | `1.23×` |
| `/rigorous/hs-ppr` | **`345.7 req/s`** · `1.85 ms` · `561` / `812 ms` | `1.28×` | `1.70×` |
| `/rigorous/triple` | **`263.9 req/s`** · `2.14 ms` · `706` / `1,430 ms` | `1.26×` | `1.59×` |

Every single route stays under **`1.43 s` `p99`** at `200` connections (`0` errors) — consistent with the `5–14 s` `p99` tails on Node.js originating before Node's request-processing path rather than in framework rendering.

---

## Functional Verification (`scripts/verify.mjs`)

Both apps are verified by an automated 100-check Playwright/HTTP suite (`5` passes each on the same droplet) to confirm real caching, streaming, hydration, middleware, and Server Actions. Because I wrote the suite around Dinou's feature matrix, presenting a raw pass-rate score for Next.js would be circular. Instead, here are the architectural differences exercised by `scripts/verify.mjs`, separated from concrete runtime behaviors observed on Next.js `16.5.0`:

| Feature / Behavior (from `scripts/verify.mjs`) | Dinou `10.0.13` | Next.js `16.5.0` | Notes |
| --- | :---: | :---: | --- |
| **SSG, ISR, Streaming SSR, PPR, Server Functions, `use(promise)`, `React.lazy`, React Compiler, Middleware Auth** | Native | Native | Core parity verified on both frameworks |
| **Isolated client slot refresh (`refreshSlot` + LWW / unmounted cache / mounted registry)** | Native | Different semantics | Next.js uses `updateTag()` + route-wide `router.refresh()`, re-executing enclosing dynamic layouts/holes |
| **Page-only `router.refresh()` vs. layout-inclusive refresh** | Native | Different semantics | Documented Next.js behavior: `router.refresh()` refreshes the active route tree from root downward |
| **Atomic last-known-good cache rollback on slot throw** | Native | Different semantics | Throwing during revalidation evicts the cached entry into the Error Boundary in Next.js |
| **Leaf-scoped & relative `revalidatePath()` (`./`, `../`)** | Native | Partial | Next.js `revalidatePath()` purges ancestor layouts and does not resolve relative paths |
| **Mid-ISR dynamic bailout & `1s`-TTL HTTP `404` status transition** | Native | Not built-in | Documented `"use cache"` boundaries disallow `headers()`/`cookies()`, and `expire < 300s` requires `<Suspense>` (committing `200 OK`) |
| **Server Component response mutation (`res.cookie()`, `res.status(410)`, `res.setHeader()`)** | Native | Different semantics | Next.js intentionally restricts cookie/header mutations to Server Actions, Route Handlers, and Proxy/Middleware |
| **Strict per-request CSP `nonce` on cached SSG / PPR shells** | Native | Dynamic only | Documented Next.js limitation; Dinou stamps fresh nonces onto `<script>` tags at HTTP delivery time |
| **Standalone defaults (`trustProxy: false`, `Sec-Fetch-Site`, SSR `process.env` isolation)** | Native | Partial | Next.js strips non-`NEXT_PUBLIC_*` from client bundles, but assumes a reverse proxy for `X-Forwarded-Host` and evaluates `"use client"` SSR against live `process.env` |
| **Deferred `#hash` scroll for async `<Suspense>` & in-place mid-SPA `503` recovery** | Native | Not built-in | Next.js checks `#hash` synchronously on commit and falls back to hard reload on `503` |
| **Decoded UTF-8 dynamic `params` parity** | Native | Manual | App Router passes percent-encoded runtime `params` (e.g., `caf%C3%A9`) while `generateStaticParams()` expects decoded UTF-8, requiring manual `decodeURIComponent()` |

### Observed Next.js `16.5.0` Behavior in Our Benchmark Environment

Two concrete behaviors stood out during the 5-pass droplet run (full code references and `NEXT_PRIVATE_DEBUG_CACHE=1` traces in [`report-reasons-nextjs-fails.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-reasons-nextjs-fails.md); independent reproductions or config corrections are very welcome):

- **Stale route-cache race in `16.5.0` (`RC-14`):** When `updateTag()` + `router.refresh()` run back-to-back, an in-flight revalidation that started *before* a tag invalidation can finish writing to the cache *after* it, stamping a newer timestamp and leaving stale values stuck even across full reloads. On the droplet this triggered flaky failures on `#42` (`1/5`) and `#66` (`3/5`) — both passed on `16.4.6` — and `0/5` on `#86`.
- **HTTP `500` responses & `Vary` overwrite in standalone `next start` (`RC-10`):** Malformed Server Action payloads (truncated JSON, corrupt multipart, binary/empty bodies), `>1 MB` action bodies, `OPTIONS` on `public/` static files, and unsatisfiable `Range` headers returned HTTP `500`, and custom `Vary` headers from `proxy.ts` were overwritten.

---

## Methodology Limitations

- **Single process:** Single production server per framework (`dinou start`, `next start`, and `./dist/server` in the Bun bonus) with no clustering or reverse proxy, isolating per-process overhead.
- **Closed-loop fixed concurrency (`autocannon -c 200`):** Throughput and average latency are coupled via Little's Law (`W ≈ C / λ`). We did not run open-loop fixed arrival-rate tests (`k6 constant-arrival-rate` / `wrk2`) or gradual connection ramp-ups across all 12 routes (beyond the targeted `50`-connection run on `/rigorous/ppr`).
- **Colocated `autocannon` over loopback (`127.0.0.1`):** Load generator and server share the same 4-vCPU dedicated droplet. While ~1.5–2 vCPUs remain free under Node.js load, shared CPU/cache interference is non-zero and not guaranteed to affect both frameworks identically.
- **Synthetic workload:** Local JSON files and artificial `sleep()` delays replace external databases/APIs to eliminate network jitter.

## Repository, Raw Data & Transparency

- **Raw untouched droplet artifacts** (JSONs, `bench.log`, `verify.log`, `env.txt`, `diagnose-ppr.log`, Bun logs, auto-generated `REPORT.md`, SVGs): [`results_dinou_10.0.13_nextjs_16.5.0/`](https://github.com/roggc/dinou-benchmark/tree/master/results_dinou_10.0.13_nextjs_16.5.0)
- **Reports:** [`report-reasons-nextjs-fails.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-reasons-nextjs-fails.md) · [`report-verify-structure.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-verify-structure.md) · [`report-3d-architecture.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-3d-architecture.md) · [`report-bench-structure.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-bench-structure.md) · [`report-infra.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-infra.md) · [`report-timeouts-diagnosis.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-timeouts-diagnosis.md)
- **Transparency note:** This benchmark suite, the analysis reports (`report-*.md`), and this write-up were developed with the assistance of **Gemini / Antigravity** (all raw JSONs, logs, and `REPORT.md` in `results_dinou_10.0.13_nextjs_16.5.0/` are untouched script outputs).

Feedback, config corrections, and independent reproductions are very welcome — thanks!
