# dinou-benchmark

Reproducible benchmark and E2E verification suite comparing **Dinou** (`dinou@10.1.0`, official npm package; `reactCompiler: true` by default, configurable to `false` in `dinou.config.js`) and **Next.js** (`next@16.5.1`, `cacheComponents: true`, `reactCompiler: true`, `compress: false`) — pinned versions managed centrally in [`bench.config.mjs`](./bench.config.mjs) — running **two equivalent React 19 apps** (identical local data, identical React 19 components, identical CSS; `167` pages / `96` layouts / `551` source files in Dinou — incl. `238` separate `page_functions.ts`/`layout_functions.ts` files and `5` opt-in `static-export` routes — vs. `161` pages / `90` layouts / `314` source files in Next.js) across **12 production load routes** (`5` baseline + `7` vertices of the **3D Caching & Streaming Cube**) and **100 standard `1:1 Parity` E2E verification checks (`#1–#100`)** (plus `5` opt-in `Dinou-Core` infrastructure checks `#101–#105`).

---

## 1. Latest Official Results (`Dinou 10.1.0` vs. `Next.js 16.5.1`)

> [!IMPORTANT]
> **Authoritative Source of Truth ([`results_dinou_10.1.0_nextjs_16.5.1/`](./results_dinou_10.1.0_nextjs_16.5.1/)):**  
> All performance, build, startup, first-visit dev, HMR, bundle, memory, and 5-pass verification metrics were recorded on the same dedicated DigitalOcean CPU-Optimized droplet (**4 Dedicated Intel Xeon Platinum 8168 vCPUs / 8 GB RAM**, Ubuntu 24.04 LTS, **Node.js `v24.23.0` LTS**, commit `8de89654`, provisioned via [`infra/droplet-setup.sh`](./infra/droplet-setup.sh)) across **`n = 5` independent passes** (`200` concurrent connections, `30s` per round, `5s` warmup, `60s` timeout, full `12/12` inline RSC parity with `0` extra hydration fetches, HTML `ETag` + `304 Not Modified` active by default on both frameworks for static/ISR pages, `Accept-Encoding: identity` + `compress: false` for exact uncompressed HTTP parity, **`0` errors across all 12 routes**). The raw, unmodified JSON telemetry, `bench.log`, `verify.log`, `env.txt`, `diagnose-ppr.log`, Bun standalone executable logs/JSONs (`bench-bun-*.log`, `bun-*.json`), `REPORT.md`, and SVG charts live in **[`results_dinou_10.1.0_nextjs_16.5.1/`](./results_dinou_10.1.0_nextjs_16.5.1/)**.

### 1.1 Standard `1:1 Parity` E2E Verification (`100` Checks × `5` Runs = `500` Executions / Framework)

| Framework | Version | Checks Passed (`5/5`) | Flaky Checks | Deterministic Failures (`0/5`) | Total Executions Passed | Status |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Dinou** | `10.1.0` | **100 / 100** | **0** | **0** | **`500 / 500` (`100.0%`)** | ✅ |
| **Next.js** | `16.5.1` | **66 / 100** | **2** (`#42` `2/5` `RC-14`; `#70` `4/5` timing) | **32** | **`336 / 500` (`67.2%`)** | ⚠️ |

- Every single non-passing check in Next.js `16.5.1` (`32` deterministic + `1` timing-sensitive `RC-14` route-cache race flaky on `#42` [`2/5`], with `#66` and `#86` failing `0/5` on `RC-14` in this run; plus `#70` `4/5`, which missed the `800 ms` streaming window once on Run 2 — likely a transient timing/GC flake rather than a Next.js defect) is traced to its exact source file and line in [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) (`14` unique root causes: `RC-01` – `RC-14`).

### 1.2 Production Throughput, TTFB & Tail Latency — Node.js 1:1 (`12 / 12` Routes, `200` Conn × `30s` × `5` Rounds, `0` Errors)

