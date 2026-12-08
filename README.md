# dinou-benchmark

Reproducible benchmark and E2E verification suite comparing **Dinou** (`dinou@10.0.15`, official npm package; `reactCompiler: true` by default, configurable to `false` in `dinou.config.js`) and **Next.js** (`next@16.5.1`, `cacheComponents: true`, `reactCompiler: true`, `compress: false`) — pinned versions managed centrally in [`bench.config.mjs`](./bench.config.mjs) — running **the same application** (identical local data, identical React 19 components, identical CSS; `167` pages / `96` layouts / `551` source files in Dinou — incl. `238` separate `page_functions.ts`/`layout_functions.ts` files and `5` opt-in `static-export` routes — vs. `161` pages / `90` layouts / `314` source files in Next.js) across **12 production load routes** (`5` baseline + `7` vertices of the **3D Caching & Streaming Cube**) and **100 standard `1:1 Parity` E2E verification checks (`#1–#100`)** (plus `5` opt-in `Dinou-Core` infrastructure checks `#101–#105`).

---

## 1. Latest Official Results (`Dinou 10.0.15` vs. `Next.js 16.5.1`)

> [!IMPORTANT]
> **Authoritative Source of Truth ([`results_dinou_10.0.15_nextjs_16.5.1/`](./results_dinou_10.0.15_nextjs_16.5.1/)):**  
> All performance, build, startup, first-visit dev, HMR, bundle, memory, and 5-pass verification metrics were recorded on the same dedicated DigitalOcean CPU-Optimized droplet (**4 Dedicated Intel Xeon Platinum 8168 vCPUs / 8 GB RAM**, Ubuntu 24.04 LTS, **Node.js `v24.23.0` LTS**, commit `603fef38`, provisioned via [`infra/droplet-setup.sh`](./infra/droplet-setup.sh)) across **`n = 5` independent passes** (`200` concurrent connections, `30s` per round, `5s` warmup, `60s` timeout, full `12/12` inline RSC parity with `0` extra hydration fetches, `Accept-Encoding: identity` + `compress: false` for exact uncompressed TTFB parity, **`0` errors across all 12 routes**). The raw, unmodified JSON telemetry, `bench.log`, `verify.log`, `env.txt`, `diagnose-ppr.log`, Bun standalone executable logs/JSONs (`bench-bun-*.log`, `bun-*.json`), `REPORT.md`, and SVG charts live in **[`results_dinou_10.0.15_nextjs_16.5.1/`](./results_dinou_10.0.15_nextjs_16.5.1/)**.

### 1.1 Standard `1:1 Parity` E2E Verification (`100` Checks × `5` Runs = `500` Executions / Framework)

| Framework | Version | Checks Passed (`5/5`) | Flaky Checks | Deterministic Failures (`0/5`) | Total Executions Passed | Status |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Dinou** | `10.0.15` | **100 / 100** | **0** | **0** | **`500 / 500` (`100.0%`)** | ✅ |
| **Next.js** | `16.5.1` | **65 / 100** | **4** (`#32` `3/5`, `#42` `1/5`, `#66` `1/5` — `RC-14`; `#70` `4/5` timing) | **31** | **`334 / 500` (`66.8%`)** | ⚠️ |

- Every single non-passing check in Next.js `16.5.1` (`31` deterministic + `3` timing-sensitive `RC-14` route-cache races on `#32`, `#42`, `#66`; plus `#70` `4/5`, which missed the `800 ms` streaming window once on Run 5 — likely a transient timing/GC flake rather than a Next.js defect) is traced to its exact source file and line in [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) (`14` unique root causes: `RC-01` – `RC-14`).

### 1.2 Production Throughput, TTFB & Tail Latency — Node.js 1:1 (`12 / 12` Routes, `200` Conn × `30s` × `5` Rounds, `0` Errors)

