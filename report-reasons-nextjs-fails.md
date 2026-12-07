# Next.js 16.5.1 (`cacheComponents: true`, `reactCompiler: true`) — Complete Standard 100-Check `1:1 Parity` Failure Analysis (`#1–#100`)

This technical report documents the concrete, code-verified root causes behind every check that fails on **Next.js `16.5.1`** (`cacheComponents: true`, `reactCompiler: true`, `compress: false`) across the standard **100-check `1:1 Parity` (`#1–#100`)** Dinou (`10.0.15`) vs. Next.js (`16.5.1`) verification suite ([`scripts/verify.mjs`](scripts/verify.mjs)), executed across `5` passes directly on the dedicated 4-vCPU Linux droplet (`results_dinou_10.0.15_nextjs_16.5.1/verify.json`).

Every check in `#1–#100` runs identical routes, identical React 19 components, identical CSS, and identical behavioral assertions on both frameworks.

---

## Executive Scorecard (Standard `1:1 Parity` Suite, `#1–#100`, `5` Runs = `500` Executions / Framework, Linux Droplet)

| Metric | Dinou `10.0.15` | Next.js `16.4.6` *(prior, 1-run)* | Next.js `16.5.1` *(current, `5` runs)* |
|---|---|---|---|
| **Checks Passed (`5/5`)** | **100 / 100 PASS** | 69 / 100 PASS | **65 / 100 PASS** |
| **Flaky Checks (`1/5`–`4/5`)** | **0** | 0 | **4** *(3 `RC-14` races: `#32` `3/5`, `#42` `1/5`, `#66` `1/5`; 1 timing flake: `#70` `4/5`)* |
| **Deterministic Failures (`0/5`)** | **0** | 31 | **31** |
| **Total Executions Passed** | **500 / 500 (`100.0%`)** | 69 / 100 (`69.0%`) | **334 / 500 (`66.8%`)** |
| **Unique Singular Root Causes** | `0` | `13` (`RC-01` – `RC-13`) | **`14` unique root causes (`RC-01` – `RC-14`)** *(+ `1` transient Playwright flake `#70`)* |

> **Upgrade Delta — Next.js `16.4.6 → 16.5.0 → 16.5.1` (Verified Across `5` Full Runs on the Dedicated Linux Droplet):**
> - **Fixes in `16.5.1`:** **`0` of the `31` deterministic failures** from `16.4.6` / `16.5.0` were resolved by Next.js `16.5.1`.
> - **`16.5.x` Regression Still Present in `16.5.1` (`RC-14` — Stale-Write-Wins Route-Cache Poisoning):** The timing-sensitive concurrency/cache-poisoning race introduced in `16.5.0` inside `ResponseCache.revalidateBatcher` + `FileSystemCache.set()` (confirmed with `NEXT_PRIVATE_DEBUG_CACHE=1` server traces) remains unfixed in `16.5.1`, affecting **`4` checks directly in the official 5-run droplet verification**:
>   - **3 `16.5.x` flaky regressions (`#32` `3/5` PASS, `#42` `1/5` PASS, `#66` `1/5` PASS):** `rigorous-hs-cache-slot-shadow-guard` (`#32`, `#hscs-page-a-slot-seq` stuck at `"420"` on `2/5` runs), `rigorous-hs-cache-slot-deep` (`#42`, `#hscs-nested-page-slot-seq` / `#hscs-l1-inner-seq` stuck at `"100"` on `4/5` runs), and `rigorous-cube-66-groups-catchall` (`#66`, `#cube-grp-alpha-shell-seq` / `#cube-ca-l2-shell-seq` stuck at `"100"` on `4/5` runs). All three passed cleanly on `16.4.6`.
>   - **1 prior deterministic failure (`#86`, `0/5` PASS) aborts earlier on `RC-14`** (`actual="100"`, permanently poisoned across reloads) before ever reaching its still-unfixed underlying `RC-08` assertion. *(Depending on CPU/I/O timing, `#60` and `#78` have also hit `RC-14` in other `16.5.x` runs; on this droplet run, `#60` reached its underlying `RC-01` failure `5/5` and `#78` passed `5/5`.)*
> - **Likely Harness Timing Flake (`#70`, `4/5` PASS):** On Run 5 only, `rigorous-cube-70-staggered-ppr` missed the tight `800 ms` Playwright streaming-window assertion (`Fast Hole A must resolve while Slow Hole B fallback (#stag-hole-b-fb) is still streaming`), after passing `4/5` here and `5/5` on `16.5.0`. This is likely a transient timing/GC flake rather than a Next.js defect, and is excluded from the 14 framework root causes below.

> **Pre-Release Hardening Extension Note (`#96–#100`):**
> - `#96` (`use(promise)` streaming), `#97` (`React.lazy()` code-splitting), and `#98` (Middleware Auth Gate) **PASS (`3 / 3`) on both Dinou `10.0.15` and Next.js `16.5.1`**.
> - `#99` (Deployment Skew, Malformed Flight/Multipart Fuzzing & SSE Abort Hygiene) **PASSES on Dinou `10.0.15`** and **deterministically FAILS on Next.js `16.5.1`** under **`RC-10`** (`handleAction()` in `action-handler.js` returns **HTTP `500`** on `4/4` malformed Server Action payloads).
> - `#100` (Strict Per-Request CSP `nonce` over Cached PPR & Streaming SSR) **PASSES on Dinou `10.0.15`** (via `dinou/core/csp-nonce.js`, `8/8` PPR scripts & `9/9` SSR scripts) and **deterministically FAILS on Next.js `16.5.1`** under **`RC-13`** (`11/17` static-shell `<script>` tags missing `nonce` on PPR `◐`, `18/18` on Static `○`, `11` Chromium `script-src-elem` CSP violations, page unhydrated).

---

## Complete Summary Table (All `34` Framework-Attributed Non-Passing Checks on Next.js `16.5.1` Across `5` Droplet Runs: `31` Deterministic `0/5` + `3` `RC-14` Flaky; Excludes `#70` `4/5` Timing Flake)

| Check | Suite / Test Name | Root Cause ID(s) | Primary Failure Mechanism (Next.js `16.5.1`) |
|---|---|---|---|
| `#24` | `rigorous-hs: router.refresh() page-only vs layout` | `RC-01` | `router.refresh()` has no page-only mode; unconditionally re-executes enclosing dynamic layout (`100 → 270`) |
| `#27` | `rigorous-cache-slot-advanced` | `RC-01` | Wildcard `refreshSlot('*', true)` triggers full-route `router.refresh()`, re-executing dynamic page host (`layout=100, page=999`) |
| `#29` | `rigorous-hs-cache-slot-lww` | `RC-02` | No per-slot LWW generation/abort guard; slow `250 ms` refresh (`401/stale-slow`) overwrites fast `10 ms` refresh (`402/fresh-fast`) |
| `#31` | `rigorous-hs-cache-slot-unmounted` | `RC-02` | No client `slotOverrideCache`; refreshing an unmounted slot via `updateTag + router.refresh()` purges Router Cache and forces `2` route `_rsc` fetches on return |
| `#32` | `rigorous-hs-cache-slot-shadow-guard` *(`16.5.x` regression · `3/5` flaky)* | `RC-14` | Timing-sensitive `RC-14` poisoning (`3/5` PASS, `2/5` FAIL): stale in-flight `ResponseCache` write from the `420` update commits with post-render `lastModified > expiredAt`, keeping `#hscs-page-a-slot-seq` stuck at `420` instead of `421` |
| `#33` | `rigorous-cache-slot-tagonly` | `RC-01` | Tag-only `refreshSlot` triggers full-route `router.refresh()`, re-executing enclosing dynamic host page (`100 → 999`) |
| `#41` | `rigorous-ppr-cache-slot-deep` | `RC-01` | Live `refreshSlot` inside PPR dynamic hole triggers `router.refresh()`, re-executing enclosing hole host (`100 → 999`) |
| `#42` | `rigorous-hs-cache-slot-deep` *(`16.5.x` regression · `1/5` flaky)* | `RC-14` | Timing-sensitive `RC-14` poisoning (`1/5` PASS, `4/5` FAIL): stale in-flight `ResponseCache.handleRevalidate()` commits via `FileSystemCache.set()` with post-render `lastModified > expiredAt`, poisoning `#hscs-nested-page-slot-seq` / `#hscs-l1-inner-seq` at `100` |
| `#44` | `rigorous-triple-live-slots` | `RC-01` | Live `refreshSlot` across 3D matrix triggers `router.refresh()`, re-executing dynamic hole host (`100 → 999`) |
| `#45` | `rigorous-triple-wildcard-nav` | `RC-01` | Wildcard `refreshSlot('*')` in 3D Triple Synergy triggers `router.refresh()`, re-executing dynamic hole host (`999`) |
| `#53` | `rigorous-cube-53-cs-error` | `RC-03` | Throwing slot during `refreshSlot` discards cached entry instead of preserving last-known-good value `100` |
| `#56` | `rigorous-cube-56-pair-xy-asym` | `RC-01` | Live `refreshSlot` inside dynamic L2 (`revalidate=0`) triggers `router.refresh()`, re-executing dynamic L2 host (`611 → 999`) |
| `#59` | `rigorous-cube-59-pair-yz-nested-hole` | `RC-01` | Live `refreshSlot(outer)` inside PPR dynamic hole triggers `router.refresh()`, re-executing enclosing hole host (`100 → 999`) |
| `#60` | `rigorous-cube-60-triple-asym` | `RC-01` *(also `RC-14`-sensitive)* | Live `refreshSlot` across 4-level asymmetric triple synergy triggers `router.refresh()`, re-executing dynamic L2 and PPR hole hosts (`dynL2=999, pageHole=999`) *(also susceptible to earlier `RC-14` abort under slower I/O)* |
| `#63` | `rigorous-cube-63-parallel-asym` | `RC-01` | Live `refreshSlot` on `@sidebar` inside `S→D→S` triggers `router.refresh()`, re-executing dynamic L2 (`722 → 999`) |
| `#64` | `rigorous-cube-64-client-lifecycle` | `RC-02` | No client mounted-slot registry; wildcard `updateTag("slot:*")` on `no_layout` globally invalidates unmounted L1/Page slots (`Back` renders `999`) |
| `#65` | `rigorous-cube-65-ppr-not-found` | `RC-06` | `cookies().set()` is forbidden inside Server Components / PPR dynamic holes (`document.cookie === ""`) |
| `#66` | `rigorous-cube-66-groups-catchall` *(`16.5.x` regression · `1/5` flaky)* | `RC-14` | Timing-sensitive `RC-14` poisoning (`1/5` PASS, `4/5` FAIL): background `router.refresh()` commits after tag invalidation, leaving `#cube-grp-alpha-shell-seq` / `#cube-ca-l2-shell-seq` stuck at `100` |
| `#68` | `rigorous-cube-68-plugin-ctx` | `RC-01` | Live `refreshSlot` triggers `router.refresh()`, re-executing poisoned enclosing dynamic L2 host (`791 → 999`) |
| `#69` | `rigorous-cube-69-query-ppr` | `RC-01` | Page-only `router.refresh()` does not exist; re-executes ancestor L1 PPR dynamic hole (`100 → 815`) |
| `#75` | `rigorous-cube-75-reval-path` | `RC-04` | URL-path invalidation collides outer layout with 0-segment `[[...slug]]` layout (`100 → 999`) + no relative `revalidatePath("../settings")` |
| `#76` | `rigorous-cube-76-reval-tag` | `RC-03` | No atomic `slotBackups` rollback on partial failure during `revalidateTag`; throwing Slot B unmounts instead of retaining `100` |
| `#79` | `rigorous-cube-79-ttl-matrix` | `RC-05` | Calling `headers()` inside `"use cache"` throws instead of bailing out mid-ISR to live dynamic SSR (`hasAlpha=false, hasStatic=false`) |
| `#80` | `rigorous-cube-80-reval-surfaces` | `RC-04` | Native `revalidatePath(leaf)` in Route Handler webhook blasts ancestor L1 layout (`100 → 999`) |
| `#81` | `rigorous-cube-81-mid-isr-status` | `RC-05`, `RC-06` | Short-TTL (`expire < 300`) `<Suspense>` commits HTTP `200 OK` before `notFound()` runs + no Server Component `410 Gone` status API |
| `#84` | `rigorous-cube-84-encoded-params` | `RC-07`, `RC-04` | Runtime `params` stay percent-encoded (`caf%C3%A9`) causing content & cache-tag drift + no relative `revalidatePath("./")` |
| `#85` | `rigorous-cube-85-http-head-headers` | `RC-10`, `RC-06` | Next.js unconditionally overwrites `Vary: Accept-Language` from `proxy.ts` + no page-level `res.setHeader()` / `410` status API |
| `#86` | `rigorous-cube-86-edge-races-slots-cache` | `RC-14`, `RC-08` | Fails earlier in `16.5.x` on `RC-14`: `page.reload()` joins pre-invalidation `revalidateBatcher` render from `refreshSlot("er-multi-shared")`, permanently poisoning `er-perm-slot` at `100` across reloads (underlying `RC-08` nested `not-found.tsx` / client-only `error.tsx` also unfixed) |
| `#87` | `rigorous-z-87-http-security` | `RC-09`, `RC-10` | Standalone defense-in-depth (`X-Forwarded-Host` trusted without `trustProxy`, `Sec-Fetch-Site: cross-site` without `Origin`, unsanitized `//` & `/\` redirects) + `RC-10` `HTTP 500` on `>1 MB` & `Range: 416` |
| `#90` | `rigorous-z-90-env-secret-isolation` | `RC-11` | Defense-in-depth gap: `.next/static/` bundles stay clean, but Client Component SSR runs against live Node `process.env` — accidental non-`NEXT_PUBLIC_*` reads in `"use client"` leak into SSR HTML + React `#418` |
| `#91` | `rigorous-z-91-router-ux-resilience` | `RC-12` | No deferred `#hash` scroll observer for async `<Suspense>` (`scrollY = 0`) + mid-SPA `503` triggers hard MPA reload wiping SPA state |
| `#95` | `rigorous-z-95-http-etag-options-errtitle` | `RC-10`, `RC-08` | `OPTIONS` on `public/` static file returns HTTP `500` + Client-only `error.tsx` leaves duplicate root metadata `<title>` so `document.title` never updates |
| `#99` | `rigorous-z-99-skew-fuzz-sse` | `RC-10` | `handleAction()` catch-all returns HTTP `500` (Flight digest) on `4/4` malformed Server Action payloads (`truncated-json`/Flight, `corrupt-multipart`, `binary-octet`, `empty-body`) instead of `400 Bad Request` (and executes `deep-json` as `200`) |
| `#100` | `rigorous-z-100-strict-csp-nonce` | `RC-13` | Prerendered PPR (`◐`) & Static (`○`) shells omit per-request CSP `nonce` (`11/17` missing on PPR, `18/18` missing on Static) → `11` Chromium `script-src-elem` CSP violations & completely unhydrated page (`clientCount = 0`) |

---

## Detailed Per-Check Failure Analyses (`#24 → #100`)

### Check `#24` — `rigorous-hs: router.refresh() page-only vs router.refresh({ layout: true }) & ?buildId/?v guard`

- **Observed Failure Output:**
  `router.refresh() (page-only) must NOT re-execute layout (expected 100, got 270)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/hs/(with-l1)/refresh-lab/layout.tsx`
  - `apps/next/src/app/rigorous/hs/(with-l1)/refresh-lab/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx` (`refreshPage` / `refreshLayout`)
  - `scripts/verify.mjs` (Check `#24`)
- **Analysis:**
  1. `/rigorous/hs/refresh-lab` nests a dynamic layout (`revalidate = 0`, baseline `100`) around a dynamic page (`100`). After mutating both server counters to `270`, clicking `#btn-refresh-page` invokes `router.refresh()`.
  2. Next.js `useRouter().refresh()` has no page-only refresh scope — it always requests a fresh Flight tree from the root segment downward, re-executing every dynamic layout along the active route (`#hs-refresh-layout-seq` jumps from `100 → 270`).
  3. **Contrast with Dinou:** Dinou exposes `router.refresh()` (fetches only `/____rsc_page____`, keeping the dynamic layout untouched at `100`) and `router.refresh({ layout: true })` (explicitly refreshes the layout chain to `270`), preserving `?buildId` and `?v` user query parameters and client state in both modes.

---

### Check `#27` — `rigorous-cache-slot-advanced: wildcard refreshSlot('*', { fresh: true }) & static-host 1s slot TTL`

- **Observed Failure Output:**
  `wildcard refreshSlot('*', { fresh: true }) must NOT re-execute host layout or host page (got layout=100, page=999)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cache-slot/layout.tsx`
  - `apps/next/src/app/rigorous/cache-slot/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx` (`rigorousNextRefreshSlot("*") + router.refresh()`)
  - `scripts/verify.mjs` (Check `#27`)
- **Analysis:**
  1. `/rigorous/cache-slot` hosts cached banner/alpha/beta slots inside a cached layout (`revalidate = 3600`, `100`) and dynamic page host (`revalidate = 0`, `100`). After poisoning both host counters to `999` and bumping the three slots to `301/302/303`, `#btn-refresh-all-slots` runs `updateTag("slot:*")` followed by `router.refresh()`.
  2. Because Next.js cannot fetch and patch slots independently of the active route, `router.refresh()` re-executes the dynamic host page, overwriting it with the poisoned `999` (`layout=100, page=999`).
  3. **Contrast with Dinou:** Dinou's `refreshSlot("*", { fresh: true })` queries `/____rsc_slot____/<id>?fresh=true` exclusively for mounted slots, updating `301/302/303` in place while leaving both host layout and dynamic host page completely untouched (`100`).

---

### Check `#29` — `rigorous-hs-cache-slot-lww: out-of-order concurrency race (250ms slow vs 10ms fast slot refresh)`

- **Observed Failure Output:**
  `LWW race failed in DOM: late slow request (401/stale-slow) overwrote fast request (402/fresh-fast); got seq=401 label=stale-slow`
- **Root Cause ID:** `RC-02`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/hs-cache-slot/page.tsx`
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getHscsPageASlotState`)
  - `apps/next/src/app/rigorous/rigorous-controls.tsx`
  - `scripts/verify.mjs` (Check `#29`)
