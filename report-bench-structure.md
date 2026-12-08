# Benchmark Architecture & Pipeline Reference (`dinou-benchmark`)

**Updated:** December 8, 2026  
**Benchmark Repository:** `dinou-benchmark` (`master` branch)  
**Pipeline Orchestrator:** `scripts/bench.mjs` (`pnpm bench`)  
**Companion Reports:** [`results_dinou_10.1.0_nextjs_16.5.1/REPORT.md`](./results_dinou_10.1.0_nextjs_16.5.1/REPORT.md) *(Current Official Results)* · [`report-verify-structure.md`](./report-verify-structure.md) · [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md) · [`report-3d-architecture.md`](./report-3d-architecture.md) · [`report-infra.md`](./report-infra.md) · [`report-timeouts-diagnosis.md`](./report-timeouts-diagnosis.md) · [`report-timeouts-diagnosis-for-dumbs.md`](./report-timeouts-diagnosis-for-dumbs.md) · [`report-deep-dive-investigation.md`](./report-deep-dive-investigation.md)

---

## 1. Overview of the 8-Phase Benchmark Pipeline

The `dinou-benchmark` suite is orchestrated by `scripts/bench.mjs` (`pnpm bench`) and consists of **8 sequential benchmark phases** (plus **2 auxiliary maintenance utilities**). Each phase executes against the configured application targets (`apps/dinou` and `apps/next`, pinned centrally in [`bench.config.mjs`](./bench.config.mjs) to `dinou@10.1.0` and `next@16.5.1`), writes structured telemetry to `results/*.json`, and feeds into the automated report and SVG chart generator (`scripts/report.mjs`).