| Route | Type | Dinou `10.0.15` (`req/s` · TTFB · `p50` / `p99`) | Next.js `16.5.1` (`req/s` · TTFB · `p50` / `p99`) | Dinou Throughput |
| --- | :---: | :---: | :---: | :---: |
| `/` | `ssg` | **`1,678.4 req/s`** · `1.42 ms` · `106` / `155 ms` | `652.5 req/s` · `1.99 ms` · `213` / `480 ms` | **2.57×** |
| `/items/42` | `isr` | **`2,851.5 req/s`** · `0.80 ms` · `63` / `99 ms` | `1,217.0 req/s` · `1.19 ms` · `143` / `203 ms` | **2.34×** |
| `/dashboard` | `ssr` | **`332.6 req/s`** · `3.25 ms` · `550` / `824 ms` | `256.5 req/s` · `6.14 ms` · `714` / `3,289 ms` | **1.30×** |
| `/ppr` | `ppr` | **`577.2 req/s`** · `2.39 ms` · `330` / `452 ms` | `282.9 req/s` · `2.31 ms` · `685` / `1,963 ms` | **2.04×** |
| `/messages` | `ssr` | **`473.5 req/s`** · `2.70 ms` · `400` / `1,090 ms` | `275.3 req/s` · `4.88 ms` · `687` / `3,313 ms` | **1.72×** |
| `/rigorous/hs` | `hs` | **`2,459.3 req/s`** · `0.85 ms` · `71` / `122 ms` | `1,218.0 req/s` · `1.32 ms` · `139` / `203 ms` | **2.02×** |
| `/rigorous/cache-slot` | `cache-slot` | **`258.7 req/s`** · `3.96 ms` · `327` / `4,761 ms` | `210.0 req/s` · `1.54 ms` · `772` / `12,106 ms` | **1.23×** |
| `/rigorous/ppr` | `ppr-rigorous` | **`248.2 req/s`** · `2.41 ms` · `636` / `9,169 ms` | `218.3 req/s` · `2.21 ms` · `832` / `7,341 ms` | **1.14×** |
| `/rigorous/ppr-cache-slot` | `ppr+slot` | **`217.7 req/s`** · `2.81 ms` · `408` / `5,789 ms` | `171.1 req/s` · `2.23 ms` · `1,050` / `10,344 ms` | **1.27×** |
| `/rigorous/hs-cache-slot` | `hs+slot` | **`227.5 req/s`** · `4.45 ms` · `346` / `5,768 ms` | `195.0 req/s` · `2.07 ms` · `802` / `13,477 ms` | **1.17×** |
| `/rigorous/hs-ppr` | `hs+ppr` | **`300.1 req/s`** · `2.51 ms` · `508` / `7,449 ms` | `204.3 req/s` · `2.30 ms` · `922` / `8,067 ms` | **1.47×** |
| `/rigorous/triple` | `triple` | **`224.1 req/s`** · `3.20 ms` · `399` / `5,766 ms` | `160.3 req/s` · `2.18 ms` · `1,084` / `10,405 ms` | **1.40×** |

> Both frameworks embed inline RSC payloads on all `12 / 12` routes (`0` extra hydration fetches; e.g., `/` is `71.2 KB` in Dinou vs. `74.1 KB` in Next.js). Note: Next.js runs with its default `generateEtags: true` on the 3 static/ISR HTML routes (Dinou emits ETags on static assets but not HTML documents). Across the five observed runs ([`load.json`](./results_dinou_10.0.15_nextjs_16.5.1/load.json)), Dinou leads all `12 / 12` routes in `req/s` (non-overlapping `min–max` descriptive ranges), `p50`, and `p97.5`, and `11 / 12` in `p99`; Next.js posts lower `p99` on `/rigorous/ppr` (`7.34 s` vs. `9.17 s`) and lower unloaded TTFB on `/ppr` and the 6 non-static 3D Cube routes. On `/rigorous/cache-slot` and `/rigorous/hs-cache-slot` (`1.54–2.07 ms` vs. `3.96–4.45 ms`), this reflects orthogonal vs. coupled axes: Dinou decouples Cache-Slots from PPR (serving those non-PPR routes as complete HTML in one shot after resolving slots in memory), whereas Next.js 16's global `cacheComponents: true` couples `"use cache"` and PPR and requires `<Suspense>` around `connection()`/`expire < 300s` slots, automatically compiling them as partial `◐` PPR shells that flush early before streaming the rest. On `/rigorous/ppr-cache-slot` and `/rigorous/triple` (`2.18–2.23 ms` vs. `2.81–3.20 ms`), both stream PPR shells; Dinou still serves the cached shell with background SWR on `1s`-TTL expiry, adding a brief pre-flush `inspectSlotsFreshness` metadata check and causal pre-SWR shell snapshot before flushing `shell.html`. Direct droplet instrumentation on `/rigorous/ppr` ([`diagnose-ppr.log`](./results_dinou_10.0.15_nextjs_16.5.1/diagnose-ppr.log)) recorded `0` requests `> 1s` inside Node.js in the clean `200`-connection burst (`max 903 ms`, `Latest socket accepted at +25.886s`), `4` requests barely over `1 s` (`max 1,006 ms`) in the `load.mjs` replica (`p99 = 2.57 s`), and `282.4 req/s` with `p50 = 168 ms` / `p99 = 255 ms` at `50` connections, suggesting much of the extreme `4.8–13.5 s` `p99` latency on both frameworks originates before requests enter Node's request-processing path during the initial 200-connection burst.

