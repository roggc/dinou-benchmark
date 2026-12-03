# dinou-benchmark

Reproducible benchmark and E2E verification suite comparing **Dinou** (`dinou@10.0.11`, official npm package) and **Next.js** (`next@16.5.0`, `cacheComponents: true`, `reactCompiler: true`) — pinned versions managed centrally in [`bench.config.mjs`](./bench.config.mjs) — running **the exact same application** (identical local data, identical React 19 components, identical CSS, `167` pages / `96` layouts / `42` client JS chunks) across **12 production load routes** (`5` baseline + `7` vertices of the **3D Caching & Streaming Cube**) and **100 standard `1:1 Parity` E2E verification checks (`#1–#100`)** (plus `5` opt-in `Dinou-Core` infrastructure checks `#101–#105`).

---

## 1. Latest Official Results (`Dinou 10.0.11` vs. `Next.js 16.5.0`)

> [!IMPORTANT]
> **Authoritative Source of Truth ([`results_dinou_10.0.11_nextjs_16.5.0/`](./results_dinou_10.0.11_nextjs_16.5.0/)):**  
> All performance, build, startup, HMR, bundle, and memory metrics were recorded on a dedicated DigitalOcean CPU-Optimized droplet (**4 Dedicated Intel Xeon Platinum 8168 vCPUs / 8 GB RAM**, Ubuntu 24.04 LTS, **Node.js `v24.23.0` LTS**, provisioned via [`infra/droplet-setup.sh`](./infra/droplet-setup.sh)) across **`n = 5` independent passes** (`200` concurrent connections, `30s` per round, `5s` warmup, `60s` timeout, **`0` errors across all 12 routes**). Functional `1:1 Parity` verification (`100 checks × 5 runs = 500 executions/framework`) is hardware-independent. The raw, unmodified JSON telemetry, `bench.log`, `env.txt`, `REPORT.md`, and SVG charts live in **[`results_dinou_10.0.11_nextjs_16.5.0/`](./results_dinou_10.0.11_nextjs_16.5.0/)**.

### 1.1 Standard `1:1 Parity` E2E Verification (`100` Checks × `5` Runs = `500` Executions / Framework)

| Framework | Version | Checks Passed (`5/5`) | Flaky Checks | Deterministic Failures (`0/5`) | Total Executions Passed | Status |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Dinou** | `10.0.11` | **100 / 100** | **0** | **0** | **`500 / 500` (`100.0%`)** | ✅ |
| **Next.js** | `16.5.0` | **66 / 100** | **2** (`#66` `3/5`, `#78` `4/5`) | **32** | **`337 / 500` (`67.4%`)** | ⚠️ |

- Every single failure/flake in Next.js `16.5.0` (`32` deterministic + `2` timing-sensitive `16.5.0` route-cache races) is traced to its exact source file and line in [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) (`14` unique root causes: `RC-01` – `RC-14`).

### 1.2 Production Throughput, TTFB & Tail Latency (`12 / 12` Routes, `200` Conn × `30s` × `5` Rounds, `0` Errors)

