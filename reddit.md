# Dinou vs. Next.js: A Comprehensive Benchmark Comparison (Dinou 10.0.11 vs. Next.js 16.5.0)

Hi everyone!

Full disclosure up front: I'm the creator of **Dinou**, a full-stack React 19 framework ([dinou.dev](https://dinou.dev) · [GitHub](https://github.com/roggc/dinou)). I ran a comprehensive benchmark comparing **Dinou `10.0.11`** (official npm package) and **Next.js `16.5.0`** (`cacheComponents: true`, `reactCompiler: true`) on **React `19.3.1`** and **Node.js `24.23.0` LTS**, running the exact same application (identical components, local JSON data, CSS, `167` pages, and `96` layouts).

The benchmark has **two separate components**:

1. **Performance & footprint suite (`dev-start`, `hmr`, `build`, `bundle`, `load`, `memory`)** — executed on a dedicated **DigitalOcean CPU-Optimized droplet** (**4 Dedicated Intel Xeon vCPUs / 8 GB RAM**, Ubuntu 24.04 LTS, `n = 5` passes per metric, `200` concurrent connections, `30s` per round, `5s` warmup, `60s` timeout).
2. **Functional verification & capability matrix (`scripts/verify.mjs`)** — an automated 100-check Playwright/HTTP suite run against both apps (`5` passes each) to ensure both benchmarked apps implement real rendering, caching, streaming, hydration, middleware, and Server Actions, and to map concrete architectural differences side by side.

---

## Droplet Performance Results (Raw Output)