| Order | Phase / Script | NPM / PNPM Command | What It Measures & Verifies | Machine / Hardware Dependent? |
| :-: | :--- | :--- | :--- | :---: |
| **1** | **Dev Server Cold Start & First Visit** (`scripts/dev-start.mjs`) | `pnpm bench:dev` | Deletes `.dinou` / `.next` before every pass for a true cold cache, launches `pnpm run dev` (`NODE_ENV=development`) `5` times (`DEV_RUNS=5`), and measures:<br>• **Cold start `/` (s):** elapsed time from process spawn until `/` responds `200 OK`.<br>• **Cold first visits (ms):** uncached first-request latency on `/items/42` (`0 ms` artificial sleep) and `/rigorous/triple` (`25 ms` sleep) right after `/` responds, capturing eager vs. lazy dev route compilation.<br>Saves results to `results/dev-start.json`. | **Yes** (CPU / Disk I/O) |
| **2** | **HMR (Hot Module Replacement)** (`scripts/hmr.mjs`) | `pnpm bench:hmr` | Starts `pnpm run dev`, launches headless Chromium via Playwright on `/`, edits `page.tsx` on disk (`HMR_MARKER_*`), and measures the exact millisecond latency until the updated text appears in the live browser DOM without a page reload (`HMR_RUNS=5`).<br>Saves results to `results/hmr.json`. | **Yes** (CPU / OS FS Watcher) |
| **3** | **Production Build** (`scripts/build.mjs`) | `pnpm bench:build` | Deletes `.dinou` / `.next` (`rm -rf`), executes `pnpm run build` multiple times (`BUILD_RUNS`, default `5`), and measures:<br>• **Cold production build wall-clock time** (median in seconds; note that warm incremental rebuilds with `.next/cache` persisted — as seen in `verify.log` — drop Next.js to `~10.2 s`, whereas Dinou has no incremental build cache and always performs a clean `~15.8–15.9 s` build).<br>• **Total on-disk output directory size** (`.dinou` vs. `.next` in MB) **plus a per-subdirectory breakdown (`outputBreakdown`) and runtime-only size (`runtimeOutputBytes`)** excluding build caches and intermediate/target-only artifacts (`.next/cache`, `types`, `diagnostics`, `trace*`, `turbopack`; `.dinou/dist1`, `netlify`, `routes`, `types`, `deps-client-cache.json`).<br>Leaves a clean production build on disk for all subsequent phases and saves results to `results/build.json`. | **Build Time: Yes** (CPU / Disk I/O)<br>**Output Size: No** *(Deterministic)* |
| **4** | **Functional & 3D Cube Verification** (`scripts/verify.mjs`) | `pnpm bench:verify` | Executes the standard **100-check `1:1 Parity` (`#1–#100`) Playwright & HTTP verification suite** covering the 5 baseline rendering modes (`SSG`, `ISR`, `Dynamic SSR`, `PPR`, `Server Actions`), all **7 vertices of the 3D Caching & Streaming Cube** (`HS`, `Cache-Slot`, `PPR`, pairwise synergies, Triple Synergy, asymmetric chains, TTL/revalidation matrices, parallel routes, route groups, encoded params), and **production hardening** (CSRF/security, React 19 Server Functions, concurrency isolation, env isolation, React Compiler, LRU soak, `SIGTERM`/compression, `ETag`/`OPTIONS`, `use(promise)`, `React.lazy`, middleware auth gate, skew/fuzzing/SSE, and strict per-request CSP `nonce`).<br>Supports `--runs=N` for multi-run determinism testing (plus opt-in `--dinou-core=only\|all` for 5 extra Dinou-Core checks `#101–#105` that never overwrite `results/verify.json`). Saves results to `results/verify.json` and is documented in [`report-verify-structure.md`](./report-verify-structure.md) and [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md). | **No** *(100% Hardware-Agnostic)* |
| **5** | **Client JavaScript Bundle** (`scripts/bundle.mjs`) | `pnpm bench:bundle` | Walks the compiled build output (`/.dinou/dist3/` for Dinou, `/.next/static/` for Next.js — strictly excluding server bundles and `.next/build/chunks/`), filters exclusively for client-side `.js` assets downloaded by the browser, and computes:<br>• **Total number of client JS files**.<br>• **Total payload size in Raw bytes, Gzip (level 9), and Brotli (quality 11)**.<br>• Top 5 largest client JS chunks.<br>Saves results to `results/bundle.json`. | **No** *(100% Deterministic & Machine-Independent)* |
| **6** | **Production Load, Throughput & Latency** (`scripts/load.mjs`) | `pnpm bench:load` | Starts the production server (`pnpm run start`, uncompressed HTTP parity with `compress: false` in `next.config.mjs`) and benchmarks all **12 routes** defined in `bench.config.mjs` (the 5 baseline routes + the 7 routes of the 3D Caching Cube) using `autocannon` (`200` concurrent connections, `5s` warmup, `5` runs of `30s` each, `60s` timeout), recording per route:<br>• **TTFB** (median and `p95` across `30` sequential `Accept-Encoding: identity` probes).<br>• **Throughput (`req/s`)** (median, min, max).<br>• **Latency under load** (`p50`, `p97.5`, `p99`) and error rate (`%`).<br>Saves results to `results/load.json`. | **Yes** (CPU / Local Network Stack) |
| **7** | **Server Memory Footprint (RAM)** (`scripts/memory.mjs`) | `pnpm bench:memory` | Starts the production server (`pnpm run start`) and samples the full process-tree memory footprint (`ps -eo pid,ppid,rss` / `/proc/<pid>/status` `VmRSS` on Linux or `WorkingSet64` via `scripts/win-rss.ps1` on Windows):<br>• **Idle RSS (MB):** Median of `5` samples taken 3 seconds after server startup.<br>• **Peak RSS (MB):** Maximum memory consumption sampled every `400 ms` while sustaining a `200`-connection, `30s` `autocannon` load burst on `/dashboard` (plus post-load settled RSS `afterLoadBytes`).<br>Saves results to `results/memory.json`. | **Yes** (OS / Process Allocator) |
| **8** | **Automated Report & SVG Charts** (`scripts/report.mjs`) | `pnpm bench:report` | Reads all JSON files in `results/` (or a custom directory via `--dir=<dir>`, such as `results_dinou_10.1.0_nextjs_16.5.1`) and generates the consolidated markdown report (`REPORT.md`, including the numbered `#1`–`#100` verification breakdown table) and comparative SVG visualizations (`charts.svg`, `ttfb.svg`, `bundle.svg`). | — |

> [!IMPORTANT]
> **Why `dev-start` and `hmr` Precede `build`, `bundle`, `load`, and `memory`:** Running `pnpm run dev` (`dinou dev` / `next dev`) writes development build artifacts into `.dinou` / `.next`. Executing `dev-start` and `hmr` **first**, followed by `build` (which wipes `.dinou` and `.next` clean before compiling), guarantees that `verify`, `bundle`, `load`, and `memory` always operate against an untouched production build.

---

## 2. Auxiliary Maintenance & Data Synchronization Scripts

In addition to the 8 measurement phases, two utility scripts maintain deterministic parity across all compared frameworks:

