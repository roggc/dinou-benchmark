# I benchmarked Dinou 10.1.0 vs. Next.js 16.5.1 on two equivalent React 19 apps with 160+ pages each — raw data, methodology, and limitations

Hi everyone!

Full disclosure up front: I'm the creator of **Dinou**, a full-stack React 19 framework ([dinou.dev](https://dinou.dev) · [GitHub](https://github.com/roggc/dinou)). I benchmarked **Dinou `10.1.0`** (official npm package; `reactCompiler: true` by default, configurable to `false` in `dinou.config.js`) against **Next.js `16.5.1`** (`cacheComponents: true`, `reactCompiler: true`, `compress: false`) on **React `19.3.1`** and **Node.js `24.23.0` LTS**, running two equivalent apps with **160+ pages** each (`167` pages / `96` layouts / `551` source files in Dinou — which separates route configs into `238` `page_functions.ts`/`layout_functions.ts` files plus `5` opt-in `static-export` routes — vs. `161` pages / `90` layouts / `314` source files in Next.js; identical UI components, local JSON data, and CSS) on a dedicated **DigitalOcean CPU-Optimized droplet** (**4 Dedicated Intel Xeon Platinum 8168 vCPUs / 8 GB RAM**, Ubuntu 24.04 LTS, `n = 5` passes per metric).

## TL;DR

- **Development DX (eager vs. lazy):** Next.js boots `/` faster (`3.31 s` vs. `6.58 s`) and has faster HMR (`318 ms` vs. `557 ms`), while Dinou's eager startup compilation makes cold first visits to unvisited routes near-instant (`47 ms` on `/items/42`, `72 ms` on `/rigorous/triple` vs. `1,275 ms` and `2,196 ms` on Next.js).
- **Production builds & disk output:** Dinou's **cold** production build is **`1.63×` faster** (`15.88 s` vs. `25.88 s`, wiping `.dinou`/`.next` before each pass), emits **`5.98×` smaller** total build directories (`28.9 MB` vs. `173.0 MB`), and **`9.83×` smaller** runtime-only artifacts (`8.18 MB` vs. `80.40 MB`, excluding build caches like `.next/cache` and `.dinou/dist1`). On a **warm cached no-op rebuild** with `.next/cache` persisted (`verify.log`), Next.js drops to **`10.2 s`**, whereas Dinou has no incremental build cache and always performs a clean build (`15.9 s`).
- **Client JavaScript & RAM:** Dinou ships **`48.4%` less gzipped client JS** (`123.0` vs. `238.2 KiB`, `42` files each) and uses **`19.7%` less idle / `22.3%` less peak RSS** (`180.3 / 539.5 MB` vs. `224.6 / 694.6 MB`).
- **Production throughput (Node.js 1:1 — full 12/12 inline RSC + static HTML `ETag` parity):** With both frameworks embedding inline RSC payloads on all `12 / 12` routes (`0` extra hydration fetches), serving uncompressed HTTP (`compress: false` + `Accept-Encoding: identity`), and emitting `ETag` / `304 Not Modified` by default on cached static/ISR HTML pages, Dinou leads median throughput on all **`12 / 12` routes** (`1.17×`–`2.35×`, `0` errors), all **`12 / 12` in `p50` and `p97.5`**, **`10 / 12` in `p99`**, and **`7 / 12` in unloaded TTFB**. Next.js posts slightly lower `p99` on `/rigorous/ppr` (`7.34 s` vs. `8.66 s`) and `/rigorous/hs-ppr` (`8.45 s` vs. `8.72 s`), and lower unloaded TTFB on `/ppr` and the 4 `*-cache-slot` routes.
- **Functional verification (`scripts/verify.mjs`):** 100 automated Playwright/HTTP checks (`5` passes each on the same droplet) mapping architectural tradeoffs in caching/refresh granularity, plus two concrete behaviors observed on Next.js `16.5.1` in our environment.
- **Bonus (Dinou standalone compiled executable via Bun):** Compiling the same 167-page app with `dinou build:bun:pure:compile` drops idle RSS to **`87.5 MB`** (`257.4 MB` peak), reaches **`3,474–5,611 req/s`** on static/ISR routes, and keeps all 12 routes under **`1.30 s` `p99`** (`<= 1,292 ms`) at `200` connections.