- **Analysis:**
  1. Request `#1` sets `hscsPageASlotSeq = 401`, `label = "stale-slow"`, `delay = 250ms` and triggers `refreshSlot("hscs-page-a-slot", true)` without awaiting completion. `50 ms` later, Request `#2` sets `402 / "fresh-fast" / 10ms` and triggers a second `refreshSlot`.
  2. Because Next.js implements `refreshSlot` as an uncoordinated `updateTag` Server Action + `router.refresh()` with neither a client-side per-slot monotonic generation counter / `AbortController` nor a server-side per-slot LWW write guard, Request `#1`'s slow `250 ms` render finishes **after** Request `#2`'s fast `10 ms` render and overwrites both the DOM and server cache with stale `401 / stale-slow`.
  3. **Contrast with Dinou:** Dinou assigns monotonic client generation tokens (aborting superseded `/____rsc_slot____` fetches and dropping stale responses) and enforces server-side LWW ordering so Request `#2` (`402 / fresh-fast`) wins deterministically in both DOM and server cache.

---

### Check `#31` — `rigorous-hs-cache-slot-unmounted: refreshSlot for static Page B while unmounted on Page A + soft-nav back`

- **Observed Failure Output:**
  `expected static Page B to be served from client pageCache with 0 page RSC fetches (host=100) + slotOverride=410, got host=100 pageRscReqs=2`
- **Root Cause ID:** `RC-02`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/hs-cache-slot/page.tsx`
  - `apps/next/src/app/rigorous/hs-cache-slot/page-b/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx`
  - `scripts/verify.mjs` (Check `#31`)
- **Analysis:**
  1. After warming static Page B (`revalidate = 3600`) in the client router cache and navigating to Page A, the test triggers `refreshSlot("hscs-tag-page-b-slot", true)` while Page B is unmounted, then soft-navigates back to Page B.
  2. Next.js has no client-side `slotOverrideCache` capable of patching an unmounted slot payload over a cached static page. Executing `updateTag("hscs-tag-page-b-slot") + router.refresh()` invalidates the client Router Cache globally, forcing Next.js `16.5.1` to issue **`2` fresh `_rsc=` route network requests** (violating the `0`-fetch static-page cache contract) upon returning to Page B.
  3. **Contrast with Dinou:** Dinou stores the refreshed slot Flight tree in client `slotOverrideCache` (`410`) without invalidating static Page B's `pageCache` entry, so navigating back to Page B incurs **`0` page RSC fetches** while immediately displaying the patched slot (`410`) and frozen host (`100`).

---

### Check `#32` — `rigorous-hs-cache-slot-shadow-guard: slotOverrideCache yields to newer server children on router.refresh()` *(`16.5.x` regression · `3/5` flaky on droplet)*

- **Observed Failure Output (`2/5` runs on droplet; passed `3/5`):**
  `waitForText(#hscs-page-a-slot-seq === "421") timed out (actual="420"): page.waitForFunction: Timeout 12000ms exceeded.`
- **Root Cause ID:** `RC-14`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/hs-cache-slot/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx`
  - `scripts/verify.mjs` (Check `#32`)
- **Analysis:**
  1. The test first updates `hscs-page-a-slot` to `420` via `refreshSlot`, then immediately bumps the server value to `421` and triggers `router.refresh()`.
  2. On `2/5` droplet runs, Next.js `16.5.1` hits the `RC-14` `ResponseCache.revalidateBatcher` + `FileSystemCache.set()` race: the in-flight route-cache write from `420` completes with post-render `lastModified > expiredAt`, poisoning the route cache at `"420"` so `router.refresh()` never observes `"421"`.
  3. **Contrast with Dinou (`10.0.15`):** Dinou isolates slot storage from route shells with monotonic invalidation epochs, passing `#32` deterministically `5/5` (`420 → 421`, widget state `1` intact).

---

### Check `#33` — `rigorous-cache-slot-tagonly: tag-only slot (no id prop) live refreshSlot & revalidateTag`

- **Observed Failure Output:**
  `tag-only refreshSlot must NOT re-execute dynamic host page (expected 100, got 999)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cache-slot/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx`
  - `scripts/verify.mjs` (Check `#33`)
- **Analysis:**
  1. Triggering `refreshSlot("cs-tag-only", true)` on a tag-only cached slot hosted inside a dynamic page (`csDynamicHostSeq` poisoned to `999`) invokes `updateTag("cs-tag-only") + router.refresh()`.
  2. Full-route `router.refresh()` re-renders the enclosing dynamic page host, leaking `999` instead of keeping the dynamic host at `100`.
  3. **Contrast with Dinou:** Dinou resolves tag-only `<DinouCacheSlot tags={["cs-tag-only"]}>` instances directly through its client slot registry and `/____rsc_slot____`, updating the slot to `430` while leaving the dynamic host untouched (`100`).

---

### Check `#41` — `rigorous-ppr-cache-slot-deep: shell/static-susp slots, 1s shell & hole TTLs, live refreshSlot in PPR hole + F5 hydration`

- **Observed Failure Output:**
  `live refreshSlot inside PPR dynamic hole must NOT re-execute enclosing hole host (expected 100, got 999)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/ppr-cache-slot/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx`
  - `scripts/verify.mjs` (Check `#41`)
- **Analysis:**
  1. Parts A (shell & static-Suspense `revalidateTag`) and B (1 s shell/hole TTLs) pass on Next.js.
  2. In Part C, triggering `refreshSlot("syn-client-slot", true)` on a cached slot nested inside PPR dynamic hole `#3` (whose enclosing hole host is poisoned to `999`) invokes `router.refresh()`, which unconditionally re-executes PPR dynamic hole `#3` and overwrites `#syn-hole3-host-seq` from `100 → 999`.
  3. **Contrast with Dinou:** Dinou refreshes `"syn-client-slot"` directly via `/____rsc_slot____/syn-client-slot?fresh=true`, updating the slot to `555` without re-executing the enclosing PPR dynamic hole (`100`).

---

### Check `#42` — `rigorous-hs-cache-slot-deep: @sidebar, L1 nested & L2 layout/page slots live refresh preserving L1/L2 state + F5` *(`16.5.x` regression · `1/5` PASS / `4/5` FAIL)*

- **Observed Failure Output:**
  `waitForText(#hscs-nested-page-slot-seq === "562") timed out (actual="100"): page.waitForFunction: Timeout 12000ms exceeded.`
- **Root Cause ID:** `RC-14` *(Regression introduced in Next.js `16.5.0` and still present in `16.5.1`; PASSED on `16.4.6`)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/hs-cache-slot/nested/layout.tsx`
  - `apps/next/src/app/rigorous/hs-cache-slot/nested/page.tsx` (`HscsNestedPageSlotContent`)
  - `apps/next/src/app/rigorous/rigorous-controls.tsx` (`refreshSlot` → `updateTag` + `router.refresh()`)
  - `node_modules/next/dist/server/response-cache/index.js` (`revalidateBatcher`, `handleRevalidate`, lines `280–318`)
  - `node_modules/next/dist/server/lib/incremental-cache/file-system-cache.js` (`FileSystemCache.set`, lines `391–407, 453`)
  - `node_modules/next/dist/server/lib/incremental-cache/tags-manifest.external.js` (`areTagsExpired`, lines `28–43`)
  - `scripts/verify.mjs` (Check `#42`)