1. **`scripts/sync-shared.mjs` (`pnpm shared`):**
   - Synchronizes framework versions from `bench.config.mjs` into `shared/lib/versions.ts`, `apps/*/package.json`, and `README.md`, and copies shared React components, rigorous client probes, deterministic state helpers, static data (`items.json`, `messages.json`), and `global.css` from `shared/` into `apps/dinou` and `apps/next`.
   - Verifies via SHA-256 checksums that all shared files are byte-for-byte identical across all benchmarked applications.
2. **`scripts/reset-data.mjs` (`pnpm bench:reset-data`):**
   - Restores `data/messages.json` inside each app to its initial clean snapshot from `shared/data/messages.json` after mutation tests.

---

## 3. Classification: Hardware-Independent vs. Hardware-Dependent Metrics

A key methodological distinction in `dinou-benchmark` is separating **structural/functional metrics** (which are invariant across machines) from **runtime performance metrics** (which depend on the host CPU, RAM, and OS):

### 3.1 Hardware-Independent (Deterministic & Directly Publishable from Any Machine)
1. **Functional & 3D Architectural Verification (`scripts/verify.mjs` → [`report-verify-structure.md`](./report-verify-structure.md) & [`report-reasons-nextjs-fails.md`](./report-reasons-nextjs-fails.md)):**
   - Evaluates deterministic architectural invariants (`100% ✅ PASS` vs. `❌ FAIL` / `⚠️ FLAKY`), cache isolation, network request counts (`0` redundant layout/page fetches), sequence numbers (`100` vs. `999`), Last-Write-Wins concurrency guards, security/protocol invariants, strict CSP nonces, and React hydration integrity (`0` errors).
2. **Client JavaScript Bundle Weight (`scripts/bundle.mjs` → `results/bundle.json`):**
   - Measures the exact byte count (Raw, Gzip level 9, and Brotli quality 11) of the client-side JavaScript bundles emitted by each framework's production build.
3. **Compiled Build Output Disk Size (`scripts/build.mjs` → `outputBytes` & `runtimeOutputBytes` in `results/build.json`):**
   - Measures both the total on-disk footprint of `.dinou` vs. `.next` and the stripped runtime-artifacts-only footprint (with per-subdirectory breakdown).

### 3.2 Hardware-Dependent (Sensitive to Host CPU, Disk I/O, and OS Kernel)
1. **Production Build Time (`scripts/build.mjs` → `medianSeconds`):** Depends on CPU single/multi-core speed and filesystem I/O.
2. **Dev Server Cold Start (`scripts/dev-start.mjs`) & HMR Latency (`scripts/hmr.mjs`):** Depend on CPU speed, bundler startup, and OS filesystem watcher latency.
3. **HTTP Throughput (`req/s`), TTFB & Latency Percentiles (`scripts/load.mjs`):** Depend on CPU core count, clock speed, and OS loopback socket throughput (especially when `autocannon` and the server share the same machine vs. isolated load generators).
4. **Idle & Peak Server RAM (`scripts/memory.mjs`):** Depend on the operating system (Linux `VmRSS` vs. Windows `WorkingSet64`) and V8 heap sizing.

---

## 4. Passes, Connections, Statistical Aggregation & Environment Variables by Script

The table below details how many passes/runs each script performs by default, which environment variables or CLI flags control its execution, how each metric is aggregated (`median` vs. `peak` vs. deterministic read), and which scripts are influenced by `LOAD_CONNECTIONS`:

