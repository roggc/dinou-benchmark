# I benchmarked Dinou 10.0.15 vs. Next.js 16.5.1 on two equivalent React 19 apps with 160+ pages each — raw data, methodology, and limitations

Hi everyone!

Full disclosure up front: I'm the creator of **Dinou**, a full-stack React 19 framework ([dinou.dev](https://dinou.dev) · [GitHub](https://github.com/roggc/dinou)). I benchmarked **Dinou `10.0.15`** (official npm package; `reactCompiler: true` by default, configurable to `false` in `dinou.config.js`) against **Next.js `16.5.1`** (`cacheComponents: true`, `reactCompiler: true`, `compress: false`) on **React `19.3.1`** and **Node.js `24.23.0` LTS**, running two equivalent apps with **160+ pages** each (`167` pages / `96` layouts / `551` source files in Dinou — which separates route configs into `238` `page_functions.ts`/`layout_functions.ts` files plus `5` opt-in `static-export` routes — vs. `161` pages / `90` layouts / `314` source files in Next.js; identical UI components, local JSON data, and CSS) on a dedicated **DigitalOcean CPU-Optimized droplet** (**4 Dedicated Intel Xeon Platinum 8168 vCPUs / 8 GB RAM**, Ubuntu 24.04 LTS, `n = 5` passes per metric).

## TL;DR

- **Development DX (eager vs. lazy):** Next.js boots `/` faster (`3.28 s` vs. `6.61 s`) and has faster HMR (`336 ms` vs. `554 ms`), while Dinou's eager startup compilation makes cold first visits to unvisited routes near-instant (`34 ms` on `/items/42`, `73 ms` on `/rigorous/triple` vs. `1,260 ms` and `2,201 ms` on Next.js).
- **Production builds & disk output:** Dinou's **cold** production build is **`1.63×` faster** (`15.74 s` vs. `25.71 s`, wiping `.dinou`/`.next` before each pass), emits **`5.98×` smaller** total build directories (`28.9 MB` vs. `172.9 MB`), and **`9.84×` smaller** runtime-only artifacts (`8.17 MB` vs. `80.40 MB`, excluding build caches like `.next/cache` and `.dinou/dist1`). On a **warm cached no-op rebuild** with `.next/cache` persisted (`verify.log`), Next.js drops to **`10.1 s`**, whereas Dinou has no incremental build cache and always performs a clean build (`15.9 s`).
- **Client JavaScript & RAM:** Dinou ships **`48.4%` less gzipped client JS** (`123.0` vs. `238.2 KiB`, `42` files each) and uses **`19.6%` less idle / `29.1%` less peak RSS** (`180.2 / 536.1 MB` vs. `224.2 / 756.5 MB`).
- **Production throughput (Node.js 1:1, full 12/12 inline RSC parity):** Dinou leads median throughput on all **`12 / 12` routes** (`1.14×`–`2.57×`, `0` errors), all **`12 / 12` in `p50` and `p97.5`**, and **`11 / 12` in `p99`** — with both frameworks embedding inline RSC payloads in the initial HTML (`0` extra hydration fetches) and serving uncompressed HTTP (`compress: false` + `Accept-Encoding: identity`). Next.js posts lower `p99` on `/rigorous/ppr` (`7.34 s` vs. `9.17 s`) and lower unloaded TTFB on `/ppr` and the 6 non-static 3D Cube routes.
- **Functional verification (`scripts/verify.mjs`):** 100 automated Playwright/HTTP checks (`5` passes each on the same droplet) mapping architectural tradeoffs in caching/refresh granularity, plus two concrete behaviors observed on Next.js `16.5.1` in our environment.
- **Bonus (Dinou standalone compiled executable via Bun):** Compiling the same 167-page app with `dinou build:bun:pure:compile` drops idle RSS to **`87.4 MB`** (`262.7 MB` peak), reaches **`3,477–5,710 req/s`** on static/ISR routes, and keeps all 12 routes under **`1.29 s` `p99`** (`<= 1,284 ms`) at `200` connections.