- **Analysis (Confirmed via `NEXT_PRIVATE_DEBUG_CACHE=1` Server Trace):**
  1. Check `#42` mutates state (`560 / 561 / 562 / 563`) and invokes four back-to-back `refreshSlot(..., true)` calls across `@sidebar`, `L2`, `nested-page`, and `L1-inner`.
  2. Call `#1` (`hscs-sidebar-slot`) and Call `#2` (`hscs-l2-slot`) update `DefaultCacheHandler` (`560`, `561`), while the async `router.refresh()` from Call `#1`/`#2` misses `/route-cache/APP_PAGE/.../hs-cache-slot/nested` and starts an in-flight `ResponseCache.handleRevalidate()` that snapshots `nested-page-slot = 100` and `l1-inner = 100` into the route's prerendered shell + embedded Resume Data Cache.
  3. While that `handleRevalidate()` is still in flight, Call `#3` (`updateTag("slot:hscs-nested-page-slot")`) and Call `#4` (`updateTag("slot:hscs-l1-inner-slot")`) complete — expiring both tags in `tagsManifest` at `T3 < T4` and populating `DefaultCacheHandler` with the fresh `562` and `563`. Their accompanying `router.refresh()` calls join the **same** pre-invalidation `handleRevalidate()` via `ResponseCache.revalidateBatcher.batch(key)` (no invalidation-epoch guard).
  4. Moments later (`T_write > T4 > T3`), the stale `handleRevalidate()` commits via `FileSystemCache.set()`, stamping `lastModified = Math.floor(performance.timeOrigin + performance.now())` (`T_write`) onto both `FileSystemCache.memoryCache` and disk (`meta.routeCacheLastModified`) — **newer** than `T3` and `T4` — and returns that stale payload to the batched refreshes, reverting the DOM to `{ sidebar: '560', l2: '561', nestedPage: '100', l1Inner: '100' }`.
  5. Because `areTagsExpired(cacheTags, data.lastModified)` checks `expiredAt > lastModified` (`T4 > T_write === false`), **even a subsequent full `F5` reload** hits the poisoned route cache and serves `nestedPage = 100` and `l1Inner = 100` from the stale embedded Resume Data Cache for the entire `3600s` TTL.
  6. **Contrast with Dinou (`10.0.15`):** Dinou stores each `<DinouCacheSlot>` independently of any monolithic route shell and enforces monotonic invalidation generation epochs so superseded in-flight renders can never commit over newer invalidations.

---

### Check `#44` — `rigorous-triple-live-slots: real L1 PPR hole (cookie) + live refreshSlot across L1/Page shells & hole + F5 hydration`

- **Observed Failure Output:**
  `live refreshSlot across 3D matrix must NOT re-execute dynamic hole host (expected 100, got 999)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/triple/layout.tsx`
  - `apps/next/src/app/rigorous/triple/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx`
  - `scripts/verify.mjs` (Check `#44`)
- **Analysis:**
  1. On `/rigorous/triple`, three slots span L1 PPR static shell, Page A PPR static shell, and Page A's PPR dynamic hole. When all three slots are refreshed live (`581/582/583`) while `tsPprAHoleHostSeq` is poisoned to `999`, Next.js's `router.refresh()` re-executes the dynamic PPR hole host (`100 → 999`).
  2. **Contrast with Dinou:** Dinou updates all three slots surgically across all 3D layers while keeping the enclosing dynamic hole host frozen (`100`) and all 5 client widgets mounted.

---

### Check `#45` — `rigorous-triple-wildcard-nav: wildcard refreshSlot('*') across 3D layers + PPR A->B->Static A->PPR A round-trip`

- **Observed Failure Output:**
  `wildcard refreshSlot('*') in Triple Synergy must NOT re-execute dynamic hole host (got 999)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/triple/layout.tsx`
  - `apps/next/src/app/rigorous/triple/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx`
  - `scripts/verify.mjs` (Check `#45`)
- **Analysis:**
  1. Clicking `#btn-refresh-all-slots` (`updateTag("slot:*") + router.refresh()`) on `/rigorous/triple` refreshes the four mounted slots (`590–593`) but simultaneously re-executes Page A's enclosing PPR dynamic hole host (`100 → 999`).
  2. **Contrast with Dinou:** Wildcard `refreshSlot("*", { fresh: true })` targets only mounted `<DinouCacheSlot>` nodes, keeping the dynamic hole host untouched (`100`) before seamlessly completing the PPR ↔ Static soft-nav round-trip.

---

### Check `#53` — `rigorous-cube-53-cs-error: fragile slot throws during refresh -> preserves last-known-good cache & healthy sibling, then recovers`

- **Observed Failure Output:**
  `fragile slot did NOT fall back to last-known-good cached value 100 on throw during refreshSlot`
- **Root Cause ID:** `RC-03`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/cs-error/page.tsx`
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeCsErrFragileSlotState`)
  - `scripts/verify.mjs` (Check `#53`)
- **Analysis:**
  1. `getCubeCsErrFragileSlotState()` is warmed at `100`. When `cubeCsErrFragileShouldThrow` flips to `true` and `refreshSlot("cube-cs-fragile", true)` calls `updateTag("slot:cube-cs-fragile") + router.refresh()`, Next.js evicts the valid cached entry and re-executes the function, which throws `Simulated fragile CacheSlot failure`.
  2. Next.js has no built-in atomic last-known-good cache rollback on regeneration throw; the exception propagates into `<RigorousHoleErrorBoundary>`, unmounting `#cube-cs-err-fragile-seq` on both live refresh and subsequent `F5` reload instead of serving the last-known-good `100`.
  3. **Contrast with Dinou:** Dinou snapshots the existing valid slot payload before regeneration and atomically rolls back to the last-known-good `100` (both live and on disk across `F5`), keeping healthy siblings and host untouched until the fault clears (`562`).

---

### Check `#56` — `rigorous-cube-56-pair-xy-asym: cached slot inside dynamic L2 (revalidate=0) + static L1/Page + live refreshSlot & tags`

- **Observed Failure Output:**
  `live refreshSlot inside dynamic L2 must NOT re-execute dynamic L2 host (expected 611, got 999)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/pair-xy-asym/dyn-l2/layout.tsx`
  - `apps/next/src/app/rigorous/cube/pair-xy-asym/dyn-l2/page.tsx`
  - `scripts/verify.mjs` (Check `#56`)
- **Analysis:**
  1. Step 1 (direct SSR isolation of a `"use cache"` slot inside dynamic L2) passes on Next.js.
  2. In Step 2, refreshing `"cube-xy-dyn-l2-slot"` live (`613`) while dynamic L2's host is poisoned to `999` triggers `router.refresh()`, re-executing dynamic L2 and leaking `999` instead of preserving `611`.
  3. **Contrast with Dinou:** Dinou's `/____rsc_slot____` refreshes the slot inside dynamic L2 without re-executing dynamic L2 itself (`611`).

---

### Check `#59` — `rigorous-cube-59-pair-yz-nested-hole: nested Outer->Inner + 1s InnerTtl CacheSlots inside a PPR dynamic hole`

- **Observed Failure Output:**
  `live refreshSlot(outer) inside PPR hole must NOT re-execute enclosing hole host (expected 100, got 999)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/pair-yz-nested-hole/page.tsx`
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeYzHoleOuterState`, `getCubeYzHoleInnerState`)
  - `scripts/verify.mjs` (Check `#59`)
- **Analysis:**
  1. Refreshing the outer nested cached slot (`"cube-yz-hole-outer"`, `642`) inside a PPR dynamic hole via `updateTag + router.refresh()` preserves the inner cached slot (`100`) and static shell (`100`), but `router.refresh()` re-executes the enclosing PPR dynamic hole host (`100 → 999`).
  2. **Contrast with Dinou:** Dinou surgically updates `"cube-yz-hole-outer"` via `/____rsc_slot____` while keeping both the nested inner slot (`100`) and the enclosing PPR hole host (`100`) untouched.

---

### Check `#60` — `rigorous-cube-60-triple-asym: L1 PPR+Slot+Hole -> Dyn L2+Slot -> L3 PPR+Slot+Hole -> Page PPR+ShellSlot+Hole+HoleSlot`

- **Observed Failure Output (Next.js `16.5.1`, Linux droplet `0/5` PASS):**
  `live refreshSlot across 4-level asymmetric triple synergy must NOT re-execute dynamic L2 or PPR hole hosts (got dynL2=999, pageHole=999)`
  *(Under slower I/O / Windows runs on `16.5.x`, `#60` also aborts earlier on `RC-14`: `waitForText(#cube-ta-l3-slot-seq === "663") timed out (actual="100")`.)*
- **Root Cause IDs:** `RC-01` *(Primary failure on droplet)*, `RC-14` *(Timing-sensitive earlier abort also confirmed via `NEXT_PRIVATE_DEBUG_CACHE=1`)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/triple-asym/layout.tsx`
  - `apps/next/src/app/rigorous/cube/triple-asym/dyn-l2/layout.tsx`
  - `apps/next/src/app/rigorous/cube/triple-asym/dyn-l2/l3/layout.tsx`
  - `apps/next/src/app/rigorous/cube/triple-asym/dyn-l2/l3/page.tsx`
  - `scripts/verify.mjs` (Check `#60`)
- **Analysis:**
  1. Step 1 (4-level asymmetric SSR isolation with 3 static shells, 5 cached slots, 1 dynamic L2, and 3 live PPR holes) passes cleanly on Next.js.
  2. **Timing-Sensitive Earlier Abort in `16.5.x` (`RC-14` — Confirmed via `NEXT_PRIVATE_DEBUG_CACHE=1`):** Step 2 runs 5 sequential `refreshSlot(..., true)` calls (`661–665`). The `ResponseCache.handleRevalidate()` started by Calls `#1–#2` snapshots `l1=661`, `l2=662`, **`l3=100`**, and **`pageShellSlot=100`** into the route's prerendered PPR shell & Resume Data Cache. Calls `#3` (`l3=663`) and `#4` (`pageShellSlot=664`) invalidate their tags and update `DefaultCacheHandler`, but their `router.refresh()` calls are batched onto the stale in-flight `handleRevalidate()`. When that stale render finally calls `FileSystemCache.set()` with `lastModified > expiredAt`, it permanently poisons the route cache with `{ l1: '661', l2: '662', l3: '100', pShell: '100', pHole: '665' }` (`pHole` reaches `665` only because it lives inside a dynamic `<Suspense>` hole outside the poisoned PPR Resume Data Cache, whereas `l3` and `pShell` stay stuck at `100` even after a full `F5` reload).
  3. **Primary Failure on Droplet (`RC-01`):** Even when `RC-14` does not win the race first (as on all `5/5` droplet runs in `16.5.1`), Next.js's full-route `router.refresh()` still unconditionally re-executes dynamic L2 (`dynL2=999`) and the dynamic PPR holes (`pageHole=999`).
  4. **Contrast with Dinou (`10.0.15`):** Dinou updates all 5 slots across all 4 levels via `/____rsc_slot____` without poisoning any shell cache and without touching dynamic L2 (`652`) or any of the 3 PPR hole hosts (`651/653/654`).

---

### Check `#63` — `rigorous-cube-63-parallel-asym: parallel @sidebar (PPR+Slot) & @panel across S->D->S asymmetric chain + soft-nav`

- **Observed Failure Output:**
  `live refreshSlot on @sidebar must NOT re-execute dynamic L2 (expected 722, got 999)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/parallel-asym/@sidebar/default.tsx`
  - `apps/next/src/app/rigorous/cube/parallel-asym/dyn-l2/layout.tsx`
  - `scripts/verify.mjs` (Check `#63`)
- **Analysis:**
  1. Step 1 (direct SSR isolation of `@sidebar` PPR + slot and `@panel` across `S → D → S`) passes on Next.js.
  2. In Step 2, refreshing the cached slot inside `@sidebar` (`"cube-pa-sidebar-slot"`, `725`) calls `router.refresh()`, which re-executes sibling/child dynamic L2 (`722 → 999`).
  3. **Contrast with Dinou:** Dinou refreshes `@sidebar`'s slot via `/____rsc_slot____` without re-executing dynamic L2 (`722`).

---

### Check `#64` — `rigorous-cube-64-client-lifecycle: refreshSlot -> no_layout / reset_layout -> wildcard isolation -> Back/Forward history`

- **Observed Failure Output:**
  `waitForText(#cube-lc-l1-slot-seq === "731") timed out (actual="999")`
- **Root Cause ID:** `RC-02`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/lifecycle/(with-lc)/layout.tsx`
  - `apps/next/src/app/rigorous/cube/lifecycle/(with-lc)/page.tsx`
  - `apps/next/src/app/rigorous/cube/lifecycle/no-layout-dest/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx`
  - `scripts/verify.mjs` (Check `#64`)
- **Analysis:**
  1. On `/rigorous/cube/lifecycle`, the L1 and Page slots are refreshed to `731 / 732`. The user then navigates to `/no-layout-dest` (which unmounts the previous layout and its slots), poisons `cubeLcL1SlotSeq = 999` and `cubeLcPageSlotSeq = 999`, and runs wildcard `refreshSlot("*", true)`.
  2. Because Next.js lacks a client-side mounted-slot registry, wildcard refresh calls `updateTag("slot:*")`, which **globally invalidates every `"use cache"` slot across the entire application** — including the unmounted L1 and Page slots on the previous route. When the user presses Browser `Back`, Next.js re-executes the invalidated slots and displays poisoned **`999`** instead of preserving the previously refreshed `731 / 732`.
  3. **Contrast with Dinou:** Dinou tracks mounted `<DinouCacheSlot>` instances on the client; `refreshSlot("*", { fresh: true })` on `no_layout` / `reset_layout` only fetches the slot(s) currently mounted (`733`), fires `0` requests for unmounted slots, and Browser `Back`/`Forward` cleanly restore `731 / 732`.