### 1.3 Build, Bundle, Memory & Dev Experience (`167` Dinou / `161` Next.js Pages)

| Metric | Dinou `10.0.15` | Next.js `16.5.1` | Comparison |
| --- | :---: | :---: | :--- |
| **Production build — cold (s, median)** | **15.74 s** | 25.71 s | Dinou **1.63× faster** *(clean build wiping `.dinou`/`.next`)* |
| **Warm cached no-op rebuild (`verify.log`)** | 15.9 s | **10.1 s** | Next.js **1.57× faster** *(reuses `92.0 MB` `.next/cache`; Dinou has no incremental build cache)* |
| **Output size — total build dir (MB)** | **28.9 MB** | 172.9 MB | Dinou **5.98× smaller** *(full `.dinou` vs `.next`)* |
| **Output size — runtime artifacts only (MB)** | **8.17 MB** | 80.40 MB | Dinou **9.84× smaller** *(excl. `.next/cache` `92.0 MB`, `.dinou/dist1` `16.0 MB`, `netlify`, `routes`, `types`)* |
| **Client JS — Gzip (`42` vs `42` files)** | **123.0 KiB** | 238.2 KiB | Dinou **48.4% less (`1.94×`)** |
| **Client JS — Brotli (`42` vs `42` files)** | **107.4 KiB** | 205.6 KiB | Dinou **1.91× smaller** |
| **Idle RSS (MB, median)** | **180.2 MB** | 224.2 MB | Dinou **19.6% less RAM** |
| **Peak RSS under load (MB)** | **536.1 MB** | 756.5 MB | Dinou **29.1% less RAM** |
| **Dev cold start `/` (s, median)** | 6.61 s | **3.28 s** | Next.js **2.02× faster** *(lazy on-demand compile vs. Dinou eager compile)* |
| **Dev first visit `/items/42` (ms, median)** | **34 ms** | 1,260 ms | Dinou **37.1× faster** *(already compiled vs. Turbopack on-demand)* |
| **Dev first visit `/rigorous/triple` (ms, median)** | **73 ms** | 2,201 ms | Dinou **30.2× faster** *(already compiled vs. Turbopack on-demand)* |
| **HMR edit → DOM (ms, median)** | 554 ms | **336 ms** | Next.js **1.65× faster** *(Turbopack incremental graph on 161-page app)* |

### 1.4 Bonus: Dinou `10.0.15` Standalone Compiled Executable (`dinou build:bun:pure:compile` → `./dist/server`)

