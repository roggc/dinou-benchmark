# Dinou vs. Next.js: A Comprehensive Benchmark Comparison (Dinou 10.0.11 vs. Next.js 16.5.0)

Hi everyone!

Full disclosure up front: I'm the creator of **Dinou**, a full-stack React 19 framework ([dinou.dev](https://dinou.dev) · [GitHub](https://github.com/roggc/dinou)). I ran a comprehensive benchmark comparing **Dinou `10.0.11`** (official npm package) and **Next.js `16.5.0`** (`cacheComponents: true`, `reactCompiler: true`) on **React `19.3.1`** and **Node.js `24.23.0` LTS**, running the exact same application (identical components, local JSON data, CSS, `167` pages, and `96` layouts).

The benchmark has **two separate components**:

1. **Performance & footprint suite (`dev-start`, `hmr`, `build`, `bundle`, `load`, `memory`)** — executed on a dedicated **DigitalOcean CPU-Optimized droplet** (**4 Dedicated Intel Xeon vCPUs / 8 GB RAM**, Ubuntu 24.04 LTS, `n = 5` passes per metric, `200` concurrent connections, `30s` per round, `5s` warmup, `60s` timeout).
2. **Functional & behavioral verification (`scripts/verify.mjs`)** — asserts functional invariants rather than throughput/latency (`100` `1:1 Parity` checks run `5` times per framework = `500` executions each). Deterministic checks are hardware-independent across machines, though the exact hit rate of timing-sensitive concurrency races (the 2 flaky checks below) can vary slightly with CPU/I/O scheduling.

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
- **`ttfb` (Unloaded Time to First Byte — lower is better):** Median time until the first HTML chunk arrives across **30 sequential requests (`c = 1`)** taken right after warmup. It measures baseline server processing / shell flush speed without concurrent queueing.
- **`p50` (Median Latency Under Load — lower is better):** The full-response latency experienced by the typical (50th-percentile) request while the server is sustaining 200 concurrent connections. Note that `/dashboard` and `/ppr` include intentional `200 ms` `sleep()` delays and the `/rigorous/*` PPR routes include `5–30 ms` `sleep()` delays to simulate async DB/API waits.
- **`p99` (99th-Percentile Tail Latency Under Load — lower is better):** Worst-case latency for 99% of requests under 200-connection saturation. This is where single-threaded Event Loop queueing and backpressure show up most clearly.
- **`0 errors (100% OK)`:** Zero non-2xx responses, socket errors, or timeouts across all 5 rounds (`timeout = 60s = 2 × duration`, avoiding `autocannon`'s teardown-window timeout race).
- **The 12 routes:** 5 baseline rendering modes (`/`, `/items/42`, `/dashboard`, `/ppr`, `/messages`) + the 7 non-empty combinations of the **3D Caching & Streaming Cube**: Horizontal Layout/Page Segmentation (`hs`), Vertical Subtree Caching (`cache-slot` / `"use cache"`), Temporal Streaming (`ppr`), their 3 pairwise combinations, and all 3 combined (`/rigorous/triple`).

---

## Load Test Comparison Table

| Route | Dinou `10.0.11` (`req/s` · `p99`) | Next.js `16.5.0` (`req/s` · `p99`) | Dinou Advantage |
| --- | :---: | :---: | :---: |
| `/` (SSG) | `1,418.6` · `165 ms` | `681.0` · `373 ms` | `2.08×` req/s · `4.6×` lower TTFB (`1.45` vs `6.68 ms`) |
| `/items/42` (ISR) | `1,633.2` · `146 ms` | `1,263.6` · `199 ms` | `1.29×` req/s |
| `/rigorous/hs` (HS) | `1,713.9` · `146 ms` | `1,288.8` · `205 ms` | `1.33×` req/s · sub-ms TTFB (`0.95 ms`) |
| `/dashboard` (SSR) | `290.7` · `2.01 s` | `258.0` · `3.80 s` | `1.13×` req/s · `1.9×` better `p99` |
| `/ppr` (PPR) | `467.7` · `550 ms` | `285.7` · `2.00 s` | `1.64×` req/s · `3.6×` better `p99` |
| `/messages` (SSR) | `389.0` · `2.25 s` | `272.7` · `3.31 s` | `1.43×` req/s |
| `/rigorous/cache-slot` | `245.3` · `5.21 s` | `150.4` · `17.72 s` | `1.63×` req/s · `3.4×` better `p99` |
| `/rigorous/ppr` | `241.4` · `10.49 s` | `186.4` · `9.98 s` | `1.30×` req/s (`p50` `668` vs `994 ms`) |
| `/rigorous/ppr-cache-slot` | `214.3` · `6.22 s` | `149.9` · `12.33 s` | `1.43×` req/s · `2.0×` better `p99` |
| `/rigorous/hs-cache-slot` | `212.7` · `6.20 s` | `102.7` · `19.92 s` | `2.07×` req/s · `3.2×` better `p99` |
| `/rigorous/hs-ppr` | `274.7` · `8.64 s` | `152.7` · `13.98 s` | `1.80×` req/s · `1.6×` better `p99` |
| `/rigorous/triple` | `221.4` · `5.85 s` | `115.2` · `17.53 s` | `1.92×` req/s · `3.0×` better `p99` |

*(Alongside production load: Dinou `10.0.11` also builds `1.66×` faster at `15.68 s` vs `26.00 s`, produces a `4.9×` smaller build output at `35.3 MB` vs `173.6 MB`, ships `~2×` less client JS at `120.9 KiB` vs `238.2 KiB` gzip — `42` emitted client JS files each — and uses `~20%` less RAM at `180.6 MB` idle / `549.7 MB` peak vs `224.5 MB` / `685.7 MB`.)*

### Closer Look at `/rigorous/ppr` (The One Route Where Next.js Edges Out `p99`)

On `/rigorous/ppr`, Next.js's `p99` is `4.9%` lower (`9.98 s` vs `10.49 s`), so it's worth looking at the full percentile breakdown from `load.json`:

| Metric on `/rigorous/ppr` | Dinou `10.0.11` | Next.js `16.5.0` | Difference |
| --- | :---: | :---: | --- |
| **`req/s` (median)** | **`241.4`** (`36,091` reqs) | `186.4` (`27,871` reqs) | Dinou **`1.30×`** |
| **TTFB (`p50` / `p95`)** | **`2.59` / `3.97 ms`** | `2.87` / `6.12 ms` | Dinou lower |
| **`p50` (median)** | **`668 ms`** | `994 ms` | Dinou **`1.49×` lower** |
| **`p97.5`** | **`1,032 ms` (`1.03 s`)** | `2,168 ms` (`2.17 s`) | Dinou **`2.10×` lower** |
| **`p99`** | `10,486 ms` (`10.49 s`) | **`9,975 ms` (`9.98 s`)** | Next.js **`4.9%` lower** |

Notice the jump in Dinou between `p97.5` (`1.03 s`) and `p99` (`10.49 s`): for 97.5% of requests in steady state, Dinou is more than **2× faster** (`1.03 s` vs `2.17 s`), while the `10.49 s` `p99` most likely comes from the remaining ~1–2% of sockets queued in the Linux kernel `accept()` backlog during the initial `t = 0` 200-connection burst.

---

## Why `dev-start` and `hmr` Are Slower in Dinou on Large Apps

On the droplet measurements, Next.js `16.5.0` clearly wins `dev-start` (`3.21 s` vs `6.15 s`) and `hmr` (`334 ms` vs `552 ms`). As the benchmark apps grew to `167` pages / `551` files, Dinou's dev startup scaled with project size because **Dinou performs eager compilation** of all routes up front, whereas **Next.js (Turbopack) uses lazy, on-demand compilation**.

You can see that Dinou's slower `dev-start` is an eager-vs-lazy tradeoff rather than a slower whole-app compiler in the `build` numbers: when both frameworks have to compile all `167` pages up front for production, **Dinou is `1.66×` faster** (`15.68 s` vs `26.00 s` median). In development, the tradeoff is direct: in Dinou, all pages are already compiled and ready immediately once the dev server starts, whereas in Next.js the first visit to each uncompiled route incurs on-demand compilation time.

---

## Functional Verification (`scripts/verify.mjs`)

On the functional verification suite, Dinou passed 100% of checks in green across all runs, while Next.js did not:

| Framework | Version | Checks Passed (`5/5`) | Flaky Checks | Deterministic Failures (`0/5`) | Total Executions Passed | Status |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| Dinou `10.0.11` | `10.0.11` | **100/100** | 0 | 0 | `500/500` (`100.0%`) | ✅ |
| Next.js `16.5.0` | `16.5.0` | **66/100** | 2 | 32 | `337/500` (`67.4%`) | ⚠️ |

As shown above, `verify.mjs` consists of **100 `1:1 Parity` checks** executed **5 times per framework** (`500` total executions each) specifically to surface flaky results (checks that pass sometimes and fail other times due to hidden race conditions — for example, `#66` failed `2/5` times and `#78` failed `1/5` times in Next.js `16.5.0`).

To put Next.js's **34 non-passing checks** (`32` deterministic + `2` flaky) into perspective: **9 checks (`26.5%`)** come from **3** Next.js `16.5.0` bugs/regressions, while **25 checks (`73.5%`)** come from **11** documented Next.js limitations or Dinou architectural / defense-in-depth advantages. Within those totals, **12 of the 34** failures (**`35.3%`** — or **`38.2%`**, `13/34`, counting `#60`'s underlying failure currently masked by `RC-14`) are directly attributable to Next.js lacking an isolated `refreshSlot()` primitive and client slot runtime, while the remaining **`61.8%–64.7%`** are driven by other causes. Looking solely at the **25** architectural-difference checks, the split is almost 50/50: **`48.0%`** (`12/25`) directly from `refreshSlot` vs. **`52.0%`** (`13/25`) from other capabilities (page-only `router.refresh()`, `revalidatePath()` scoping, atomic cache rollback, `"use cache"` bailout/TTL handling, `res.cookie()`, standalone security defaults, SSR `process.env` isolation, `#hash`/`503` router UX, and strict CSP `nonce` on cached static/PPR shells).