---

### Check `#65` — `rigorous-cube-65-ppr-not-found: 404 not_found.tsx under cached PPR L1 + missing/res.status(404) & res.cookie() inside PPR dynamic hole`

- **Observed Failure Output:**
  `cookie set inside PPR dynamic hole did not flush to document.cookie (got: "")`
- **Root Cause ID:** `RC-06`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/ppr-not-found/page.tsx` (`NfHoleB`, lines 26–33)
  - `scripts/verify.mjs` (Check `#65`)
- **Analysis:**
  1. Steps 1–3 (`404` under cached PPR L1 using a catch-all `[...missing]` bridge, `?missing=1` inside a PPR hole, and recovery) pass on Next.js.
  2. In Step 4 (`?setCookie=1`), `NfHoleB` attempts `(await cookies()).set("ppr_hole_ck", "from-ppr-hole", { path: "/" })`. Next.js strictly forbids mutating cookies inside Server Components and PPR dynamic holes (throwing an error — only Server Actions and Route Handlers may call `cookies().set()`), so `document.cookie` remains `""`.
  3. **Contrast with Dinou:** `getContext().res.cookie("ppr_hole_ck", "from-ppr-hole", { path: "/" })` works inside both synchronous Server Components (via `Set-Cookie` header) and streamed PPR dynamic holes after shell flush (via inline `document.cookie` flush for non-HttpOnly cookies).

---

### Check `#66` — `rigorous-cube-66-groups-catchall: sibling route groups (alpha)/(beta) & [[...slug]] catch-all cold ISG under 3D Triple Synergy` *(`16.5.x` regression · `1/5` PASS / `4/5` FAIL)*

- **Observed Failure Output (`1/5` PASS — `4/5` runs failed on Linux droplet):**
  `waitForText(#cube-grp-alpha-shell-seq === "762") timed out (actual="100"): page.waitForFunction: Timeout 12000ms exceeded.`
  *(Consistently passed on `16.4.6`; fails `4/5` runs on the Linux droplet on `16.5.1`, hitting `RC-14` either in Part A on `#cube-grp-alpha-shell-seq` or in Part B on `#cube-ca-l2-shell-seq`.)*
- **Root Cause ID:** `RC-14` *(Route-cache poisoning regression introduced in `16.5.0`, still present in `16.5.1`)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/groups/(alpha)/layout.tsx`
  - `apps/next/src/app/rigorous/cube/catchall-isg/[[...slug]]/layout.tsx`
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeGrpAlphaShellState`, `getCubeCaL2ShellState`, `getCubeCaL2SlotState`)
  - `scripts/verify.mjs` (Check `#66`)
- **Analysis:**
  1. Both Part A (sibling route group `(alpha)`: `refreshSlot("cube-grp-alpha-slot", true)` followed immediately by `revalidateTag("cube-grp-alpha-shell")` + `page.reload()`) and Part B (`[[...slug]]` catch-all `/docs`: `refreshSlot("cube-ca-l2-slot-docs", true)` followed immediately by `revalidateTag("cube-ca-l2-docs")` + `page.reload()`) trigger the exact same `RC-14` race window.
  2. Because the DOM receives the refreshed slot value from the Server Action response while `router.refresh()`'s background `ResponseCache.handleRevalidate()` is still regenerating the route shell (with the shell still snapshotted at `100`), the subsequent `revalidateTag(...)` executes **before** that background `handleRevalidate()` calls `FileSystemCache.set()`. The stale render then commits with `lastModified > expiredAt`, permanently poisoning `#cube-grp-alpha-shell-seq` (or `#cube-ca-l2-shell-seq`) at `"100"` across `page.reload()`.
  3. Across `5` consecutive full runs on the dedicated Linux droplet on `16.5.1`, `#66` failed `4/5` times (`1/5` PASS), illustrating the timing-sensitive race window of `RC-14`.
  4. **Contrast with Dinou (`10.0.15`):** Slot refreshes never regenerate or overwrite the layout shell cache, and monotonic invalidation epochs guarantee zero stale-write-wins races under any concurrency load.

---

### Check `#68` — `rigorous-cube-68-plugin-ctx: custom plugin/proxy context propagation across SSR, soft-nav, live refreshSlot & background reval`

- **Observed Failure Output:**
  `live refreshSlot must NOT re-execute poisoned enclosing dynamic L2 host (expected 791, got 999)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/proxy.ts`
  - `apps/next/src/app/rigorous/cube/plugin-ctx/dyn-l2/layout.tsx`
  - `apps/next/src/app/rigorous/cube/plugin-ctx/dyn-l2/page.tsx`
  - `scripts/verify.mjs` (Check `#68`)
- **Analysis:**
  1. Steps 1–2 (concurrent multi-tenant SSR isolation with zero cross-request leakage and soft-nav `proxy.ts` context propagation) pass on Next.js.
  2. In Step 3, after switching the tenant cookie to `tenant-slot` and poisoning `cubePlugDynL2HostSeq = 999`, calling `refreshSlot("cube-plug-l2-dyn-slot", true)` triggers `router.refresh()`, which re-executes the enclosing dynamic L2 host (`791 → 999`).
  3. **Contrast with Dinou:** Dinou runs `plugin.onRequest` cleanly on `/____rsc_slot____` requests, propagating the new tenant context (`tenant-slot`) into the refreshed slots without re-executing the enclosing dynamic L2 host (`791`).

---

### Check `#69` — `rigorous-cube-69-query-ppr: same-pathname query transitions (?tab=a<->?tab=b->Back) & surgical router.refresh() vs { layout: true }`

- **Observed Failure Output:**
  `router.refresh() (page-only) must NOT re-execute L1 PPR hole (expected 100, got 815)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/query-ppr/layout.tsx`
  - `apps/next/src/app/rigorous/cube/query-ppr/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx`
  - `scripts/verify.mjs` (Check `#69`)
- **Analysis:**
  1. Step 1 (same-pathname query transitions `?tab=overview&sort=asc ↔ ?tab=metrics&sort=desc → Back` preserving L1 client state) passes on Next.js.
  2. In Step 2, clicking `#btn-refresh-page` (`router.refresh()`) re-executes the entire route tree including L1's PPR dynamic hole (`100 → 815`), because Next.js has no page-only `router.refresh()` scope distinct from layout-inclusive refresh.
  3. **Contrast with Dinou:** Dinou's `router.refresh()` updates only the Page PPR hole (`816`) while leaving L1's PPR hole untouched (`100`), and `router.refresh({ layout: true })` then explicitly refreshes L1's hole (`815`).

---

### Check `#75` — `rigorous-cube-75-reval-path: revalidatePath() across (alpha)/(beta), [[...slug]] 0/2 segs, dynamic L2 ancestor, query/hash strip, relative path & monotonic updates`

- **Observed Failure Output:**
  `waitForText(#cube-ca-outer-shell-seq === "100") timed out (actual="999")`
- **Root Cause ID:** `RC-04`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/catchall-isg/layout.tsx`
  - `apps/next/src/app/rigorous/cube/catchall-isg/[[...slug]]/layout.tsx`
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeCaOuterShellState`, `getCubeCaL2ShellState`)
  - `apps/next/src/app/rigorous/rigorous-actions.ts` (`rigorousRevalidatePath`)
  - `scripts/verify.mjs` (Check `#75`)
- **Analysis:**
  1. **Primary Failure (Optional Catch-All Layout Collision):** Both the outer layout (`catchall-isg/layout.tsx`) and the 0-segment optional catch-all layout (`catchall-isg/[[...slug]]/layout.tsx` when `slug === undefined`) resolve to the exact same URL path `/rigorous/cube/catchall-isg`. Calling `revalidatePath("/rigorous/cube/catchall-isg")` cannot distinguish the outer parent layout from the co-located 0-segment `[[...slug]]` layout (and native Next.js `revalidatePath` purges all ancestor layouts regardless), turning poisoned `#cube-ca-outer-shell-seq` from `100 → 999`.
  2. **Secondary Failure (No Query/Hash Normalization or Relative Path Support):** Later in Step 4 of Check `#75`, `revalidatePath("/rigorous/cube/group-collision/promo/?foo=bar#hash")` and relative `revalidatePath("../settings")` are tested; Next.js `revalidatePath()` does not resolve relative segments (`./`, `../`) against the active request URL.
  3. **Contrast with Dinou:** Dinou tracks segment-level layout identities separately from parent layouts and implements `normalizeRevalidatePath()` with query/hash/trailing-slash stripping and relative `"./"` / `"../"` resolution from `requestStorage`.

---

### Check `#76` — `rigorous-cube-76-reval-tag: 5-slot shared fan-out, raw slot ID vs tag, ancestor-first cascade & partial-failure slotBackups rollback`

- **Observed Failure Output:**
  `waitForText(#cube-tm-partial-b-seq === "100") timed out (actual="<missing>")`
- **Root Cause ID:** `RC-03`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/reval-tag-matrix/dyn-l2/l3/page.tsx` (`TmPartialA`, `TmPartialB`)
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeTmPartialAState`, `getCubeTmPartialBState`)
  - `scripts/verify.mjs` (Check `#76`)
- **Analysis:**
  1. Steps 1–3 (5-slot shared tag fan-out across all 3D placements while shells stay `100`, raw slot ID vs. declared tag, and ancestor-first `L1 → L3 → Page` cascade) all pass cleanly on Next.js.
  2. In Step 4, `"cube-tm-partial-fail"` invalidates both Slot A (`841`) and Slot B (`cubeTmPartialBThrow = true`, throws `TM_PARTIAL_B_BOOM`). Next.js commits Slot A (`841`) but discards Slot B's valid cached entry (`100`) without atomic rollback, so on reload Slot B throws into `<RigorousHoleErrorBoundary>` and `#cube-tm-partial-b-seq` is `<missing>`.
  3. **Contrast with Dinou:** Dinou snapshots `slotBackups` prior to regeneration; when Slot B throws during `revalidateTag`, Slot A commits (`841`) while Slot B atomically restores its last-known-good `100`, then cleanly advances to `842` once the fault is cleared.

---

### Note on Check `#78` — `rigorous-cube-78-refresh-slot` *(Passed `5/5` in current run; previously `4/5` flaky under `RC-14`)*

- In the current official 5-run verification (`results/verify.json`), Check `#78` **passed `5/5` on Next.js `16.5.1`** (after minimizing cached-segment payloads in `next-cached-segments.ts`, which shortened background `handleRevalidate()` duration). In an earlier 5-run `16.5.0` verification, `#78` failed `1/5` times with `#cube-rsm-outer-seq` stuck at `"100"` under `RC-14` right after `refreshSlot("cube-rsm-inner") → refreshSlot("cube-rsm-outer")` — illustrating that `RC-14` is a genuine timing-sensitive concurrency race that manifests on `#32`, `#42`, `#66`, `#86` (and under slower I/O on `#60` and `#78`).

---

### Check `#79` — `rigorous-cube-79-ttl-matrix: simultaneous L1(1s)+L2(1s) cascade, all-3-axes 1s slots, per-param revalidate(params) & mid-ISR dynamic bailout`

- **Observed Failure Output:**
  `Mid-ISR dynamic bailout failed for live-alpha (status=200, hasAlpha=false, hasStatic=false)`
- **Root Cause ID:** `RC-05`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/ttl-matrix/mid-isr-bailout/page.tsx`
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeTtlBailoutCachedState`)
  - `scripts/verify.mjs` (Check `#79`)
- **Analysis:**
  1. Steps 1–3 (simultaneous `L1(1s) + L2(1s)` cascade, all-4 1 s slots under asymmetric PPR, and per-param `fast(1s)/slow(3600s)/live(0s)`) all pass on Next.js.
  2. In Step 4, `/rigorous/cube/ttl-matrix/mid-isr-bailout` starts as a cached 1 s ISR page (`probe = "static"`). When `cubeTtlTriggerBailout` flips to `true` after TTL expiration, `getCubeTtlBailoutCachedState()` dynamically invokes `await headers()` to read `x-ttl-probe`.
  3. Under Next.js 16 `cacheComponents: true`, invoking dynamic request APIs (`headers()`, `cookies()`, `connection()`) inside a `"use cache"` scope throws a runtime error (caught by `<RigorousHoleErrorBoundary>`, rendering neither `live-alpha` nor `static`). A previously cached `"use cache"` route cannot dynamically bail out mid-ISR to live request-time rendering.
  4. **Contrast with Dinou:** Dinou detects dynamic context access (`getContext().req.headers`) during ISR regeneration, automatically bails out of static caching into live dynamic SSR (`live-alpha` / `live-beta`), and serves fresh per-request headers without crashing.