| Route | Type | Dinou `10.0.11` (`req/s` · TTFB · `p50` / `p99`) | Next.js `16.5.0` (`req/s` · TTFB · `p50` / `p99`) | Dinou Throughput |
| --- | :---: | :---: | :---: | :---: |
| `/` | `ssg` | **`1,418.6 req/s`** · `1.45 ms` · `126` / `165 ms` | `681.0 req/s` · `6.68 ms` · `205` / `373 ms` | **2.08×** |
| `/items/42` | `isr` | **`1,633.2 req/s`** · `1.13 ms` · `110` / `146 ms` | `1,263.6 req/s` · `2.03 ms` · `142` / `199 ms` | **1.29×** |
| `/dashboard` | `ssr` | **`290.7 req/s`** · `3.77 ms` · `641` / `2,012 ms` | `258.0 req/s` · `6.64 ms` · `706` / `3,800 ms` | **1.13×** |
| `/ppr` | `ppr` | **`467.7 req/s`** · `2.79 ms` · `403` / `550 ms` | `285.7 req/s` · `2.50 ms` · `657` / `1,996 ms` | **1.64×** |
| `/messages` | `ssr` | **`389.0 req/s`** · `2.90 ms` · `491` / `2,248 ms` | `272.7 req/s` · `5.42 ms` · `688` / `3,313 ms` | **1.43×** |
| `/rigorous/hs` | `hs` | **`1,713.9 req/s`** · `0.95 ms` · `106` / `146 ms` | `1,288.8 req/s` · `1.92 ms` · `139` / `205 ms` | **1.33×** |
| `/rigorous/cache-slot` | `cache-slot` | **`245.3 req/s`** · `4.70 ms` · `354` / `5,209 ms` | `150.4 req/s` · `2.68 ms` · `898` / `17,720 ms` | **1.63×** |
| `/rigorous/ppr` | `ppr-rigorous` | **`241.4 req/s`** · `2.59 ms` · `668` / `10,486 ms` | `186.4 req/s` · `2.87 ms` · `994` / `9,975 ms` | **1.30×** |
| `/rigorous/ppr-cache-slot` | `ppr+slot` | **`214.3 req/s`** · `3.01 ms` · `397` / `6,222 ms` | `149.9 req/s` · `2.79 ms` · `1,214` / `12,333 ms` | **1.43×** |
| `/rigorous/hs-cache-slot` | `hs+slot` | **`212.7 req/s`** · `4.52 ms` · `366` / `6,202 ms` | `102.7 req/s` · `3.49 ms` · `1,093` / `19,916 ms` | **2.07×** |
| `/rigorous/hs-ppr` | `hs+ppr` | **`274.7 req/s`** · `2.71 ms` · `541` / `8,639 ms` | `152.7 req/s` · `3.14 ms` · `1,099` / `13,976 ms` | **1.80×** |
| `/rigorous/triple` | `triple` | **`221.4 req/s`** · `3.22 ms` · `386` / `5,854 ms` | `115.2 req/s` · `3.02 ms` · `1,375` / `17,527 ms` | **1.92×** |

### 1.3 Build, Bundle, Memory & Dev Experience (`167` Pages / `96` Layouts / `551` Source Files)

| Metric | Dinou `10.0.11` | Next.js `16.5.0` | Comparison |
| --- | :---: | :---: | :--- |
| **Production build (s, median)** | **15.68 s** | 26.00 s | Dinou **1.66× faster** |
| **Output size on disk (MB)** | **35.3 MB** | 173.6 MB | Dinou **4.92× smaller** |
| **Client JS — Gzip (`42` vs `42` files)** | **120.9 KiB** | 238.2 KiB | Dinou **1.97× smaller** |
| **Client JS — Brotli (`42` vs `42` files)** | **105.6 KiB** | 205.6 KiB | Dinou **1.95× smaller** |
| **Idle RSS (MB, median)** | **180.6 MB** | 224.5 MB | Dinou **19.6% less RAM** |
| **Peak RSS under load (MB)** | **549.7 MB** | 685.7 MB | Dinou **19.8% less RAM** |
| **Dev cold start (s, median)** | 6.15 s | **3.21 s** | Next.js **1.92× faster** *(lazy on-demand route compile vs. Dinou eager full-app compile)* |
| **HMR edit → DOM (ms, median)** | 552 ms | **334 ms** | Next.js **1.65× faster** *(Turbopack incremental graph on 167-page app)* |

> Full auto-generated report & SVG charts: **[`results_dinou_10.0.11_nextjs_16.5.0/REPORT.md`](./results_dinou_10.0.11_nextjs_16.5.0/REPORT.md)**

---

## 2. Guide to the Benchmark Reports (`report-*.md`)

All engineering reports, verification maps, root-cause audits, diagnostics, and methodology references live in the root of this repository:

