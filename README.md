# dinou-benchmark

Reproducible benchmark and E2E verification suite comparing **Dinou** (`dinou@10.0.12`, official npm package) and **Next.js** (`next@16.5.0`, `cacheComponents: true`, `reactCompiler: true`) — pinned versions managed centrally in [`bench.config.mjs`](./bench.config.mjs) — running **the exact same application** (identical local data, identical React 19 components, identical CSS, `167` pages / `96` layouts) across **12 production load routes** (`5` baseline + `7` vertices of the **3D Caching & Streaming Cube**) and **100 standard `1:1 Parity` E2E verification checks (`#1–#100`)** (plus `5` opt-in `Dinou-Core` infrastructure checks `#101–#105`).

---

## 1. Latest Official Results (`Dinou 10.0.12` vs. `Next.js 16.5.0`)

> [!IMPORTANT]
> **Authoritative Source of Truth ([`results_dinou_10.0.12_nextjs_16.5.0/`](./results_dinou_10.0.12_nextjs_16.5.0/)):**  
> All performance, build, startup, HMR, bundle, and memory metrics were recorded on a dedicated DigitalOcean CPU-Optimized droplet (**4 Dedicated Intel Xeon Platinum 8168 vCPUs / 8 GB RAM**, Ubuntu 24.04 LTS, **Node.js `v24.23.0` LTS**, commit `35569a0e`, provisioned via [`infra/droplet-setup.sh`](./infra/droplet-setup.sh)) across **`n = 5` independent passes** (`200` concurrent connections, `30s` per round, `5s` warmup, `60s` timeout, **`0` errors across all 12 routes**). Functional `1:1 Parity` verification (`100 checks × 5 runs = 500 executions/framework`) asserts functional invariants rather than throughput/latency (deterministic checks are hardware-independent, while timing-sensitive concurrency/streaming checks such as `#70` can vary slightly with CPU/I/O scheduling). The raw, unmodified JSON telemetry, `bench.log`, `env.txt`, `diagnose-ppr.log`, Bun standalone binary logs (`bench-bun-load.log`, `bench-bun-memory.log`), `REPORT.md`, and SVG charts live in **[`results_dinou_10.0.12_nextjs_16.5.0/`](./results_dinou_10.0.12_nextjs_16.5.0/)**.

### 1.1 Standard `1:1 Parity` E2E Verification (`100` Checks × `5` Runs = `500` Executions / Framework)

| Framework | Version | Checks Passed (`5/5`) | Flaky Checks | Deterministic Failures (`0/5`) | Total Executions Passed | Status |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Dinou** | `10.0.12` | **100 / 100** | **0** | **0** | **`500 / 500` (`100.0%`)** | ✅ |
| **Next.js** | `16.5.0` | **66 / 100** | **1** (`#70` `4/5`, timing flake) | **33** | **`334 / 500` (`66.8%`)** | ⚠️ |

- Every single deterministic failure in Next.js `16.5.0` (`33` deterministic + `1` non-Next.js scheduling flake on `#70`) is traced to its exact source file and line in [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) (`14` unique root causes: `RC-01` – `RC-14`).

### 1.2 Production Throughput, TTFB & Tail Latency — Node.js 1:1 (`12 / 12` Routes, `200` Conn × `30s` × `5` Rounds, `0` Errors)