---

### Check `#80` — `rigorous-cube-80-reval-surfaces: Server Function & API/Plugin Webhook revalidation (tag/layout/page/path)`

- **Observed Failure Output:**
  `waitForText(#cube-tm-l1-shell-seq === "100") timed out (actual="999")`
- **Root Cause ID:** `RC-04`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/api/cube-webhook/route.ts` (line 23: `revalidatePath(target)`)
  - `apps/next/src/app/rigorous/cube/reval-tag-matrix/layout.tsx`
  - `scripts/verify.mjs` (Check `#80`)
- **Analysis:**
  1. Surface A (Server Action) and Surface B webhook calls for `op: "tag"`, `op: "layout"`, and `op: "page"` all pass on Next.js.
  2. On the 4th webhook call (`op: "path"`, `target: "/rigorous/cube/reval-tag-matrix/dyn-l2/l3"`), `apps/next/src/app/api/cube-webhook/route.ts` invokes Next.js's native `revalidatePath(target)`. Because Next.js's native `revalidatePath(leafPath)` invalidates the entire route tree including ancestor layouts, it purges the poisoned `L1` layout two levels above (`L1 → dyn-l2 → L3 → Page`), turning `#cube-tm-l1-shell-seq` from `100 → 999`.
  3. **Contrast with Dinou:** Dinou's `revalidatePath(leaf)` is strictly leaf-scoped, updating `L3` and `Page` while preserving ancestor `L1` untouched at `100`.

---

### Check `#81` — `rigorous-cube-81-mid-isr-status: 200 static/PPR -> notFound(404), res.status(410), redirect/res.redirect/ClientRedirect, causal _old`

- **Observed Failure Output:**
  `TTL=1s Mid-ISR 200->404 expected 404 + cube-mis-404-view, got status=200`
- **Root Cause IDs:** `RC-05` *(Primary)*, `RC-06` *(Secondary)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/mid-isr-status/to-not-found-ttl/[slug]/page.tsx`
  - `apps/next/src/app/rigorous/cube/mid-isr-status/to-gone-410/page.tsx`
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeMisNotFoundTtlState`, `getCubeMisGone410State`)
  - `scripts/verify.mjs` (Check `#81`)
- **Analysis:**
  1. **Primary Failure (`RC-05` — Short-TTL `<Suspense>` `200 OK` Status Lock):** Under Next.js 16 `cacheComponents: true`, any `"use cache"` function with `expire < 300` (`revalidate: 1, expire: 1`) must be awaited inside `<Suspense>`. PPR flushes the static shell and HTTP `200 OK` headers immediately before evaluating the body; when the 1 s TTL expires and `notFound()` runs inside the suspended subtree, Next.js streams `not-found.tsx` UI under HTTP **`200 OK`** instead of **`404 Not Found`**.
  2. **Secondary Failure (`RC-06` — No Server Component `410 Gone` API):** The immediately following sub-case tests a cached `200` page transitioning mid-ISR to HTTP **`410 Gone`** (`/to-gone-410`). Next.js App Router pages (`page.tsx`) expose no `res.status(410)` API (`next/navigation` only offers `notFound()` and `redirect()`/`permanentRedirect()`).
  3. **Contrast with Dinou:** Dinou evaluates route-level `revalidate = 1` and `getContext().res.status(410)` before committing response headers, transitions non-200 outcomes cleanly (`transitionPageToDynamicTombstone`), serves genuine HTTP `404` and `410` mid-ISR, and cleanly recovers back to cached `200 OK`.

---

### Check `#84` — `rigorous-cube-84-encoded-params: Unicode/space/+ encoded dynamic params (café, hello world, 東京) across SSR/ISG, trailing slash, CacheSlot & revalidate*()`

- **Observed Failure Output:**
  `Encoded SSR café/crème brûlée expected 200 + decoded params, got status=200`
- **Root Cause IDs:** `RC-07` *(Primary)*, `RC-04` *(Secondary)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/encoded-params/[category]/layout.tsx`
  - `apps/next/src/app/rigorous/cube/encoded-params/[category]/[slug]/page.tsx`
  - `apps/next/src/app/rigorous/cube/encoded-params/actions.ts`
  - `scripts/verify.mjs` (Check `#84`)
- **Analysis:**
  1. **Primary Failure (`RC-07` — Undecoded Percent-Encoded Runtime `params` & Tag Drift):** Requesting `GET /rigorous/cube/encoded-params/caf%C3%A9/cr%C3%A8me%20br%C3%BBl%C3%A9e` passes raw percent-encoded strings to `await params` (`category === "caf%C3%A9"`, `slug === "cr%C3%A8me%20br%C3%BBl%C3%A9e"`), contradicting the decoded UTF-8 strings from `generateStaticParams()` and causing tag/key drift (`enc-cat-caf%C3%A9` vs. `enc-cat-café`).
  2. **Secondary Failure (`RC-04` — No Relative `revalidatePath("./")`):** Next.js `revalidatePath("./")` does not resolve relative paths against the active request URL inside Server Actions.
  3. **Contrast with Dinou:** Dinou canonically decodes dynamic segments across SSG, ISG, SSR, all RSC endpoints, and `normalizeRevalidatePath()` (including relative `"./"`), with zero shadow cache directories.

---

### Check `#85` — `rigorous-cube-85-http-head-headers: RFC 9110 HEAD (empty body, exact status, 0 spurious PPR hole execs) & custom Cache-Control/Vary/X-* header preservation`

- **Observed Failure Output:**
  `GET dynamic-vary missing Vary: Accept-Language, got "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"`
- **Root Cause IDs:** `RC-10` *(Primary)*, `RC-06` *(Secondary)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/proxy.ts` (`res.headers.set("Vary", "Accept-Language")`)
  - `apps/next/src/app/rigorous/cube/http-head-headers/dynamic-vary/page.tsx`
  - `scripts/verify.mjs` (Check `#85`)
- **Analysis:**
  1. **Primary Failure (`RC-10` — `Vary` Header Clobbering):** Although `proxy.ts` sets `Vary: Accept-Language` on `/dynamic-vary`, App Router rendering unconditionally overwrites `Vary` with Next.js's internal RSC negotiation list (`"rsc, next-router-state-tree, ..."`), silently dropping `Accept-Language` instead of merging it.
  2. **Secondary Failure (`RC-06` — Missing Page `res.setHeader()` & `410` Status APIs):** App Router pages cannot set custom headers (`X-Cube-Page-Dyn`, `Vary`) directly from `page.tsx` and cannot return HTTP `410` on `HEAD /mid-isr-status/to-gone-410`.
  3. **Contrast with Dinou:** Dinou merges/preserves custom `Cache-Control`, `Vary`, and `X-*` headers from both `plugin.onRequest` and `getContext().res.setHeader()` across static, PPR, dynamic, and revalidated paths, and serves RFC 9110 empty-body `HEAD` responses across `200`, `404`, `410`, and `302` routes (without executing dynamic PPR holes).

---

### Check `#86` — `rigorous-cube-86-edge-races-slots-cache: concurrent reval races, multi-slot shared-tag TTL, revalidate=false/0.5/-1, not_found/error slots & React.cache() isolation`

- **Observed Failure Output (Next.js `16.5.1`):**
  `waitForText(#cube-er-perm-slot-seq === "906") timed out (actual="100"): page.waitForFunction: Timeout 12000ms exceeded.`
  *(On Next.js `16.4.6`, `revalidateTag("er-perm-tag") -> 906` passed and the check failed later on `RC-08`: `not_found.tsx slot baseline expected 404 + slot seq 100, got status=404 seq=null`.)*
- **Root Cause IDs:** `RC-14` *(Primary first-abort in `16.5.x`)*, `RC-08` *(Underlying unfixed failure)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/edge-races/multi-slots/page.tsx` (`ErPermSlotInner`)
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeErPermSlotState`, `cacheLife("max")`)
  - `apps/next/src/app/rigorous/cube/edge-races/not-found.tsx`
  - `apps/next/src/app/rigorous/cube/edge-races/error.tsx`
  - `scripts/verify.mjs` (Check `#86`)
- **Analysis:**
  1. **Primary First-Abort in `16.5.x` (`RC-14` — Confirmed via `NEXT_PRIVATE_DEBUG_CACHE=1`):** Immediately after `revalidateTag("er-multi-shared")` + `refreshSlot("er-multi-shared", true)` updates `#cube-er-slot-a-seq` (`904`) and `#cube-er-slot-b-seq` (`905`), the test calls `revalidateTag("er-perm-tag")` (expiring `er-perm-tag` at `T_perm` and populating `DefaultCacheHandler` with `906`) followed by `page.reload()`. However, the async `router.refresh()` from `refreshSlot("er-multi-shared")` had already started a `ResponseCache.handleRevalidate()` that snapshotted **`er-perm-slot = 100`**. `page.reload()` misses `FileSystemCache` (`expired tags`), calls `ResponseCache.revalidate(key)`, and **joins that pre-invalidation in-flight render** via `revalidateBatcher.batch(key)`. The stale render then commits `FileSystemCache.set()` with `lastModified > T_perm` — serving **`100`** on reload `#1` **and** permanently poisoning reload `#2` (and all subsequent requests for the full `cacheLife("max")` lifetime) with zero expired tags reported.
  2. **Underlying Unfixed Failure (`RC-08` — Nested `not-found.tsx` & Client-Only `error.tsx`):** Even without `RC-14`, requesting `GET /rigorous/cube/edge-races/missing-leaf` renders global `/_not-found` instead of `edge-races/not-found.tsx`, and Next.js's `"use client"` requirement on `error.tsx` prevents hosting a server-cached slot inside `error.tsx`.
  3. **Contrast with Dinou (`10.0.15`):** Dinou isolates per-slot storage with monotonic invalidation epochs (zero route-cache poisoning on `er-perm-tag`), automatically resolves the nearest segment `not_found.tsx` on unmatched URLs, and supports Server Component `error.tsx` boundaries hosting `<DinouCacheSlot>`.

---

### Check `#87` — `rigorous-z-87-http-security: CSRF Origin/XFH/Sec-Fetch-Site, 413 body cap, prod error redaction (SF/SSR/RSC/PPR/Slot), Open Redirect, traversal & Range 206/416`

- **Observed Failure Output:**
  `CSRF spoofed X-Forwarded-Host must reject (>=400) without executing action: status=200, pingCount=3 (expected 2)`
- **Root Cause IDs:** `RC-09` *(Primary)*, `RC-10` *(Secondary)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/z/security/page.tsx`
  - `apps/next/src/app/rigorous/z/security/actions.ts`
  - `apps/next/public/z-range-sample.txt`
  - `scripts/verify.mjs` (Check `#87`)