This is a synthetic benchmark on a single application and machine, not a universal ranking. Every raw JSON, log, diagnostic trace, and script is open in [`dinou-benchmark`](https://github.com/roggc/dinou-benchmark) so anyone can reproduce or challenge the findings.

---

## Build, Footprint & Development DX (`167` Dinou / `161` Next.js Pages)

| Metric (`n = 5` medians) | Dinou `10.0.15` | Next.js `16.5.1` | Comparison |
| --- | :---: | :---: | :--- |
| **Dev cold start `/`** | `6.61 s` | **`3.28 s`** | Next.js **`2.02×` faster** *(lazy on-demand compile)* |
| **Dev first visit `/items/42`** *(0 ms sleep)* | **`34 ms`** | `1,260 ms` | Dinou **`37.1×` faster** *(already compiled)* |
| **Dev first visit `/rigorous/triple`** *(25 ms sleep)* | **`73 ms`** | `2,201 ms` | Dinou **`30.2×` faster** *(already compiled)* |
| **HMR edit → DOM** *(real Chromium)* | `554 ms` | **`336 ms`** | Next.js **`1.65×` faster** *(Turbopack incremental graph)* |
| **Production build time (cold)** | **`15.74 s`** | `25.71 s` | Dinou **`1.63×` faster** *(clean build, caches wiped)* |
| **Warm cached no-op rebuild** *(`verify.log`)* | `15.9 s` | **`10.1 s`** | Next.js **`1.57×` faster** *(reuses `.next/cache`; Dinou has no incremental build cache)* |
| **Build dir — total on disk** *(`.dinou` vs `.next`)* | **`28.9 MB`** | `172.9 MB` | Dinou **`5.98×` smaller** |
| **Build dir — runtime artifacts only** | **`8.17 MB`** | `80.40 MB` | Dinou **`9.84×` smaller** |
| **Client JS (`42` vs `42` files — gzip / brotli)** | **`123.0` / `107.4 KiB`** | `238.2` / `205.6 KiB` | Dinou **`48.4%` less gzip** (`1.94×`) |
| **Server RSS (idle / peak under load, Node.js)** | **`180.2` / `536.1 MB`** | `224.2` / `756.5 MB` | Dinou **`19.6%` / `29.1%` less RAM** |

*(Dev startup wipes `.dinou`/`.next` each pass: visiting just 3 routes — `/`, `/items/42`, and `/rigorous/triple` — is already the break-even point [`6.74 s` on Next.js vs. `6.71 s` on Dinou], and every additional unvisited route widens the gap because Next.js still compiles each route on demand while all `167` Dinou routes are already compiled. Disk sizes are recursive `fs.stat` totals ([`build.json`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.15_nextjs_16.5.1/build.json)): runtime-only counts `.dinou/dist2 + node + dist3` [`8.17 MB`] vs. `.next/server + static + manifests` [`80.40 MB`], excluding `.next/cache` [`92.0 MB`] and `.dinou/dist1` [`16.0 MB`]; warm rebuild is from [`verify.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.15_nextjs_16.5.1/verify.log).)*

---

## Production Load — Node.js 1:1 Comparison (`dinou start` vs. `next start`)

**Setup:** Single Node.js process per framework (`12` routes: `5` baseline + all `7` combinations of Horizontal Layout/Page Segmentation `hs`, Vertical Subtree Caching `cache-slot`/`"use cache"`, and Temporal Streaming `ppr`). Both frameworks embed the full RSC payload inline in the HTML on all `12 / 12` routes (`0` extra RSC fetches during browser hydration; e.g., `/` is `71.2 KB` in Dinou vs. `74.1 KB` in Next.js, `/items/42` is `7.8 KB` vs. `11.3 KB`, `/rigorous/hs` is `14.2 KB` vs. `18.2 KB`). Each route runs a `5s` warmup at `200` connections, **`30` sequential unloaded TTFB probes (`c = 1`, `Accept-Encoding: identity` + `compress: false` on Next.js for exact uncompressed parity)**, and **`5 × 30s` `autocannon` rounds** at `200` HTTP/1.1 Keep-Alive connections (`timeout = 60s = 2 × duration`, **`0` errors / `100% OK`** on all 12 routes; raw output in [`bench.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.15_nextjs_16.5.1/bench.log)). Latency columns show the median across the 5 rounds of each percentile (`p97.5` is the highest percentile `autocannon` exposes below `p99`; `/dashboard` and `/ppr` include `200 ms` `sleep()`, and `/rigorous/*` PPR holes include `5–30 ms` `sleep()`).

| Route | Dinou `10.0.15` (`req/s` · TTFB · `p50 / p97.5 / p99`) | Next.js `16.5.1` (`req/s` · TTFB · `p50 / p97.5 / p99`) | Throughput Ratio |
| --- | :---: | :---: | :---: |
| `/` (SSG · 50 cards) | `1,678.4` · `1.42 ms` · `106 / 147 / 155 ms` | `652.5` · `1.99 ms` · `213 / 337 / 480 ms` | Dinou `2.57×` |
| `/items/42` (ISR `60s`) | `2,851.5` · `0.80 ms` · `63 / 90 / 99 ms` | `1,217.0` · `1.19 ms` · `143 / 201 / 203 ms` | Dinou `2.34×` |
| `/dashboard` (SSR) | `332.6` · `3.25 ms` · `550 / 728 / 824 ms` | `256.5` · `6.14 ms` · `714 / 846 / 3,289 ms` | Dinou `1.30×` |
| `/ppr` (PPR) | `577.2` · `2.39 ms` · `330 / 422 / 452 ms` | `282.9` · `2.31 ms` · `685 / 824 / 1,963 ms` | Dinou `2.04×` |
| `/messages` (SSR) | `473.5` · `2.70 ms` · `400 / 475 / 1,090 ms` | `275.3` · `4.88 ms` · `687 / 786 / 3,313 ms` | Dinou `1.72×` |
| `/rigorous/hs` (HS · static) | `2,459.3` · `0.85 ms` · `71 / 104 / 122 ms` | `1,218.0` · `1.32 ms` · `139 / 201 / 203 ms` | Dinou `2.02×` |
| `/rigorous/cache-slot` | `258.7` · `3.96 ms` · `327 / 484 / 4,761 ms` | `210.0` · `1.54 ms` · `772 / 1,737 / 12,106 ms` | Dinou `1.23×` |
| `/rigorous/ppr` | `248.2` · `2.41 ms` · `636 / 969 / 9,169 ms` | `218.3` · `2.21 ms` · `832 / 1,029 / 7,341 ms` | Dinou `1.14×` |
| `/rigorous/ppr-cache-slot` | `217.7` · `2.81 ms` · `408 / 967 / 5,789 ms` | `171.1` · `2.23 ms` · `1,050 / 2,959 / 10,344 ms` | Dinou `1.27×` |
| `/rigorous/hs-cache-slot` | `227.5` · `4.45 ms` · `346 / 512 / 5,768 ms` | `195.0` · `2.07 ms` · `802 / 2,419 / 13,477 ms` | Dinou `1.17×` |
| `/rigorous/hs-ppr` | `300.1` · `2.51 ms` · `508 / 885 / 7,449 ms` | `204.3` · `2.30 ms` · `922 / 1,198 / 8,067 ms` | Dinou `1.47×` |
| `/rigorous/triple` | `224.1` · `3.20 ms` · `399 / 1,017 / 5,766 ms` | `160.3` · `2.18 ms` · `1,084 / 3,052 / 10,405 ms` | Dinou `1.40×` |

*(Ratio column compares `req/s` only to avoid double-counting latency coupled via Little's Law `W ≈ C / λ`; per-run `min`/`max` ranges and raw samples are in [`load.json`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.15_nextjs_16.5.1/load.json).)*

**Notes on protocol nuances, observed ranges, TTFB, and `p99` tails:**
- **Observed 5-run dispersion:** Across all `12 / 12` routes, the five observed runs showed non-overlapping `min–max` throughput ranges (closest margins: `/rigorous/ppr` `240.4–263.8` vs. `215.4–226.7` [`1.14×`]; `/rigorous/hs-cache-slot` `226.6–230.6` vs. `193.3–196.7` [`1.17×`]; `/rigorous/cache-slot` `256.3–263.5` vs. `203.3–213.3` [`1.23×`]). These ranges are descriptive, not confidence intervals or a formal statistical significance test.
- **Static HTML `ETag` transparency note:** Next.js runs with its default `generateEtags: true`, computing an `fnv1a52` ETag per request on the 3 static/ISR HTML routes (`/`, `/items/42`, `/rigorous/hs`), whereas Dinou emits ETags on static assets (`/public/*`, JS chunks) but not on HTML documents. On the 9 dynamic and PPR routes, neither framework computes HTML ETags.
- **Where Next.js leads (unloaded TTFB & `/rigorous/ppr` `p99`):** Next.js posts lower `p99` on `/rigorous/ppr` (`7.34 s` vs. `9.17 s`) and lower unloaded TTFB on `/ppr` (`2.31` vs. `2.39 ms`) and the 6 non-static 3D Cube routes (`1.54–2.30 ms` in Next.js vs. `2.41–4.45 ms` in Dinou) — while Dinou leads `p50` and `p97.5` on all `12 / 12` routes, `p99` on `11 / 12`, and unloaded TTFB on the other `5` routes. The widest TTFB gap is on `/rigorous/cache-slot` and `/rigorous/hs-cache-slot` (`1.54–2.07 ms` vs. `3.96–4.45 ms`), reflecting a core architectural difference: Dinou's 3 caching/streaming axes are truly orthogonal (decoupled), so non-PPR Cache-Slot routes run without PPR or `<Suspense>`, resolving slots in memory and sending the full HTML in one shot (completing faster under load: `1.17×–1.23×` higher `req/s`, `2.32×–2.36×` lower `p50`). In Next.js 16, `cacheComponents: true` couples `"use cache"` and PPR globally across the entire app and requires `<Suspense>` around `connection()` and `expire < 300s` slots, automatically turning even those non-PPR vertices into partial `◐` PPR shells that flush early before streaming the rest. On `/rigorous/ppr-cache-slot` and `/rigorous/triple` (`2.18–2.23 ms` vs. `2.81–3.20 ms`), both stream PPR shells; Dinou serves the cached shell with background SWR on `1s`-TTL expiry, adding a brief pre-flush slot-freshness metadata check (`inspectSlotsFreshness`) and causal pre-SWR shell snapshot before flushing `shell.html`.
- **Extreme `p99` values (`4.8–13.5 s`) on saturated 3D routes:** Droplet instrumentation on `/rigorous/ppr` ([`diagnose-ppr.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.15_nextjs_16.5.1/diagnose-ppr.log)) measured `0` requests `> 1 s` inside Node.js during the clean `200`-connection burst (`max 903 ms`) and `p99 = 255 ms` at `50` connections (full trace in [`report-timeouts-diagnosis.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-timeouts-diagnosis.md)). This suggests much of the extreme `p99` tail on **both** frameworks originates before Node's request-processing path during the initial `200`-connection burst (without claiming it is exclusively `accept()` queueing), making `req/s`, `p50`, and `p97.5` more informative than `p99` on those routes.

---

## Bonus: Dinou Standalone Compiled Executable (`dinou build:bun:pure:compile`)

> **Fairness note:** Everything above is a strict **1:1 Node.js `24.23.0` comparison**. What follows is **not** a 1:1 runtime comparison against Next.js (benchmarked on standard `next start` / Node.js) — it demonstrates a **built-in deployment option Dinou ships out of the box**.

With zero application code changes — setting `"build": "dinou build:bun:pure:compile"` and `"start": "./dist/server"` — Dinou packages the entire `167`-page React 19 app into a **standalone compiled executable** backed by `Bun.serve` (no external Node.js or Bun installation or `node_modules` is required to run the executable; it serves prebuilt client/cache assets from `.dinou/`).

Tested with the exact same `load` (`200` connections, `5 × 30s`, `0` errors) and `memory` scripts on the **exact same droplet** ([`bench-bun-load.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.15_nextjs_16.5.1/bench-bun-load.log) · [`bench-bun-memory.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.15_nextjs_16.5.1/bench-bun-memory.log) · [`bun-load.json`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.0.15_nextjs_16.5.1/bun-load.json)):

- **Memory:** **`87.4 MB` idle RSS · `262.7 MB` peak RSS · `213.5 MB` post-load** (`2.06×` less idle / `2.04×` less peak than Dinou Node.js; `2.57×` less idle / `2.88×` less peak than Next.js Node.js).

| Route | Dinou `10.0.15` Bun Executable (`req/s` · TTFB · `p50 / p97.5 / p99`) | vs. Dinou Node.js | vs. Next.js Node.js |
| --- | :---: | :---: | :---: |
| `/` (SSG · 50 cards) | **`3,477.0 req/s`** · `0.93 ms` · `55 / 85 / 103 ms` | `2.07×` | `5.33×` |
| `/items/42` (ISR `60s`) | **`5,710.3 req/s`** · `0.61 ms` · `33 / 53 / 54 ms` | `2.00×` | `4.69×` |
| `/dashboard` (SSR) | **`472.7 req/s`** · `3.07 ms` · `409 / 515 / 535 ms` | `1.42×` | `1.84×` |
| `/ppr` (PPR) | **`730.2 req/s`** · `2.05 ms` · `279 / 313 / 333 ms` | `1.27×` | `2.58×` |
| `/messages` (SSR) | **`627.0 req/s`** · `2.03 ms` · `310 / 354 / 366 ms` | `1.32×` | `2.28×` |
| `/rigorous/hs` (HS · static) | **`4,161.8 req/s`** · `0.62 ms` · `45 / 71 / 74 ms` | `1.69×` | `3.42×` |
| `/rigorous/cache-slot` | **`317.7 req/s`** · `3.35 ms` · `626 / 667 / 892 ms` | `1.23×` | `1.51×` |
| `/rigorous/ppr` | **`340.4 req/s`** · `2.34 ms` · `548 / 800 / 821 ms` | `1.37×` | `1.56×` |
| `/rigorous/ppr-cache-slot` | **`297.9 req/s`** · `2.53 ms` · `605 / 1,223 / 1,267 ms` | `1.37×` | `1.74×` |
| `/rigorous/hs-cache-slot` | **`281.1 req/s`** · `3.67 ms` · `696 / 750 / 1,084 ms` | `1.24×` | `1.44×` |
| `/rigorous/hs-ppr` | **`405.5 req/s`** · `2.36 ms` · `460 / 675 / 688 ms` | `1.35×` | `1.98×` |
| `/rigorous/triple` | **`298.9 req/s`** · `2.67 ms` · `602 / 1,250 / 1,284 ms` | `1.33×` | `1.86×` |

Every single route stays under **`1.29 s` `p99`** (max `1,284 ms` on `/rigorous/triple`) at `200` connections (`0` errors) — consistent with the `5–13.5 s` `p99` tails on Node.js originating before Node's request-processing path rather than in framework rendering.

---

## Functional Verification (`scripts/verify.mjs`)

Both apps are verified by an automated 100-check Playwright/HTTP suite (`5` passes each on the same droplet) to confirm real caching, streaming, hydration, middleware, and Server Actions. Because I wrote the suite around Dinou's feature matrix, presenting a raw pass-rate score for Next.js would be circular. Instead, here are the architectural differences exercised by `scripts/verify.mjs`, separated from concrete runtime behaviors observed on Next.js `16.5.1`:

| Feature / Behavior (from `scripts/verify.mjs`) | Dinou `10.0.15` | Next.js `16.5.1` | Notes |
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

### Observed Next.js `16.5.1` Behavior in Our Benchmark Environment

Two concrete behaviors persisted in `16.5.1` during the 5-pass droplet run (full code references and `NEXT_PRIVATE_DEBUG_CACHE=1` traces in [`report-reasons-nextjs-fails.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-reasons-nextjs-fails.md); independent reproductions or config corrections are very welcome):

- **Stale route-cache race in `16.5.x` (`RC-14`):** When `updateTag()` + `router.refresh()` run back-to-back, an in-flight revalidation that started *before* a tag invalidation can finish writing to the cache *after* it, stamping a newer timestamp and leaving stale values stuck even across full reloads. On the droplet this triggered flaky failures on `#32` (`3/5`), `#42` (`1/5`), and `#66` (`1/5`) — all three passed on `16.4.6` — and `0/5` on `#86`.
- **HTTP `500` responses & `Vary` overwrite in standalone `next start` (`RC-10` — `0/5` on `#85`, `#95`, `#99`; secondary on `#87`):** Malformed Server Action payloads (truncated JSON, corrupt multipart, binary/empty bodies — `#99`), `>1 MB` action bodies and unsatisfiable `Range` headers (`#87`), and `OPTIONS` on `public/` static files (`#95`) returned HTTP `500`, and custom `Vary` headers from `proxy.ts` were overwritten (`#85`).

*(One additional check, `#70` [`4/5`], missed the `800 ms` streaming window once on Run 5 — likely a transient timing/GC flake rather than a Next.js defect, as it passed `4/5` here and `5/5` on `16.5.0`.)*

---

## Methodology Limitations

- **Single process:** Single production server per framework (`dinou start`, `next start`, and `./dist/server` in the Bun bonus) with no clustering or reverse proxy, isolating per-process overhead.
- **Closed-loop fixed concurrency (`autocannon -c 200`):** Throughput and average latency are coupled via Little's Law (`W ≈ C / λ`). We did not run open-loop fixed arrival-rate tests (`k6 constant-arrival-rate` / `wrk2`) or gradual connection ramp-ups across all 12 routes (beyond the targeted `50`-connection run on `/rigorous/ppr`).
- **Colocated `autocannon` over loopback (`127.0.0.1`):** Load generator and server share the same 4-vCPU dedicated droplet. While ~1.5–2 vCPUs remain free under Node.js load, shared CPU/cache interference is non-zero and not guaranteed to affect both frameworks identically.
- **Synthetic workload:** Local JSON files and artificial `sleep()` delays replace external databases/APIs to eliminate network jitter.

## Repository, Raw Data & Transparency

- **Raw untouched droplet artifacts** (JSONs, `bench.log`, `verify.log`, `env.txt`, `diagnose-ppr.log`, Bun logs, auto-generated `REPORT.md`, SVGs): [`results_dinou_10.0.15_nextjs_16.5.1/`](https://github.com/roggc/dinou-benchmark/tree/master/results_dinou_10.0.15_nextjs_16.5.1)
- **Reports:** [`report-reasons-nextjs-fails.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-reasons-nextjs-fails.md) · [`report-verify-structure.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-verify-structure.md) · [`report-3d-architecture.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-3d-architecture.md) · [`report-bench-structure.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-bench-structure.md) · [`report-infra.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-infra.md) · [`report-timeouts-diagnosis.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-timeouts-diagnosis.md)
- **Transparency note:** This benchmark suite, the analysis reports (`report-*.md`), and this write-up were developed with the assistance of **Gemini / Antigravity** (all raw JSONs, logs, and `REPORT.md` in `results_dinou_10.0.15_nextjs_16.5.1/` are untouched script outputs).

Feedback, config corrections, and independent reproductions are very welcome — thanks!