| Route | Type | Dinou `10.0.12` (`req/s` · TTFB · `p50` / `p99`) | Next.js `16.5.0` (`req/s` · TTFB · `p50` / `p99`) | Dinou Throughput |
| --- | :---: | :---: | :---: | :---: |
| `/` | `ssg` | **`1,422.4 req/s`** · `1.54 ms` · `126` / `183 ms` | `688.9 req/s` · `7.90 ms` · `208` / `387 ms` | **2.06×** |
| `/items/42` | `isr` | **`1,760.1 req/s`** · `1.16 ms` · `103` / `173 ms` | `1,086.4 req/s` · `2.17 ms` · `162` / `202 ms` | **1.62×** |
| `/dashboard` | `ssr` | **`288.8 req/s`** · `3.93 ms` · `646` / `2,416 ms` | `253.5 req/s` · `6.85 ms` · `758` / `3,566 ms` | **1.14×** |
| `/ppr` | `ppr` | **`472.3 req/s`** · `2.71 ms` · `403` / `562 ms` | `285.7 req/s` · `2.50 ms` · `664` / `1,744 ms` | **1.65×** |
| `/messages` | `ssr` | **`377.9 req/s`** · `2.97 ms` · `500` / `2,529 ms` | `278.7 req/s` · `5.55 ms` · `682` / `3,221 ms` | **1.36×** |
| `/rigorous/hs` | `hs` | **`1,730.4 req/s`** · `1.07 ms` · `103` / `147 ms` | `1,269.3 req/s` · `1.88 ms` · `141` / `203 ms` | **1.36×** |
| `/rigorous/cache-slot` | `cache-slot` | **`239.2 req/s`** · `4.38 ms` · `350` / `5,157 ms` | `190.0 req/s` · `2.56 ms` · `785` / `13,716 ms` | **1.26×** |
| `/rigorous/ppr` | `ppr-rigorous` | **`238.1 req/s`** · `2.64 ms` · `634` / `10,371 ms` | `219.5 req/s` · `2.65 ms` · `846` / `7,492 ms` | `~1.08×` *(near parity)* |
| `/rigorous/ppr-cache-slot` | `ppr+slot` | **`205.9 req/s`** · `2.80 ms` · `412` / `6,215 ms` | `168.0 req/s` · `2.51 ms` · `1,072` / `10,484 ms` | **1.23×** |
| `/rigorous/hs-cache-slot` | `hs+slot` | **`212.5 req/s`** · `4.68 ms` · `372` / `6,269 ms` | `190.0 req/s` · `2.24 ms` · `811` / `14,324 ms` | **1.12×** |
| `/rigorous/hs-ppr` | `hs+ppr` | **`270.7 req/s`** · `2.64 ms` · `488` / `9,339 ms` | `203.2 req/s` · `2.55 ms` · `902` / `8,478 ms` | **1.33×** |
| `/rigorous/triple` | `triple` | **`217.7 req/s`** · `3.12 ms` · `396` / `6,256 ms` | `163.0 req/s` · `2.65 ms` · `1,103` / `10,940 ms` | **1.34×** |

> Across the 5 rounds ([`load.json`](./results_dinou_10.0.12_nextjs_16.5.0/load.json)), `11 / 12` routes have non-overlapping `[min–max]` `req/s` intervals, while `/rigorous/ppr` (`222–245` vs. `203–224 req/s`) overlaps slightly (with Next.js posting lower `p99` on `/rigorous/ppr` and `/rigorous/hs-ppr`). Direct droplet socket instrumentation on `/rigorous/ppr` ([`diagnose-ppr.log`](./results_dinou_10.0.12_nextjs_16.5.0/diagnose-ppr.log)) confirms `0` requests `> 1s` inside Node.js (`max 996 ms` at 200 connections, `Latest socket accepted at +26.286s`) and `p99 = 305 ms` / `241.94 req/s` at `50` connections — showing that the `5–14 s` `p99` tails on both frameworks under Node.js stem from Linux `accept()` queue waiting rather than slow server rendering.

### 1.3 Build, Bundle, Memory & Dev Experience (`167` Pages / `96` Layouts / `551` Source Files)

| Metric | Dinou `10.0.12` | Next.js `16.5.0` | Comparison |
| --- | :---: | :---: | :--- |
| **Production build (s, median)** | **15.67 s** | 25.82 s | Dinou **1.65× faster** |
| **Output size on disk (MB)** | **35.4 MB** | 173.3 MB | Dinou **4.90× smaller** |
| **Client JS — Gzip (`42` vs `42` files)** | **121.1 KiB** | 238.2 KiB | Dinou **1.97× smaller** |
| **Client JS — Brotli (`42` vs `42` files)** | **105.8 KiB** | 205.6 KiB | Dinou **1.94× smaller** |
| **Idle RSS (MB, median)** | **186.2 MB** | 224.9 MB | Dinou **17.2% less RAM** |
| **Peak RSS under load (MB)** | **568.4 MB** | 696.2 MB | Dinou **18.3% less RAM** |
| **Dev cold start (s, median)** | 6.42 s | **3.25 s** | Next.js **1.98× faster** *(lazy on-demand route compile vs. Dinou eager full-app compile)* |
| **HMR edit → DOM (ms, median)** | 555 ms | **345 ms** | Next.js **1.61× faster** *(Turbopack incremental graph on 167-page app)* |