```text
▶ dev-start
Dinou 10.0.11: dev cold start 6.5 / 6.08 / 6.15 / 6.49 / 6.15 s (median 6.15 s)
Next.js 16.5.0: dev cold start 3.3 / 3.16 / 3.19 / 3.21 / 3.28 s (median 3.21 s)

▶ hmr
Dinou 10.0.11: HMR 611 / 527 / 552 / 543 / 591 ms (median 552 ms)
Next.js 16.5.0: HMR 334 / 340 / 293 / 353 / 289 ms (median 334 ms)

▶ build
Dinou 10.0.11: build 15.6 / 15.7 / 15.7 / 15.8 / 15.7 s · output 35.3 MB
Next.js 16.5.0: build 26.1 / 26.4 / 26 / 25.6 / 25.9 s · output 173.6 MB

▶ bundle
Dinou 10.0.11: 42 client JS files · 353.6 KiB raw · 120.9 KiB gzip · 105.6 KiB brotli
Next.js 16.5.0: 42 client JS files · 721 KiB raw · 238.2 KiB gzip · 205.6 KiB brotli

▶ load

=== load: Dinou 10.0.11 ===
  /                          ttfb    1.45 ms ·  1418.6 req/s · p50 126 / p99 165 ms · 0 errors (100% OK)
  /items/42                  ttfb    1.13 ms ·  1633.2 req/s · p50 110 / p99 146 ms · 0 errors (100% OK)
  /dashboard                 ttfb    3.77 ms ·   290.7 req/s · p50 641 / p99 2012 ms · 0 errors (100% OK)
  /ppr                       ttfb    2.79 ms ·   467.7 req/s · p50 403 / p99 550 ms · 0 errors (100% OK)
  /messages                  ttfb     2.9 ms ·     389 req/s · p50 491 / p99 2248 ms · 0 errors (100% OK)
  /rigorous/hs               ttfb    0.95 ms ·  1713.9 req/s · p50 106 / p99 146 ms · 0 errors (100% OK)
  /rigorous/cache-slot       ttfb     4.7 ms ·   245.3 req/s · p50 354 / p99 5209 ms · 0 errors (100% OK)
  /rigorous/ppr              ttfb    2.59 ms ·   241.4 req/s · p50 668 / p99 10486 ms · 0 errors (100% OK)
  /rigorous/ppr-cache-slot   ttfb    3.01 ms ·   214.3 req/s · p50 397 / p99 6222 ms · 0 errors (100% OK)
  /rigorous/hs-cache-slot    ttfb    4.52 ms ·   212.7 req/s · p50 366 / p99 6202 ms · 0 errors (100% OK)
  /rigorous/hs-ppr           ttfb    2.71 ms ·   274.7 req/s · p50 541 / p99 8639 ms · 0 errors (100% OK)
  /rigorous/triple           ttfb    3.22 ms ·   221.4 req/s · p50 386 / p99 5854 ms · 0 errors (100% OK)

=== load: Next.js 16.5.0 ===
  /                          ttfb    6.68 ms ·     681 req/s · p50 205 / p99 373 ms · 0 errors (100% OK)
  /items/42                  ttfb    2.03 ms ·  1263.6 req/s · p50 142 / p99 199 ms · 0 errors (100% OK)
  /dashboard                 ttfb    6.64 ms ·     258 req/s · p50 706 / p99 3800 ms · 0 errors (100% OK)
  /ppr                       ttfb     2.5 ms ·   285.7 req/s · p50 657 / p99 1996 ms · 0 errors (100% OK)
  /messages                  ttfb    5.42 ms ·   272.7 req/s · p50 688 / p99 3313 ms · 0 errors (100% OK)
  /rigorous/hs               ttfb    1.92 ms ·  1288.8 req/s · p50 139 / p99 205 ms · 0 errors (100% OK)
  /rigorous/cache-slot       ttfb    2.68 ms ·   150.4 req/s · p50 898 / p99 17720 ms · 0 errors (100% OK)
  /rigorous/ppr              ttfb    2.87 ms ·   186.4 req/s · p50 994 / p99 9975 ms · 0 errors (100% OK)
  /rigorous/ppr-cache-slot   ttfb    2.79 ms ·   149.9 req/s · p50 1214 / p99 12333 ms · 0 errors (100% OK)
  /rigorous/hs-cache-slot    ttfb    3.49 ms ·   102.7 req/s · p50 1093 / p99 19916 ms · 0 errors (100% OK)
  /rigorous/hs-ppr           ttfb    3.14 ms ·   152.7 req/s · p50 1099 / p99 13976 ms · 0 errors (100% OK)
  /rigorous/triple           ttfb    3.02 ms ·   115.2 req/s · p50 1375 / p99 17527 ms · 0 errors (100% OK)

▶ memory
Dinou 10.0.11: RSS idle 180.6 MB · peak 549.7 MB · post-load 549.7 MB
Next.js 16.5.0: RSS idle 224.5 MB · peak 685.7 MB · post-load 685.2 MB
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

## Load Test Comparison Table

| Route | Dinou `10.0.11` (`req/s` · `p97.5` · `p99`) | Next.js `16.5.0` (`req/s` · `p97.5` · `p99`) | Throughput Ratio |
| --- | :---: | :---: | :---: |
| `/` (SSG · 50 cards) | `1,418.6` · `161 ms` · `165 ms` | `681.0` · `325 ms` · `373 ms` | Dinou `2.08×` |
| `/items/42` (ISR) | `1,633.2` · `140 ms` · `146 ms` | `1,263.6` · `183 ms` · `199 ms` | Dinou `1.29×` |
| `/dashboard` (SSR) | `290.7` · `881 ms` · `2.01 s` | `258.0` · `838 ms` · `3.80 s` | Dinou `1.13×` |
| `/ppr` (PPR) | `467.7` · `519 ms` · `550 ms` | `285.7` · `814 ms` · `2.00 s` | Dinou `1.64×` |
| `/messages` (SSR) | `389.0` · `569 ms` · `2.25 s` | `272.7` · `787 ms` · `3.31 s` | Dinou `1.43×` |
| `/rigorous/hs` (HS · static) | `1,713.9` · `140 ms` · `146 ms` | `1,288.8` · `203 ms` · `205 ms` | Dinou `1.33×` |
| `/rigorous/cache-slot` | `245.3` · `498 ms` · `5.21 s` | `150.4` · `5.61 s` · `17.72 s` | Dinou `1.63×` |
| `/rigorous/ppr` | `241.4` · `1.03 s` · `10.49 s` | `186.4` · `2.17 s` · `9.98 s` | Dinou `1.30×` |
| `/rigorous/ppr-cache-slot` | `214.3` · `963 ms` · `6.22 s` | `149.9` · `4.53 s` · `12.33 s` | Dinou `1.43×` |
| `/rigorous/hs-cache-slot` | `212.7` · `530 ms` · `6.20 s` | `102.7` · `8.68 s` · `19.92 s` | Dinou `2.07×` |
| `/rigorous/hs-ppr` | `274.7` · `878 ms` · `8.64 s` | `152.7` · `4.87 s` · `13.98 s` | Dinou `1.80×` |
| `/rigorous/triple` | `221.4` · `970 ms` · `5.85 s` | `115.2` · `8.75 s` · `17.53 s` | Dinou `1.92×` |

*(Under closed-loop fixed concurrency, average latency scales roughly as `connections / throughput` via Little's Law, so the ratio column compares `req/s` only to avoid double-counting; raw `p97.5` and `p99` are kept side by side to show tail dispersion. Alongside production load: Dinou `10.0.11` also builds `1.66×` faster at `15.68 s` vs `26.00 s`, produces a `4.9×` smaller build output at `35.3 MB` vs `173.6 MB`, ships `~2×` less client JS at `120.9 KiB` vs `238.2 KiB` gzip — `42` emitted client JS files each — and uses `~20%` less RAM at `180.6 MB` idle / `549.7 MB` peak vs `224.5 MB` / `685.7 MB`.)*

### Tail Behavior & Closer Look at `/rigorous/ppr`

On `/rigorous/ppr`, Next.js has a `4.9%` lower `p99` (`9.98 s` vs `10.49 s`), while Dinou has higher throughput and lower `p50` / `p97.5` (and on `/dashboard`, Next.js has a `4.9%` lower `p97.5` at `838` vs `881 ms` while Dinou leads `req/s`, `p50`, and `p99`):

| Metric on `/rigorous/ppr` | Dinou `10.0.11` | Next.js `16.5.0` |
| --- | :---: | :---: |
| **`req/s` (median)** | **`241.4`** (`36,091` reqs) | `186.4` (`27,871` reqs) |
| **TTFB (`p50` / `p95`)** | **`2.59` / `3.97 ms`** | `2.87` / `6.12 ms` |
| **`p50` (median)** | **`668 ms`** | `994 ms` |
| **`p97.5`** | **`1,032 ms` (`1.03 s`)** | `2,168 ms` (`2.17 s`) |
| **`p99`** | `10,486 ms` (`10.49 s`) | **`9,975 ms` (`9.98 s`)** |

Notice the sharp jump between `p97.5` and `p99` on the non-static 3D Cube routes (e.g., `1.03 s → 10.49 s` in Dinou on `/rigorous/ppr`). In earlier droplet diagnostics on `/` ([`report-deep-dive-investigation.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-deep-dive-investigation.md)) and `/rigorous/cache-slot` ([`report-timeouts-diagnosis.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-timeouts-diagnosis.md)) using Grafana k6 JSON timestamps, Linux `nstat`, and internal Node.js socket instrumentation (`/__stats`), `0` requests exceeded `100 ms` inside Dinou (`max 9–27 ms`) and `99.5%–100%` of `> 1s` responses were dispatched in the initial `t = 0` burst while sockets waited in the Linux `accept()` queue under Keep-Alive monopolization. That said, we did not run separate per-route socket tracing or a gradual connection ramp on `/rigorous/ppr` itself, so attributing `/rigorous/ppr`'s `p99` spike to the same `t = 0` burst (rather than event-loop starvation or GC pauses) remains a hypothesis rather than a direct per-route trace.

---

## Why `dev-start` and `hmr` Are Slower in Dinou on Large Apps

On the droplet measurements, Next.js `16.5.0` clearly wins `dev-start` (`3.21 s` vs `6.15 s`) and `hmr` (`334 ms` vs `552 ms`). As the benchmark apps grew to `167` pages / `551` files, Dinou's dev startup scaled with project size because **Dinou performs eager compilation** of all routes up front, whereas **Next.js (Turbopack) uses lazy, on-demand compilation**.

You can see that Dinou's slower `dev-start` is an eager-vs-lazy tradeoff rather than a slower whole-app compiler in the `build` numbers: when both frameworks have to compile all `167` pages up front for production, **Dinou is `1.66×` faster** (`15.68 s` vs `26.00 s` median). In development, the tradeoff is direct: in Dinou, all pages are already compiled and ready immediately once the dev server starts, whereas in Next.js the first visit to each uncompiled route incurs on-demand compilation time.

---

## Capability Comparison & Functional Verification

Both benchmarked apps are backed by an automated 100-check Playwright/HTTP suite (`scripts/verify.mjs`, `5` runs per framework) to verify that caching, streaming, hydration, middleware, and Server Actions actually work rather than cutting corners. Because I wrote that suite around Dinou's feature matrix, presenting a raw pass-rate score for Next.js would be circular (many checks test primitives Next.js does not aim to provide, such as client-side `refreshSlot()`). Instead, here is the capability matrix observed across both apps, followed by the specific Next.js `16.5.0` runtime issues encountered:

| Capability | Dinou `10.0.11` | Next.js `16.5.0` | Notes |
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

### Observed Next.js `16.5.0` Runtime Issues

While running the 5-pass verification suite, we also ran into three concrete Next.js `16.5.0` behaviors worth noting (full code references and `NEXT_PRIVATE_DEBUG_CACHE=1` traces are documented in [`report-reasons-nextjs-fails.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-reasons-nextjs-fails.md); if any of these turns out to be a configuration mistake on my side, please let me know):