In the [`dinou-benchmark`](https://github.com/roggc/dinou-benchmark) repository, you can inspect everything in detail:

- **Raw, untouched official results** (JSON telemetry, `bench.log`, `env.txt`, auto-generated `REPORT.md`, SVG charts): [`results_dinou_10.0.11_nextjs_16.5.0/`](https://github.com/roggc/dinou-benchmark/tree/master/results_dinou_10.0.11_nextjs_16.5.0)
- **Failure root-cause analysis for Next.js `16.5.0`** (explicitly separating **25** checks driven by **11** documented Next.js limitations & Dinou architectural / defense-in-depth advantages — such as client-addressable slot refreshes, standalone `trustProxy`/Fetch-Metadata/redirect hardening, Pass B SSR `process.env` isolation, and strict per-request CSP `nonce` over cached PPR shells — from **9** checks failing due to **3** unambiguous Next.js `16.5.0` bugs/regressions: `16.5.0`'s route-cache poisoning race `RC-14`, HTTP `500`s on malformed payloads/`>1 MB`/`OPTIONS`/`Range` + `Vary` clobbering `RC-10`, and percent-encoded runtime `params` `RC-07`): [`report-reasons-nextjs-fails.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-reasons-nextjs-fails.md)
- **Full structure of `scripts/verify.mjs`** (`#1–#100` `1:1 Parity` + 5 opt-in `Dinou-Core` checks): [`report-verify-structure.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-verify-structure.md)
- **Additional engineering reports** covering architectural tradeoffs ([`report-3d-architecture.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-3d-architecture.md)), pipeline methodology ([`report-bench-structure.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-bench-structure.md)), hardware sizing ([`report-infra.md`](https://github.com/roggc/dinou-benchmark/blob/master/report-infra.md)), and socket/timeout diagnostics.

---

## Methodology Limitations

- **Single Node.js process:** Both frameworks run as a single production process (`dinou start` / `next start`) with no clustering or reverse proxy in front, to measure pure per-process runtime overhead.
- **Colocated `autocannon` over loopback (`127.0.0.1`):** The load generator runs on the same 4-vCPU dedicated droplet as the server. While both frameworks are tested under the same setup and ~1.5–2 vCPUs remain free for loopback networking, `libuv`, and V8 GC, shared CPU/cache/memory interference is non-zero and not guaranteed to affect both frameworks identically (higher throughput increases `autocannon` overhead, while heavier memory/GC footprint increases shared-cache contention).
- **Synthetic delays & local JSON:** Artificial `sleep()` delays and local JSON files are used instead of external databases/APIs to eliminate network jitter and isolate framework performance.

---

## Transparency Note

This benchmark suite, the accompanying analysis reports (`report-*.md`), and this write-up were developed with the assistance of **Gemini / Antigravity** (while all raw JSON files, logs, and `REPORT.md` inside `results_dinou_10.0.11_nextjs_16.5.0/` are untouched outputs directly generated by the benchmark scripts).

If you spot anything that looks off, unfair, or needs correction, please let me know — feedback and independent reproductions are very welcome.

Thanks!