| Script | Default Passes / Samples | Environment Variable / CLI Flag | Statistical Aggregation in `REPORT.md` | Affected by `LOAD_CONNECTIONS`? |
| :--- | :---: | :--- | :--- | :---: |
| **`scripts/dev-start.mjs`** | **`5` cold passes** *(wiping `.dinou`/`.next`)* | `DEV_RUNS=5` *(env var)* | • **Dev cold start (`/`):** **Median** across `DEV_RUNS` (`medianSeconds`).<br>• **Cold first visit (`/items/42`, `/rigorous/triple`):** **Median** across `DEV_RUNS` (`firstVisits[].medianMs`). | **No** |
| **`scripts/hmr.mjs`** | **`5` passes** | `HMR_RUNS=5` *(env var)* | • **HMR edit → DOM:** **Median** across `HMR_RUNS` (`medianMs`). | **No** |
| **`scripts/build.mjs`** | **`5` passes** | `BUILD_RUNS=5` *(env var)* | • **Build time:** **Median** across `BUILD_RUNS` (`medianSeconds`).<br>• **Output size:** Exact byte count of `.dinou` / `.next` (total `outputBytes` + runtime-only `runtimeOutputBytes` + per-entry `outputBreakdown`). | **No** |
| **`scripts/verify.mjs`** | **`1` pass** *(or `N` via CLI)* | `--runs=5` *(CLI flag)*<br>`--dinou-core=only\|all` *(opt-in)* | • Per-check pass/fail rate across the 100 `1:1 Parity` checks (`100/100` vs. `66/100` + `2` flaky [`1` `RC-14` race-flaky `#42` `2/5` + `1` transient Playwright flake `#70` `4/5`] + `32` deterministic failures in `10.1.0` vs. `16.5.1`) and flaky check detection (`passedRuns < totalRuns`). | **No** |
| **`scripts/bundle.mjs`** | **`1` scan** | N/A *(100% deterministic)* | • Exact byte totals of client `.js` files in Raw, Gzip (level 9), and Brotli (quality 11). | **No** |
| **`scripts/load.mjs`** | **`5` rounds per route** *(+ `30` TTFB probes)* | `LOAD_RUNS=5`<br>`LOAD_DURATION=30`<br>`LOAD_CONNECTIONS=200`<br>`LOAD_WARMUP=5` *(env vars)* | • **TTFB (`p50` / `p95`):** Median and 95th percentile of `30` sequential `timedFetch` probes after warmup.<br>• **`req/s`, `p50`, `p99`:** **Median** across `LOAD_RUNS` rounds of `autocannon`. | **Yes** *(affects `req/s`, `p50`, `p99`, and `Errors`; TTFB probes are sequential)* |
| **`scripts/memory.mjs`** | **`1` server start** *(with `5` idle samples + `1` load burst)* | Uses `LOAD_CONNECTIONS=200` & `LOAD_DURATION=30` *(env vars)* | • **Idle RSS (MB, median):** **Median** of `5` RSS samples taken `400 ms` apart in idle state (`3s` after boot, before load).<br>• **Peak RSS under load (MB):** **Maximum** RSS sampled every `400 ms` during `1` `autocannon` burst on `/dashboard`. | **Idle RSS: No**<br>**Peak RSS: Yes** *(more concurrent connections increase simultaneous in-flight SSR streams)* |

---

## 5. Key Methodological Rules & Measurement Nuances (`scripts/load.mjs`)