- **Route-cache poisoning race in `16.5.0` (`RC-14`):** Under back-to-back `updateTag() + router.refresh()` calls, an in-flight `ResponseCache.handleRevalidate()` can commit via `FileSystemCache.set()` with a post-render `lastModified` newer than the subsequent tag invalidation, leaving stale prerendered Resume Data Cache values stuck across reloads (both deterministic and timing-sensitive flaky failures across `5` runs; passed on `16.4.6`).
- **HTTP `500` responses & `Vary` overwrite in standalone `next start` (`RC-10`):** Malformed Server Action payloads (truncated JSON, corrupt multipart, binary/empty bodies), `>1 MB` action bodies, `OPTIONS` on `public/` static files, and unsatisfiable `Range` headers returned HTTP `500`, and custom `Vary` headers from `proxy.ts` were overwritten.
- **Percent-encoded runtime `params` mismatch (`RC-07`):** Runtime `params` arrive percent-encoded (e.g., `caf%C3%A9`) while `generateStaticParams()` expects decoded UTF-8 (a known App Router quirk requiring manual `decodeURIComponent()`).

### Repository & Full Reports

Everything is open and reproducible in [`dinou-benchmark`](https://github.com/roggc/dinou-benchmark):

- **Raw, untouched official results** (JSON telemetry, `bench.log`, `env.txt`, auto-generated `REPORT.md`, SVG charts): [`results_dinou_10.0.11_nextjs_16.5.0/`](https://github.com/roggc/dinou-benchmark/tree/master/results_dinou_10.0.11_nextjs_16.5.0)
- **Detailed Next.js `16.5.0` check-by-check analysis & traces:** [`report-reasons-nextjs-fails.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-reasons-nextjs-fails.md)
- **Full `scripts/verify.mjs` catalog:** [`report-verify-structure.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-verify-structure.md)
- **Engineering reports:** architectural tradeoffs ([`report-3d-architecture.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-3d-architecture.md)), pipeline methodology ([`report-bench-structure.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-bench-structure.md)), hardware sizing ([`report-infra.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-infra.md)), and socket/timeout diagnostics ([`report-timeouts-diagnosis.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-timeouts-diagnosis.md), [`report-deep-dive-investigation.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-deep-dive-investigation.md)).

---

## Methodology Limitations

- **Single Node.js process:** Both frameworks run as a single production process (`dinou start` / `next start`) with no clustering or reverse proxy in front, to measure pure per-process runtime overhead.
- **Closed-loop fixed concurrency (`autocannon -c 200`):** Under fixed concurrency with zero think-time, throughput and average latency are coupled by Little's Law (`W ≈ C / λ`), which measures saturated throughput rather than sub-saturation open-loop latency. We did not run fixed arrival-rate tests (e.g., `k6` `constant-arrival-rate` or `wrk2` at 50% / 80% capacity) or gradual connection ramp-ups across all 12 routes.
- **Colocated `autocannon` over loopback (`127.0.0.1`):** The load generator runs on the same 4-vCPU dedicated droplet as the server. While both frameworks are tested under the same setup and ~1.5–2 vCPUs remain free for loopback networking, `libuv`, and V8 GC, shared CPU/cache/memory interference is non-zero and not guaranteed to affect both frameworks identically (higher throughput increases `autocannon` overhead, while heavier memory/GC footprint increases shared-cache contention).
- **Synthetic delays & local JSON:** Artificial `sleep()` delays and local JSON files are used instead of external databases/APIs to eliminate network jitter and isolate framework performance.

---

## Transparency Note

This benchmark suite, the accompanying analysis reports (`report-*.md`), and this write-up were developed with the assistance of **Gemini / Antigravity** (while all raw JSON files, logs, and `REPORT.md` inside `results_dinou_10.0.11_nextjs_16.5.0/` are untouched outputs directly generated by the benchmark scripts).

If you spot anything that looks off, unfair, or needs correction, please let me know — feedback and independent reproductions are very welcome.

Thanks!