### 1.4 Bonus: Dinou `10.0.12` Standalone Compiled Bun Binary (`dinou build:bun:pure:compile` → `./dist/server`)

*(Not a 1:1 Node.js runtime comparison against Next.js — demonstrates Dinou's built-in standalone native `Bun.serve` server binary — no `node_modules` or Node/Bun runtime required to run it, serving prebuilt client/cache assets from `.dinou/` — run on the exact same droplet and `autocannon -c 200 -d 30` suite with `0` errors across all 12 routes; raw logs in [`bench-bun-load.log`](./results_dinou_10.0.12_nextjs_16.5.0/bench-bun-load.log) and [`bench-bun-memory.log`](./results_dinou_10.0.12_nextjs_16.5.0/bench-bun-memory.log).)*

- **Memory:** **`89.0 MB` idle RSS · `294.4 MB` peak RSS · `274.8 MB` post-load** (`2.09×` less idle / `1.93×` less peak RAM than Dinou Node.js; `2.53×` less idle / `2.36×` less peak RAM than Next.js Node.js).

| Route | Type | Dinou `10.0.12` Bun Binary (`req/s` · TTFB · `p50` / `p99`) | vs. Dinou Node.js | vs. Next.js Node.js |
| --- | :---: | :---: | :---: | :---: |
| `/` | `ssg` | **`4,331.7 req/s`** · `1.05 ms` · `41` / `80 ms` | **3.05×** | **6.29×** |
| `/items/42` | `isr` | **`4,557.7 req/s`** · `0.76 ms` · `40` / `73 ms` | **2.59×** | **4.20×** |
| `/dashboard` | `ssr` | **`395.9 req/s`** · `3.87 ms` · `486` / `693 ms` | **1.37×** | **1.56×** |
| `/ppr` | `ppr` | **`664.3 req/s`** · `1.97 ms` · `289` / `371 ms` | **1.41×** | **2.33×** |
| `/messages` | `ssr` | **`476.6 req/s`** · `2.23 ms` · `401` / `521 ms` | **1.26×** | **1.71×** |
| `/rigorous/hs` | `hs` | **`3,984.3 req/s`** · `0.67 ms` · `47` / `75 ms` | **2.30×** | **3.14×** |
| `/rigorous/cache-slot` | `cache-slot` | **`277.1 req/s`** · `3.74 ms` · `702` / `1,088 ms` | **1.16×** | **1.46×** |
| `/rigorous/ppr` | `ppr-rigorous` | **`319.8 req/s`** · `1.94 ms` · `583` / `876 ms` | **1.34×** | **1.46×** |
| `/rigorous/ppr-cache-slot` | `ppr+slot` | **`275.2 req/s`** · `1.98 ms` · `663` / `1,355 ms` | **1.34×** | **1.64×** |
| `/rigorous/hs-cache-slot` | `hs+slot` | **`247.4 req/s`** · `3.92 ms` · `789` / `1,226 ms` | **1.16×** | **1.30×** |
| `/rigorous/hs-ppr` | `hs+ppr` | **`369.1 req/s`** · `1.73 ms` · `497` / `794 ms` | **1.36×** | **1.82×** |
| `/rigorous/triple` | `triple` | **`278.9 req/s`** · `1.72 ms` · `657` / `1,389 ms` | **1.28×** | **1.71×** |

> Every single route stays under **`1.39 s` `p99`** at `200` concurrent connections (`0` errors, `100% OK`). Full auto-generated Node.js report & SVG charts: **[`results_dinou_10.0.12_nextjs_16.5.0/REPORT.md`](./results_dinou_10.0.12_nextjs_16.5.0/REPORT.md)**

---

## 2. Guide to the Benchmark Reports (`report-*.md`)

All engineering reports, verification maps, root-cause audits, diagnostics, and methodology references live in the root of this repository:

| Report | Category | What It Covers |
| :--- | :--- | :--- |
| **[`results_dinou_10.0.12_nextjs_16.5.0/REPORT.md`](./results_dinou_10.0.12_nextjs_16.5.0/REPORT.md)** | **Official Results** | **Complete Auto-Generated Report (`Dinou 10.0.12` vs. `Next.js 16.5.0`):** Unmodified output of `scripts/report.mjs` combining all 100 verification checks (`5` runs) with droplet production `load`, `build`, `bundle`, `dev-start`, `hmr`, and `memory` JSON telemetry + `env.txt` (+ `diagnose-ppr.log` & Bun binary logs). |
| **[`report-verify-structure.md`](./report-verify-structure.md)** | **Verification Map** | **Complete 100-Check `1:1 Parity` + 5-Check `Dinou-Core` Architecture (`#1–#105`):** Block-by-block catalog of every behavioral check in `scripts/verify.mjs`, CLI flags (`--runs`, `--checks`, `--dinou-core`), and scope rules. |
| **[`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md)** | **Root-Cause Audit** | **Source-Verified Analysis of All `33` Deterministic Failures (+ `1` Timing Flake `#70`) on Next.js `16.5.0`:** Maps every failure in `#1–#100` to `14` unique singular root causes (`RC-01` – `RC-14`), including `NEXT_PRIVATE_DEBUG_CACHE=1` traces of Next.js `16.5.0`'s `RC-14` route-cache poisoning regression. |
| **[`report-3d-architecture.md`](./report-3d-architecture.md)** | **3D Architecture** | **Client-Addressable Isolation (`Dinou 10`) vs. Route-Coupled Server Caching (`Next.js 16`):** Compares both architectural models across the 3D Cube (`X: HS`, `Y: Cache-Slot`, `Z: PPR`), separates intentional API tradeoffs from objective bugs, and summarizes the empirical `10.0.12` vs. `16.5.0` tradeoffs (including dev DX & Bun standalone binary). |
| **[`report-bench-structure.md`](./report-bench-structure.md)** | **Methodology & Pipeline** | **8-Phase Benchmark Architecture, Measurement Rules & Reproduction Guide:** Details each script in `scripts/`, hardware-independent vs. hardware-dependent metrics, statistical aggregation (`n = 5` medians, `p97.5` upper bound, unloaded TTFB), and reproduction commands. |
| **[`report-infra.md`](./report-infra.md)** | **Infrastructure & OS** | **Hardware Sizing, Storage Tier, OS Scheduling & Droplet Fingerprint:** Explains why 4 Dedicated Intel Xeon vCPUs / 8 GB RAM (`0%` steal time) without `taskset` is optimal, and archives the verified `sfo2` / Node `v24.23.0` droplet fingerprint (`env.txt`). |
| **[`report-timeouts-diagnosis.md`](./report-timeouts-diagnosis.md)** | **Diagnostics (Part 2)** | **Forensic Timeout Diagnosis on CPU-Bound 3D Routes (`timeout = 30s → 60s` + `/rigorous/ppr` Proof):** Linux `epoll`, Grafana `k6`, `autocannon` (`lib/run.js`), and direct `diagnose-ppr.log` telemetry explaining keep-alive socket monopolization and why `timeout = 2 × duration` (`60s`) eliminates teardown timeouts (`0` errors). |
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
| `dinou` | **10.0.12** (npm) |
| `next` | **16.5.0** (npm) |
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
│   ├── dinou/                             # Idiomatic Dinou app (dinou@10.0.12, official npm)
│   └── next/                              # Idiomatic Next.js app (next@16.5.0, cacheComponents + reactCompiler)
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
├── results_dinou_10.0.12_nextjs_16.5.0/   # Official archived JSON telemetry, logs, env.txt, REPORT.md & SVG charts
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