| Route | Type | Dinou `10.1.0` (`req/s` · TTFB · `p50 / p97.5 / p99`) | Next.js `16.5.1` (`req/s` · TTFB · `p50 / p97.5 / p99`) | Dinou Throughput |
| --- | :---: | :---: | :---: | :---: |
| `/` | `ssg` | **`1,591.7 req/s`** · `1.34 ms` · `111 / 155 / 160 ms` | `697.1 req/s` · `2.03 ms` · `196 / 310 / 371 ms` | **2.28×** |
| `/items/42` | `isr` | **`2,566.9 req/s`** · `0.94 ms` · `67 / 96 / 110 ms` | `1,090.9 req/s` · `1.37 ms` · `152 / 205 / 211 ms` | **2.35×** |
| `/dashboard` | `ssr` | **`326.7 req/s`** · `3.61 ms` · `578 / 734 / 814 ms` | `257.6 req/s` · `6.10 ms` · `717 / 827 / 3,505 ms` | **1.27×** |
| `/ppr` | `ppr` | **`540.0 req/s`** · `2.37 ms` · `354 / 475 / 489 ms` | `283.2 req/s` · `2.15 ms` · `651 / 824 / 2,017 ms` | **1.91×** |
| `/messages` | `ssr` | **`464.4 req/s`** · `2.68 ms` · `410 / 491 / 1,186 ms` | `277.3 req/s` · `4.76 ms` · `681 / 801 / 3,075 ms` | **1.67×** |
| `/rigorous/hs` | `hs` | **`2,439.7 req/s`** · `1.01 ms` · `73 / 105 / 113 ms` | `1,218.3 req/s` · `1.25 ms` · `142 / 204 / 206 ms` | **2.00×** |
| `/rigorous/cache-slot` | `cache-slot` | **`258.5 req/s`** · `4.50 ms` · `331 / 508 / 4,765 ms` | `206.7 req/s` · `1.55 ms` · `761 / 1,797 / 12,203 ms` | **1.25×** |
| `/rigorous/ppr` | `ppr-rigorous` | **`257.0 req/s`** · `2.27 ms` · `586 / 1,022 / 8,660 ms` | `218.8 req/s` · `2.31 ms` · `843 / 1,033 / 7,337 ms` | **1.17×** |
| `/rigorous/ppr-cache-slot` | `ppr+slot` | **`218.2 req/s`** · `2.65 ms` · `403 / 986 / 5,988 ms` | `168.0 req/s` · `2.34 ms` · `1,074 / 3,109 / 10,386 ms` | **1.30×** |
| `/rigorous/hs-cache-slot` | `hs+slot` | **`227.4 req/s`** · `4.41 ms` · `361 / 526 / 5,659 ms` | `187.0 req/s` · `1.90 ms` · `810 / 2,873 / 14,519 ms` | **1.22×** |
| `/rigorous/hs-ppr` | `hs+ppr` | **`286.9 req/s`** · `2.51 ms` · `509 / 946 / 8,722 ms` | `203.1 req/s` · `2.53 ms` · `899 / 1,310 / 8,446 ms` | **1.41×** |
| `/rigorous/triple` | `triple` | **`222.4 req/s`** · `3.00 ms` · `380 / 993 / 5,592 ms` | `167.7 req/s` · `2.21 ms` · `1,101 / 3,133 / 10,521 ms` | **1.33×** |

> Both frameworks embed inline RSC payloads on all `12 / 12` routes (`0` extra hydration fetches; e.g., `/` is `71.2 KB` in Dinou vs. `74.1 KB` in Next.js) and emit HTML `ETag` + `304 Not Modified` by default on the 3 static/ISR routes (precomputed once at cache/write time in Dinou `10.1.0` vs. per-request `fnv1a52` hashing in Next.js `16.5.1`). Across the five observed runs ([`load.json`](./results_dinou_10.1.0_nextjs_16.5.1/load.json)), Dinou leads all `12 / 12` routes in `req/s` (non-overlapping `min–max` descriptive ranges), `p50`, and `p97.5`, `10 / 12` in `p99`, and `7 / 12` in unloaded TTFB; Next.js posts lower `p99` on `/rigorous/ppr` (`7.34 s` vs. `8.66 s`) and `/rigorous/hs-ppr` (`8.45 s` vs. `8.72 s`), and lower unloaded TTFB on `/ppr` and the 4 Cache-Slot routes. On `/rigorous/cache-slot` and `/rigorous/hs-cache-slot` (`1.55–1.90 ms` vs. `4.41–4.50 ms`), this reflects orthogonal vs. coupled axes: Dinou decouples Cache-Slots from PPR (serving those non-PPR routes as complete HTML in one shot after resolving slots in memory), whereas Next.js 16's global `cacheComponents: true` couples `"use cache"` and PPR and requires `<Suspense>` around `connection()`/`expire < 300s` slots, automatically compiling them as partial `◐` PPR shells that flush early before streaming the rest. On `/rigorous/ppr-cache-slot` and `/rigorous/triple` (`2.21–2.34 ms` vs. `2.65–3.00 ms`), both stream PPR shells; Dinou serves the cached shell with background SWR on `1s`-TTL expiry, adding a brief pre-flush `inspectSlotsFreshness` metadata check and causal pre-SWR shell snapshot before flushing `shell.html`. Direct droplet instrumentation on `/rigorous/ppr` ([`diagnose-ppr.log`](./results_dinou_10.1.0_nextjs_16.5.1/diagnose-ppr.log)) recorded `0` requests `> 1s` inside Node.js across all 3 scenarios (`max 891 ms` clean `200`-connection burst, `max 964 ms` `load.mjs` replica, and `250.6 req/s` with `p50 = 195 ms` / `p99 = 295 ms` at `50` connections), suggesting much of the extreme `4.8–14.5 s` `p99` latency on both frameworks originates before requests enter Node's request-processing path during the initial 200-connection burst.

