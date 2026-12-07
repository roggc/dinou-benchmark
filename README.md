# dinou-benchmark

Reproducible benchmark and E2E verification suite comparing **Dinou** (`dinou@10.0.13`, official npm package) and **Next.js** (`next@16.5.0`, `cacheComponents: true`, `reactCompiler: true`, `compress: false`) — pinned versions managed centrally in [`bench.config.mjs`](./bench.config.mjs) — running **the same application** (identical local data, identical React 19 components, identical CSS; `167` pages / `96` layouts / `551` source files in Dinou — incl. `238` separate `page_functions.ts`/`layout_functions.ts` files and `5` opt-in `static-export` routes — vs. `161` pages / `90` layouts / `314` source files in Next.js) across **12 production load routes** (`5` baseline + `7` vertices of the **3D Caching & Streaming Cube**) and **100 standard `1:1 Parity` E2E verification checks (`#1–#100`)** (plus `5` opt-in `Dinou-Core` infrastructure checks `#101–#105`).

---

## 1. Latest Official Results (`Dinou 10.0.13` vs. `Next.js 16.5.0`)

> [!IMPORTANT]
> **Authoritative Source of Truth ([`results_dinou_10.0.13_nextjs_16.5.0/`](./results_dinou_10.0.13_nextjs_16.5.0/)):**  
> All performance, build, startup, first-visit dev, HMR, bundle, memory, and 5-pass verification metrics were recorded on the same dedicated DigitalOcean CPU-Optimized droplet (**4 Dedicated Intel Xeon Platinum 8168 vCPUs / 8 GB RAM**, Ubuntu 24.04 LTS, **Node.js `v24.23.0` LTS**, commit `a831faeb`, provisioned via [`infra/droplet-setup.sh`](./infra/droplet-setup.sh)) across **`n = 5` independent passes** (`200` concurrent connections, `30s` per round, `5s` warmup, `60s` timeout, `Accept-Encoding: identity` + `compress: false` for exact uncompressed TTFB parity, **`0` errors across all 12 routes**). The raw, unmodified JSON telemetry, `bench.log`, `verify.log`, `env.txt`, `diagnose-ppr.log`, Bun standalone executable logs/JSONs (`bench-bun-*.log`, `bun-*.json`), `REPORT.md`, and SVG charts live in **[`results_dinou_10.0.13_nextjs_16.5.0/`](./results_dinou_10.0.13_nextjs_16.5.0/)**.

### 1.1 Standard `1:1 Parity` E2E Verification (`100` Checks × `5` Runs = `500` Executions / Framework)

| Framework | Version | Checks Passed (`5/5`) | Flaky Checks | Deterministic Failures (`0/5`) | Total Executions Passed | Status |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Dinou** | `10.0.13` | **100 / 100** | **0** | **0** | **`500 / 500` (`100.0%`)** | ✅ |
| **Next.js** | `16.5.0` | **67 / 100** | **2** (`#42` `1/5`, `#66` `3/5` — `RC-14`) | **31** | **`339 / 500` (`67.8%`)** | ⚠️ |

- Every single non-passing check in Next.js `16.5.0` (`31` deterministic + `2` timing-sensitive `RC-14` route-cache races on `#42` & `#66`; `0` harness timing flakes on the dedicated Linux droplet) is traced to its exact source file and line in [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) (`14` unique root causes: `RC-01` – `RC-14`).

### 1.2 Production Throughput, TTFB & Tail Latency — Node.js 1:1 (`12 / 12` Routes, `200` Conn × `30s` × `5` Rounds, `0` Errors)