| Report | Category | What It Covers |
| :--- | :--- | :--- |
| **[`results_dinou_10.0.11_nextjs_16.5.0/REPORT.md`](./results_dinou_10.0.11_nextjs_16.5.0/REPORT.md)** | **Official Results** | **Complete Auto-Generated Report (`Dinou 10.0.11` vs. `Next.js 16.5.0`):** Unmodified output of `scripts/report.mjs` combining all 100 verification checks (`5` runs) with droplet production `load`, `build`, `bundle`, `dev-start`, `hmr`, and `memory` JSON telemetry + `env.txt`. |
| **[`report-verify-structure.md`](./report-verify-structure.md)** | **Verification Map** | **Complete 100-Check `1:1 Parity` + 5-Check `Dinou-Core` Architecture (`#1–#105`):** Block-by-block catalog of every behavioral check in `scripts/verify.mjs`, CLI flags (`--runs`, `--checks`, `--dinou-core`), and scope rules. |
| **[`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md)** | **Root-Cause Audit** | **Source-Verified Analysis of All `34` Non-Passing Checks (`32` Det. + `2` Flaky) on Next.js `16.5.0`:** Maps every failure in `#1–#100` to `14` unique singular root causes (`RC-01` – `RC-14`), including `NEXT_PRIVATE_DEBUG_CACHE=1` traces of Next.js `16.5.0`'s `RC-14` route-cache poisoning regression. |
| **[`report-3d-architecture.md`](./report-3d-architecture.md)** | **3D Architecture** | **True End-to-End Orthogonal 3D Caching (`Dinou 10`) vs. Server-Only Coupled 2.5D Caching (`Next.js 16`):** Explains the 3D Caching & Streaming Cube (`X: HS`, `Y: Cache-Slot`, `Z: PPR`) across Server, Network, and Client with `10.0.11` vs. `16.5.0` proof. |
| **[`report-bench-structure.md`](./report-bench-structure.md)** | **Methodology & Pipeline** | **8-Phase Benchmark Architecture, Measurement Rules & Reproduction Guide:** Details each script in `scripts/`, hardware-independent vs. hardware-dependent metrics, statistical aggregation (`n = 5` medians, `p97.5` upper bound, unloaded TTFB), and reproduction commands. |
| **[`report-infra.md`](./report-infra.md)** | **Infrastructure & OS** | **Hardware Sizing, Storage Tier, OS Scheduling & Droplet Fingerprint:** Explains why 4 Dedicated Intel Xeon vCPUs / 8 GB RAM (`0%` steal time) without `taskset` is optimal, and archives the verified `sfo2` / Node `v24.23.0` droplet fingerprint (`env.txt`). |
| **[`report-timeouts-diagnosis.md`](./report-timeouts-diagnosis.md)** | **Diagnostics (Part 2)** | **Forensic Timeout Diagnosis on CPU-Bound 3D Routes (`timeout = 30s → 60s`):** Historical Run 1 → Run 2 Linux `epoll`, Grafana `k6`, and `autocannon` (`lib/run.js`) telemetry explaining keep-alive socket monopolization and why `timeout = 2 × duration` (`60s`) eliminates teardown timeouts (`0` errors). |
| **[`report-timeouts-diagnosis-for-dumbs.md`](./report-timeouts-diagnosis-for-dumbs.md)** | **Diagnostics (Plain English)** | **Plain-English Visual Guide ("For Humans"):** Analogy-driven companion to `report-timeouts-diagnosis.md` using the single-cashier store and two-stopwatch model without kernel jargon. |
| **[`report-deep-dive-investigation.md`](./report-deep-dive-investigation.md)** | **Diagnostics (Part 1)** | **Foundational Socket-Backlog & Event-Loop Investigation on Route `/` (`timeout = 10s → 30s`):** Historical Phase I `nstat`, `server.on("connection")`, Little's Law (`W = L / λ`), and `k6` payload analysis (`~28 KB/req` vs. `~73 KB/req`). |

> **Historical Archives (`previous/`):** Earlier `Dinou 9.0.3` vs. `Next.js 16.4.3` Run 1 & Run 2 raw telemetry (`results_run1/`, `results_run2/`) and version-specific reports (`report-run1-results.md`, `report-run2-results.md`, `report-run1-run2-comparison.md`, `report-verify.md`) are preserved untouched inside [`previous/`](./previous/).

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
| `dinou` | **10.0.11** (npm) |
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
│   ├── dinou/                             # Idiomatic Dinou app (dinou@10.0.11, official npm)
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
├── results_dinou_10.0.11_nextjs_16.5.0/   # Official archived JSON telemetry, logs, env.txt, REPORT.md & SVG charts
├── previous/                              # Historical Dinou 9.0.3 vs Next.js 16.4.3 Run 1/2 archives & reports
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
   - **Dinou** persists `layout.rsc` + `layout.metadata.json` independently from `page.rsc` + `metadata.json`. Calling `revalidateLayout(path)` regenerates only `layout.rsc`; on the next request to any static or PPR child route, Dinou detects `leafLayout.generatedAt > page.generatedAt` and lazily re-composes `index.html` / `shell.html` in `O(1)` without re-executing the child's `page.tsx`.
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