### 1.3 Build, Bundle, Memory & Dev Experience (`167` Dinou / `161` Next.js Pages)

| Metric | Dinou `10.1.0` | Next.js `16.5.1` | Comparison |
| --- | :---: | :---: | :--- |
| **Production build — cold (s, median)** | **15.88 s** | 25.88 s | Dinou **1.63× faster** *(clean build wiping `.dinou`/`.next`)* |
| **Warm cached no-op rebuild (`verify.log`)** | 15.9 s | **10.2 s** | Next.js **1.56× faster** *(reuses `92.2 MB` `.next/cache`; Dinou has no incremental build cache)* |
| **Output size — total build dir (MB)** | **28.9 MB** | 173.0 MB | Dinou **5.98× smaller** *(full `.dinou` vs `.next`)* |
| **Output size — runtime artifacts only (MB)** | **8.18 MB** | 80.40 MB | Dinou **9.83× smaller** *(excl. `.next/cache` `92.2 MB`, `.dinou/dist1` `16.1 MB`, `netlify`, `routes`, `types`)* |
| **Client JS — Gzip (`42` vs `42` files)** | **123.0 KiB** | 238.2 KiB | Dinou **48.4% less (`1.94×`)** |
| **Client JS — Brotli (`42` vs `42` files)** | **107.4 KiB** | 205.5 KiB | Dinou **1.91× smaller** |
| **Idle RSS (MB, median)** | **180.3 MB** | 224.6 MB | Dinou **19.7% less RAM** |
| **Peak RSS under load (MB)** | **539.5 MB** | 694.6 MB | Dinou **22.3% less RAM** |
| **Dev cold start `/` (s, median)** | 6.58 s | **3.31 s** | Next.js **1.99× faster** *(lazy on-demand compile vs. Dinou eager compile)* |
| **Dev first visit `/items/42` (ms, median)** | **47 ms** | 1,275 ms | Dinou **27.1× faster** *(already compiled vs. Turbopack on-demand)* |
| **Dev first visit `/rigorous/triple` (ms, median)** | **72 ms** | 2,196 ms | Dinou **30.5× faster** *(already compiled vs. Turbopack on-demand)* |
| **HMR edit → DOM (ms, median)** | 557 ms | **318 ms** | Next.js **1.75× faster** *(Turbopack incremental graph on 161-page app)* |

### 1.4 Bonus: Dinou `10.1.0` Standalone Compiled Executable (`dinou build:bun:pure:compile` → `./dist/server`)