| Route | Type | Dinou `10.0.13` (`req/s` · TTFB · `p50` / `p99`) | Next.js `16.5.0` (`req/s` · TTFB · `p50` / `p99`) | Dinou Throughput |
| --- | :---: | :---: | :---: | :---: |
| `/` | `ssg` | **`1,378.5 req/s`** · `1.44 ms` · `129` / `226 ms` | `660.7 req/s` · `2.03 ms` · `217` / `489 ms` | **2.09×** |
| `/items/42` | `isr` | **`1,763.2 req/s`** · `1.06 ms` · `104` / `181 ms` | `1,186.8 req/s` · `1.18 ms` · `144` / `216 ms` | **1.49×** |
| `/dashboard` | `ssr` | **`286.2 req/s`** · `4.02 ms` · `654` / `2,092 ms` | `258.3 req/s` · `6.20 ms` · `712` / `3,595 ms` | **1.11×** |
| `/ppr` | `ppr` | **`446.9 req/s`** · `2.58 ms` · `430` / `578 ms` | `279.7 req/s` · `2.26 ms` · `699` / `1,968 ms` | **1.60×** |
| `/messages` | `ssr` | **`381.3 req/s`** · `3.16 ms` · `499` / `2,476 ms` | `285.3 req/s` · `5.25 ms` · `670` / `2,944 ms` | **1.34×** |
| `/rigorous/hs` | `hs` | **`1,657.0 req/s`** · `1.00 ms` · `107` / `161 ms` | `1,284.2 req/s` · `1.04 ms` · `139` / `202 ms` | **1.29×** |
| `/rigorous/cache-slot` | `cache-slot` | **`237.4 req/s`** · `4.46 ms` · `349` / `5,480 ms` | `205.0 req/s` · `2.13 ms` · `754` / `12,267 ms` | **1.16×** |
| `/rigorous/ppr` | `ppr-rigorous` | **`237.6 req/s`** · `2.52 ms` · `620` / `10,946 ms` | `218.4 req/s` · `2.44 ms` · `843` / `7,237 ms` | **1.09×** |
| `/rigorous/ppr-cache-slot` | `ppr+slot` | **`208.1 req/s`** · `3.00 ms` · `398` / `5,899 ms` | `173.3 req/s` · `2.27 ms` · `1,047` / `9,711 ms` | **1.20×** |
| `/rigorous/hs-cache-slot` | `hs+slot` | **`208.2 req/s`** · `4.79 ms` · `369` / `6,326 ms` | `188.3 req/s` · `1.57 ms` · `812` / `13,740 ms` | **1.11×** |
| `/rigorous/hs-ppr` | `hs+ppr` | **`269.7 req/s`** · `2.82 ms` · `527` / `8,771 ms` | `203.2 req/s` · `2.29 ms` · `902` / `8,502 ms` | **1.33×** |
| `/rigorous/triple` | `triple` | **`209.2 req/s`** · `3.41 ms` · `404` / `6,207 ms` | `165.8 req/s` · `2.36 ms` · `1,081` / `10,881 ms` | **1.26×** |

> In our five observed runs ([`load.json`](./results_dinou_10.0.13_nextjs_16.5.0/load.json)), all `12 / 12` routes showed non-overlapping `min–max` throughput ranges (descriptive only, not confidence intervals), with narrow `9–11%` margins on `/rigorous/ppr`, `/dashboard`, and `/rigorous/hs-cache-slot`; Next.js posts lower unloaded TTFB on `/ppr` and the 6 non-static 3D Cube routes, lower `p99` on `/rigorous/ppr` and `/rigorous/hs-ppr`, and lower `p97.5` on `/dashboard` and `/rigorous/ppr`. Direct droplet instrumentation on `/rigorous/ppr` ([`diagnose-ppr.log`](./results_dinou_10.0.13_nextjs_16.5.0/diagnose-ppr.log)) recorded `0` requests `> 1s` inside Node.js across all 3 scenarios (`max 872–878 ms` at 200 connections, `Latest socket accepted at +25.421s`; `p99 = 319 ms` at `50` connections), suggesting much of the extreme `5–14 s` `p99` latency on both frameworks originates before requests enter Node's request-processing path during the initial 200-connection burst.

### 1.3 Build, Bundle, Memory & Dev Experience (`167` Dinou / `161` Next.js Pages)