*(Not a 1:1 Node.js runtime comparison against Next.js — demonstrates Dinou's built-in standalone compiled `Bun.serve` executable — no external Node.js or Bun installation or `node_modules` required to run it, serving prebuilt client/cache assets from `.dinou/` — run on the exact same droplet and `autocannon -c 200 -d 30` suite with `0` errors across all 12 routes; raw logs & JSONs in [`bench-bun-load.log`](./results_dinou_10.0.15_nextjs_16.5.1/bench-bun-load.log), [`bench-bun-memory.log`](./results_dinou_10.0.15_nextjs_16.5.1/bench-bun-memory.log), [`bun-load.json`](./results_dinou_10.0.15_nextjs_16.5.1/bun-load.json), and [`bun-memory.json`](./results_dinou_10.0.15_nextjs_16.5.1/bun-memory.json).)*

- **Memory:** **`87.4 MB` idle RSS · `262.7 MB` peak RSS · `213.5 MB` post-load** (`2.06×` less idle / `2.04×` less peak RAM than Dinou Node.js; `2.57×` less idle / `2.88×` less peak RAM than Next.js Node.js).

| Route | Type | Dinou `10.0.15` Bun Executable (`req/s` · TTFB · `p50` / `p99`) | vs. Dinou Node.js | vs. Next.js Node.js |
| --- | :---: | :---: | :---: | :---: |
| `/` | `ssg` | **`3,477.0 req/s`** · `0.93 ms` · `55` / `103 ms` | **2.07×** | **5.33×** |
| `/items/42` | `isr` | **`5,710.3 req/s`** · `0.61 ms` · `33` / `54 ms` | **2.00×** | **4.69×** |
| `/dashboard` | `ssr` | **`472.7 req/s`** · `3.07 ms` · `409` / `535 ms` | **1.42×** | **1.84×** |
| `/ppr` | `ppr` | **`730.2 req/s`** · `2.05 ms` · `279` / `333 ms` | **1.27×** | **2.58×** |
| `/messages` | `ssr` | **`627.0 req/s`** · `2.03 ms` · `310` / `366 ms` | **1.32×** | **2.28×** |
| `/rigorous/hs` | `hs` | **`4,161.8 req/s`** · `0.62 ms` · `45` / `74 ms` | **1.69×** | **3.42×** |
| `/rigorous/cache-slot` | `cache-slot` | **`317.7 req/s`** · `3.35 ms` · `626` / `892 ms` | **1.23×** | **1.51×** |
| `/rigorous/ppr` | `ppr-rigorous` | **`340.4 req/s`** · `2.34 ms` · `548` / `821 ms` | **1.37×** | **1.56×** |
| `/rigorous/ppr-cache-slot` | `ppr+slot` | **`297.9 req/s`** · `2.53 ms` · `605` / `1,267 ms` | **1.37×** | **1.74×** |
| `/rigorous/hs-cache-slot` | `hs+slot` | **`281.1 req/s`** · `3.67 ms` · `696` / `1,084 ms` | **1.24×** | **1.44×** |
| `/rigorous/hs-ppr` | `hs+ppr` | **`405.5 req/s`** · `2.36 ms` · `460` / `688 ms` | **1.35×** | **1.98×** |
| `/rigorous/triple` | `triple` | **`298.9 req/s`** · `2.67 ms` · `602` / `1,284 ms` | **1.33×** | **1.86×** |

> Every single route stays under **`1.29 s` `p99`** (max `1,284 ms` on `/rigorous/triple`) at `200` concurrent connections (`0` errors, `100% OK`). Full auto-generated Node.js report & SVG charts: **[`results_dinou_10.0.15_nextjs_16.5.1/REPORT.md`](./results_dinou_10.0.15_nextjs_16.5.1/REPORT.md)**

---

## 2. Guide to the Benchmark Reports (`report-*.md`)

All engineering reports, verification maps, root-cause audits, diagnostics, and methodology references live in the root of this repository:

| Report | Category | What It Covers |
| :--- | :--- | :--- |
| **[`results_dinou_10.0.15_nextjs_16.5.1/REPORT.md`](./results_dinou_10.0.15_nextjs_16.5.1/REPORT.md)** | **Official Results** | **Complete Auto-Generated Report (`Dinou 10.0.15` vs. `Next.js 16.5.1`):** Unmodified output of `scripts/report.mjs` combining all 100 droplet verification checks (`5` runs) with droplet production `load`, `build` (+ runtime breakdown), `bundle`, `dev-start` (+ first-visit), `hmr`, and `memory` JSON telemetry + `env.txt` (+ `diagnose-ppr.log` & Bun executable logs/JSONs). |
| **[`report-verify-structure.md`](./report-verify-structure.md)** | **Verification Map** | **Complete 100-Check `1:1 Parity` + 5-Check `Dinou-Core` Architecture (`#1–#105`):** Block-by-block catalog of every behavioral check in `scripts/verify.mjs`, CLI flags (`--runs`, `--checks`, `--dinou-core`), and scope rules. |
| **[`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md)** | **Root-Cause Audit** | **Source-Verified Analysis of All `35` Non-Passing Checks (`31` Det. + `3` `RC-14` Flaky + `1` Timing Flake) on Next.js `16.5.1`:** Maps every failure in `#1–#100` to `14` unique singular root causes (`RC-01` – `RC-14`), including `NEXT_PRIVATE_DEBUG_CACHE=1` traces of Next.js `16.5.x`'s `RC-14` route-cache poisoning race. |
| **[`report-3d-architecture.md`](./report-3d-architecture.md)** | **3D Architecture** | **Client-Addressable Isolation (`Dinou 10`) vs. Route-Coupled Server Caching (`Next.js 16`):** Compares both architectural models across the 3D Cube (`X: HS`, `Y: Cache-Slot`, `Z: PPR`), separates intentional API tradeoffs from concrete runtime bugs, and summarizes the empirical `10.0.15` vs. `16.5.1` tradeoffs (including dev DX & Bun standalone executable). |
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
| `dinou` | **10.0.15** (npm) |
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
│   ├── dinou/                             # Idiomatic Dinou app (dinou@10.0.15, official npm)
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
├── results_dinou_10.0.15_nextjs_16.5.1/   # Official archived JSON telemetry, logs, env.txt, REPORT.md & SVG charts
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

1. **Horizontal Segmentation (`layout.rsc` vs. `page.rsc`) & Lazy HTML Re-Composition.**
   - **Dinou** persists `layout.rsc` + `layout.metadata.json` independently from `page.rsc` + `metadata.json`. Calling `revalidateLayout(path)` regenerates only `layout.rsc`; on the next request to any static or PPR child route, Dinou detects `leafLayout.generatedAt > page.generatedAt` and lazily re-composes `index.html` / `shell.html` on demand (without eager `O(N)` child fan-out or re-executing the child's `page.tsx`).
   - **Next.js** (`cacheComponents: true`) caches segment computations via `"use cache"` + `cacheTag` / `cacheLife` and invalidates via `revalidatePath()` and `updateTag()`.
2. **Vertical Segmentation (`<DinouCacheSlot>` + `refreshSlot` vs. `"use cache"` + `updateTag`).**
   - **Dinou** provides `<DinouCacheSlot id="..." tags={[...]} revalidate={N}>` and a surgical client router primitive `refreshSlot(idOrTag, { fresh })` that fetches `/____rsc_slot____/:id` and reconciles only that slot's fiber subtree without re-rendering the enclosing page, layout, or PPR dynamic hole. On the server, `revalidateTag(slotTag)` refreshes static/PPR-shell hosts without re-executing `page.tsx` or `layout.tsx`, and evicts only `slots/<id>` for dynamic-hole slots (`inStaticShell: false`) to preserve static shell TTFB.
   - **Next.js** caches component subtrees via `"use cache"` functions/components with `cacheTag` and `cacheLife`. Refreshing a slot from the client requires a Server Action (`updateTag`) followed by a full-route `router.refresh()`.
3. **Partial Prerendering (`PPR`) & Static `<Suspense>` Collapse.**
   - **Dinou** enables PPR per-segment via `export const ppr = true` in `page_functions.ts` or `layout_functions.ts` (or globally in `dinou.config.*`). Inside `ppr = true` segments, `<Suspense>` boundaries wrapping `async` RSCs or accessing request context stream concurrently as PPR holes, while `noDynamic()` opts an `async` `<Suspense>` boundary into collapsing statically into `shell.html` at build time.
   - **Next.js** enables PPR globally via `cacheComponents: true`, collapsing `"use cache"` subtrees into the static shell and streaming `<Suspense>` subtrees that call `await connection()`, `await cookies()`, `await headers()`, or `await searchParams`.

---

## 8. License

MIT. The benchmark apps are demo implementations; frameworks belong to their respective authors.