*(Not a 1:1 Node.js runtime comparison against Next.js — demonstrates Dinou's built-in standalone compiled `Bun.serve` executable — no external Node.js or Bun installation or `node_modules` required to run it, serving prebuilt client/cache assets from `.dinou/` — run on the exact same droplet and `autocannon -c 200 -d 30` suite with `0` errors across all 12 routes; raw logs & JSONs in [`bench-bun-load.log`](./results_dinou_10.1.0_nextjs_16.5.1/bench-bun-load.log), [`bench-bun-memory.log`](./results_dinou_10.1.0_nextjs_16.5.1/bench-bun-memory.log), [`bun-load.json`](./results_dinou_10.1.0_nextjs_16.5.1/bun-load.json), and [`bun-memory.json`](./results_dinou_10.1.0_nextjs_16.5.1/bun-memory.json).)*

- **Memory:** **`87.5 MB` idle RSS · `257.4 MB` peak RSS · `208.9 MB` post-load** (`2.06×` less idle / `2.10×` less peak RAM than Dinou Node.js; `2.57×` less idle / `2.70×` less peak RAM than Next.js Node.js).

| Route | Type | Dinou `10.1.0` Bun Executable (`req/s` · TTFB · `p50 / p97.5 / p99`) | vs. Dinou Node.js | vs. Next.js Node.js |
| --- | :---: | :---: | :---: | :---: |
| `/` | `ssg` | **`3,473.6 req/s`** · `0.91 ms` · `54 / 87 / 103 ms` | **2.18×** | **4.98×** |
| `/items/42` | `isr` | **`5,611.1 req/s`** · `0.80 ms` · `33 / 54 / 55 ms` | **2.19×** | **5.14×** |
| `/dashboard` | `ssr` | **`476.9 req/s`** · `3.24 ms` · `403 / 509 / 527 ms` | **1.46×** | **1.85×** |
| `/ppr` | `ppr` | **`760.6 req/s`** · `2.01 ms` · `255 / 305 / 327 ms` | **1.41×** | **2.69×** |
| `/messages` | `ssr` | **`619.9 req/s`** · `1.87 ms` · `319 / 358 / 373 ms` | **1.33×** | **2.24×** |
| `/rigorous/hs` | `hs` | **`4,468.2 req/s`** · `0.65 ms` · `42 / 65 / 66 ms` | **1.83×** | **3.67×** |
| `/rigorous/cache-slot` | `cache-slot` | **`324.6 req/s`** · `3.54 ms` · `608 / 652 / 863 ms` | **1.26×** | **1.57×** |
| `/rigorous/ppr` | `ppr-rigorous` | **`343.0 req/s`** · `2.31 ms` · `536 / 761 / 824 ms` | **1.33×** | **1.57×** |
| `/rigorous/ppr-cache-slot` | `ppr+slot` | **`291.6 req/s`** · `2.43 ms` · `626 / 1,267 / 1,292 ms` | **1.34×** | **1.74×** |
| `/rigorous/hs-cache-slot` | `hs+slot` | **`285.6 req/s`** · `4.08 ms` · `690 / 752 / 1,069 ms` | **1.26×** | **1.53×** |
| `/rigorous/hs-ppr` | `hs+ppr` | **`407.0 req/s`** · `2.61 ms` · `479 / 664 / 671 ms` | **1.42×** | **2.00×** |
| `/rigorous/triple` | `triple` | **`301.0 req/s`** · `2.65 ms` · `597 / 1,208 / 1,260 ms` | **1.35×** | **1.79×** |

> Every single route stays under **`1.30 s` `p99`** (max `1,292 ms` on `/rigorous/ppr-cache-slot`) at `200` concurrent connections (`0` errors, `100% OK`). Full auto-generated Node.js report & SVG charts: **[`results_dinou_10.1.0_nextjs_16.5.1/REPORT.md`](./results_dinou_10.1.0_nextjs_16.5.1/REPORT.md)**

---

## 2. Guide to the Benchmark Reports (`report-*.md`)

All engineering reports, verification maps, root-cause audits, diagnostics, and methodology references live in the root of this repository:

| Report | Category | What It Covers |
| :--- | :--- | :--- |
| **[`results_dinou_10.1.0_nextjs_16.5.1/REPORT.md`](./results_dinou_10.1.0_nextjs_16.5.1/REPORT.md)** | **Official Results** | **Complete Auto-Generated Report (`Dinou 10.1.0` vs. `Next.js 16.5.1`):** Unmodified output of `scripts/report.mjs` combining all 100 droplet verification checks (`5` runs) with droplet production `load`, `build` (+ runtime breakdown), `bundle`, `dev-start` (+ first-visit), `hmr`, and `memory` JSON telemetry + `env.txt` (+ `diagnose-ppr.log` & Bun executable logs/JSONs). |
| **[`report-post.md`](./report-post.md)** | **Executive Write-Up** | **Complete Narrative Technical Report (`Dinou 10.1.0` vs. `Next.js 16.5.1`):** Self-contained walkthrough of the full benchmark — TL;DR, Dev DX/build/bundle/RAM comparisons, 12-route Node.js 1:1 load (`req/s`, TTFB, `p50`/`p97.5`/`p99`) with architectural TTFB & `p99` notes, Bun standalone executable bonus, verification summary, observed `16.5.0–16.5.1` behaviors, and methodology limitations. |
| **[`report-verify-structure.md`](./report-verify-structure.md)** | **Verification Map** | **Complete 100-Check `1:1 Parity` + 5-Check `Dinou-Core` Architecture (`#1–#105`):** Block-by-block catalog of every behavioral check in `scripts/verify.mjs`, CLI flags (`--runs`, `--checks`, `--dinou-core`), and scope rules. |
| **[`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md)** | **Root-Cause Audit** | **Source-Verified Analysis of All `34` Non-Passing Checks (`32` Det. + `1` `RC-14` Flaky + `1` Timing Flake) on Next.js `16.5.1`:** Maps every framework-attributed failure in `#1–#100` to `14` unique singular root causes (`RC-01` – `RC-14`), including `NEXT_PRIVATE_DEBUG_CACHE=1` traces of the `RC-14` route-cache poisoning race in Next.js `16.5.0–16.5.1`. |
| **[`report-3d-architecture.md`](./report-3d-architecture.md)** | **3D Architecture** | **True Orthogonal 3D Architecture (`Dinou 10`) vs. Route-Coupled 2.5D Caching (`Next.js 16`):** Contrasts Dinou's decoupled end-to-end 3D model (`X: HS`, `Y: Cache-Slot`, `Z: PPR`) against Next.js 16's route-coupled model, separates `12` documented/known limitations (`27` checks) from `2` genuine `16.5.0–16.5.1` bugs (`6` checks), and summarizes the empirical `10.1.0` vs. `16.5.1` results. |
| **[`report-bench-structure.md`](./report-bench-structure.md)** | **Methodology & Pipeline** | **8-Phase Benchmark Architecture, Measurement Rules & Reproduction Guide:** Details each script in `scripts/`, hardware-independent vs. hardware-dependent metrics, statistical aggregation (`n = 5` medians, `p97.5` upper bound, uncompressed `Accept-Encoding: identity` TTFB), and reproduction commands. |
| **[`report-infra.md`](./report-infra.md)** | **Infrastructure & OS** | **Hardware Sizing, Storage Tier, OS Scheduling & Droplet Fingerprint:** Explains why 4 Dedicated Intel Xeon vCPUs / 8 GB RAM (`0%` steal time) without `taskset` is optimal, and archives the verified `sfo2` / Node `v24.23.0` droplet fingerprint (`env.txt`). |
| **[`report-timeouts-diagnosis.md`](./report-timeouts-diagnosis.md)** | **Diagnostics (Part 2)** | **Forensic Timeout Diagnosis on CPU-Bound 3D Routes (`timeout = 30s → 60s` + `/rigorous/ppr` Trace):** Linux `epoll`, Grafana `k6`, `autocannon` (`lib/run.js`), and direct `diagnose-ppr.log` telemetry explaining keep-alive socket monopolization and why `timeout = 2 × duration` (`60s`) eliminates teardown timeouts (`0` errors). |
| **[`report-timeouts-diagnosis-for-dumbs.md`](./report-timeouts-diagnosis-for-dumbs.md)** | **Diagnostics (Plain English)** | **Plain-English Visual Guide ("For Humans"):** Analogy-driven companion to `report-timeouts-diagnosis.md` using the single-cashier store and two-stopwatch model without kernel jargon. |
| **[`report-deep-dive-investigation.md`](./report-deep-dive-investigation.md)** | **Diagnostics (Part 1)** | **Foundational Socket-Backlog & Event-Loop Investigation on Route `/` (`timeout = 10s → 30s`):** Historical Phase I `nstat`, `server.on("connection")`, Little's Law (`W = L / λ`), and `k6` payload analysis (`~28 KB/req` vs. `~73 KB/req`). |

---

## 3. What Is Compared

### 3.1 Baseline Routes (`5` Core Rendering Strategies)

| Route | Strategy | Behavior |
| --- | --- | --- |
| `/` | SSG | 50 items loaded from local JSON, statically pre-rendered once at build time |
| `/items/42` | ISR (`60s`) | 100 pre-rendered routes (`getStaticPaths` / `generateStaticParams`), revalidating every `60s` |
| `/dashboard` | Dynamic SSR | Uncached shell per request + three `<Suspense>` slots with `200 ms` artificial delay each, in parallel |
| `/ppr` | PPR | Static shell + one `200 ms` dynamic slot streamed in the same HTTP response |
| `/messages` | SSR + Mutation | Dynamic SSR reading local JSON + Server Function / Server Action mutation and revalidation |

### 3.2 Rigorous 3D Caching & Revalidation Suites (`7` Vertices of the 3D Cube)

| Route | Dimension / Synergy | What Is Verified & Benchmarked |
| --- | --- | --- |
| `/rigorous/hs` | **1. Horizontal Segmentation (`HS`)** | Independent `layout.rsc` vs `page.rsc`, asymmetric dynamic layout (`revalidate = 0`) + static page (`3600s`), sibling soft navigation with 0 layout remounts/fetches, nested `L2` layouts + `@badge` parallel slot, dynamic `[deptId]` (`validateParams`), static-locked `[code]` (`allowISG = false`), `reset_layout` & `no_layout` escape hatches, surgical `revalidatePage` / `revalidateLayout` / `revalidatePath` with lazy `index.html` re-composition, and independent `1s` clock-based TTL expiration |
| `/rigorous/cache-slot` | **2. Vertical Segmentation (`<DinouCacheSlot>` / `"use cache"`)** | Subtree Micro-ISR inside dynamic (`revalidate = 0`) and static (`3600s`) hosts, `revalidate={0}` slot bypass, surgical `refreshSlot` (single, tag, wildcard `"*"`), shared multi-slot tag invalidation, bidirectional nested slots (`Outer <-> Inner`), `"use server"` action prop serialization inside cached slots, stampede protection, and `1s` slot TTL expiration |
| `/rigorous/ppr` | **3. Partial Prerendering (`PPR`)** | Static `shell.html` + build-time collapsed static `<Suspense>` (`noDynamic()` / `"use cache"`) + concurrent dynamic holes (`cookies`, `query`, `headers`), interactive client widget inside streamed hole, nested `<Suspense>`, `React.memo` hole, per-segment mixed-PPR chains, `</template><script>` XSS guard, and `1s` shell TTL |
| `/rigorous/ppr-cache-slot` | **4. Pairwise Synergy #1 (`PPR + Cache-Slot`)** | Cached slots inside the PPR static shell (`inStaticShell: true`), inside collapsed static `<Suspense>`, and inside streamed dynamic `<Suspense>` holes (`inStaticShell: false`), nested hole slots, and `1s` TTL slots |
| `/rigorous/hs-cache-slot` | **5. Pairwise Synergy #2 (`HS + Cache-Slot`)** | Slots across `L1` layout, `@sidebar` parallel route, sibling pages (`Page A` / `Page B`), and `L2` nested layout; cross-axis shared tag invalidation; round-trip `Page A -> Page B -> Page A` slot persistence; and Last-Write-Wins (LWW) out-of-order refresh race protection |
| `/rigorous/hs-ppr` | **6. Pairwise Synergy #3 (`HS + PPR`)** | `L1` PPR layout + `@sidebar` dynamic hole + sibling PPR pages + `ppr = false` static child opt-out + `L2` nested PPR layout; surgical `revalidatePage` vs `revalidateLayout` with lazy `shell.html` re-composition; and `1s` layout/page PPR TTL |
| `/rigorous/triple` | **7. Triple Synergy (`HS + Cache-Slot + PPR`)** | Full 3D caching matrix combining `L1`/`L2` PPR layouts, PPR & static child pages, static-shell slots, dynamic-hole slots, nested hole slots, surgical tag/page/layout revalidation, and `1s` clock-based TTL expiration |

### 3.3 Extended `100`-Check `1:1 Parity` Verification Surface (`#1–#100`)

Beyond the 12 load-tested routes, [`scripts/verify.mjs`](./scripts/verify.mjs) exercises **100 `1:1 Parity` checks** (see [`report-verify-structure.md`](./report-verify-structure.md)) spanning asymmetric `S→D→S→D` chains, parallel `@slots`, route groups `(alpha)/(beta)`, optional catch-all `[[...slug]]`, Unicode/percent-encoded params, RFC 9110 `HEAD`/`ETag`/`OPTIONS`/`Range`, HTTP CSRF & security redaction, React 19 Server Functions & `use(promise)` & `React.lazy()`, React Compiler memoization, 128-way multi-user concurrency isolation, `process.env` secret isolation, LRU soak testing, graceful `SIGTERM` + streaming `gzip`/`br`, middleware Auth Gate, malformed Flight/multipart fuzzing + SSE abort cleanup, and strict per-request CSP `nonce` over cached PPR & streaming SSR.

No external network calls, no third-party databases, no CDN: all measured latency and throughput reflect framework runtime performance.

---

## 4. Fixed Package Versions

Framework versions are defined once in [`bench.config.mjs`](./bench.config.mjs) (`export const versions`). To bump Dinou or Next.js, edit that block and run `pnpm shared && pnpm install` — `scripts/sync-shared.mjs` updates `apps/*/package.json`, `shared/lib/versions.ts`, and the table below automatically.

| Package | Version |
| --- | --- |
<!-- versions:frameworks:start -->
| `dinou` | **10.1.0** (npm) |
| `next` | **16.5.1** (npm) |
<!-- versions:frameworks:end -->
| `react` / `react-dom` | **19.3.1** (identical across both apps) |
| `babel-plugin-react-compiler` | **1.0.0** (active on both: Dinou `reactCompiler: true` by default, Next.js `reactCompiler: true`) |
| `typescript` | 5.9.3 |
| `@types/react` | 19.2.7 |
| `@types/react-dom` | 19.2.3 |
| `@types/node` | 22.20.0 |
| `autocannon` | 8.0.0 |
| `playwright` | 1.64.1 |
| `Node.js` (droplet) | **24.23.0 LTS** |
| `pnpm` (`packageManager`) | **12.15.0** |

---

## 5. Repository Structure

```text
dinou-benchmark/
├── apps/
│   ├── dinou/                             # Idiomatic Dinou app (dinou@10.1.0, official npm)
│   └── next/                              # Idiomatic Next.js app (next@16.5.1, cacheComponents + reactCompiler + compress: false)
├── shared/                                # Single source of truth (SHA-256 verified byte-for-byte)
│   ├── components/                        # Identical React 19 components + rigorous client probes
│   ├── lib/                               # Data helpers + deterministic rigorous state store
│   ├── data/                              # items.json and messages.json
│   └── styles/global.css                  # Identical CSS across both apps
├── scripts/
│   ├── sync-shared.mjs                    # Syncs versions & copies shared/ into both apps
│   ├── dev-start.mjs                      # Dev server cold-start time (n = 5)
│   ├── hmr.mjs                            # Real Chromium HMR edit-to-DOM latency (n = 5)
│   ├── build.mjs                          # Production build time (n = 5) + output size
│   ├── verify.mjs                         # 100 1:1 Parity checks (#1-#100) + 5 opt-in Dinou-Core (#101-#105)
│   ├── bundle.mjs                         # Client JS raw/gzip/brotli bundle analysis (/.dinou/dist3/ vs /.next/static/)
│   ├── load.mjs                           # TTFB, req/s, and p50/p99 latency via autocannon (200 conn, 30s, n = 5)
│   ├── memory.mjs                         # Idle and peak RSS memory consumption under load
│   ├── report.mjs                         # Generates REPORT.md + SVG charts from *.json
│   └── bench.mjs                          # Main 8-phase pipeline orchestrator
├── infra/
│   └── droplet-setup.sh                   # Automated DigitalOcean Ubuntu 24.04 + Node 24 LTS provisioning
├── results_dinou_10.1.0_nextjs_16.5.1/    # Official archived JSON telemetry, logs, env.txt, REPORT.md & SVG charts
├── report-*.md                            # Engineering reports, verification map, root-cause audit & diagnostics
├── results/                               # Local scratch output directory populated by `pnpm bench` runs
└── bench.config.mjs                       # Single source of truth for versions, routes, load params & framework hooks
```

---

## 6. How to Run

### Locally

```bash
pnpm install
pnpm shared          # Syncs versions, copies shared/ to both apps, verifies SHA-256 equality
pnpm bench           # Runs the full 8-phase benchmark pipeline
```

Individual phases:

```bash
pnpm bench:dev       # Dev cold start time (5 passes)
pnpm bench:hmr       # HMR in real Chromium (5 passes)
pnpm bench:build     # Build time (5 passes) and output size
pnpm bench:verify    # 100 standard 1:1 Parity checks (#1-#100) per framework
pnpm bench:bundle    # Client bundle size (raw, gzip, brotli)
pnpm bench:load      # autocannon throughput & latency across all 12 routes
pnpm bench:memory    # RSS memory idle & peak under load
pnpm bench:report    # Regenerates REPORT.md and SVG charts from results/*.json
```

Useful verification & filtering flags:

```bash
# Multi-pass 1:1 Parity determinism check (100 checks × 5 runs = 500 executions/framework):
node scripts/verify.mjs --runs=5

# Optional Dinou-Core infrastructure checks (#101-#105; never overwrites results/verify.json):
node scripts/verify.mjs --only=dinou --skip-build --dinou-core=only

# Filter load tests to specific routes (writing to a custom file so results/load.json is untouched):
node scripts/load.mjs --only=dinou,next --routes=/,/items/42,/rigorous/hs --out=results/load-static.json

# Filter any phase by framework (--only=dinou or --only=dinou,next):
pnpm bench:load --only=dinou
node scripts/bench.mjs --skip=verify,report
```

### Dedicated Cloud Droplet (DigitalOcean)

```bash
git clone https://github.com/roggc/dinou-benchmark.git /opt/dinou-benchmark
cd /opt/dinou-benchmark
bash infra/droplet-setup.sh
```

See [`report-bench-structure.md`](./report-bench-structure.md) and [`report-infra.md`](./report-infra.md) for the complete droplet reproduction workflow (`tmux`, `ulimit -n 65535`, `env.txt` capture).

---

## 7. Documented Framework Differences (Dinou vs. Next.js)

1. **Horizontal Segmentation (`X` — `layout.rsc` vs. `page.rsc`, Lazy HTML Re-Composition & Client Refresh Scope).**
   - **Dinou** persists `layout.rsc` + `layout.metadata.json` independently from `page.rsc` + `metadata.json`. Calling `revalidateLayout(path)` regenerates only `layout.rsc`; on the next request to any static or PPR child route, Dinou detects `leafLayout.generatedAt > page.generatedAt` and lazily re-composes `index.html` / `shell.html` on demand (without eager `O(N)` child fan-out or re-executing the child's `page.tsx`). `revalidatePath(leaf)` is leaf-scoped (preserving ancestor layouts) and supports relative paths (`./`, `../`). On the client, `router.refresh()` fetches only `/____rsc_page____` (leaving dynamic ancestor layouts untouched), while `router.refresh({ layout: true })` explicitly refreshes the layout chain.
   - **Next.js** (`cacheComponents: true`) caches segment computations via `"use cache"` + `cacheTag` / `cacheLife` and invalidates via `revalidatePath()` and `updateTag()`. Native `revalidatePath(leaf)` invalidates the full route tree including ancestor layouts (no relative paths), and client-side `router.refresh()` always re-evaluates the active route from the root layout downward.
2. **Vertical Segmentation (`Y` — `<DinouCacheSlot>` + `refreshSlot` vs. `"use cache"` + `updateTag`).**
   - **Dinou** provides `<DinouCacheSlot id="..." tags={[...]} revalidate={N}>` and a surgical client router primitive `refreshSlot(idOrTag, { fresh })` that fetches `/____rsc_slot____/:id` and reconciles only that slot's fiber subtree without re-rendering the enclosing page, layout, or PPR dynamic hole — backed by client-side monotonic LWW abort guards, `slotOverrideCache` (for unmounted slots), and server-side atomic `slotBackups` rollback on throw. On the server, `revalidateTag(slotTag)` refreshes static/PPR-shell hosts without re-executing `page.tsx` or `layout.tsx`, and evicts only `slots/<id>` for dynamic-hole slots (`inStaticShell: false`) to preserve static shell TTFB.
   - **Next.js** caches component subtrees via server-only `"use cache"` functions/components with `cacheTag` and `cacheLife` (no client-addressable slot identity or runtime). Refreshing a slot live from the client requires a Server Action (`updateTag`) followed by a route-wide `router.refresh()`, which re-executes enclosing dynamic layouts, dynamic pages, and PPR holes.
3. **Temporal Segmentation (`Z` — Per-Segment Orthogonal `PPR` vs. Global `cacheComponents: true`).**
   - **Dinou** keeps `Z` strictly orthogonal to `X` and `Y`: PPR is enabled per-segment via `export const ppr = true` in `page_functions.ts` or `layout_functions.ts` (or globally in `dinou.config.*`), so non-PPR Cache-Slot routes can resolve slots in memory and flush complete HTML in one shot without `<Suspense>`. Inside `ppr = true` segments, `<Suspense>` boundaries wrapping `async` RSCs or accessing request context stream concurrently as PPR holes, while `noDynamic()` collapses an `async` `<Suspense>` boundary statically into `shell.html` at build time.
   - **Next.js** enables PPR globally across the entire app via `cacheComponents: true`, coupling `"use cache"` and PPR into a monolithic route-level shell + embedded Resume Data Cache (`RDC`). Any `"use cache"` entry with `expire < 300s` (or dynamic APIs like `connection()`, `cookies()`, `headers()`, `searchParams`) must sit inside `<Suspense>`, turning even non-PPR Cache-Slot routes into partial `◐` PPR shells that flush HTTP `200 OK` headers early before streaming the rest.
4. **Static/ISR HTML `ETag` & Strict Per-Request CSP `nonce`.**
   - **Dinou `10.1.0`** precomputes a weak `ETag` (`W/"..."`) once when writing/hydrating each cached static/ISR HTML entry (`O(1)` per-request lookup, automatically excluded when CSP `nonce` or `Set-Cookie` is present), and stamps fresh per-request CSP nonces onto `100%` of `<script>` tags over cached SSG/ISR/PPR shells at HTTP delivery time (`dinou/core/csp-nonce.js`) without fragmenting caches.
   - **Next.js `16.5.1`** computes static/ISR HTML `ETag`s per request via `fnv1a52` (`send-payload.js`), and documents that strict per-request CSP nonces are incompatible with prerendered static (`○`) and PPR (`◐`) shells (requiring dynamic rendering).

---

## 8. License

MIT. The benchmark apps are demo implementations; frameworks belong to their respective authors.