- **Analysis:**
  1. **Primary Failure (`RC-09` — Standalone Defense-in-Depth Hardening & Open-Redirect Defaults):**
     - **`X-Forwarded-Host` Without `trustProxy` (`action-handler.js:357`):** Replaying a Server Action `POST` with `X-Forwarded-Host: evil.invalid` + `Origin: https://evil.invalid` against standalone `next start` trusts `X-Forwarded-Host` unconditionally (assuming a trusted reverse proxy overwrites it), returns **`200 OK`**, and executes the mutation (`2 → 3`). *(Note: standard browsers cannot inject `X-Forwarded-Host` cross-origin without CORS preflight, so this applies to standalone / misconfigured-proxy or non-browser threat models.)*
     - **`Sec-Fetch-Site: cross-site` Without `Origin` (`action-handler.js:434`):** Omitting `Origin` while sending `Sec-Fetch-Site: cross-site` also returns **`200 OK`** with only a server warning (Next.js relies on browsers sending `Origin` on `POST` and does not inspect `Sec-Fetch-Site`).
     - **Open Redirects (`//` and `/\`):** `redirect("//evil.invalid/pwn")` and `redirect("/\\evil.invalid/pwn")` navigate externally, leaving Open-Redirect validation to application code.
  2. **Secondary Failure (`RC-10` — Objective HTTP Protocol Bugs: `500` on `>1 MB` Body & Unsatisfiable `Range`):**
     - A `1.25 MB` Server Action payload is blocked from executing but returns HTTP **`500`** instead of RFC 9110 **`413 Payload Too Large`**.
     - `Range: bytes=99999-100000` on `public/z-range-sample.txt` (100 B) crashes with HTTP **`500`** instead of RFC 9110 **`416 Range Not Satisfiable`**.
  3. **Contrast with Dinou:** Dinou ignores untrusted `X-Forwarded-Host` unless `security.trustProxy: true` is set, rejects `Sec-Fetch-Site: cross-site` without `Origin`, sanitizes `//`, `/\`, and `javascript:` redirects to `/`, returns RFC **`413`** with `Connection: close` (RFC 9112 §9.6), and serves RFC **`206` / `416`** byte ranges cleanly.

---

### Check `#90` — `rigorous-z-90-env-secret-isolation: zero private env canaries in client bundles/SSR/RSC/typegen (direct/destr/bracket/alias) & anti-bot .env shield`

- **Observed Failure Output:**
  `SECRET LEAKED in SSR HTML (Pass B client SSR leaked Node process.env!): CANARY_PRIVATE_9F8E7D6C`
- **Root Cause ID:** `RC-11`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/.env`
  - `apps/next/src/app/rigorous/z/env-isolation/env-client.tsx`
  - `apps/next/src/app/rigorous/z/env-isolation/page.tsx`
  - `scripts/verify.mjs` (Check `#90`)
- **Analysis:**
  1. This check tests **defense-in-depth** against a common developer mistake (forgetting the public prefix or importing a shared helper in a `"use client"` component): both apps' `env-client.tsx` files are identical and intentionally reference private env variables via direct, destructured, bracket, and aliased `process.env` lookups.
  2. Next.js **does** protect emitted browser bundles (`.next/static/` stays completely clean, and `.env` HTTP probes pass), **but** evaluates `"use client"` components (`Z94EnvClient`) during SSR directly against Node.js's live `process.env` — so any accidental non-`NEXT_PUBLIC_*` lookup resolves to the real server secret (`CANARY_PRIVATE_9F8E7D6C`, `CANARY_SECRET_1A2B3C`) in the initial SSR HTML and triggers **`Minified React error #418`** when the browser hydrates `undefined`.
  3. **Contrast with Dinou:** Dinou's Dual-Engine compiles Pass B (`ssr-engine`) with `defineProcessEnvObject: true`, statically exposing only `DINOU_PUBLIC_*` keys to Client Component SSR (`0` secret leaks even when `"use client"` code references a private key, `0` `#418` hydration errors) while Pass A Server Components retain full server `process.env` access.

---

### Check `#91` — `rigorous-z-91-router-ux-resilience: slow-redirect race abort, scroll restoration Back/Forward, scroll={false}, async Suspense #hash & mid-SPA 503 recovery`

- **Observed Failure Output:**
  `Async <Suspense> #hash failed to scroll down to #z95-anchor-bottom (scrollY=0)`
- **Root Cause ID:** `RC-12`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/z/router-ux/tall-a/tall-a-client.tsx`
  - `apps/next/src/app/rigorous/z/router-ux/tall-b/page.tsx`
  - `apps/next/src/app/rigorous/z/router-ux/flaky/page.tsx`
  - `scripts/verify.mjs` (Check `#91`)
- **Analysis:**
  1. **No Deferred `#hash` Scroll Observer:** Next.js passes rapid slow-redirect cancellation, `scroll={false}`, and Back/Forward scroll restoration, but when soft-navigating to `/tall-b#z95-anchor-bottom` where the target anchor streams inside a `350 ms` `<Suspense>` boundary, App Router checks for the anchor synchronously on commit and never retries on DOM insertion, leaving `window.scrollY === 0`.
  2. **Mid-SPA `503` Causes Hard MPA Reload:** When the first soft-navigation fetch to `/flaky` returns HTTP `503`, App Router triggers a full browser MPA navigation, wiping in-memory SPA state (`window.__Z95_SPA_ALIVE__ === undefined`).
  3. **Contrast with Dinou:** Dinou's `scheduleHashScroll()` observes async `<Suspense>` insertions via a bounded `MutationObserver` and scrolls cleanly to `#z95-anchor-bottom`, and transient `503` fetches evict the failed entry in place so subsequent soft-navigations recover with SPA state intact.

---

### Check `#95` — `rigorous-z-95-http-etag-options-errtitle: static ETag/If-None-Match -> 304 (0 bytes), OPTIONS hygiene & React 19 <title> recovery across error.tsx + Back`

- **Observed Failure Output:**
  `OPTIONS /z-range-sample.txt returned 500`
- **Root Cause IDs:** `RC-10` *(Primary)*, `RC-08` *(Secondary)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/public/z-range-sample.txt`
  - `apps/next/src/app/rigorous/z/err-title/a/page.tsx`
  - `apps/next/src/app/rigorous/z/err-title/crash/error.tsx`
  - `scripts/verify.mjs` (Check `#95`)
- **Analysis:**
  1. **Primary Failure (`RC-10` — `OPTIONS` on `public/` Static File Returns `500`):** Next.js passes `ETag`/`304` (0 B) and returns `405` on `OPTIONS /rigorous/z/err-title/a`, but sending `OPTIONS /z-range-sample.txt` crashes Next.js's static file handler with HTTP **`500 Internal Server Error`**.
  2. **Secondary Failure (`RC-08` — Client-Only `error.tsx` Duplicate `<title>`):** Because `error.tsx` must be `"use client"` and cannot export `metadata`, rendering `<title>Z100 Crash Recovery</title>` leaves the root layout's metadata `<title>` first in `<head>` (2 `<title>` elements), so `document.title` stays `"Next.js 16.5.1 · benchmark"` instead of updating to `"Z100 Crash Recovery"`.
  3. **Contrast with Dinou:** Dinou serves `ETag`/`304`, handles `OPTIONS` without `500`s, and cleanly hoists a single `<title>Z100 Crash Recovery</title>` from `error.tsx` (restoring `"Z100 Title A"` on `Back`).

---

### Check `#99` — `rigorous-z-99-skew-fuzz-sse: stale Server Action ID skew, malformed JSON/multipart fuzzing (4xx + keep-alive) & SSE TTFC + request.signal/cancel abort cleanup`

- **Observed Failure Output (Next.js `16.5.1`):**
  `Malformed fuzz (truncated-json) expected 4xx, got HTTP 500 (body: 0:{"a":"$@1","q":"","i":false,"b":"vMCo4uLTPGPaYjlp3YLL-"}\n1:E{"digest":"1197991107"}\n)`
- **Root Cause ID:** `RC-10`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/z/skew-fuzz/actions.ts` (`z104ValidPingAction`)
  - `apps/next/src/app/rigorous/z/skew-fuzz/page.tsx` & `skew-client.tsx`
  - `apps/next/src/app/api/z104-sse/route.ts`
  - `node_modules/next/dist/server/app-render/action-handler.js` (`handleAction()`, lines `679`, `770`, `909–912`)
  - `scripts/verify.mjs` (Check `#99`)
- **Complete Sub-Case Diagnostic Breakdown on Next.js `16.5.1`:**
  1. **Deployment Skew (`stale-next-action`) — PASS:** Sending a `POST` with a fabricated stale `next-action: 00deadbeef...` header hits `getActionModIdOrError()` → `handleUnrecognizedAction()` and cleanly returns **`HTTP 409 Conflict`** (`"Server Action unavailable."`, `0` stack leak, state untouched).
  2. **SSE Streaming TTFC & Abort Cleanup (`/api/z104-sse`) — PASS:** Under `Accept-Encoding: gzip, br`, Next.js streams `text/event-stream` unbuffered (`content-encoding: none`, `TTFC < 500 ms`), and destroying the client socket after `tick: 2` cleanly triggers both `request.signal.aborted === true` and `ReadableStream.cancel() === true`, halting at `ticks === 2` with `0` leaked server timers.
  3. **Malformed Flight / JSON / Multipart Fuzzing (`5` hostile same-origin `POST`s with a valid `next-action` header) — FAIL (`5/5`):**
     - `truncated-json` (`application/json`, `'{"id":"x","args":[{"broken":'`): **HTTP `500`** (`1:E{"digest":"1197991107"}`) — identical **HTTP `500`** when sent with Next.js's native `text/plain;charset=UTF-8` (`'[{"broken":'`)!
     - `corrupt-multipart` (`multipart/form-data; boundary=----Z104BrokenBoundary`, `'--not-a-valid-boundary\r\n'`): **HTTP `500`**.
     - `binary-octet` (`application/octet-stream`, `Uint8Array([0xff, 0x00, 0xfe, 0x01, 0x80])`): **HTTP `500`**.
     - `empty-body` (`application/json` *and* `text/plain;charset=UTF-8`, `""`): **HTTP `500`**.
     - `deep-json` (`"[".repeat(200) + "]".repeat(200)`): **HTTP `200`** — because Next.js accepts a bare JSON array as the action argument tuple without enforcing a nesting depth cap or RPC envelope schema, the fuzzed 200-level array actually executes `z104ValidPingAction` and mutates server state (`count: 1 → 2`).
- **Source-Verified Root Cause (`node_modules/next/dist/server/app-render/action-handler.js`):**
  - Inside `handleAction()`, `decodeReplyFromBusboy()` (line `679`) rethrows busboy framing errors, and `decodeReply(actionData, ...)` (line `770`) is not wrapped in a client-parse `try/catch` at all.
  - Every parse/framing error bubbles into the outer `catch` block (lines `909–912`) — the **exact same catch-all block** (still carrying Next.js's own `// TODO: consider checking if the error is an ApiError and change status code` comment) that unconditionally assigns `res.statusCode = 500;` for all `isFetchAction` errors instead of mapping malformed client request bodies to HTTP `400 Bad Request` (and oversized bodies to `413 Payload Too Large`).
- **Contrast with Dinou (`10.0.15`):** Dinou returns controlled `400 Bad Request` with zero stack-trace leakage on both stale Action IDs (`removed-module=400`, `removed-export=400`) and all `5/5` malformed fuzz payloads (`truncated-json=400`, `corrupt-multipart=400`, `binary-octet=400`, `deep-json=400`, `empty-body=400`), keeps keep-alive sockets healthy, and streams SSE at `TTFC = 2 ms` with immediate `request.signal` + `cancel()` cleanup (`ticks = 2`).

---

### Check `#100` — `rigorous-z-100-strict-csp-nonce: unique per-request CSP nonces across cached PPR & SSR, 100% <script> coverage, 0 browser violations & negative inline block`

- **Observed Failure Output (Next.js `16.5.1`):**
  `PPR req1: expected 100% of 17 <script> tags to carry nonce="wj4NjJNKLeigMV1awE2fyQ==" (missing=11: <script src="/_next/static/chunks/0fdyyhzwx0g9b.js" async=""> | <script src="/_next/static/chunks/2txx47f1szo2q.js" async="">; mismatched=0: )`
- **Root Cause ID:** `RC-13`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/proxy.ts` (official Next.js `x-nonce` + `Content-Security-Policy` pattern)
  - `apps/next/src/app/rigorous/z/csp-nonce/page.tsx` (`◐` PPR), `ssr/page.tsx` (`◐` Partial Prerender), `b/page.tsx` (`○` Static)
  - `node_modules/next/dist/server/app-render/app-render.js` (`withTurbopackBootstrap` / `createNodeInlinedDataStream`, lines `2267`, `2297`, `2343`, `2528`)
  - `scripts/verify.mjs` (Check `#100`)
- **Complete Sub-Case Diagnostic Breakdown on Next.js `16.5.1` (`cacheComponents: true`):**
  1. **`HTTP /rigorous/z/csp-nonce` (`◐` PPR):** `17` `<script>` tags total → only **`6`** (from the dynamically resumed hole chunks) receive `nonce="..."`; all **`11`** `<script>` tags baked into the prerendered static PPR prelude (`/_next/static/chunks/*.js` and initial `self.__next_f.push(...)` inline scripts) carry **no `nonce` attribute**.
  2. **`HTTP /rigorous/z/csp-nonce/ssr` (`◐` Partial Prerender with `<Suspense>` + `connection()`):** Identical result — `17` `<script>` tags total, **`6`** with nonce, **`11`** missing nonce in the static prelude.
  3. **`HTTP /rigorous/z/csp-nonce/b` (`○` Static):** `18` `<script>` tags total → **`0`** with nonce, **`18`** missing nonce.
  4. **Real Chromium Enforcement (`/rigorous/z/csp-nonce`):** Chromium enforces the strict `script-src 'self' 'nonce-...' 'strict-dynamic'` policy and **blocks all `11` un-nonced static-shell `<script>` tags** (`11` `script-src-elem` `securitypolicyviolation` events), completely **breaking React hydration** — clicking `#btn-z105-client` leaves `#z105-client-count === "0"`.
- **Source-Verified Root Cause (`node_modules/next/dist/server/app-render/app-render.js`):**
  - Next.js `16.5.1` still only propagates `nonce` inside dynamic/resume React rendering (`withTurbopackBootstrap`, `createNodeInlinedDataStream`, lines `2267–2528`). It has **no response-delivery HTML `<script>` nonce stamper** for prerendered static (`○`) or PPR (`◐`) preludes. Under Next.js `16.5.1`, strict per-request CSP nonces remain architecturally incompatible with SSG, ISR, and Cache Components / PPR — forcing applications to abandon prerendering altogether (calling `await connection()` dynamically above `<Suspense>`) just to hydrate under strict CSP.
- **Contrast with Dinou (`10.0.15`):** Dinou's `dinou/core/csp-nonce.js` keeps cached SSG/ISR/PPR shells 100% nonce-free in storage and stamps each request's unique cryptographic nonce onto `100%` of `<script>` opening tags at HTTP delivery time via a zero-buffering streaming state machine — passing `#100` with fresh nonces (`nonce1 !== nonce2`, `8/8` scripts on PPR, `9/9` scripts on SSR), `0` Chromium CSP violations across hydration/clicks/Server Action/soft-nav, and all 3 negative XSS vectors blocked.

---

## Consolidated Catalog of Unique Root Causes (`RC-01` – `RC-14`)

Across the standard **100-check `1:1 Parity` suite (`#1–#100`, `5` runs = `500` executions/framework on the dedicated Linux droplet)**, Next.js `16.5.1` fails to achieve `5/5` on **`35` checks**: **`34` framework-attributed checks** (`31` deterministic `0/5` + `3` timing-sensitive `RC-14` flaky checks `#32` `3/5`, `#42` `1/5`, `#66` `1/5`) plus **`1` likely transient timing/GC flake** (`#70` `4/5`, missed the `800 ms` streaming window once on Run 5 after passing `4/5` here and `5/5` on `16.5.0`; `334 / 500` executions passed = `66.8%`). All **`34` framework-attributed non-passing checks** trace back to **`14` distinct, singular causes (`RC-01` – `RC-14`)**:

- **`3` Next.js Bugs, Regressions & Runtime Quirks (`8` primary checks: `5` deterministic `0/5` + `3` `RC-14` flaky):** `RC-14` (`4` primary on droplet: `#32` `3/5`, `#42` `1/5`, `#66` `1/5`, `#86` `0/5` — `16.5.x` regression), `RC-10` (`3` primary checks + secondary `#87`), and `RC-07` (`1` check, known App Router percent-encoded `params` mismatch).
- **`11` Documented Next.js Limitations & Dinou Architectural / Defense-in-Depth Advantages (`26` deterministic `0/5` primary checks):** `RC-01` (`12`, including `#60`), `RC-02` (`3`), `RC-03` (`2`), `RC-04` (`2`), `RC-05` (`2`), `RC-06` (`1`), `RC-08` (`0` prim. / `2` und./sec.), `RC-09` (`1`, standalone `trustProxy`/Fetch-Metadata/redirect hardening), `RC-11` (`1`, Pass B SSR `process.env` isolation), `RC-12` (`1`), and `RC-13` (`1`, strict per-request CSP `nonce` over cached SSG/ISR/PPR shells).

### Quick-Reference Rollup Table

| Root Cause ID | Classification | Unique Singular Root Cause | Primary (First-Abort) Failures | All Affected Checks (Primary + Underlying / Secondary) |
|---|---|---|---:|---|
| **`RC-01`** | Dinou Advantage *(documented Next.js design)* | Route-wide `router.refresh()` only (no page-only or isolated slot refresh endpoint) | **12** | **Primary (12):** `#24`, `#27`, `#33`, `#41`, `#44`, `#45`, `#56`, `#59`, `#60`, `#63`, `#68`, `#69` |
| **`RC-02`** | Dinou Advantage *(documented Next.js design)* | No client-side slot registry, `slotOverrideCache`, or per-slot LWW concurrency guard | **3** | **Primary (3):** `#29`, `#31`, `#64` |
| **`RC-03`** | Dinou Advantage *(documented Next.js design)* | No atomic last-known-good cache rollback when a slot throws during revalidation | **2** | **Primary (2):** `#53`, `#76` |
| **`RC-04`** | Dinou Advantage *(documented Next.js design)* | Coarse `revalidatePath()` (purges ancestor layouts & collides on 0-seg `[[...slug]]`) + no relative paths | **2** | **Primary (2):** `#75`, `#80` · **Secondary (1):** `#84` |
| **`RC-05`** | Dinou Advantage *(documented Next.js limitation)* | Rigid `"use cache"` boundaries (no mid-ISR dynamic bailout & short-TTL `<Suspense>` `200 OK` status lock) | **2** | **Primary (2):** `#79`, `#81` |
| **`RC-06`** | Dinou Advantage *(documented Next.js limitation)* | No Server Component response mutation API (`res.cookie()`, `res.setHeader()`, `res.status(410)`) | **1** | **Primary (1):** `#65` · **Secondary (2):** `#81`, `#85` |
| **`RC-07`** | **Next.js Quirk / Bug** | Runtime `params` remain percent-encoded (`caf%C3%A9`), mismatching `generateStaticParams()` & causing cache-tag drift | **1** | **Primary (1):** `#84` |
| **`RC-08`** | Dinou Advantage *(documented Next.js limitation)* | Nested `not-found.tsx` ignored on unmatched URLs + Client-only `error.tsx` (no server slots / duplicate `<title>`) | **0** | **Underlying / Secondary (2):** `#86` *(masked behind `RC-14` in `16.5.x`)*, `#95` |
| **`RC-09`** | Dinou Advantage *(standalone defense-in-depth)* | Next.js assumes trusted proxy `X-Forwarded-Host`, ignores `Sec-Fetch-Site` when `Origin` is absent, and leaves `//` & `/\` redirect validation to app code (Dinou hardens all three by default) | **1** | **Primary (1):** `#87` |
| **`RC-10`** | **Next.js HTTP Protocol Bug** | `Vary` clobber; `handleAction()` `500` catch-all on malformed JSON/Flight/multipart & `>1 MB` bodies; `500` on `Range: 416` & `OPTIONS` static file | **3** | **Primary (3):** `#85`, `#95`, `#99` · **Secondary (1):** `#87` |
| **`RC-11`** | Dinou Advantage *(documented Next.js SSR behavior)* | Defense-in-depth: `.next/static` stays clean, but Client Component Pass B SSR runs against live Node `process.env` if `"use client"` accidentally reads private keys (Dinou isolates Pass B to `DINOU_PUBLIC_*`) | **1** | **Primary (1):** `#90` |
| **`RC-12`** | Dinou Advantage *(router UX / resilience)* | Missing deferred `#hash` scroll observer for async `<Suspense>` + documented hard MPA reload on mid-SPA `503` | **1** | **Primary (1):** `#91` |
| **`RC-13`** | Dinou Advantage *(documented Next.js limitation)* | Next.js documents CSP `nonce` as incompatible with prerendered Static (`○`) & PPR (`◐`) shells; Dinou stamps per-request nonces at HTTP delivery time | **1** | **Primary (1):** `#100` |
| **`RC-14`** | **Next.js `16.5.x` Regression Bug** | Stale-write-wins route-cache poisoning in `ResponseCache.revalidateBatcher` + post-render `FileSystemCache.set()` `lastModified` | **4** | **Primary (4):** `#32` *(flaky `3/5`)*, `#42` *(flaky `1/5`)*, `#66` *(flaky `1/5`)*, `#86` *(det. `0/5`)* *(also observed on `#60` and `#78` under slower I/O timing)* |
| **Total** | **`3` Next.js Bug/Quirk RCs (`8`) · `11` Dinou Advantage RCs (`26`)** | **`14` unique `1:1 Parity` root causes** *(+ `1` Playwright timing flake `#70` `4/5`)* | **34** | **100% of all `34` framework-attributed non-passing checks (`31` det. + `3` `RC-14` flaky) in `#1–#100` covered** |

---

### Group A — Client Refresh, Slot Granularity, Cache Lifecycle & Concurrency (`21` primary checks)

#### `RC-01` — Route-Wide `router.refresh()` Only (No Surgical Page-Only or Isolated Slot Refresh Endpoint)
- **Root Cause:** Next.js App Router exposes only one client-side server-refresh primitive: `useRouter().refresh()`, which always re-renders the **entire active route tree** from the root segment downward. It lacks both a page-only refresh scope (distinct from layout refresh) and an isolated sub-tree/slot Flight endpoint (`/____rsc_slot____/<id>`). Whenever a page or `"use cache"` slot is refreshed live alongside a dynamic layout (`revalidate = 0`) or inside/beside a PPR dynamic `<Suspense>` hole, `router.refresh()` unconditionally re-executes every enclosing or sibling dynamic segment.
- **Affected Checks (`12` primary on the Linux droplet):**
  - Page-only vs. layout refresh scope (`2`): **`#24`**, **`#69`**
  - Isolated live / wildcard / tag-only slot refresh without re-executing enclosing dynamic layouts, dynamic pages, or PPR holes (`10`): **`#27`**, **`#33`**, **`#41`**, **`#44`**, **`#45`**, **`#56`**, **`#59`**, **`#60`**, **`#63`**, **`#68`**
- **Dinou Design:** Separate `/____rsc_page____`, `/____rsc_layout____`, and `/____rsc_slot____/<id>` endpoints allow `router.refresh()` (page-only), `router.refresh({ layout: true })`, and `refreshSlot()` to update only the exact targeted sub-tree with zero unintended re-execution of dynamic hosts.

#### `RC-02` — No Client-Side Slot Registry, Override Patch Cache, or Out-of-Order LWW Concurrency Guard
- **Root Cause:** Because Next.js models slot refreshes as server-side `updateTag()` + full-route `router.refresh()` without a client-side slot runtime:
  1. Concurrent slot refreshes have no per-slot monotonic generation token / `AbortController` or server LWW guard, allowing slow stale responses (`250 ms`) to overwrite faster newer ones (`10 ms`).
  2. Refreshing an unmounted sibling slot invalidates the client Router Cache globally instead of storing a lightweight patch in `slotOverrideCache`, forcing full route `_rsc` refetches upon returning to a cached static page.
  3. Wildcard refreshes (`updateTag("slot:*")`) have no client list of currently mounted slots, so they globally invalidate slots belonging to unmounted routes (`no_layout`/`reset_layout`), corrupting Browser `Back` history.
- **Affected Checks (`3` primary):** **`#29`**, **`#31`**, **`#64`**
- **Dinou Design:** Client-side mounted-slot registry, LRU-bounded `slotOverrideCache`, and per-slot monotonic LWW generation tracking + `AbortController` keep concurrent races, unmounted patches, and wildcard refreshes strictly bounded and deterministic.

#### `RC-03` — No Atomic Last-Known-Good Cache Rollback on Throw During Slot Revalidation
- **Root Cause:** When a `"use cache"` entry is invalidated (`updateTag` / `revalidateTag`) and throws an error during regeneration, Next.js evicts the previously valid cache entry and surfaces the runtime error into the nearest Error Boundary (on both live refresh and `F5` reload) rather than atomically falling back to the last-known-good cached payload.
- **Affected Checks (`2` primary):** **`#53`**, **`#76`**
- **Dinou Design:** Snapshots valid slot payloads (`slotBackups`) prior to regeneration and atomically restores the last-known-good cache entry whenever a slot throws, preserving DOM and persisted cache stability until recovery.

#### `RC-14` — Stale-Write-Wins Route-Cache Poisoning in `ResponseCache.revalidateBatcher` + `FileSystemCache.set()` *(`16.5.x` regression)*
- **Root Cause (Code-Verified + `NEXT_PRIVATE_DEBUG_CACHE=1` Traced):** Three interacting mechanisms introduced in Next.js `16.5.0` and still present in `16.5.1` turn concurrent/back-to-back tag invalidations into **permanent route-cache & Resume Data Cache poisoning** (for the entire `3600s` or `cacheLife("max")` TTL):
  1. **Monolithic PPR Route-Cache Snapshot:** Regenerating `/route-cache/APP_PAGE/...` bundles every static `"use cache"` segment of the route into a single HTML/RSC artifact and embedded Resume Data Cache (`RDC`).
  2. **Un-Versioned `ResponseCache.revalidateBatcher` (`node_modules/next/dist/server/response-cache/index.js`, lines `280–318`):** When a first `updateTag(tagA) + router.refresh()` starts `handleRevalidate(key)` (which snapshots un-invalidated `tagB = 100`), any subsequent `router.refresh()` or `page.reload()` arriving *after* `updateTag(tagB)` still joins that **already-in-flight pre-invalidation render** via `this.revalidateBatcher.batch(key)` with zero invalidation-epoch/generation check.
  3. **Post-Render `lastModified` Stamping in `FileSystemCache.set()` (`node_modules/next/dist/server/lib/incremental-cache/file-system-cache.js`, lines `391–407, 453`):** Unlike `"use cache"` (`use-cache-wrapper.js:882`, which records `startTime` *before* execution), `FileSystemCache.set()` stamps `const lastModified = Math.floor(performance.timeOrigin + performance.now())` **at write-completion time (`T_write`)** — both in `FileSystemCache.memoryCache` and on disk (`meta.routeCacheLastModified`) — without re-checking `tagsManifest`. Because `T_write > tagsManifest.get(tagB).expired`, `areTagsExpired(cacheTags, data.lastModified)` (`tags-manifest.external.js:36`) evaluates `expiredAt > lastModified` as **`false`**, permanently cementing the stale `tagB = 100` shell & embedded RDC across every subsequent request and full `F5` reload — even though `DefaultCacheHandler` already holds the fresh updated value.
- **Affected Checks (`4` primary on the Linux droplet across `5` runs):**
  - **`16.5.x` timing-sensitive regressions (`3`):** **`#32`** *(`3/5` PASS; PASSED on `16.4.6`)*, **`#42`** *(`1/5` PASS; PASSED on `16.4.6`)*, **`#66`** *(`1/5` PASS; PASSED on `16.4.6`)*
  - **Prior deterministic failure aborting earlier on `RC-14` (`1`):** **`#86`** *(`0/5`, before underlying `RC-08`)*
  - *(Note: **`#60`** and **`#78`** have also hit `RC-14` under slower I/O timing on `16.5.x`; on this droplet run, `#60` reached its underlying `RC-01` assertion `5/5` and `#78` passed `5/5`.)*
- **Dinou Design (`10.0.15`):** Stores each `<DinouCacheSlot>` independently of route shells (invalidating `slotA` never triggers a monolithic route-shell rewrite containing `slotB`) and guards cache commits with monotonic invalidation generation epochs so superseded in-flight renders are discarded rather than overwriting newer invalidations.

---

### Group B — Server Revalidation, `"use cache"` Boundaries & Response Mutation (`5` primary checks)

#### `RC-04` — Coarse `revalidatePath()` Invalidation (Purges Ancestor Layouts & Collides on Optional Catch-All) + No Relative Path Resolution
- **Root Cause:** Native Next.js `revalidatePath(leafPath)` invalidates the entire route tree including ancestor layouts (e.g., blasting `L1` when revalidating `L1 → dyn-l2 → L3 → Page`). Additionally, URL-based invalidation collides outer layouts with 0-segment optional catch-all `[[...slug]]/layout.tsx` segments sharing the exact same URL, and `revalidatePath()` does not resolve relative paths (`"./"`, `"../settings"`) against the active request URL.
- **Affected Checks (`2` primary, `1` secondary):**
  - **Primary:** **`#75`**, **`#80`**
  - **Secondary:** **`#84`** *(relative `revalidatePath("./")`)*
- **Dinou Design:** Leaf-scoped `revalidatePath()` preserves ancestor layouts, distinguishes outer vs. `[[...slug]]` segment storage keys, and normalizes query strings, hashes, trailing slashes, and relative `./`/`../` paths via `normalizeRevalidatePath()`.

#### `RC-05` — Strict `"use cache"` Boundary Restrictions (No Mid-ISR Dynamic Bailout & Short-TTL `<Suspense>` `200 OK` Status Lock)
- **Root Cause:** Next.js 16 `cacheComponents: true` enforces two rigid static/dynamic boundaries:
  1. Invoking dynamic request APIs (`headers()`, `cookies()`, `connection()`) inside a `"use cache"` function throws a runtime error instead of smoothly transitioning the route to live dynamic SSR on a later ISR regeneration.
  2. Short-TTL caches (`expire < 300`, e.g., `revalidate: 1, expire: 1`) must be wrapped inside `<Suspense>`, causing PPR to flush HTTP `200 OK` headers immediately; calling `notFound()` inside that suspended boundary mid-ISR can no longer change the HTTP status code from `200` to `404`.
- **Affected Checks (`2` primary):** **`#79`**, **`#81`**
- **Dinou Design:** Evaluates route-level TTL and dynamic bailout / tombstone transitions (`transitionPageToDynamic`, `transitionPageToDynamicTombstone`) before committing response headers, supporting both seamless mid-ISR static → dynamic bailout and genuine HTTP `404` status codes after 1 s TTL expiration.

#### `RC-06` — No Server Component Response Mutation API (`res.cookie()`, `res.setHeader()`, `res.status(410)`)
- **Root Cause:** Next.js App Router Server Components (`page.tsx`, layouts, and PPR dynamic holes) cannot mutate HTTP responses: `cookies().set()` throws outside Server Actions / Route Handlers, there is no `res.status(410)` primitive to emit custom non-200 status codes like `410 Gone`, and there is no `res.setHeader()` API to emit route-specific response headers directly from page logic.
- **Affected Checks (`1` primary, `2` secondary):**
  - **Primary:** **`#65`** *(cookie set inside PPR dynamic hole)*
  - **Secondary:** **`#81`** *(mid-ISR `410 Gone`)*, **`#85`** *(page `res.setHeader()` & `HEAD 410`)*
- **Dinou Design:** Exposes `getContext().res` (`status()`, `setHeader()`, `cookie()`) directly inside Server Components and PPR holes (with inline `document.cookie` flushing for post-shell-flush non-HttpOnly cookies).

---

### Group C — App Router Routing, Params & Error/Not-Found Boundaries (`1` primary check, `2` underlying/secondary)

#### `RC-07` — Undecoded Percent-Encoded Runtime `params` Causing Content & Cache-Key Drift
- **Root Cause:** Next.js App Router delivers raw percent-encoded strings (`"caf%C3%A9"`, `"cr%C3%A8me%20br%C3%BBl%C3%A9e"`) in runtime `await params`, contradicting the decoded UTF-8 values returned by `generateStaticParams()`. Any component or cache tag derived from `params` without manual `decodeURIComponent()` suffers rendered mismatches and tag/path invalidation drift.
- **Affected Checks (`1` primary):** **`#84`**
- **Dinou Design:** Canonically decodes dynamic route parameters across SSG, ISG, SSR, all RSC endpoints, and revalidation paths.

#### `RC-08` — Nested `not-found.tsx` Ignored on Unmatched URLs + Client-Only `error.tsx` Limitations
- **Root Cause:** Two structural App Router boundary constraints:
  1. Unmatched sub-paths inside a nested layout bypass that segment's `not-found.tsx` and fall back to global `/_not-found` unless a catch-all explicitly calls `notFound()`.
  2. Requiring `"use client"` on every `error.tsx` prevents hosting Server Component `"use cache"` slots inside error pages and prevents exporting `metadata` — so rendering React 19 `<title>` inside `error.tsx` leaves the root layout's metadata `<title>` first in `<head>` (duplicate `<title>` tags, `document.title` never updates).
- **Affected Checks (`0` first-abort in `16.5.x`, `2` underlying/secondary):**
  - **Underlying:** **`#86`** *(nested `not-found.tsx` + Server Component slot in `error.tsx`; masked in `16.5.x` behind earlier `RC-14` abort)*
  - **Secondary:** **`#95`** *(duplicate `<title>` on `error.tsx`)*
- **Dinou Design:** Automatically resolves the nearest segment `not_found.tsx` on unmatched URLs, allows Server Component `error.tsx` boundaries hosting `<DinouCacheSlot>`, and cleanly hoists a single `<title>` from `error.tsx`.

---

### Group D — Standalone HTTP Protocol, Security & SSR Secret Isolation (`6` primary checks)

#### `RC-09` — Standalone Security Defaults (`X-Forwarded-Host` Trust, Missing `Sec-Fetch-Site` Fallback & Unsanitized Open Redirects) *(Dinou Defense-in-Depth Advantage)*
- **Root Cause:** Next.js `next start` (`action-handler.js:357, 434`) assumes a trusted reverse proxy overwrites `X-Forwarded-Host` (so it has no `trustProxy: false` default), lets missing-`Origin` Server Action `POST`s through with a warning without checking `Sec-Fetch-Site: cross-site` (relying on standard browsers always sending `Origin` on `POST`), and leaves validation of protocol-relative (`//evil.invalid`) or backslash (`/\evil.invalid`) targets in `redirect()` to user code. While standard browsers cannot spoof `X-Forwarded-Host` cross-origin, misconfigured proxies, privacy header strippers, or unvalidated `redirect(next)` parameters remain unprotected by default.
- **Affected Checks (`1` primary):** **`#87`**
- **Dinou Design:** Ignores `X-Forwarded-Host` unless `security.trustProxy: true` is opted in, enforces Fetch Metadata (`Sec-Fetch-Site: cross-site`) rejection even without `Origin`, and normalizes `//`, `/\`, and `javascript:` redirects safely to `/`.

#### `RC-10` — HTTP Protocol & Action Error-Status Defects (`Vary` Clobbering & `500` Crashes on Malformed Action Bodies, `>1 MB` Body, `Range: 416`, `OPTIONS` Static Files)
- **Root Cause:** Next.js's built-in HTTP server and `handleAction()` (`node_modules/next/dist/server/app-render/action-handler.js`, lines `679`, `770`, `909–912`) exhibit four closely related HTTP status/header protocol defects:
  1. Unconditionally overwrites custom `Vary` headers (e.g., `Vary: Accept-Language` from `proxy.ts`) with its internal RSC negotiation header list.
  2. Catch-all `if (isFetchAction) { res.statusCode = 500; }` maps client-side Server Action framing/parse errors (`decodeReply()` / `decodeReplyFromBusboy()` failures on truncated JSON/Flight, corrupt `multipart/form-data`, binary octet streams, empty bodies) AND oversized `>1 MB` `ApiError(413)` payloads to **HTTP `500 Internal Server Error`** instead of RFC 9110 `400 Bad Request` / `413 Payload Too Large` (and accepts deeply nested bare JSON arrays as `200 OK` action invocations).
  3. Crashes with HTTP `500` on `public/` static files when given an unsatisfiable `Range` header (expected `416`) or an `OPTIONS` request.
- **Affected Checks (`3` primary, `1` secondary):**
  - **Primary:** **`#85`** *(`Vary` clobber)*, **`#95`** *(`OPTIONS` static file `500`)*, **`#99`** *(malformed Server Action fuzzing `500` & `deep-json` `200` execution)*
  - **Secondary:** **`#87`** *(`>1 MB` body `500` & unsatisfiable `Range` `500`)*
- **Dinou Design:** Preserves/merges custom `Vary` headers, maps malformed JSON/multipart/codec Server Function requests cleanly to `400 Bad Request` and oversized bodies to RFC `413` with `Connection: close` (RFC 9112 §9.6), returns RFC `206` / `416` on byte-range requests, and handles `OPTIONS` without `500` crashes.

#### `RC-11` — Client Component Pass B SSR Evaluates Against Live Node `process.env` *(Defense-in-Depth Gap)*
- **Root Cause:** Next.js properly strips non-`NEXT_PUBLIC_*` variables from browser bundles (`.next/static/`), but during SSR of `"use client"` components it runs them directly against Node.js's live `process.env` rather than a public-only compile-time object. This does not leak `.env` spontaneously on its own, **but** if `"use client"` code (or a shared utility it imports) accidentally reads a non-`NEXT_PUBLIC_*` key (direct, destructured, bracket, or aliased), Next.js renders the live server secret into the initial SSR HTML and triggers React `#418` hydration mismatches when the browser evaluates `undefined`.
- **Affected Checks (`1` primary):** **`#90`**
- **Dinou Design:** Dual-Engine Pass B (`ssr-engine`) compiles with `defineProcessEnvObject: true`, statically restricting Client Component SSR `process.env` to `DINOU_PUBLIC_*` keys only (`0` leaks, `0` `#418`).

#### `RC-13` — No Response-Delivery CSP `nonce` Stamper for Prerendered Static (`○`) & PPR (`◐`) Shells *(Documented Next.js Limitation / Dinou Advantage)*
- **Root Cause:** Next.js officially documents that strict per-request CSP nonces require dynamic rendering and are incompatible with SSG/ISR/PPR static shells. In `node_modules/next/dist/server/app-render/app-render.js` (lines `2267–2528`), Next.js `16.5.1` only forwards `nonce` to React during live dynamic/resume rendering, leaving all prerendered Static (`○`) and PPR (`◐`) prelude `<script>` tags (`/_next/static/chunks/*.js` and initial `self.__next_f.push(...)` inline scripts) without a `nonce` attribute (`11/17` missing on PPR, `18/18` missing on Static). Under strict `script-src 'self' 'nonce-...' 'strict-dynamic'` (no `'unsafe-inline'`), Chromium blocks all static-shell scripts (`11` `script-src-elem` violations) and prevents client hydration unless prerendering is abandoned.
- **Affected Checks (`1` primary):** **`#100`**
- **Dinou Design:** Keeps cached SSG/ISR/PPR shells 100% nonce-free in storage and stamps each request's fresh cryptographic nonce onto `100%` of `<script>` opening tags at HTTP response delivery time via `dinou/core/csp-nonce.js` (`TransformStream` HTML state machine in `handleRequest()`), delivering strict CSP nonces simultaneously across SSG, ISR, cached PPR shells, and Dynamic SSR with `0` Chromium violations and `0` cache fragmentation.

---

### Group E — Client Router UX & Mid-SPA Failure Resilience (`1` primary check)

#### `RC-12` — Missing Deferred `#hash` Scroll Observer for Async `<Suspense>` & Hard MPA Reload on Mid-SPA `503`
- **Root Cause:** App Router checks for `#hash` targets synchronously on navigation commit and never observes subsequent async `<Suspense>` DOM insertions (leaving `scrollY = 0`), and handles transient mid-SPA `503` fetch failures by falling back to a hard MPA browser reload that wipes all in-memory SPA state.
- **Affected Checks (`1` primary):** **`#91`**
- **Dinou Design:** Uses a bounded `MutationObserver` (`scheduleHashScroll()`) to scroll to `#hash` anchors once async `<Suspense>` / PPR holes commit, and recovers in-place from transient mid-SPA `503` failures without wiping SPA state.