| Metric | Dinou `10.0.13` | Next.js `16.5.0` | Comparison |
| --- | :---: | :---: | :--- |
| **Production build — cold (s, median)** | **15.85 s** | 25.57 s | Dinou **1.61× faster** *(clean build wiping `.dinou`/`.next`; warm cached rebuild in `verify.log`: Next.js `10.1 s` via `.next/cache` vs. Dinou `16.1 s`)* |
| **Output size — total build dir (MB)** | **35.4 MB** | 172.7 MB | Dinou **4.88× smaller** *(full `.dinou` vs `.next`)* |
| **Output size — runtime artifacts only (MB)** | **14.7 MB** | 80.4 MB | Dinou **5.48× smaller** *(excl. `.next/cache` `91.9 MB`, `.dinou/dist1` `16.0 MB`, `netlify`, `types`)* |
| **Client JS — Gzip (`42` vs `42` files)** | **121.1 KiB** | 238.2 KiB | Dinou **49.2% less (`1.97×`)** |
| **Client JS — Brotli (`42` vs `42` files)** | **105.8 KiB** | 205.6 KiB | Dinou **1.94× smaller** |
| **Idle RSS (MB, median)** | **186.2 MB** | 224.0 MB | Dinou **16.8% less RAM** |
| **Peak RSS under load (MB)** | **550.2 MB** | 691.6 MB | Dinou **20.4% less RAM** |
| **Dev cold start `/` (s, median)** | 6.69 s | **3.24 s** | Next.js **2.06× faster** *(lazy on-demand compile vs. Dinou eager compile)* |
| **Dev first visit `/items/42` (ms, median)** | **31 ms** | 1,285 ms | Dinou **41.5× faster** *(already compiled vs. Turbopack on-demand)* |
| **Dev first visit `/rigorous/triple` (ms, median)** | **76 ms** | 2,179 ms | Dinou **28.7× faster** *(already compiled vs. Turbopack on-demand)* |
| **HMR edit → DOM (ms, median)** | 531 ms | **320 ms** | Next.js **1.66× faster** *(Turbopack incremental graph on 161-page app)* |

### 1.4 Bonus: Dinou `10.0.13` Standalone Compiled Executable (`dinou build:bun:pure:compile` → `./dist/server`)