This is a synthetic benchmark on a single application and machine, not a universal ranking. Every raw JSON, log, diagnostic trace, and script is open in [`dinou-benchmark`](https://github.com/roggc/dinou-benchmark) so anyone can reproduce or challenge the findings.

---

## Build, Footprint & Development DX (`167` Dinou / `161` Next.js Pages)

| Metric (`n = 5` medians) | Dinou `10.1.0` | Next.js `16.5.1` | Comparison |
| --- | :---: | :---: | :--- |
| **Dev cold start `/`** | `6.58 s` | **`3.31 s`** | Next.js **`1.99×` faster** *(lazy on-demand compile)* |
| **Dev first visit `/items/42`** *(0 ms sleep)* | **`47 ms`** | `1,275 ms` | Dinou **`27.1×` faster** *(already compiled)* |
| **Dev first visit `/rigorous/triple`** *(25 ms sleep)* | **`72 ms`** | `2,196 ms` | Dinou **`30.5×` faster** *(already compiled)* |
| **HMR edit → DOM** *(real Chromium)* | `557 ms` | **`318 ms`** | Next.js **`1.75×` faster** *(Turbopack incremental graph)* |
| **Production build time (cold)** | **`15.88 s`** | `25.88 s` | Dinou **`1.63×` faster** *(clean build, caches wiped)* |
| **Warm cached no-op rebuild** *(`verify.log`)* | `15.9 s` | **`10.2 s`** | Next.js **`1.56×` faster** *(reuses `.next/cache`; Dinou has no incremental build cache)* |
| **Build dir — total on disk** *(`.dinou` vs `.next`)* | **`28.9 MB`** | `173.0 MB` | Dinou **`5.98×` smaller** |
| **Build dir — runtime artifacts only** | **`8.18 MB`** | `80.40 MB` | Dinou **`9.83×` smaller** |
| **Client JS (`42` vs `42` files — gzip / brotli)** | **`123.0` / `107.4 KiB`** | `238.2` / `205.5 KiB` | Dinou **`48.4%` less gzip** (`1.94×`) |
| **Server RSS (idle / peak under load, Node.js)** | **`180.3` / `539.5 MB`** | `224.6` / `694.6 MB` | Dinou **`19.7%` / `22.3%` less RAM** |

*(Dev startup wipes `.dinou`/`.next` each pass: visiting just 3 routes — `/`, `/items/42`, and `/rigorous/triple` — is already the break-even point [`6.78 s` on Next.js vs. `6.70 s` on Dinou], and every additional unvisited route widens the gap because Next.js still compiles each route on demand while all `167` Dinou routes are already compiled. Disk sizes are recursive `fs.stat` totals ([`build.json`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.1.0_nextjs_16.5.1/build.json)): runtime-only counts `.dinou/dist2 + node + dist3` [`8.18 MB`] vs. `.next/server + static + manifests` [`80.40 MB`], excluding `.next/cache` [`92.2 MB`] and `.dinou/dist1` [`16.1 MB`]; warm rebuild is from [`verify.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.1.0_nextjs_16.5.1/verify.log).)*

---

## Production Load — Node.js 1:1 Comparison (`dinou start` vs. `next start`)

**Setup:** Single Node.js process per framework (`12` routes: `5` baseline + all `7` combinations of Horizontal Layout/Page Segmentation `hs`, Vertical Subtree Caching `cache-slot`/`"use cache"`, and Temporal Streaming `ppr`). Both frameworks embed the full RSC payload inline in the HTML on all `12 / 12` routes (`0` extra RSC fetches during browser hydration; e.g., `/` is `71.2 KB` in Dinou vs. `74.1 KB` in Next.js, `/items/42` is `7.8 KB` vs. `11.3 KB`, `/rigorous/hs` is `14.2 KB` vs. `18.2 KB`), and **both** emit HTML `ETag` + `304 Not Modified` by default on the 3 cached static/ISR routes (precomputed once at cache/write time in Dinou `10.1.0`, vs. per-request `fnv1a52` hashing in Next.js `16.5.1`). Each route runs a `5s` warmup at `200` connections, **`30` sequential unloaded TTFB probes (`c = 1`, `Accept-Encoding: identity` + `compress: false` on Next.js for exact uncompressed parity)**, and **`5 × 30s` `autocannon` rounds** at `200` HTTP/1.1 Keep-Alive connections (`timeout = 60s = 2 × duration`, **`0` errors / `100% OK`** on all 12 routes; raw output in [`bench.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.1.0_nextjs_16.5.1/bench.log)). Latency columns show the median across the 5 rounds of each percentile (`p97.5` is the highest percentile `autocannon` exposes below `p99`; `/dashboard` and `/ppr` include `200 ms` `sleep()`, and `/rigorous/*` PPR holes include `5–30 ms` `sleep()`).

| Route | Dinou `10.1.0` (`req/s` · TTFB · `p50 / p97.5 / p99`) | Next.js `16.5.1` (`req/s` · TTFB · `p50 / p97.5 / p99`) | Throughput Ratio |
| --- | :---: | :---: | :---: |
| `/` (SSG · 50 cards) | `1,591.7` · `1.34 ms` · `111 / 155 / 160 ms` | `697.1` · `2.03 ms` · `196 / 310 / 371 ms` | Dinou `2.28×` |
| `/items/42` (ISR `60s`) | `2,566.9` · `0.94 ms` · `67 / 96 / 110 ms` | `1,090.9` · `1.37 ms` · `152 / 205 / 211 ms` | Dinou `2.35×` |
| `/dashboard` (SSR) | `326.7` · `3.61 ms` · `578 / 734 / 814 ms` | `257.6` · `6.10 ms` · `717 / 827 / 3,505 ms` | Dinou `1.27×` |
| `/ppr` (PPR) | `540.0` · `2.37 ms` · `354 / 475 / 489 ms` | `283.2` · `2.15 ms` · `651 / 824 / 2,017 ms` | Dinou `1.91×` |
| `/messages` (SSR) | `464.4` · `2.68 ms` · `410 / 491 / 1,186 ms` | `277.3` · `4.76 ms` · `681 / 801 / 3,075 ms` | Dinou `1.67×` |
| `/rigorous/hs` (HS · static) | `2,439.7` · `1.01 ms` · `73 / 105 / 113 ms` | `1,218.3` · `1.25 ms` · `142 / 204 / 206 ms` | Dinou `2.00×` |
| `/rigorous/cache-slot` | `258.5` · `4.50 ms` · `331 / 508 / 4,765 ms` | `206.7` · `1.55 ms` · `761 / 1,797 / 12,203 ms` | Dinou `1.25×` |
| `/rigorous/ppr` | `257.0` · `2.27 ms` · `586 / 1,022 / 8,660 ms` | `218.8` · `2.31 ms` · `843 / 1,033 / 7,337 ms` | Dinou `1.17×` |
| `/rigorous/ppr-cache-slot` | `218.2` · `2.65 ms` · `403 / 986 / 5,988 ms` | `168.0` · `2.34 ms` · `1,074 / 3,109 / 10,386 ms` | Dinou `1.30×` |
| `/rigorous/hs-cache-slot` | `227.4` · `4.41 ms` · `361 / 526 / 5,659 ms` | `187.0` · `1.90 ms` · `810 / 2,873 / 14,519 ms` | Dinou `1.22×` |
| `/rigorous/hs-ppr` | `286.9` · `2.51 ms` · `509 / 946 / 8,722 ms` | `203.1` · `2.53 ms` · `899 / 1,310 / 8,446 ms` | Dinou `1.41×` |
| `/rigorous/triple` | `222.4` · `3.00 ms` · `380 / 993 / 5,592 ms` | `167.7` · `2.21 ms` · `1,101 / 3,133 / 10,521 ms` | Dinou `1.33×` |

*(Ratio column compares `req/s` only to avoid double-counting latency coupled via Little's Law `W ≈ C / λ`; per-run `min`/`max` ranges and raw samples are in [`load.json`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.1.0_nextjs_16.5.1/load.json).)*

**Notes on observed ranges, ETag design, TTFB, and `p99` tails:**
- **Observed 5-run dispersion:** Across all `12 / 12` routes, the five observed runs showed non-overlapping `min–max` throughput ranges (closest margins: `/rigorous/ppr` `244.1–266.5` vs. `216.1–226.7` [`1.17×`]; `/rigorous/hs-cache-slot` `221.4–229.4` vs. `183.3–190.0` [`1.22×`]; `/rigorous/cache-slot` `255.0–261.3` vs. `203.5–206.7` [`1.25×`]). These ranges are descriptive, not confidence intervals or a formal statistical significance test.
- **Static HTML `ETag` parity (precomputed vs. per-request):** Both frameworks now emit `ETag` and serve `304 Not Modified` by default on the 3 static/ISR HTML routes (`/`, `/items/42`, `/rigorous/hs`). Dinou `10.1.0` precomputes a weak `ETag` once when writing/caching `index.html` (`O(1)` per request, automatically excluded on pages with per-request CSP `nonce` or `Set-Cookie`), whereas Next.js `16.5.1` (`send-payload.js:65`) hashes the full HTML string via `fnv1a52` on every request — an implementation difference reflected in the `2.00×–2.35×` static throughput gap.
- **Where Next.js leads (unloaded TTFB on 5 routes & `p99` on 2 PPR routes):** Next.js posts lower `p99` on `/rigorous/ppr` (`7.34 s` vs. `8.66 s`) and `/rigorous/hs-ppr` (`8.45 s` vs. `8.72 s`), and lower unloaded TTFB on `/ppr` (`2.15` vs. `2.37 ms`) and the 4 `*-cache-slot` routes (`1.55–2.34 ms` in Next.js vs. `2.65–4.50 ms` in Dinou) — while Dinou leads `p50` and `p97.5` on all `12 / 12` routes, `p99` on `10 / 12`, and unloaded TTFB on the other `7` routes (including `/rigorous/ppr` and `/rigorous/hs-ppr`). The widest TTFB gap is on `/rigorous/cache-slot` and `/rigorous/hs-cache-slot` (`1.55–1.90 ms` vs. `4.41–4.50 ms`), reflecting a core architectural difference: Dinou's 3 caching/streaming axes are truly orthogonal (decoupled), so non-PPR Cache-Slot routes run without PPR or `<Suspense>`, resolving slots in memory and sending the full HTML in one shot (completing faster under load: `1.22×–1.25×` higher `req/s`, `2.24×–2.30×` lower `p50`). In Next.js 16, `cacheComponents: true` couples `"use cache"` and PPR globally across the entire app and requires `<Suspense>` around `connection()` and `expire < 300s` slots, automatically turning even those non-PPR vertices into partial `◐` PPR shells that flush early before streaming the rest. On `/rigorous/ppr-cache-slot` and `/rigorous/triple` (`2.21–2.34 ms` vs. `2.65–3.00 ms`), both stream PPR shells; Dinou serves the cached shell with background SWR on `1s`-TTL expiry, adding a brief pre-flush slot-freshness metadata check (`inspectSlotsFreshness`) and causal pre-SWR shell snapshot before flushing `shell.html`.
- **Extreme `p99` values (`4.8–14.5 s`) on saturated 3D routes:** Droplet instrumentation on `/rigorous/ppr` ([`diagnose-ppr.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.1.0_nextjs_16.5.1/diagnose-ppr.log)) measured `0` requests `> 1 s` inside Node.js across all 3 scenarios (`max 891 ms` clean 200-conn burst, `max 964 ms` `load.mjs` replica, and `p99 = 295 ms` at `50` connections; full trace in [`report-timeouts-diagnosis.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-timeouts-diagnosis.md)). This suggests much of the extreme `p99` tail on **both** frameworks originates before Node's request-processing path during the initial `200`-connection burst (without claiming it is exclusively `accept()` queueing), making `req/s`, `p50`, and `p97.5` more informative than `p99` on those routes.

---

## Bonus: Dinou Standalone Compiled Executable (`dinou build:bun:pure:compile`)

> **Fairness note:** Everything above is a strict **1:1 Node.js `24.23.0` comparison**. What follows is **not** a 1:1 runtime comparison against Next.js (benchmarked on standard `next start` / Node.js) — it demonstrates a **built-in deployment option Dinou ships out of the box**.

With zero application code changes — setting `"build": "dinou build:bun:pure:compile"` and `"start": "./dist/server"` — Dinou packages the entire `167`-page React 19 app into a **standalone compiled executable** backed by `Bun.serve` (no external Node.js or Bun installation or `node_modules` is required to run the executable; it serves prebuilt client/cache assets from `.dinou/`).

Tested with the exact same `load` (`200` connections, `5 × 30s`, `0` errors) and `memory` scripts on the **exact same droplet** ([`bench-bun-load.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.1.0_nextjs_16.5.1/bench-bun-load.log) · [`bench-bun-memory.log`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.1.0_nextjs_16.5.1/bench-bun-memory.log) · [`bun-load.json`](https://github.com/roggc/dinou-benchmark/blob/master/results_dinou_10.1.0_nextjs_16.5.1/bun-load.json)):

- **Memory:** **`87.5 MB` idle RSS · `257.4 MB` peak RSS · `208.9 MB` post-load** (`2.06×` less idle / `2.10×` less peak than Dinou Node.js; `2.57×` less idle / `2.70×` less peak than Next.js Node.js).

| Route | Dinou `10.1.0` Bun Executable (`req/s` · TTFB · `p50 / p97.5 / p99`) | vs. Dinou Node.js | vs. Next.js Node.js |
| --- | :---: | :---: | :---: |
| `/` (SSG · 50 cards) | **`3,473.6 req/s`** · `0.91 ms` · `54 / 87 / 103 ms` | `2.18×` | `4.98×` |
| `/items/42` (ISR `60s`) | **`5,611.1 req/s`** · `0.80 ms` · `33 / 54 / 55 ms` | `2.19×` | `5.14×` |
| `/dashboard` (SSR) | **`476.9 req/s`** · `3.24 ms` · `403 / 509 / 527 ms` | `1.46×` | `1.85×` |
| `/ppr` (PPR) | **`760.6 req/s`** · `2.01 ms` · `255 / 305 / 327 ms` | `1.41×` | `2.69×` |
| `/messages` (SSR) | **`619.9 req/s`** · `1.87 ms` · `319 / 358 / 373 ms` | `1.33×` | `2.24×` |
| `/rigorous/hs` (HS · static) | **`4,468.2 req/s`** · `0.65 ms` · `42 / 65 / 66 ms` | `1.83×` | `3.67×` |
| `/rigorous/cache-slot` | **`324.6 req/s`** · `3.54 ms` · `608 / 652 / 863 ms` | `1.26×` | `1.57×` |
| `/rigorous/ppr` | **`343.0 req/s`** · `2.31 ms` · `536 / 761 / 824 ms` | `1.33×` | `1.57×` |
| `/rigorous/ppr-cache-slot` | **`291.6 req/s`** · `2.43 ms` · `626 / 1,267 / 1,292 ms` | `1.34×` | `1.74×` |
| `/rigorous/hs-cache-slot` | **`285.6 req/s`** · `4.08 ms` · `690 / 752 / 1,069 ms` | `1.26×` | `1.53×` |
| `/rigorous/hs-ppr` | **`407.0 req/s`** · `2.61 ms` · `479 / 664 / 671 ms` | `1.42×` | `2.00×` |
| `/rigorous/triple` | **`301.0 req/s`** · `2.65 ms` · `597 / 1,208 / 1,260 ms` | `1.35×` | `1.79×` |

Every single route stays under **`1.30 s` `p99`** (max `1,292 ms` on `/rigorous/ppr-cache-slot`) at `200` connections (`0` errors) — consistent with the `4.8–14.5 s` `p99` tails on Node.js originating before Node's request-processing path rather than in framework rendering.

---

## Functional Verification (`scripts/verify.mjs`)

Both apps are verified by an automated 100-check Playwright/HTTP suite (`5` passes each on the same droplet) to confirm real caching, streaming, hydration, middleware, and Server Actions. Because I wrote the suite around Dinou's feature matrix, presenting a raw pass-rate score for Next.js would be circular. Instead, here are the architectural differences exercised by `scripts/verify.mjs`, separated from concrete runtime behaviors observed on Next.js `16.5.1`:

| Feature / Behavior (from `scripts/verify.mjs`) | Dinou `10.1.0` | Next.js `16.5.1` | Notes |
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

- **Stale route-cache race in `16.5.x` (`RC-14`):** When `updateTag()` + `router.refresh()` run back-to-back, an in-flight revalidation that started *before* a tag invalidation can finish writing to the cache *after* it, stamping a newer timestamp and leaving stale values stuck even across full reloads. On this 5-pass droplet run it triggered `2/5` flaky on `#42` and `0/5` on `#66` (both passed `5/5` on `16.4.6`) plus `0/5` on `#86` (and also hit `#32` intermittently in earlier `16.5.1` runs).
- **HTTP `500` responses & `Vary` overwrite in standalone `next start` (`RC-10` — `0/5` on `#85`, `#95`, `#99`; secondary on `#87`):** Malformed Server Action payloads (truncated JSON, corrupt multipart, binary/empty bodies — `#99`), `>1 MB` action bodies and unsatisfiable `Range` headers (`#87`), and `OPTIONS` on `public/` static files (`#95`) returned HTTP `500`, and custom `Vary` headers from `proxy.ts` were overwritten (`#85`).

*(One additional check, `#70` [`4/5`], missed the `800 ms` streaming window once on Run 2 — likely a transient timing/GC flake rather than a Next.js defect, as it passed `4/5` here and `5/5` on `16.5.0`.)*

---

## Methodology Limitations

- **Single process:** Single production server per framework (`dinou start`, `next start`, and `./dist/server` in the Bun bonus) with no clustering or reverse proxy, isolating per-process overhead.
- **Closed-loop fixed concurrency (`autocannon -c 200`):** Throughput and average latency are coupled via Little's Law (`W ≈ C / λ`). We did not run open-loop fixed arrival-rate tests (`k6 constant-arrival-rate` / `wrk2`) or gradual connection ramp-ups across all 12 routes (beyond the targeted `50`-connection run on `/rigorous/ppr`).
- **Colocated `autocannon` over loopback (`127.0.0.1`):** Load generator and server share the same 4-vCPU dedicated droplet. While ~1.5–2 vCPUs remain free under Node.js load, shared CPU/cache interference is non-zero and not guaranteed to affect both frameworks identically.
- **Synthetic workload:** Local JSON files and artificial `sleep()` delays replace external databases/APIs to eliminate network jitter.

## Repository, Raw Data & Transparency

- **Raw untouched droplet artifacts** (JSONs, `bench.log`, `verify.log`, `env.txt`, `diagnose-ppr.log`, Bun logs, auto-generated `REPORT.md`, SVGs): [`results_dinou_10.1.0_nextjs_16.5.1/`](https://github.com/roggc/dinou-benchmark/tree/master/results_dinou_10.1.0_nextjs_16.5.1)
- **Reports:** [`report-reasons-nextjs-fails.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-reasons-nextjs-fails.md) · [`report-verify-structure.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-verify-structure.md) · [`report-3d-architecture.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-3d-architecture.md) · [`report-bench-structure.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-bench-structure.md) · [`report-infra.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-infra.md) · [`report-timeouts-diagnosis.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-timeouts-diagnosis.md)
- **Transparency note:** This benchmark suite, the analysis reports (`report-*.md`), and this write-up were developed with the assistance of **Gemini / Antigravity** (all raw JSONs, logs, and `REPORT.md` in `results_dinou_10.1.0_nextjs_16.5.1/` are untouched script outputs).

Feedback, config corrections, and independent reproductions are very welcome — thanks!