- **Production Builds Only**: Both application targets (`dinou`, `next`) are measured in production mode (`build` + `start`), never in development mode (except during the dedicated `dev-start` and `hmr` DX phases).
- **`200` Connections, `30s` Duration, `5` Runs per Route**: All HTTP load metrics represent sustained high-concurrency traffic (`150 seconds` of recorded load per route per framework).
- **`5s` Warm-up at Full `200` Connections**: Executed prior to recording each route to warm up the V8 JIT compiler (TurboFan/Maglev), framework in-memory caches, and the Linux kernel page cache.
- **Percentile Calculation & `p95` (`p97.5` Upper Bound)**: Each published percentile (`p50`, `p95`, `p99`) represents the **median of that respective percentile across the 5 independent rounds** (minimum and maximum throughput values across the 5 rounds are also preserved in `results/load.json`). Because `autocannon` does not record an exact `p95` bucket in its default HDR histogram percentiles, reported `p95` entries in `load.json` and `REPORT.md` represent `autocannon`'s **`p97_5` (`p97.5`) upper bound** (`latency.p95 ?? latency.p97_5`).
- **Sequential TTFB (Unloaded, Uncompressed Parity & Orthogonal vs. Coupled Streaming Nuance):** `30` sequential `timedFetch` requests with `Accept-Encoding: identity` are sampled **without concurrent load (`c = 1`)** right between the `5s` warm-up and the 5 concurrent load rounds. Paired with `compress: false` in `apps/next/next.config.mjs` (matching Dinou's built-in uncompressed origin server), both TTFB probes and `autocannon` load runs measure pure uncompressed HTTP serving identically across both frameworks. This establishes baseline server processing time without event-loop queueing and must not be conflated with latency under 200-connection load. Note also two architectural streaming nuances on the `1s`-TTL routes: (1) on `/rigorous/cache-slot` and `/rigorous/hs-cache-slot`, Dinou's 3 axes are orthogonal/decoupled, so those non-PPR vertices run without PPR or `<Suspense>` and send the complete HTML in one shot after resolving slots in memory (`4.41–4.50 ms`), whereas Next.js 16's global `cacheComponents: true` couples `"use cache"` and PPR and requires `<Suspense>` around `connection()` and `expire < 300s` slots — automatically compiling them as partial `◐` PPR shells that flush early (`1.55–1.90 ms`) before streaming the rest; (2) on `/rigorous/ppr-cache-slot` and `/rigorous/triple`, both frameworks stream PPR shells, and Dinou serves the cached shell with background SWR on `1s`-TTL expiry, adding only a brief pre-flush `inspectSlotsFreshness` metadata check and causal pre-SWR shell snapshot before flushing `shell.html` (`2.65–3.00 ms` vs. `2.21–2.34 ms` in Next.js, which defers `expire < 300s` slots behind `<Suspense>`).
- **12/12 Inline RSC Parity & Static-HTML `ETag` Parity:** **Both** frameworks embed inline RSC Flight payloads inside all 12/12 initial HTML documents (`/` = `71.2 KB` in Dinou vs. `74.1 KB` in Next.js; `/items/42` = `7.8 KB` vs. `11.3 KB`; `/rigorous/hs` = `14.2 KB` vs. `18.2 KB`, `0` extra hydration RSC fetches on initial load) **and** emit `ETag` + conditional `304 Not Modified` on static/ISR HTML routes (`/`, `/items/42`, `/rigorous/hs`) by default. The implementation differs architecturally: Dinou `10.1.0` precomputes a weak `ETag` once when writing/hydrating each cached entry (`metadata.json` / `DINOU_ETAG`, `O(1)` per-request lookup, automatically skipped when CSP `nonce` or `Set-Cookie` is present), whereas Next.js `16.5.1` (`generateEtags: true`, `send-payload.js:65`) hashes the full HTML string per request with `fnv1a52`.
- **Keep-Alive Configuration**: `keepAliveTimeout` is configured to `65s` across all apps (with `headersTimeout` set to `66s` in Dinou; Next.js defaults `headersTimeout` to Node's `60s`), preventing premature server-side keep-alive socket closures during a `30s` round.
- **Autocannon Client Socket Timeout (`timeout = 60s` = `2 × duration` in Run 2 vs. `timeout = 30s` in Run 1)**: Setting `timeout = Math.max(60, durationSeconds * 2)` (`60s` for a `30s` test) prevents `autocannon`'s `40 ms` teardown race condition (`lib/run.js`) when `timeout === duration` (`30s === 30s` in Run 1), ensuring delayed initial-burst connections are recorded as tail latency (`p99` / `max`) rather than teardown-window timeout counters (see [`report-timeouts-diagnosis.md`](./report-timeouts-diagnosis.md)).
- **Zero Active Instrumentation**: No diagnostic hooks, probes, or request-logging listeners are active during official benchmark runs.

### 5.1 Evaluated Routes (5 Baseline + 7 Rigorous 3D Cube Routes)

| Route | Category / 3D Vertex | Implementation Details |
| :--- | :--- | :--- |
| **`/`** | Baseline SSG | 50 items list loaded from local JSON (`data/items.json`), statically pre-rendered at build time. |
| **`/items/42`** | Baseline ISR (`60s`) | Item detail view with `revalidate = 60` (`cacheLife({ revalidate: 60 })`), pre-rendered at build time and served from ISR cache. |
| **`/dashboard`** | Baseline Dynamic SSR | Uncached dynamic SSR shell + three parallel `<Suspense>` slots each awaiting a `200 ms` artificial delay (`await sleep(200)`). |
| **`/ppr`** | Baseline PPR | Static pre-rendered shell flushed immediately in the first chunk + one dynamic `200 ms` `<Suspense>` hole streamed in the same HTTP response. |
| **`/messages`** | Baseline SSR + Disk I/O | Dynamic SSR page reading a local JSON store via `fs.promises.readFile("data/messages.json")` on every request (no in-memory framework cache) + Server Function/Action form mutation. |
| **`/rigorous/hs`** | **1. Pure HS** | Multi-level segmented layouts (`L1`, `L2`, `reset_layout`, `no_layout`) + cached page (`revalidate = 3600`), testing independent layout vs. page caching and surgical revalidation. |
| **`/rigorous/cache-slot`** | **2. Pure Cache-Slot** | Uncached dynamic host layout & page (`revalidate = 0`) embedding **10 isolated `<DinouCacheSlot>` / `"use cache"` boundaries** (static, `1s` TTL, tagged, tag-only, and stampede slots). |
| **`/rigorous/ppr`** | **3. Pure Rigorous PPR** | Instant static PPR shell + static/dynamic/nested `<Suspense>` holes (`5–30 ms` delays) and XSS guard. |
| **`/rigorous/ppr-cache-slot`** | **4. Pairwise #1 (`PPR + Slot`)** | Instant static PPR shell + `<DinouCacheSlot>` / `"use cache"` inside both the static shell and streamed `<Suspense>` holes (`20–25 ms` delays, plus `1s` TTL slots). |
| **`/rigorous/hs-cache-slot`** | **5. Pairwise #2 (`HS + Slot`)** | Cached HS layout & page (`revalidate = 3600`, Non-PPR) embedding cached slots, `1s` TTL slots, and one uncached dynamic slot (`revalidate = 0`). |
| **`/rigorous/hs-ppr`** | **6. Pairwise #3 (`HS + PPR`)** | PPR layout (`L1`, `20 ms` hole) with `@sidebar` hole + PPR child pages (`20–25 ms` holes) with independent layout/page surgical revalidation. |
| **`/rigorous/triple`** | **7. Triple Synergy (`HS + Slot + PPR`)** | Full 3D combination: multi-level HS layouts (`L1 → L2`, `20 ms` hole) + `<DinouCacheSlot>` / `"use cache"` boundaries (`3600s` & `1s` TTL) in both static shells and streamed PPR `<Suspense>` holes (`25 ms`). |

> [!NOTE]
> **Short-TTL `1s` Slots & Next.js's `MIN_PRERENDERABLE_EXPIRE = 300s` Rule:** Under Next.js 16 (`cacheComponents: true`), any `"use cache"` boundary with `revalidate === 0 || expire < 300` (`MIN_PRERENDERABLE_EXPIRE = 300` seconds in `node_modules/next/dist/server/use-cache/constants.js`) cannot be prerendered into the static shell and must be wrapped in `<Suspense>`, turning that subtree into a runtime-streamed dynamic hole (`◐`). Note that this threshold applies to **`expire`**, not `revalidate`: `/items/42` (`revalidate: 60, expire: 3600`) remains a fully prerendered static route (`○`). Across the 12 load-tested routes, **8 routes are unaffected**; the **4 routes with `1s` TTL slots** (`/rigorous/cache-slot`, `/rigorous/ppr-cache-slot`, `/rigorous/hs-cache-slot`, `/rigorous/triple`) already carry matching dynamic/1s-TTL runtime work on **both** frameworks (including the `revalidate={0}` dynamic slot + `revalidate={1}` slots on `/rigorous/hs-cache-slot`), preserving 1:1 behavioral parity during the 30s load rounds.

### 5.2 How to Interpret HTTP Load Results

- **The Initial Connection Burst Phenomenon (Why `p50` and `p99` Are Reported Instead of `max`)**:
  Each `autocannon` round opens `200` TCP connections simultaneously on `localhost` at `t = 0`. While Node.js's single-threaded Event Loop is saturated servicing active HTTP/1.1 keep-alive streams, newly opened connections wait in the Linux kernel listen backlog until accepted across successive loop turns. **This occurs in both frameworks and is an OS/event-loop queueing dynamic, not a framework bug.** Because this initial `t = 0` burst primarily inflates the single worst-case (`max`) request, **`p50` (median) and `p99` (99th percentile) latencies are reported instead of maximums**:
  - On `/` (SSG), **with 12/12 inline RSC and static-HTML `ETag` parity (`71.2 KB` in Dinou vs. `74.1 KB` in Next.js)**, this initial queueing leaves Dinou's `p99` tight at **`160 ms`** (`p50 = 111 ms`, `1,591.7 req/s`).
  - In Next.js, because its static-route pipeline performs more per-request work per Event Loop tick (including per-request `fnv1a52` HTML ETag hashing), `p99` on `/` climbs to **`371 ms`** (`p50 = 196 ms`, `697.1 req/s`).
  - Direct droplet socket instrumentation on `/rigorous/ppr` ([`results_dinou_10.1.0_nextjs_16.5.1/diagnose-ppr.log`](./results_dinou_10.1.0_nextjs_16.5.1/diagnose-ppr.log)) further illustrates this behavior on CPU-bound 3D routes: `0` requests exceeded `1 s` inside Dinou across all 3 scenarios (`max 891 ms` clean / `964 ms` replica, `Latest socket accepted at +22.910s`), and reducing concurrency to `50` connections yielded **`250.6 req/s`** with **`p50 = 195 ms`** and **`p99 = 295 ms`**.
- **Event Loop Saturation on Dynamic & 3D Cube Routes Under Node.js:**
  Across the non-static 3D Caching Cube routes (`/rigorous/cache-slot`, `/rigorous/ppr`, `/rigorous/ppr-cache-slot`, `/rigorous/hs-cache-slot`, `/rigorous/hs-ppr`, `/rigorous/triple`), Next.js `16.5.1`'s median latency (`p50`) climbs to **`761–1,101 ms`** (`p97.5` **`1.03–3.13 s`**, `p99` **`7.34–14.52 s`**). In contrast, Dinou `10.1.0` maintains **`331–586 ms` `p50`** (`p97.5` **`508 ms – 1.02 s`**, `p99` **`4.77–8.72 s`**, and **`489 ms`** `p99` on `/ppr` vs. **`2.02 s`** in Next.js) while leading throughput on **12 / 12 routes** (with non-overlapping 5-run observed `[min–max]` ranges across every route; note Next.js has lower `p99` on `/rigorous/ppr` at `7.34 s` vs. `8.66 s` and `/rigorous/hs-ppr` at `8.45 s` vs. `8.72 s`, while Dinou still leads `p50`, `p97.5`, and throughput on both). *(As a separate bonus test on the same droplet — NOT a 1:1 runtime comparison against Next.js on Node.js — Dinou's built-in standalone compiled Bun executable `dinou build:bun:pure:compile` → `./dist/server` keeps every single route under **`1.30 s` `p99`** (max `1,292 ms`) at 200 connections; see [`bench-bun-load.log`](./results_dinou_10.1.0_nextjs_16.5.1/bench-bun-load.log) and [`bench-bun-memory.log`](./results_dinou_10.1.0_nextjs_16.5.1/bench-bun-memory.log).)*
- **`0 Errors` & Client Timeout Thresholds vs. Tail Latency**:
  In preliminary diagnostic runs using `autocannon`'s default `10s` timeout, client timeouts occurred whenever queue dwell time exceeded 10 seconds. With `timeout = 60s` (`2 × duration` in Run 2, or `30s` on fast routes in Run 1), delayed requests from the initial connection burst are recorded accurately as **tail latency (`p99` / `max`)** rather than premature client-side aborts. Error rates from `60s`-timeout runs should therefore not be compared directly against runs using `10s` or `30s` timeout thresholds (see [`report-timeouts-diagnosis.md`](./report-timeouts-diagnosis.md)).

---

## 6. Limitations & Boundary Conditions

- **Colocated Client & Server (`loopback`)**: The load generator (`autocannon`) and application servers ran on the same 4-vCPU dedicated host over Linux loopback (`127.0.0.1`). Because a single-process Node.js server uses `~1.0 vCPU` and `autocannon` uses `~0.6–0.8 vCPU`, `~2.0` dedicated vCPUs remain free for OS networking, `libuv`, and V8 GC. Both frameworks run under the same setup, though shared CPU/cache/memory interference is non-zero and not guaranteed to affect both identically (higher throughput increases `autocannon` overhead, while heavier memory/GC footprint increases shared-cache contention; see [`report-infra.md`](./report-infra.md)).
- **Sample Size & Multi-Run Reproducibility**: The current official run ([`results_dinou_10.1.0_nextjs_16.5.1/`](./results_dinou_10.1.0_nextjs_16.5.1/)) executes **`5` independent passes** across every phase (`5 × 30s` per route across `12` routes; `5` runs × `100` `1:1 Parity` checks = **`500` verification executions/framework** executed directly on the droplet). Earlier Run 1 & Run 2 cloud baselines on the same 4-vCPU Intel Xeon droplet profile also confirmed run-to-run cloud reproducibility within **`0.41%`** wall-clock variance and **`~1%–5%`** per-route median variance.
- **Synthetic Delays**: The `200 ms` (`await sleep(200)`) delays on `/dashboard` and `/ppr` and the `5–30 ms` (`await sleep(5–30)`) delays inside the `/rigorous/*` PPR dynamic holes simulate realistic database query and upstream API latencies without introducing external network jitter.
- **Single-Process Node.js Execution**: Results reflect single-process Node.js execution (`dinou start` / `next start`). Multi-core production deployments (`node:cluster`, PM2, or multiple container replicas behind Nginx/Envoy) scale horizontally with different absolute throughput ceilings.
- **Framework Parity (`reactCompiler: true` and static HTML `ETag` + `304` enabled on both; Next.js `cacheComponents: true`, `compress: false`)**: Both frameworks run with React Compiler active (enabled by default in Dinou — configurable to `false` in `dinou.config.js` — and explicitly enabled via `reactCompiler: true` in Next.js, verified by Check `#92`) and static/ISR HTML `ETag` + `304 Not Modified` enabled by default (precomputed once in Dinou `10.1.0` vs. per-request `fnv1a52` in Next.js `16.5.1`). Next.js 16 replaces `experimental.ppr` with `cacheComponents: true` (`"use cache"`, `cacheLife`, `cacheTag`, `updateTag`, `connection()`); `compress: false` ensures uncompressed HTTP parity with Dinou's built-in server. Both framework implementations follow their respective idiomatic conventions across all 12 benchmarked routes and all 100 `1:1 Parity` verification checks.

---

## 7. How to Reproduce End-to-End

### 7.1 Machine Provisioning & Environment Setup

For rigorous, clean reproduction without noisy-neighbor CPU interference, deploy a dedicated cloud instance (**DigitalOcean CPU-Optimized, 4 Dedicated vCPUs / 8 GB RAM on Ubuntu 24.04 LTS**) and run the automated provisioning script:

```bash
git clone https://github.com/roggc/dinou-benchmark /opt/dinou-benchmark
cd /opt/dinou-benchmark

# Option A: Automated droplet provisioning (recommended)
# Installs Node 24 LTS, pnpm 12.15.0, autocannon 8.0.0, k6 0.54.0, Playwright Chromium,
# configures 4 GB swap, tunes kernel network/file limits (somaxconn=65535, nofile=1048576),
# and runs pnpm install --frozen-lockfile + pnpm shared:
bash infra/droplet-setup.sh
```

If reproducing manually or on an already provisioned machine, initialize dependencies and sync shared components explicitly:

```bash
# Option B: Manual setup
pnpm install --frozen-lockfile
pnpm shared
pnpm exec playwright install --with-deps chromium
```

### 7.2 Running the Official Cloud Benchmark Workflow (`verify --runs=5` + `bench --skip=verify`)

```bash
# 1. Log exact hardware and runtime parameters
mkdir -p results
{ date -u; uname -a; lscpu; free -h; df -h; node -v; pnpm -v; git rev-parse HEAD; } > results/env.txt

# 2. Run the 5-pass 1:1 Parity verification suite (100 checks × 5 runs = 500 executions/framework):
#    (Hardware-independent: can be executed on the droplet or locally; || true because Next.js exits 1 on parity failures)
ulimit -n 65535
node scripts/verify.mjs --runs=5 || true

# 3. Run the hardware-dependent benchmark phases (defaults: 5 runs, 200 connections, 30s duration, 5s warmup):
node scripts/bench.mjs --skip=verify
```

### 7.3 Quick Command Reference (Full Suite & Individual Phases)

```bash
# Run the entire 8-phase pipeline end to end:
pnpm bench

# Run the dedicated-hardware benchmark skipping verify (and optionally report):
node scripts/bench.mjs --skip=verify,report

# Run only specific phases (e.g., build + bundle + report):
node scripts/bench.mjs --only-steps=build,bundle,report

# Customize pass counts or load parameters via environment variables if desired (defaults are already 5 runs / 200 conn / 30s):
BUILD_RUNS=5 DEV_RUNS=5 HMR_RUNS=5 LOAD_RUNS=5 LOAD_CONNECTIONS=200 LOAD_DURATION=30 LOAD_WARMUP=5 node scripts/bench.mjs --skip=verify

# Filter any phase to specific frameworks (dinou, next):
pnpm bench:verify --only=dinou,next
pnpm bench:bundle --only=dinou,next
pnpm bench:load --only=dinou,next

# Optional Dinou-Core infrastructure checks (#101-#105, never overwrites results/verify.json):
node scripts/verify.mjs --only=dinou --skip-build --dinou-core=only

# Regenerate REPORT.md and SVG charts directly inside an archived results directory:
node scripts/report.mjs --dir=results_dinou_10.1.0_nextjs_16.5.1
```