*(Not a 1:1 Node.js runtime comparison against Next.js — demonstrates Dinou's built-in standalone compiled `Bun.serve` executable — no external Node.js or Bun installation or `node_modules` required to run it, serving prebuilt client/cache assets from `.dinou/` — run on the exact same droplet and `autocannon -c 200 -d 30` suite with `0` errors across all 12 routes; raw logs & JSONs in [`bench-bun-load.log`](./results_dinou_10.0.13_nextjs_16.5.0/bench-bun-load.log), [`bench-bun-memory.log`](./results_dinou_10.0.13_nextjs_16.5.0/bench-bun-memory.log), [`bun-load.json`](./results_dinou_10.0.13_nextjs_16.5.0/bun-load.json), and [`bun-memory.json`](./results_dinou_10.0.13_nextjs_16.5.0/bun-memory.json).)*

- **Memory:** **`86.9 MB` idle RSS · `331.4 MB` peak RSS · `282.0 MB` post-load** (`2.14×` less idle / `1.66×` less peak RAM than Dinou Node.js; `2.58×` less idle / `2.09×` less peak RAM than Next.js Node.js).

| Route | Type | Dinou `10.0.13` Bun Executable (`req/s` · TTFB · `p50` / `p99`) | vs. Dinou Node.js | vs. Next.js Node.js |
| --- | :---: | :---: | :---: | :---: |
| `/` | `ssg` | **`3,965.3 req/s`** · `1.09 ms` · `45` / `90 ms` | **2.88×** | **6.00×** |
| `/items/42` | `isr` | **`4,136.4 req/s`** · `0.71 ms` · `42` / `83 ms` | **2.35×** | **3.49×** |
| `/dashboard` | `ssr` | **`384.5 req/s`** · `3.77 ms` · `495` / `725 ms` | **1.34×** | **1.49×** |
| `/ppr` | `ppr` | **`637.8 req/s`** · `1.83 ms` · `307` / `405 ms` | **1.43×** | **2.28×** |
| `/messages` | `ssr` | **`451.8 req/s`** · `2.41 ms` · `431` / `563 ms` | **1.18×** | **1.58×** |
| `/rigorous/hs` | `hs` | **`3,646.9 req/s`** · `0.73 ms` · `49` / `82 ms` | **2.20×** | **2.84×** |
| `/rigorous/cache-slot` | `cache-slot` | **`266.5 req/s`** · `3.86 ms` · `735` / `1,146 ms` | **1.12×** | **1.30×** |
| `/rigorous/ppr` | `ppr-rigorous` | **`304.8 req/s`** · `1.76 ms` · `635` / `909 ms` | **1.28×** | **1.40×** |
| `/rigorous/ppr-cache-slot` | `ppr+slot` | **`267.7 req/s`** · `2.25 ms` · `689` / `1,404 ms` | **1.29×** | **1.54×** |
| `/rigorous/hs-cache-slot` | `hs+slot` | **`231.2 req/s`** · `4.45 ms` · `843` / `1,323 ms` | **1.11×** | **1.23×** |
| `/rigorous/hs-ppr` | `hs+ppr` | **`345.7 req/s`** · `1.85 ms` · `561` / `812 ms` | **1.28×** | **1.70×** |
| `/rigorous/triple` | `triple` | **`263.9 req/s`** · `2.14 ms` · `706` / `1,430 ms` | **1.26×** | **1.59×** |

> Every single route stays under **`1.43 s` `p99`** at `200` concurrent connections (`0` errors, `100% OK`). Full auto-generated Node.js report & SVG charts: **[`results_dinou_10.0.13_nextjs_16.5.0/REPORT.md`](./results_dinou_10.0.13_nextjs_16.5.0/REPORT.md)**

---

## 2. Guide to the Benchmark Reports (`report-*.md`)

All engineering reports, verification maps, root-cause audits, diagnostics, and methodology references live in the root of this repository:

| Report | Category | What It Covers |
| :--- | :--- | :--- |
| **[`results_dinou_10.0.13_nextjs_16.5.0/REPORT.md`](./results_dinou_10.0.13_nextjs_16.5.0/REPORT.md)** | **Official Results** | **Complete Auto-Generated Report (`Dinou 10.0.13` vs. `Next.js 16.5.0`):** Unmodified output of `scripts/report.mjs` combining all 100 droplet verification checks (`5` runs) with droplet production `load`, `build` (+ runtime breakdown), `bundle`, `dev-start` (+ first-visit), `hmr`, and `memory` JSON telemetry + `env.txt` (+ `diagnose-ppr.log` & Bun executable logs/JSONs). |
| **[`report-verify-structure.md`](./report-verify-structure.md)** | **Verification Map** | **Complete 100-Check `1:1 Parity` + 5-Check `Dinou-Core` Architecture (`#1–#105`):** Block-by-block catalog of every behavioral check in `scripts/verify.mjs`, CLI flags (`--runs`, `--checks`, `--dinou-core`), and scope rules. |
| **[`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md)** | **Root-Cause Audit** | **Source-Verified Analysis of All `33` Non-Passing Checks (`31` Det. + `2` `RC-14` Flaky) on Next.js `16.5.0`:** Maps every failure in `#1–#100` to `14` unique singular root causes (`RC-01` – `RC-14`), including `NEXT_PRIVATE_DEBUG_CACHE=1` traces of Next.js `16.5.0`'s `RC-14` route-cache poisoning race. |
| **[`report-3d-architecture.md`](./report-3d-architecture.md)** | **3D Architecture** | **Client-Addressable Isolation (`Dinou 10`) vs. Route-Coupled Server Caching (`Next.js 16`):** Compares both architectural models across the 3D Cube (`X: HS`, `Y: Cache-Slot`, `Z: PPR`), separates intentional API tradeoffs from concrete runtime bugs, and summarizes the empirical `10.0.13` vs. `16.5.0` tradeoffs (including dev DX & Bun standalone executable). |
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
| `babel-plugin-react-compiler` | **1.0.0** (Next.js `reactCompiler: true`) |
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
│   ├── dinou/                             # Idiomatic Dinou app (dinou@10.0.13, official npm)
│   └── next/                              # Idiomatic Next.js app (next@16.5.0, cacheComponents + reactCompiler + compress: false)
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
├── results_dinou_10.0.13_nextjs_16.5.0/   # Official archived JSON telemetry, logs, env.txt, REPORT.md & SVG charts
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
