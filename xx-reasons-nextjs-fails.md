# Next.js 16.5.0 (`cacheComponents: true`, `reactCompiler: true`) — Complete Benchmark Failure Analysis (`#1–#105`)

This technical report documents the concrete, code-verified root causes behind every check that fails on **Next.js `16.5.0`** (`cacheComponents: true`, `reactCompiler: true`) across the complete **105-check (`#1–#105`)** Dinou (`10.0.11`) vs. Next.js (`16.5.0`) 3D Caching Cube & Series Z verification suite ([`scripts/verify.mjs`](scripts/verify.mjs)).

---

## Executive Scorecard (`#1–#105`)

| Metric | Dinou `10.0.11` | Next.js `16.4.6` *(prior)* | Next.js `16.5.0` *(current)* |
|---|---|---|---|
| **Full Suite (`#1–#105`)** | **105 / 105 PASS** | 69 / 105 PASS · 36 / 105 FAIL | **67 / 105 PASS · 38 / 105 FAIL** *(37 deterministic + 1 timing-sensitive race `#67`)* |
| **`1:1 Parity` Checks (`100` total)** | **100 / 100 PASS** | 69 / 100 PASS · 31 / 100 FAIL | **67 / 100 PASS · 33 / 100 FAIL** *(32 deterministic + 1 race `#67`)* |
| **`Dinou-Core` Scope Checks (`5` total: `#63, #68, #74, #78, #98`)** | **5 / 5 PASS** | 0 / 5 PASS · 5 / 5 FAIL | **0 / 5 PASS · 5 / 5 FAIL** *(out-of-core capabilities)* |
| **Unique Singular Root Causes** | `0` | 16 (`13` `1:1` + `3` `Dinou-Core`) | **`17` unique root causes** (`14` `1:1 Parity` + `3` `Dinou-Core`) |

> **Upgrade Delta — Next.js `16.4.6 → 16.5.0`:**
> - **Fixes in `16.5.0`:** **`0` of the `36` deterministic failures** from `16.4.6` were resolved by Next.js `16.5.0`. (Cold-JIT Check `#11` now passes cleanly on the first full-suite run in `26.02 ms`, and `#31` dropped from `pageRscReqs=2` to `pageRscReqs=1` while still failing the `0`-fetch `slotOverrideCache` contract.)
> - **New Regression in `16.5.0` (`RC-17` — Stale-Write-Wins Route-Cache Poisoning):** Upgrading to `16.5.0` introduced a severe concurrency/cache-poisoning bug in `ResponseCache.revalidateBatcher` + `FileSystemCache.set()` (confirmed with `NEXT_PRIVATE_DEBUG_CACHE=1` server traces):
>   - **1 new deterministic regression (`#42`):** `rigorous-hs-cache-slot-deep` (passed on `16.4.6`, now deterministically fails on `16.5.0` with `#hscs-nested-page-slot-seq` and `#hscs-l1-inner-seq` permanently stuck at `"100"` even across full `F5` reload).
>   - **1 new timing-sensitive race regression (`#67`):** `rigorous-cube-67-groups-catchall` (passed on `16.4.6`, failed during the full `#1–#105` run with `#cube-ca-l2-shell-seq` stuck at `"100"`, passed when re-run in isolation under lower event-loop pressure).
>   - **2 prior failures (`#60` and `#90`) now abort earlier on `RC-17`** (`actual="100"`, permanently poisoned across reloads) before ever reaching their still-unfixed underlying `RC-01` (`#60`) and `RC-08` (`#90`) assertions.

> **Pre-Release Hardening Extension Note (`#101–#105`):**
> - `#101` (`use(promise)` streaming), `#102` (`React.lazy()` code-splitting), and `#103` (Middleware Auth Gate) **PASS (`3 / 3`) on both Dinou `10.0.11` and Next.js `16.5.0`**.
> - `#104` (Deployment Skew, Malformed Flight/Multipart Fuzzing & SSE Abort Hygiene) **PASSES on Dinou `10.0.11`** and **deterministically FAILS on Next.js `16.5.0`** under **`RC-10`** (`handleAction()` in `action-handler.js` returns **HTTP `500`** on `4/4` malformed Server Action payloads).
> - `#105` (Strict Per-Request CSP `nonce` over Cached PPR & Streaming SSR) **PASSES on Dinou `10.0.11`** (via `dinou/core/csp-nonce.js`) and **deterministically FAILS on Next.js `16.5.0`** under **`RC-16`** (`11/17` static-shell `<script>` tags missing `nonce` on PPR `◐`, `18/18` on Static `○`, `11` Chromium `script-src-elem` CSP violations, page unhydrated).
>
> **Scope Fairness Note (`Dinou-Core` Checks):**
> Five checks (`#63`, `#68`, `#74`, `#78`, `#98`) explicitly verify built-in core infrastructure capabilities that ship out of the box in Dinou but are intentionally outside Next.js core (built-in Cloudflare KV / Deno KV / Redis adapters with timeout guards, hybrid static export alongside PPR/Actions, and standalone compiled Node/Bun/Deno single-file binaries). These are clearly tagged as `Dinou-Core` throughout this document and separated from the `33` strict `1:1 Parity` failures (`32` deterministic + `1` race `#67`).

---

## Complete Summary Table (All `38` Observed Failures on Next.js `16.5.0`, `#1 → #105`)

| Check | Suite / Test Name | Scope | Root Cause ID(s) | Primary Failure Mechanism (Next.js `16.5.0`) |
|---|---|---|---|---|
| `#24` | `rigorous-hs: router.refresh() page-only vs layout` | `1:1 Parity` | `RC-01` | `router.refresh()` has no page-only mode; unconditionally re-executes enclosing dynamic layout (`100 → 270`) |
| `#27` | `rigorous-cache-slot-advanced` | `1:1 Parity` | `RC-01` | Wildcard `refreshSlot('*', true)` triggers full-route `router.refresh()`, re-executing dynamic layout & page hosts (`999`) |
| `#29` | `rigorous-hs-cache-slot-lww` | `1:1 Parity` | `RC-02` | No per-slot LWW generation/abort guard; slow `250 ms` refresh (`401/stale-slow`) overwrites fast `10 ms` refresh (`402/fresh-fast`) |
| `#31` | `rigorous-hs-cache-slot-unmounted` | `1:1 Parity` | `RC-02` | No client `slotOverrideCache`; refreshing an unmounted slot via `updateTag + router.refresh()` purges Router Cache and forces `1` route `_rsc` fetch on return |
| `#33` | `rigorous-cache-slot-tagonly` | `1:1 Parity` | `RC-01` | Tag-only `refreshSlot` triggers full-route `router.refresh()`, re-executing enclosing dynamic host page (`100 → 999`) |
| `#41` | `rigorous-ppr-cache-slot-deep` | `1:1 Parity` | `RC-01` | Live `refreshSlot` inside PPR dynamic hole triggers `router.refresh()`, re-executing enclosing hole host (`100 → 999`) |
| `#42` | `rigorous-hs-cache-slot-deep` *(NEW `16.5.0` regression)* | `1:1 Parity` | `RC-17` | Stale in-flight `ResponseCache.handleRevalidate()` commits via `FileSystemCache.set()` with post-render `lastModified > expiredAt`, permanently poisoning `#hscs-nested-page-slot-seq` & `#hscs-l1-inner-seq` at `100` (even across `F5`) |
| `#44` | `rigorous-triple-live-slots` | `1:1 Parity` | `RC-01` | Live `refreshSlot` across 3D matrix triggers `router.refresh()`, re-executing dynamic hole host (`100 → 999`) |
| `#45` | `rigorous-triple-wildcard-nav` | `1:1 Parity` | `RC-01` | Wildcard `refreshSlot('*')` in 3D Triple Synergy triggers `router.refresh()`, re-executing dynamic hole host (`999`) |
| `#53` | `rigorous-cube-53-cs-error` | `1:1 Parity` | `RC-03` | Throwing slot during `refreshSlot` discards cached entry instead of preserving last-known-good value `100` |
| `#56` | `rigorous-cube-56-pair-xy-asym` | `1:1 Parity` | `RC-01` | Live `refreshSlot` inside dynamic L2 (`revalidate=0`) triggers `router.refresh()`, re-executing dynamic L2 host (`611 → 999`) |
| `#59` | `rigorous-cube-59-pair-yz-nested-hole` | `1:1 Parity` | `RC-01` | Live `refreshSlot(outer)` inside PPR dynamic hole triggers `router.refresh()`, re-executing enclosing hole host (`100 → 999`) |
| `#60` | `rigorous-cube-60-triple-asym` | `1:1 Parity` | `RC-17`, `RC-01` | Fails earlier in `16.5.0` on `RC-17`: stale `ResponseCache` write permanently poisons `#cube-ta-l3-slot-seq` & `#cube-ta-page-shell-slot-seq` at `100` (underlying `RC-01` dynamic L2/hole re-exec also unfixed) |
| `#63` | `rigorous-cube-63-distributed-storage` | `Dinou-Core` | `RC-13` | Built-in `CloudflareKVStorage` (per-request IoContext) & multi-pod `RedisStorage` adapters not included in Next.js core |
| `#64` | `rigorous-cube-64-parallel-asym` | `1:1 Parity` | `RC-01` | Live `refreshSlot` on `@sidebar` inside `S→D→S` triggers `router.refresh()`, re-executing dynamic L2 (`722 → 999`) |
| `#65` | `rigorous-cube-65-client-lifecycle` | `1:1 Parity` | `RC-02` | No client mounted-slot registry; wildcard `updateTag("slot:*")` on `no_layout` globally invalidates unmounted L1/Page slots (`Back` renders `999`) |
| `#66` | `rigorous-cube-66-ppr-not-found` | `1:1 Parity` | `RC-06` | `cookies().set()` is forbidden inside Server Components / PPR dynamic holes (`document.cookie === ""`) |
| `#67` | `rigorous-cube-67-groups-catchall` *(NEW `16.5.0` race)* | `1:1 Parity` | `RC-17` | Race-dependent `RC-17` poisoning: background `router.refresh()` from `refreshSlot("cube-ca-l2-slot-docs")` commits after `revalidateTag("cube-ca-l2-docs")`, leaving `#cube-ca-l2-shell-seq` stuck at `100` (failed in full suite; passed in isolation) |
| `#68` | `rigorous-cube-68-deno-kv-storage` | `Dinou-Core` | `RC-13` | Built-in `DenoKVStorage` adapter (cross-isolate tombstones & `>16 KB` chunking) not included in Next.js core |
| `#70` | `rigorous-cube-70-plugin-ctx` | `1:1 Parity` | `RC-01` | Live `refreshSlot` triggers `router.refresh()`, re-executing poisoned enclosing dynamic L2 host (`791 → 999`) |
| `#71` | `rigorous-cube-71-query-ppr` | `1:1 Parity` | `RC-01` | Page-only `router.refresh()` does not exist; re-executes ancestor L1 PPR dynamic hole (`100 → 815`) |
| `#74` | `rigorous-cube-74-static-export` | `Dinou-Core` | `RC-14` | `output: "export"` is mutually exclusive with `cacheComponents`/PPR, `proxy.ts`, and Server Actions |
| `#78` | `rigorous-cube-78-compiled-binaries` | `Dinou-Core` | `RC-15` | Single-file standalone executable compilation (`Node`/`Bun`/`Deno` compile with embedded 3D Cube assets) not in Next.js core |
| `#79` | `rigorous-cube-79-reval-path` | `1:1 Parity` | `RC-04` | URL-path invalidation collides outer layout with 0-segment `[[...slug]]` layout (`100 → 999`) + no relative `revalidatePath("../settings")` |
| `#80` | `rigorous-cube-80-reval-tag` | `1:1 Parity` | `RC-03` | No atomic `slotBackups` rollback on partial failure during `revalidateTag`; throwing Slot B unmounts instead of retaining `100` |
| `#83` | `rigorous-cube-83-ttl-matrix` | `1:1 Parity` | `RC-05` | Calling `headers()` inside `"use cache"` throws instead of bailing out mid-ISR to live dynamic SSR (`hasAlpha=false, hasStatic=false`) |
| `#84` | `rigorous-cube-84-reval-surfaces` | `1:1 Parity` | `RC-04`, `RC-13` | Native `revalidatePath(leaf)` in Route Handler webhook blasts ancestor L1 layout (`100 → 999`) + no standalone worker / built-in KV adapters |
| `#85` | `rigorous-cube-85-mid-isr-status` | `1:1 Parity` | `RC-05`, `RC-06` | Short-TTL (`expire < 300`) `<Suspense>` commits HTTP `200 OK` before `notFound()` runs + no Server Component `410 Gone` status API |
| `#88` | `rigorous-cube-88-encoded-params` | `1:1 Parity` | `RC-07`, `RC-04` | Runtime `params` stay percent-encoded (`caf%C3%A9`) causing content & cache-tag drift + no relative `revalidatePath("./")` |
| `#89` | `rigorous-cube-89-http-head-headers` | `1:1 Parity` | `RC-10`, `RC-06` | Next.js unconditionally overwrites `Vary: Accept-Language` from `proxy.ts` + no page-level `res.setHeader()` / `410` status API |
| `#90` | `rigorous-cube-90-edge-races-slots-cache` | `1:1 Parity` | `RC-17`, `RC-08` | Fails earlier in `16.5.0` on `RC-17`: `page.reload()` joins pre-invalidation `revalidateBatcher` render from `refreshSlot("er-multi-shared")`, permanently poisoning `er-perm-slot` at `100` across reloads (underlying `RC-08` nested `not-found.tsx` / client-only `error.tsx` also unfixed) |
| `#91` | `rigorous-z-91-http-security` | `1:1 Parity` | `RC-09`, `RC-10` | `X-Forwarded-Host` spoof & missing-`Origin` `Sec-Fetch-Site: cross-site` CSRF bypasses (`200 OK`) + Open Redirects (`//`, `/\`) + `500` on `>1 MB` & `Range: 416` |
| `#94` | `rigorous-z-94-env-secret-isolation` | `1:1 Parity` | `RC-11` | Client Component SSR executes against live Node `process.env`, leaking private secrets into SSR HTML + React `#418` hydration mismatch |
| `#95` | `rigorous-z-95-router-ux-resilience` | `1:1 Parity` | `RC-12` | No deferred `#hash` scroll observer for async `<Suspense>` (`scrollY = 0`) + mid-SPA `503` triggers hard MPA reload wiping SPA state |
| `#98` | `rigorous-z-98-storage-fault-tolerance` | `Dinou-Core` | `RC-13` | Built-in distributed storage adapters with per-operation timeout guards not included in Next.js core |
| `#100` | `rigorous-z-100-http-etag-options-errtitle` | `1:1 Parity` | `RC-10`, `RC-08` | `OPTIONS` on `public/` static file returns HTTP `500` + Client-only `error.tsx` leaves duplicate root metadata `<title>` so `document.title` never updates |
| `#104` | `rigorous-z-104-skew-fuzz-sse` | `1:1 Parity` | `RC-10` | `handleAction()` catch-all returns HTTP `500` (Flight digest) on `4/4` malformed Server Action payloads (`truncated-json`/Flight, `corrupt-multipart`, `binary-octet`, `empty-body`) instead of `400 Bad Request` (and executes `deep-json` as `200`) |
| `#105` | `rigorous-z-105-strict-csp-nonce` | `1:1 Parity` | `RC-16` | Prerendered PPR (`◐`) & Static (`○`) shells omit per-request CSP `nonce` (`11/17` missing on PPR, `18/18` missing on Static) → `11` Chromium `script-src-elem` CSP violations & completely unhydrated page (`clientCount = 0`) |

---

## Detailed Per-Check Failure Analyses (`#24 → #105`)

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
  `wildcard refreshSlot('*', { fresh: true }) must NOT re-execute host layout or host page (got layout=999, page=999)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cache-slot/layout.tsx`
  - `apps/next/src/app/rigorous/cache-slot/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx` (`rigorousNextRefreshSlot("*") + router.refresh()`)
  - `scripts/verify.mjs` (Check `#27`)
- **Analysis:**
  1. `/rigorous/cache-slot` hosts cached banner/alpha/beta slots inside dynamic layout and dynamic page hosts (`100`). After poisoning both dynamic hosts to `999` and bumping the three slots to `301/302/303`, `#btn-refresh-all-slots` runs `updateTag("slot:*")` followed by `router.refresh()`.
  2. Because Next.js cannot fetch and patch slots independently of the active route, `router.refresh()` re-executes both the dynamic host layout and dynamic host page, overwriting both with the poisoned `999`.
  3. **Contrast with Dinou:** Dinou's `refreshSlot("*", { fresh: true })` queries `/____rsc_slot____/<id>?fresh=true` exclusively for mounted slots, updating `301/302/303` in place while leaving dynamic host layout and page completely untouched (`100`).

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
  3. **Contrast with Dinou:** Dinou assigns monotonic client generation tokens (aborting superseded `/____rsc_slot____` fetches and dropping stale responses) and enforces server-side LWW ordering so Request `#2` (`402 / fresh-fast`) wins deterministically in both DOM and disk/distributed cache.

---

### Check `#31` — `rigorous-hs-cache-slot-unmounted: refreshSlot for static Page B while unmounted on Page A + soft-nav back`

- **Observed Failure Output:**
  `expected static Page B to be served from client pageCache with 0 page RSC fetches (host=100) + slotOverride=410, got host=100 pageRscReqs=1`
- **Root Cause ID:** `RC-02`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/hs-cache-slot/page.tsx`
  - `apps/next/src/app/rigorous/hs-cache-slot/page-b/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx`
  - `scripts/verify.mjs` (Check `#31`)
- **Analysis:**
  1. After warming static Page B (`revalidate = 3600`) in the client router cache and navigating to Page A, the test triggers `refreshSlot("hscs-tag-page-b-slot", true)` while Page B is unmounted, then soft-navigates back to Page B.
  2. Next.js has no client-side `slotOverrideCache` capable of patching an unmounted slot payload over a cached static page. Executing `updateTag("hscs-tag-page-b-slot") + router.refresh()` invalidates the client Router Cache globally, forcing Next.js `16.5.0` to issue **`1` fresh `_rsc=` route network request** (down from `2` on `16.4.6`, still violating the `0`-fetch static-page cache contract) upon returning to Page B.
  3. **Contrast with Dinou:** Dinou stores the refreshed slot Flight tree in client `slotOverrideCache` (`410`) without invalidating static Page B's `pageCache` entry, so navigating back to Page B incurs **`0` page RSC fetches** while immediately displaying the patched slot (`410`) and frozen host (`100`).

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

### Check `#42` — `rigorous-hs-cache-slot-deep: @sidebar, L1 nested & L2 layout/page slots live refresh preserving L1/L2 state + F5` *(NEW `16.5.0` deterministic regression)*

- **Observed Failure Output:**
  `waitForText(#hscs-nested-page-slot-seq === "562") timed out (actual="100"): page.waitForFunction: Timeout 12000ms exceeded.`
- **Root Cause ID:** `RC-17` *(New regression in Next.js `16.5.0`; PASSED on `16.4.6`)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/hs-cache-slot/nested/layout.tsx`
  - `apps/next/src/app/rigorous/hs-cache-slot/nested/page.tsx` (`HscsNestedPageSlotContent`)
  - `apps/next/src/app/rigorous/rigorous-controls.tsx` (`refreshSlot` → `updateTag` + `router.refresh()`)
  - `node_modules/next/dist/server/response-cache/index.js` (`revalidateBatcher`, `handleRevalidate`, lines `280–318`)
  - `node_modules/next/dist/server/lib/incremental-cache/file-system-cache.js` (`FileSystemCache.set`, lines `391–407, 453`)
  - `node_modules/next/dist/server/lib/incremental-cache/tags-manifest.external.js` (`areTagsExpired`, lines `28–43`)
  - `scripts/verify.mjs` (Check `#42`, lines `2418–2440`)
- **Analysis (Confirmed via `NEXT_PRIVATE_DEBUG_CACHE=1` Server Trace):**
  1. Check `#42` mutates state (`560 / 561 / 562 / 563`) and invokes four back-to-back `refreshSlot(..., true)` calls across `@sidebar`, `L2`, `nested-page`, and `L1-inner`.
  2. Call `#1` (`hscs-sidebar-slot`) and Call `#2` (`hscs-l2-slot`) update `DefaultCacheHandler` (`560`, `561`), while the async `router.refresh()` from Call `#1`/`#2` misses `/route-cache/APP_PAGE/.../hs-cache-slot/nested` and starts an in-flight `ResponseCache.handleRevalidate()` that snapshots `nested-page-slot = 100` and `l1-inner = 100` into the route's prerendered shell + embedded Resume Data Cache.
  3. While that `handleRevalidate()` is still in flight, Call `#3` (`updateTag("slot:hscs-nested-page-slot")`) and Call `#4` (`updateTag("slot:hscs-l1-inner-slot")`) complete — expiring both tags in `tagsManifest` at `T3 < T4` and populating `DefaultCacheHandler` with the fresh `562` and `563`. Their accompanying `router.refresh()` calls join the **same** pre-invalidation `handleRevalidate()` via `ResponseCache.revalidateBatcher.batch(key)` (no invalidation-epoch guard).
  4. Moments later (`T_write > T4 > T3`), the stale `handleRevalidate()` commits via `FileSystemCache.set()`, stamping `lastModified = Math.floor(performance.timeOrigin + performance.now())` (`T_write`) onto both `FileSystemCache.memoryCache` and disk (`meta.routeCacheLastModified`) — **newer** than `T3` and `T4` — and returns that stale payload to the batched refreshes, reverting the DOM to `{ sidebar: '560', l2: '561', nestedPage: '100', l1Inner: '100' }`.
  5. Because `areTagsExpired(cacheTags, data.lastModified)` checks `expiredAt > lastModified` (`T4 > T_write === false`), **even a subsequent full `F5` reload** hits the poisoned route cache and serves `nestedPage = 100` and `l1Inner = 100` from the stale embedded Resume Data Cache for the entire `3600s` TTL.
  6. **Contrast with Dinou (`10.0.11`):** Dinou stores each `<DinouCacheSlot>` independently of any monolithic route shell and enforces monotonic invalidation generation epochs so superseded in-flight renders can never commit over newer invalidations.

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

- **Observed Failure Output (Next.js `16.5.0`):**
  `waitForText(#cube-ta-l3-slot-seq === "663") timed out (actual="100"): page.waitForFunction: Timeout 12000ms exceeded.`
  *(On Next.js `16.4.6`, all 5 slots updated and the check failed later on `RC-01`: `live refreshSlot across 4-level asymmetric triple synergy must NOT re-execute dynamic L2 or PPR hole hosts (got dynL2=999, pageHole=999)`.)*
- **Root Cause IDs:** `RC-17` *(Primary first-abort in `16.5.0`)*, `RC-01` *(Underlying unfixed failure)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/triple-asym/layout.tsx`
  - `apps/next/src/app/rigorous/cube/triple-asym/dyn-l2/layout.tsx`
  - `apps/next/src/app/rigorous/cube/triple-asym/dyn-l2/l3/layout.tsx`
  - `apps/next/src/app/rigorous/cube/triple-asym/dyn-l2/l3/page.tsx`
  - `scripts/verify.mjs` (Check `#60`, lines `4182–4215`)
- **Analysis:**
  1. Step 1 (4-level asymmetric SSR isolation with 3 static shells, 5 cached slots, 1 dynamic L2, and 3 live PPR holes) passes cleanly on Next.js.
  2. **Primary First-Abort in `16.5.0` (`RC-17` — Confirmed via `NEXT_PRIVATE_DEBUG_CACHE=1`):** Step 2 runs 5 sequential `refreshSlot(..., true)` calls (`661–665`). The `ResponseCache.handleRevalidate()` started by Calls `#1–#2` snapshots `l1=661`, `l2=662`, **`l3=100`**, and **`pageShellSlot=100`** into the route's prerendered PPR shell & Resume Data Cache. Calls `#3` (`l3=663`) and `#4` (`pageShellSlot=664`) invalidate their tags and update `DefaultCacheHandler`, but their `router.refresh()` calls are batched onto the stale in-flight `handleRevalidate()`. When that stale render finally calls `FileSystemCache.set()` with `lastModified > expiredAt`, it permanently poisons the route cache with `{ l1: '661', l2: '662', l3: '100', pShell: '100', pHole: '665' }` (notice `pHole` reaches `665` only because it lives inside a dynamic `<Suspense>` hole outside the poisoned PPR Resume Data Cache, whereas `l3` and `pShell` stay stuck at `100` even after a full `F5` reload!).
  3. **Underlying Failure (`RC-01`):** Even if `RC-17` were fixed, Next.js's full-route `router.refresh()` still unconditionally re-executes dynamic L2 (`dynL2=999`) and the dynamic PPR holes (`pageHole=999`).
  4. **Contrast with Dinou (`10.0.11`):** Dinou updates all 5 slots across all 4 levels via `/____rsc_slot____` without poisoning any shell cache and without touching dynamic L2 (`652`) or any of the 3 PPR hole hosts (`651/653/654`).

---

### Check `#63` — `rigorous-cube-63-distributed-storage` (`Dinou-Core`)

- **Observed Failure Output:**
  `built-in distributed storage adapters (CloudflareKVStorage per-request bindings / multi-pod RedisStorage) not included in Next.js core — requires custom cacheHandlers / external adapters`
- **Root Cause ID:** `RC-13` (`Dinou-Core` Scope)
- **Relevant Verification Code:** `scripts/verify.mjs` (Check `#63`)
- **Analysis:**
  1. Validates first-party `CloudflareKVStorage` (per-request `AsyncLocalStorage` `env.DINOU_CACHE` binding isolation with zero cross-request IoContext leaks, `>1024 B` companion metadata fallback, root `""` key) and multi-pod `RedisStorage` (cross-pod tombstones and distributed tag invalidation timestamps).
  2. Next.js core ships only a local memory/filesystem cache handler; multi-pod Redis and Cloudflare Workers KV require custom userland/third-party `cacheHandlers`.

---

### Check `#64` — `rigorous-cube-64-parallel-asym: parallel @sidebar (PPR+Slot) & @panel across S->D->S asymmetric chain + soft-nav`

- **Observed Failure Output:**
  `live refreshSlot on @sidebar must NOT re-execute dynamic L2 (expected 722, got 999)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/parallel-asym/@sidebar/default.tsx`
  - `apps/next/src/app/rigorous/cube/parallel-asym/dyn-l2/layout.tsx`
  - `scripts/verify.mjs` (Check `#64`)
- **Analysis:**
  1. Step 1 (direct SSR isolation of `@sidebar` PPR + slot and `@panel` across `S → D → S`) passes on Next.js.
  2. In Step 2, refreshing the cached slot inside `@sidebar` (`"cube-pa-sidebar-slot"`, `725`) calls `router.refresh()`, which re-executes sibling/child dynamic L2 (`722 → 999`).
  3. **Contrast with Dinou:** Dinou refreshes `@sidebar`'s slot via `/____rsc_slot____` without re-executing dynamic L2 (`722`).

---

### Check `#65` — `rigorous-cube-65-client-lifecycle: refreshSlot -> no_layout / reset_layout -> wildcard isolation -> Back/Forward history`

- **Observed Failure Output:**
  `waitForText(#cube-lc-l1-slot-seq === "731") timed out (actual="999")`
- **Root Cause ID:** `RC-02`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/lifecycle/(with-lc)/layout.tsx`
  - `apps/next/src/app/rigorous/cube/lifecycle/(with-lc)/page.tsx`
  - `apps/next/src/app/rigorous/cube/lifecycle/no-layout-dest/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx`
  - `scripts/verify.mjs` (Check `#65`)
- **Analysis:**
  1. On `/rigorous/cube/lifecycle`, the L1 and Page slots are refreshed to `731 / 732`. The user then navigates to `/no-layout-dest` (which unmounts the previous layout and its slots), poisons `cubeLcL1SlotSeq = 999` and `cubeLcPageSlotSeq = 999`, and runs wildcard `refreshSlot("*", true)`.
  2. Because Next.js lacks a client-side mounted-slot registry, wildcard refresh calls `updateTag("slot:*")`, which **globally invalidates every `"use cache"` slot across the entire application** — including the unmounted L1 and Page slots on the previous route. When the user presses Browser `Back`, Next.js re-executes the invalidated slots and displays poisoned **`999`** instead of preserving the previously refreshed `731 / 732`.
  3. **Contrast with Dinou:** Dinou tracks mounted `<DinouCacheSlot>` instances on the client; `refreshSlot("*", { fresh: true })` on `no_layout` / `reset_layout` only fetches the slot(s) currently mounted (`733`), fires `0` requests for unmounted slots, and Browser `Back`/`Forward` cleanly restore `731 / 732`.

---

### Check `#66` — `rigorous-cube-66-ppr-not-found: 404 not_found.tsx under cached PPR L1 + missing/res.status(404) & res.cookie() inside PPR dynamic hole`

- **Observed Failure Output:**
  `cookie set inside PPR dynamic hole did not flush to document.cookie (got: "")`
- **Root Cause ID:** `RC-06`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/ppr-not-found/page.tsx` (`NfHoleB`, lines 26–33)
  - `scripts/verify.mjs` (Check `#66`)
- **Analysis:**
  1. Steps 1–3 (`404` under cached PPR L1 using a catch-all `[...missing]` bridge, `?missing=1` inside a PPR hole, and recovery) pass on Next.js.
  2. In Step 4 (`?setCookie=1`), `NfHoleB` attempts `(await cookies()).set("ppr_hole_ck", "from-ppr-hole", { path: "/" })`. Next.js strictly forbids mutating cookies inside Server Components and PPR dynamic holes (throwing an error — only Server Actions and Route Handlers may call `cookies().set()`), so `document.cookie` remains `""`.
  3. **Contrast with Dinou:** `getContext().res.cookie("ppr_hole_ck", "from-ppr-hole", { path: "/" })` works inside both synchronous Server Components (via `Set-Cookie` header) and streamed PPR dynamic holes after shell flush (via inline `document.cookie` flush for non-HttpOnly cookies).

---

### Check `#67` — `rigorous-cube-67-groups-catchall: sibling route groups (alpha)/(beta) & [[...slug]] catch-all cold ISG under 3D Triple Synergy` *(NEW `16.5.0` timing-sensitive race regression)*

- **Observed Failure Output (Full `#1–#105` Run on Next.js `16.5.0`):**
  `waitForText(#cube-ca-l2-shell-seq === "772") timed out (actual="100"): page.waitForFunction: Timeout 12000ms exceeded.`
  *(Passed when re-run in isolation via `--checks=42,60,67,90`; consistently passed on `16.4.6`.)*
- **Root Cause ID:** `RC-17` *(Race-dependent manifestation in `16.5.0`)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/catchall-isg/[[...slug]]/layout.tsx`
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeCaL2ShellState`, `getCubeCaL2SlotState`)
  - `scripts/verify.mjs` (Check `#67`, lines `5148–5162`)
- **Analysis:**
  1. Part A (sibling route groups `(alpha)`/`(beta)`) passes cleanly. In Part B (`[[...slug]]` catch-all `/docs`), the test runs `refreshSlot("cube-ca-l2-slot-docs", true)` (`updateTag` + `router.refresh()`), verifies `#cube-ca-l2-slot-seq === "771"` and `#cube-ca-l2-shell-seq === "100"`, and then immediately executes `revalidateTag("cube-ca-l2-docs")` + `page.reload()`.
  2. Because the DOM already receives `771` from the Server Action response while `router.refresh()`'s background `ResponseCache.handleRevalidate()` is still regenerating `/route-cache/APP_PAGE/.../catchall-isg/docs` (with `cube-ca-l2-docs = 100`), under full-suite event-loop/disk-I/O load `revalidateTag("cube-ca-l2-docs")` executes **before** that background `handleRevalidate()` calls `FileSystemCache.set()`. The stale render then commits with `lastModified > expiredAt`, permanently poisoning `#cube-ca-l2-shell-seq` at `"100"` across `page.reload()`.
  3. On an idle isolated run (`--checks=42,60,67,90`), `handleRevalidate()` wins the race before `revalidateTag("cube-ca-l2-docs")` arrives, so `#67` passes — demonstrating that `RC-17` is a true concurrency race whose hit rate scales from timing-sensitive (single prior `refreshSlot` in `#67`) to 100% deterministic (back-to-back invalidations in `#42`, `#60`, `#90`).
  4. **Contrast with Dinou (`10.0.11`):** Slot refreshes never regenerate or overwrite the L2 layout shell cache, and monotonic invalidation epochs guarantee zero stale-write-wins races under any concurrency load.

---

### Check `#68` — `rigorous-cube-68-deno-kv-storage` (`Dinou-Core`)

- **Observed Failure Output:**
  `built-in distributed DenoKVStorage adapter not included in Next.js core — requires custom cacheHandlers / external adapters`
- **Root Cause ID:** `RC-13` (`Dinou-Core` Scope)
- **Relevant Verification Code:** `scripts/verify.mjs` (Check `#68`)
- **Analysis:**
  1. Validates first-party `DenoKVStorage` cross-isolate tombstones, distributed tag invalidation timestamps, and automatic `>16 KB` chunk splitting/reassembly/shrink/delete orphan cleanup.
  2. Not included in Next.js core; requires custom `cacheHandlers`.

---

### Check `#70` — `rigorous-cube-70-plugin-ctx: custom plugin/proxy context propagation across SSR, soft-nav, live refreshSlot & background reval`

- **Observed Failure Output:**
  `live refreshSlot must NOT re-execute poisoned enclosing dynamic L2 host (expected 791, got 999)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/proxy.ts`
  - `apps/next/src/app/rigorous/cube/plugin-ctx/dyn-l2/layout.tsx`
  - `apps/next/src/app/rigorous/cube/plugin-ctx/dyn-l2/page.tsx`
  - `scripts/verify.mjs` (Check `#70`)
- **Analysis:**
  1. Steps 1–2 (concurrent multi-tenant SSR isolation with zero cross-request leakage and soft-nav `proxy.ts` context propagation) pass on Next.js.
  2. In Step 3, after switching the tenant cookie to `tenant-slot` and poisoning `cubePlugDynL2HostSeq = 999`, calling `refreshSlot("cube-plug-l2-dyn-slot", true)` triggers `router.refresh()`, which re-executes the enclosing dynamic L2 host (`791 → 999`).
  3. **Contrast with Dinou:** Dinou runs `plugin.onRequest` cleanly on `/____rsc_slot____` requests, propagating the new tenant context (`tenant-slot`) into the refreshed slots without re-executing the enclosing dynamic L2 host (`791`).

---

### Check `#71` — `rigorous-cube-71-query-ppr: same-pathname query transitions (?tab=a<->?tab=b->Back) & surgical router.refresh() vs { layout: true }`

- **Observed Failure Output:**
  `router.refresh() (page-only) must NOT re-execute L1 PPR hole (expected 100, got 815)`
- **Root Cause ID:** `RC-01`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/query-ppr/layout.tsx`
  - `apps/next/src/app/rigorous/cube/query-ppr/page.tsx`
  - `apps/next/src/app/rigorous/rigorous-controls.tsx`
  - `scripts/verify.mjs` (Check `#71`)
- **Analysis:**
  1. Step 1 (same-pathname query transitions `?tab=overview&sort=asc ↔ ?tab=metrics&sort=desc → Back` preserving L1 client state) passes on Next.js.
  2. In Step 2, clicking `#btn-refresh-page` (`router.refresh()`) re-executes the entire route tree including L1's PPR dynamic hole (`100 → 815`), because Next.js has no page-only `router.refresh()` scope distinct from layout-inclusive refresh.
  3. **Contrast with Dinou:** Dinou's `router.refresh()` updates only the Page PPR hole (`816`) while leaving L1's PPR hole untouched (`100`), and `router.refresh({ layout: true })` then explicitly refreshes L1's hole (`815`).

---

### Check `#74` — `rigorous-cube-74-static-export` (`Dinou-Core`)

- **Observed Failure Output:**
  `Next.js output:'export' is mutually exclusive with cacheComponents/PPR, Proxy, and Server Actions — cannot export static 3D Cube topologies alongside dynamic/PPR app routes`
- **Root Cause ID:** `RC-14` (`Dinou-Core` Scope)
- **Relevant Verification Code:** `scripts/verify.mjs` (Check `#74`)
- **Analysis:**
  1. Validates `dinou export-static` exporting static 3D Cube topologies (route groups `(alpha)`/`(beta)`, optional catch-all `[[...slug]]` 0/1/2 segments, baked `<DinouCacheSlot>`, `reset_layout`, `no_layout`) with zero leaked server metadata to a dumb zero-logic static file server.
  2. Next.js `output: "export"` is a global build flag that cannot coexist with `cacheComponents: true` (PPR), `proxy.ts`, or Server Actions in the same application.

---

### Check `#78` — `rigorous-cube-78-compiled-binaries` (`Dinou-Core`)

- **Observed Failure Output:**
  `single-file standalone binary compilation (Node/Bun/Deno compile with embedded 3D Cube assets) is not built into Next.js core`
- **Root Cause ID:** `RC-15` (`Dinou-Core` Scope)
- **Relevant Verification Code:** `scripts/verify.mjs` (Check `#78`)
- **Analysis:**
  1. Compiles and boots 3 standalone single-file executables (`Node`, `Bun`, `Deno`) from an empty working directory, serving embedded 3D Cube SSR, layout/page/slot RSC, route groups, and catch-all ISG routes directly from binary memory.
  2. Next.js `output: "standalone"` emits a multi-file `node_modules` directory tree rather than a self-contained single-file compiled binary across Node/Bun/Deno.

---

### Check `#79` — `rigorous-cube-79-reval-path: revalidatePath() across (alpha)/(beta), [[...slug]] 0/2 segs, dynamic L2 ancestor, query/hash strip, relative path & monotonic updates`

- **Observed Failure Output:**
  `waitForText(#cube-ca-outer-shell-seq === "100") timed out (actual="999")`
- **Root Cause ID:** `RC-04`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/catchall-isg/layout.tsx`
  - `apps/next/src/app/rigorous/cube/catchall-isg/[[...slug]]/layout.tsx`
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeCaOuterShellState`, `getCubeCaL2ShellState`)
  - `apps/next/src/app/rigorous/rigorous-actions.ts` (`rigorousRevalidatePath`)
  - `scripts/verify.mjs` (Check `#79`)
- **Analysis:**
  1. **Primary Failure (Optional Catch-All Layout Collision):** Both the outer layout (`catchall-isg/layout.tsx`) and the 0-segment optional catch-all layout (`catchall-isg/[[...slug]]/layout.tsx` when `slug === undefined`) resolve to the exact same URL path `/rigorous/cube/catchall-isg`. Calling `revalidatePath("/rigorous/cube/catchall-isg")` cannot distinguish the outer parent layout from the co-located 0-segment `[[...slug]]` layout (and native Next.js `revalidatePath` purges all ancestor layouts regardless), turning poisoned `#cube-ca-outer-shell-seq` from `100 → 999`.
  2. **Secondary Failure (No Query/Hash Normalization or Relative Path Support):** Later in Step 4 of Check `#79`, `revalidatePath("/rigorous/cube/group-collision/promo/?foo=bar#hash")` and relative `revalidatePath("../settings")` are tested; Next.js `revalidatePath()` does not resolve relative segments (`./`, `../`) against the active request URL.
  3. **Contrast with Dinou:** Dinou tracks segment-level layout identities separately from parent layouts and implements `normalizeRevalidatePath()` with query/hash/trailing-slash stripping and relative `"./"` / `"../"` resolution from `requestStorage`.

---

### Check `#80` — `rigorous-cube-80-reval-tag: 5-slot shared fan-out, raw slot ID vs tag, ancestor-first cascade & partial-failure slotBackups rollback`

- **Observed Failure Output:**
  `waitForText(#cube-tm-partial-b-seq === "100") timed out (actual="<missing>")`
- **Root Cause ID:** `RC-03`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/reval-tag-matrix/dyn-l2/l3/page.tsx` (`TmPartialA`, `TmPartialB`)
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeTmPartialAState`, `getCubeTmPartialBState`)
  - `scripts/verify.mjs` (Check `#80`)
- **Analysis:**
  1. Steps 1–3 (5-slot shared tag fan-out across all 3D placements while shells stay `100`, raw slot ID vs. declared tag, and ancestor-first `L1 → L3 → Page` cascade) all pass cleanly on Next.js.
  2. In Step 4, `"cube-tm-partial-fail"` invalidates both Slot A (`841`) and Slot B (`cubeTmPartialBThrow = true`, throws `TM_PARTIAL_B_BOOM`). Next.js commits Slot A (`841`) but discards Slot B's valid cached entry (`100`) without atomic rollback, so on reload Slot B throws into `<RigorousHoleErrorBoundary>` and `#cube-tm-partial-b-seq` is `<missing>`.
  3. **Contrast with Dinou:** Dinou snapshots `slotBackups` prior to regeneration; when Slot B throws during `revalidateTag`, Slot A commits (`841`) while Slot B atomically restores its last-known-good `100`, then cleanly advances to `842` once the fault is cleared.

---

### Check `#83` — `rigorous-cube-83-ttl-matrix: simultaneous L1(1s)+L2(1s) cascade, all-3-axes 1s slots, per-param revalidate(params) & mid-ISR dynamic bailout`

- **Observed Failure Output:**
  `Mid-ISR dynamic bailout failed for live-alpha (status=200, hasAlpha=false, hasStatic=false)`
- **Root Cause ID:** `RC-05`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/ttl-matrix/mid-isr-bailout/page.tsx`
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeTtlBailoutCachedState`, lines 1616–1628)
  - `scripts/verify.mjs` (Check `#83`)
- **Analysis:**
  1. Steps 1–3 (simultaneous `L1(1s) + L2(1s)` cascade, all-4 1 s slots under asymmetric PPR, and per-param `fast(1s)/slow(3600s)/live(0s)`) all pass on Next.js.
  2. In Step 4, `/rigorous/cube/ttl-matrix/mid-isr-bailout` starts as a cached 1 s ISR page (`probe = "static"`). When `cubeTtlTriggerBailout` flips to `true` after TTL expiration, `getCubeTtlBailoutCachedState()` dynamically invokes `await headers()` to read `x-ttl-probe`.
  3. Under Next.js 16 `cacheComponents: true`, invoking dynamic request APIs (`headers()`, `cookies()`, `connection()`) inside a `"use cache"` scope throws a runtime error (caught by `<RigorousHoleErrorBoundary>`, rendering neither `live-alpha` nor `static`). A previously cached `"use cache"` route cannot dynamically bail out mid-ISR to live request-time rendering.
  4. **Contrast with Dinou:** Dinou detects dynamic context access (`getContext().req.headers`) during ISR regeneration, automatically bails out of static caching into live dynamic SSR (`live-alpha` / `live-beta`), and serves fresh per-request headers without crashing.

---

### Check `#84` — `rigorous-cube-84-reval-surfaces: Server Function, API/Plugin Webhook, Standalone Worker & Multi-Pod/Edge KV`

- **Observed Failure Output:**
  `waitForText(#cube-tm-l1-shell-seq === "100") timed out (actual="999")`
- **Root Cause IDs:** `RC-04` *(Primary — Surface B live failure)*, `RC-13` *(Secondary — Surfaces C & D)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/api/cube-webhook/route.ts` (line 23: `revalidatePath(target)`)
  - `apps/next/src/app/rigorous/cube/reval-tag-matrix/layout.tsx`
  - `scripts/verify.mjs` (Check `#84`)
- **Analysis:**
  1. **Primary Failure (Surface B — Coarse Native `revalidatePath` Blasts Ancestor L1):** Surface A (Server Action) and Surface B webhook calls for `op: "tag"`, `op: "layout"`, and `op: "page"` all pass on Next.js. On the 4th webhook call (`op: "path"`, `target: "/rigorous/cube/reval-tag-matrix/dyn-l2/l3"`), `apps/next/src/app/api/cube-webhook/route.ts` invokes Next.js's native `revalidatePath(target)`. Because Next.js's native `revalidatePath(leafPath)` invalidates the entire route tree including ancestor layouts, it purges the poisoned `L1` layout two levels above (`L1 → dyn-l2 → L3 → Page`), turning `#cube-tm-l1-shell-seq` from `100 → 999`.
  2. **Secondary Failure (Surfaces C & D — Out-of-Band Worker & Built-In Distributed Adapters):** Even if Surface B preserved L1, Next.js `revalidateTag`/`revalidatePath` require an active Next.js HTTP request ALS store (cannot be imported and invoked from a standalone out-of-band Node worker process, Surface C) and Next.js core does not bundle distributed `CloudflareKVStorage + waitUntil`, `DenoKVStorage`, or `RedisStorage` adapters (Surface D).
  3. **Contrast with Dinou:** Dinou's `revalidatePath(leaf)` is strictly leaf-scoped (preserving ancestor L1 at `100`), works identically across Server Functions, API/Plugin webhooks, and standalone worker scripts outside ALS, and propagates tombstones/tags across built-in Cloudflare KV, Deno KV, and Redis adapters.

---

### Check `#85` — `rigorous-cube-85-mid-isr-status` (Phase 7, Stage 1: Mid-ISR Non-200 Outcome Transitions)

- **Observed Failure Output:**
  `TTL=1s Mid-ISR 200->404 expected 404 + cube-mis-404-view, got status=200`
- **Root Cause IDs:** `RC-05` *(Primary)*, `RC-06` *(Secondary)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/mid-isr-status/to-not-found-ttl/[slug]/page.tsx`
  - `apps/next/src/app/rigorous/cube/mid-isr-status/to-gone-410/page.tsx`
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeMisNotFoundTtlState`, `getCubeMisGone410State`)
  - `scripts/verify.mjs` (Check `#85`)
- **Analysis:**
  1. **Primary Failure (`RC-05` — Short-TTL `<Suspense>` `200 OK` Status Lock):** Under Next.js 16 `cacheComponents: true`, any `"use cache"` function with `expire < 300` (`revalidate: 1, expire: 1`) must be awaited inside `<Suspense>`. PPR flushes the static shell and HTTP `200 OK` headers immediately before evaluating the body; when the 1 s TTL expires and `notFound()` runs inside the suspended subtree, Next.js streams `not-found.tsx` UI under HTTP **`200 OK`** instead of **`404 Not Found`**.
  2. **Secondary Failure (`RC-06` — No Server Component `410 Gone` API):** The immediately following sub-case tests a cached `200` page transitioning mid-ISR to HTTP **`410 Gone`** (`/to-gone-410`). Next.js App Router pages (`page.tsx`) expose no `res.status(410)` API (`next/navigation` only offers `notFound()` and `redirect()`/`permanentRedirect()`).
  3. **Contrast with Dinou:** Dinou evaluates route-level `revalidate = 1` and `getContext().res.status(410)` before committing response headers, transitions non-200 outcomes to dynamic tombstones (`transitionPageToDynamicTombstone`), serves genuine HTTP `404` and `410` mid-ISR, and cleanly recovers back to cached `200 OK`.

---

### Check `#88` — `rigorous-cube-88-encoded-params` (Phase 8, Stage 2: Unicode, Spaces & Percent-Encoded Dynamic Parameters)

- **Observed Failure Output:**
  `Encoded SSR café/crème brûlée expected 200 + decoded params, got status=200`
- **Root Cause IDs:** `RC-07` *(Primary)*, `RC-04` *(Secondary)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/encoded-params/[category]/layout.tsx`
  - `apps/next/src/app/rigorous/cube/encoded-params/[category]/[slug]/page.tsx`
  - `apps/next/src/app/rigorous/cube/encoded-params/actions.ts`
  - `scripts/verify.mjs` (Check `#88`)
- **Analysis:**
  1. **Primary Failure (`RC-07` — Undecoded Percent-Encoded Runtime `params` & Tag Drift):** Requesting `GET /rigorous/cube/encoded-params/caf%C3%A9/cr%C3%A8me%20br%C3%BBl%C3%A9e` passes raw percent-encoded strings to `await params` (`category === "caf%C3%A9"`, `slug === "cr%C3%A8me%20br%C3%BBl%C3%A9e"`), contradicting the decoded UTF-8 strings from `generateStaticParams()` and causing tag/key drift (`enc-cat-caf%C3%A9` vs. `enc-cat-café`).
  2. **Secondary Failure (`RC-04` — No Relative `revalidatePath("./")`):** Next.js `revalidatePath("./")` does not resolve relative paths against the active request URL inside Server Actions.
  3. **Contrast with Dinou:** Dinou canonically decodes dynamic segments across SSG, ISG, SSR, all RSC endpoints, and `normalizeRevalidatePath()` (including relative `"./"`), with zero shadow cache directories.

---

### Check `#89` — `rigorous-cube-89-http-head-headers` (Phase 8, Stage 3: HTTP `HEAD` Semantics & Custom Headers)

- **Observed Failure Output:**
  `GET dynamic-vary missing Vary: Accept-Language, got "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding"`
- **Root Cause IDs:** `RC-10` *(Primary)*, `RC-06` *(Secondary)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/proxy.ts` (`res.headers.set("Vary", "Accept-Language")`)
  - `apps/next/src/app/rigorous/cube/http-head-headers/dynamic-vary/page.tsx`
  - `scripts/verify.mjs` (Check `#89`)
- **Analysis:**
  1. **Primary Failure (`RC-10` — `Vary` Header Clobbering):** Although `proxy.ts` sets `Vary: Accept-Language` on `/dynamic-vary`, App Router rendering unconditionally overwrites `Vary` with Next.js's internal RSC negotiation list (`"rsc, next-router-state-tree, ..."`), silently dropping `Accept-Language` instead of merging it.
  2. **Secondary Failure (`RC-06` — Missing Page `res.setHeader()` & `410` Status APIs):** App Router pages cannot set custom headers (`X-Cube-Page-Dyn`, `Vary`) directly from `page.tsx` and cannot return HTTP `410` on `HEAD /mid-isr-status/to-gone-410`.
  3. **Contrast with Dinou:** Dinou merges/preserves custom `Cache-Control`, `Vary`, and `X-*` headers from both `plugin.onRequest` and `getContext().res.setHeader()` across static, PPR, dynamic, and revalidated paths, and serves RFC 9110 empty-body `HEAD` responses across `200`, `404`, `410`, and `302` routes (without executing dynamic PPR holes).

---

### Check `#90` — `rigorous-cube-90-edge-races-slots-cache` (Phase 8, Stage 4: Edge Races, Multi-Slot Tags, Slot Edge Placements & `React.cache()`)

- **Observed Failure Output (Next.js `16.5.0`):**
  `waitForText(#cube-er-perm-slot-seq === "906") timed out (actual="100"): page.waitForFunction: Timeout 12000ms exceeded.`
  *(On Next.js `16.4.6`, `revalidateTag("er-perm-tag") -> 906` passed and the check failed later on `RC-08`: `not_found.tsx slot baseline expected 404 + slot seq 100, got status=404 seq=null`.)*
- **Root Cause IDs:** `RC-17` *(Primary first-abort in `16.5.0`)*, `RC-08` *(Underlying unfixed failure)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/cube/edge-races/multi-slots/page.tsx` (`ErPermSlotInner`)
  - `apps/next/src/app/rigorous/next-cached-segments.ts` (`getCubeErPermSlotState`, `cacheLife("max")`)
  - `apps/next/src/app/rigorous/cube/edge-races/not-found.tsx`
  - `apps/next/src/app/rigorous/cube/edge-races/error.tsx`
  - `scripts/verify.mjs` (Check `#90`, lines `9038–9085`)
- **Analysis:**
  1. **Primary First-Abort in `16.5.0` (`RC-17` — Confirmed via `NEXT_PRIVATE_DEBUG_CACHE=1`):** Immediately after `revalidateTag("er-multi-shared")` + `refreshSlot("er-multi-shared", true)` updates `#cube-er-slot-a-seq` (`904`) and `#cube-er-slot-b-seq` (`905`), the test calls `revalidateTag("er-perm-tag")` (expiring `er-perm-tag` at `T_perm` and populating `DefaultCacheHandler` with `906`) followed by `page.reload()`. However, the async `router.refresh()` from `refreshSlot("er-multi-shared")` had already started a `ResponseCache.handleRevalidate()` that snapshotted **`er-perm-slot = 100`**. `page.reload()` misses `FileSystemCache` (`expired tags`), calls `ResponseCache.revalidate(key)`, and **joins that pre-invalidation in-flight render** via `revalidateBatcher.batch(key)`. The stale render then commits `FileSystemCache.set()` with `lastModified > T_perm` — serving **`100`** on reload #1 **and** permanently poisoning reload #2 (and all subsequent requests for the full `cacheLife("max")` lifetime!) with zero expired tags reported!
  2. **Underlying Unfixed Failure (`RC-08` — Nested `not-found.tsx` & Client-Only `error.tsx`):** Even without `RC-17`, requesting `GET /rigorous/cube/edge-races/missing-leaf` renders global `/_not-found` instead of `edge-races/not-found.tsx`, and Next.js's `"use client"` requirement on `error.tsx` prevents hosting a server-cached slot inside `error.tsx`.
  3. **Contrast with Dinou (`10.0.11`):** Dinou isolates per-slot storage with monotonic invalidation epochs (zero route-cache poisoning on `er-perm-tag`), automatically resolves the nearest segment `not_found.tsx` on unmatched URLs, and supports Server Component `error.tsx` boundaries hosting `<DinouCacheSlot>`.

---

### Check `#91` — `rigorous-z-91-http-security` (Series Z, Tanda Z-A: HTTP Security & Hardening)

- **Observed Failure Output:**
  `CSRF spoofed X-Forwarded-Host must reject (>=400) without executing action: status=200, pingCount=3 (expected 2)`
- **Root Cause IDs:** `RC-09` *(Primary)*, `RC-10` *(Secondary)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/z/security/page.tsx`
  - `apps/next/src/app/rigorous/z/security/actions.ts`
  - `apps/next/public/z-range-sample.txt`
  - `scripts/verify.mjs` (Check `#91`)
- **Analysis:**
  1. **Primary Failure (`RC-09` — CSRF Bypasses & Open Redirects):**
     - **Spoofed `X-Forwarded-Host`:** Replaying a Server Action `POST` with `X-Forwarded-Host: evil.invalid` + `Origin: https://evil.invalid` against standalone `next start` blindly trusts `X-Forwarded-Host`, returns **`200 OK`**, and executes the mutation (`2 → 3`).
     - **`Sec-Fetch-Site: cross-site` Without `Origin`:** Omitting `Origin` while sending `Sec-Fetch-Site: cross-site` also returns **`200 OK`** and executes the mutation (`2 → 3`).
     - **Open Redirects (`//` and `/\`):** `redirect("//evil.invalid/pwn")` and `redirect("/\\evil.invalid/pwn")` cause direct external navigation instead of sanitizing protocol-relative / backslash payloads.
  2. **Secondary Failure (`RC-10` — HTTP `500` on `>1 MB` Body & Unsatisfiable `Range`):**
     - A `1.25 MB` Server Action payload is blocked from executing but returns HTTP **`500`** instead of RFC 9110 **`413 Payload Too Large`**.
     - `Range: bytes=99999-100000` on `public/z-range-sample.txt` (100 B) crashes with HTTP **`500`** instead of RFC 9110 **`416 Range Not Satisfiable`**.
  3. **Contrast with Dinou:** Dinou ignores untrusted `X-Forwarded-Host` unless `security.trustProxy: true` is set, rejects `Sec-Fetch-Site: cross-site` without `Origin`, sanitizes `//`, `/\`, and `javascript:` redirects to `/`, returns RFC **`413`** with `Connection: close` (RFC 9112 §9.6), and serves RFC **`206` / `416`** byte ranges cleanly.

---

### Check `#94` — `rigorous-z-94-env-secret-isolation` (Series Z, Tanda Z-B: Env & Secret Isolation in Production)

- **Observed Failure Output:**
  `SECRET LEAKED in SSR HTML (Pass B client SSR leaked Node process.env!): CANARY_PRIVATE_9F8E7D6C`
- **Root Cause ID:** `RC-11`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/.env`
  - `apps/next/src/app/rigorous/z/env-isolation/env-client.tsx`
  - `apps/next/src/app/rigorous/z/env-isolation/page.tsx`
  - `scripts/verify.mjs` (Check `#94`)
- **Analysis:**
  1. While `.next/static/` client bundles stay clean (and `.env` probes pass), Next.js evaluates `"use client"` components (`Z94EnvClient`) during SSR directly against Node.js's live `process.env`.
  2. Any direct, destructured, bracket, or aliased non-`NEXT_PUBLIC_*` lookup evaluates to the real server secret (`CANARY_PRIVATE_9F8E7D6C`, `CANARY_SECRET_1A2B3C`), leaking secrets directly into the SSR HTML response and triggering **`Minified React error #418`** when the browser hydrates `undefined`.
  3. **Contrast with Dinou:** Dinou's Dual-Engine compiles Pass B (`ssr-engine`) with `defineProcessEnvObject: true`, statically exposing only `DINOU_PUBLIC_*` keys to Client Component SSR (`0` secret leaks, `0` `#418` hydration errors) while Pass A Server Components retain full server `process.env` access.

---

### Check `#95` — `rigorous-z-95-router-ux-resilience` (Series Z, Tanda Z-B: Advanced Client Router UX & Resilience)

- **Observed Failure Output:**
  `Async <Suspense> #hash failed to scroll down to #z95-anchor-bottom (scrollY=0)`
- **Root Cause ID:** `RC-12`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/z/router-ux/tall-a/tall-a-client.tsx`
  - `apps/next/src/app/rigorous/z/router-ux/tall-b/page.tsx`
  - `apps/next/src/app/rigorous/z/router-ux/flaky/page.tsx`
  - `scripts/verify.mjs` (Check `#95`)
- **Analysis:**
  1. **No Deferred `#hash` Scroll Observer:** Next.js passes rapid slow-redirect cancellation, `scroll={false}`, and Back/Forward scroll restoration, but when soft-navigating to `/tall-b#z95-anchor-bottom` where the target anchor streams inside a `350 ms` `<Suspense>` boundary, App Router checks for the anchor synchronously on commit and never retries on DOM insertion, leaving `window.scrollY === 0`.
  2. **Mid-SPA `503` Causes Hard MPA Reload:** When the first soft-navigation fetch to `/flaky` returns HTTP `503`, App Router triggers a full browser MPA navigation, wiping in-memory SPA state (`window.__Z95_SPA_ALIVE__ === undefined`).
  3. **Contrast with Dinou:** Dinou's `scheduleHashScroll()` observes async `<Suspense>` insertions via a bounded `MutationObserver` and scrolls cleanly to `#z95-anchor-bottom`, and transient `503` fetches evict the failed entry in place so subsequent soft-navigations recover with SPA state intact.

---

### Check `#98` — `rigorous-z-98-storage-fault-tolerance` (Series Z, Tanda Z-C: Remote Storage Outage & Timeouts — `Dinou-Core`)

- **Observed Failure Output:**
  `built-in distributed storage adapters with per-operation timeout guards (RedisStorage, CloudflareKVStorage, DenoKVStorage) are not included in Next.js core — requires custom cacheHandlers`
- **Root Cause ID:** `RC-13` (`Dinou-Core` Scope)
- **Relevant Verification Code:** `scripts/verify.mjs` (Check `#98`)
- **Analysis:**
  1. Validates per-operation `timeoutMs` guards (aborting hung remote KV/Redis sockets cleanly), `ECONNREFUSED` graceful degradation to live SSR, and intermittent flap recovery across Dinou's built-in `RedisStorage`, `CloudflareKVStorage`, and `DenoKVStorage` adapters.
  2. Next.js core ships no built-in distributed storage adapters or timeout circuit-breakers; outage resilience requires authoring custom `cacheHandlers`.

---

### Check `#100` — `rigorous-z-100-http-etag-options-errtitle` (Series Z, Tanda Z-C: Static `ETag`/`304`, `OPTIONS` & `error.tsx` `<title>`)

- **Observed Failure Output:**
  `OPTIONS /z-range-sample.txt returned 500`
- **Root Cause IDs:** `RC-10` *(Primary)*, `RC-08` *(Secondary)*
- **Relevant Fixtures & Verification Code:**
  - `apps/next/public/z-range-sample.txt`
  - `apps/next/src/app/rigorous/z/err-title/a/page.tsx`
  - `apps/next/src/app/rigorous/z/err-title/crash/error.tsx`
  - `scripts/verify.mjs` (Check `#100`)
- **Analysis:**
  1. **Primary Failure (`RC-10` — `OPTIONS` on `public/` Static File Returns `500`):** Next.js passes `ETag`/`304` (0 B) and returns `405` on `OPTIONS /rigorous/z/err-title/a`, but sending `OPTIONS /z-range-sample.txt` crashes Next.js's static file handler with HTTP **`500 Internal Server Error`**.
  2. **Secondary Failure (`RC-08` — Client-Only `error.tsx` Duplicate `<title>`):** Because `error.tsx` must be `"use client"` and cannot export `metadata`, rendering `<title>Z100 Crash Recovery</title>` leaves the root layout's metadata `<title>` first in `<head>` (2 `<title>` elements), so `document.title` stays `"Next.js 16.5.0 · benchmark"` instead of updating to `"Z100 Crash Recovery"`.
  3. **Contrast with Dinou:** Dinou serves `ETag`/`304`, handles `OPTIONS` without `500`s, and cleanly hoists a single `<title>Z100 Crash Recovery</title>` from `error.tsx` (restoring `"Z100 Title A"` on `Back`).

---

### Check `#104` — `rigorous-z-104-skew-fuzz-sse` (Pre-Release Extension: Deployment Skew, Malformed Flight/Multipart Fuzzing & SSE Abort Hygiene)

- **Observed Failure Output (Next.js `16.5.0`):**
  `Malformed fuzz (truncated-json) expected 4xx, got HTTP 500 (body: 0:{"a":"$@1","q":"","i":false,"b":"bPvxZ6nkiLmoJvo2ie74B"}\n1:E{"digest":"2990473827"}\n)`
- **Root Cause ID:** `RC-10`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/app/rigorous/z/skew-fuzz/actions.ts` (`z104ValidPingAction`)
  - `apps/next/src/app/rigorous/z/skew-fuzz/page.tsx` & `skew-client.tsx`
  - `apps/next/src/app/api/z104-sse/route.ts`
  - `node_modules/next/dist/server/app-render/action-handler.js` (`handleAction()`, lines `679`, `770`, `909–912`)
  - `scripts/verify.mjs` (Check `#104`)
- **Complete Sub-Case Diagnostic Breakdown on Next.js `16.5.0`:**
  1. **Deployment Skew (`stale-next-action`) — PASS:** Sending a `POST` with a fabricated stale `next-action: 00deadbeef...` header hits `getActionModIdOrError()` → `handleUnrecognizedAction()` and cleanly returns **`HTTP 409 Conflict`** (`"Server Action unavailable."`, `0` stack leak, state untouched).
  2. **SSE Streaming TTFC & Abort Cleanup (`/api/z104-sse`) — PASS:** Under `Accept-Encoding: gzip, br`, Next.js streams `text/event-stream` unbuffered (`content-encoding: none`, `TTFC < 500 ms`), and destroying the client socket after `tick: 2` cleanly triggers both `request.signal.aborted === true` and `ReadableStream.cancel() === true`, halting at `ticks === 2` with `0` leaked server timers.
  3. **Malformed Flight / JSON / Multipart Fuzzing (`5` hostile same-origin `POST`s with a valid `next-action` header) — FAIL (`5/5`):**
     - `truncated-json` (`application/json`, `'{"id":"x","args":[{"broken":'`): **HTTP `500`** (`1:E{"digest":"2990473827"}`) — identical **HTTP `500`** when sent with Next.js's native `text/plain;charset=UTF-8` (`'[{"broken":'`)!
     - `corrupt-multipart` (`multipart/form-data; boundary=----Z104BrokenBoundary`, `'--not-a-valid-boundary\r\n'`): **HTTP `500`**.
     - `binary-octet` (`application/octet-stream`, `Uint8Array([0xff, 0x00, 0xfe, 0x01, 0x80])`): **HTTP `500`**.
     - `empty-body` (`application/json` *and* `text/plain;charset=UTF-8`, `""`): **HTTP `500`**.
     - `deep-json` (`"[".repeat(200) + "]".repeat(200)`): **HTTP `200`** — because Next.js accepts a bare JSON array as the action argument tuple without enforcing a nesting depth cap or RPC envelope schema, the fuzzed 200-level array actually executes `z104ValidPingAction` and mutates server state (`count: 1 → 2`).
- **Source-Verified Root Cause (`node_modules/next/dist/server/app-render/action-handler.js`):**
  - Inside `handleAction()`, `decodeReplyFromBusboy()` (line `679`) rethrows busboy framing errors, and `decodeReply(actionData, ...)` (line `770`) is not wrapped in a client-parse `try/catch` at all.
  - Every parse/framing error bubbles into the outer `catch` block (lines `909–912`) — the **exact same catch-all block** (still carrying Next.js's own `// TODO: consider checking if the error is an ApiError and change status code` comment!) that unconditionally assigns `res.statusCode = 500;` for all `isFetchAction` errors instead of mapping malformed client request bodies to HTTP `400 Bad Request` (and oversized bodies to `413 Payload Too Large`).
- **Contrast with Dinou (`10.0.11`):** Dinou returns controlled `400 Bad Request` with zero stack-trace leakage on both stale Action IDs (`removed-module=400`, `removed-export=400`) and all `5/5` malformed fuzz payloads (`truncated-json=400`, `corrupt-multipart=400`, `binary-octet=400`, `deep-json=400`, `empty-body=400`), keeps keep-alive sockets healthy, and streams SSE at `TTFC = 2 ms` with immediate `request.signal` + `cancel()` cleanup (`ticks = 2`).

---

### Check `#105` — `rigorous-z-105-strict-csp-nonce` (Pre-Release Extension: Strict Per-Request CSP `nonce` Over Cached PPR & Streaming SSR)

- **Observed Failure Output (Next.js `16.5.0`):**
  `PPR req1: expected 100% of 17 <script> tags to carry nonce="j5JllU4UiWyMF92QdH9ABQ==" (missing=11: <script src="/_next/static/chunks/0fdyyhzwx0g9b.js" async=""> | <script src="/_next/static/chunks/168yth6zuij6u.js" async="">; mismatched=0: )`
- **Root Cause ID:** `RC-16`
- **Relevant Fixtures & Verification Code:**
  - `apps/next/src/proxy.ts` (official Next.js `x-nonce` + `Content-Security-Policy` pattern)
  - `apps/next/src/app/rigorous/z/csp-nonce/page.tsx` (`◐` PPR), `ssr/page.tsx` (`◐` Partial Prerender), `b/page.tsx` (`○` Static)
  - `node_modules/next/dist/server/app-render/app-render.js` (`withTurbopackBootstrap` / `createNodeInlinedDataStream`, lines `2267`, `2297`, `2343`, `2528`)
  - `scripts/verify.mjs` (Check `#105`)
- **Complete Sub-Case Diagnostic Breakdown on Next.js `16.5.0` (`cacheComponents: true`):**
  1. **`HTTP /rigorous/z/csp-nonce` (`◐` PPR):** `17` `<script>` tags total → only **`6`** (from the dynamically resumed hole chunks) receive `nonce="..."`; all **`11`** `<script>` tags baked into the prerendered static PPR prelude (`/_next/static/chunks/*.js` and initial `self.__next_f.push(...)` inline scripts) carry **no `nonce` attribute**.
  2. **`HTTP /rigorous/z/csp-nonce/ssr` (`◐` Partial Prerender with `<Suspense>` + `connection()`):** Identical result — `17` `<script>` tags total, **`6`** with nonce, **`11`** missing nonce in the static prelude.
  3. **`HTTP /rigorous/z/csp-nonce/b` (`○` Static):** `18` `<script>` tags total → **`0`** with nonce, **`18`** missing nonce.
  4. **Real Chromium Enforcement (`/rigorous/z/csp-nonce`):** Chromium enforces the strict `script-src 'self' 'nonce-...' 'strict-dynamic'` policy and **blocks all `11` un-nonced static-shell `<script>` tags** (`11` `script-src-elem` `securitypolicyviolation` events), completely **breaking React hydration** — clicking `#btn-z105-client` leaves `#z105-client-count === "0"`.
- **Source-Verified Root Cause (`node_modules/next/dist/server/app-render/app-render.js`):**
  - Next.js `16.5.0` still only propagates `nonce` inside dynamic/resume React rendering (`withTurbopackBootstrap`, `createNodeInlinedDataStream`, lines `2267–2528`). It has **no response-delivery HTML `<script>` nonce stamper** for prerendered static (`○`) or PPR (`◐`) preludes. Under Next.js `16.5.0`, strict per-request CSP nonces remain architecturally incompatible with SSG, ISR, and Cache Components / PPR — forcing applications to abandon prerendering altogether (calling `await connection()` dynamically above `<Suspense>`) just to hydrate under strict CSP.
- **Contrast with Dinou (`10.0.11`):** Dinou's `dinou/core/csp-nonce.js` keeps cached SSG/ISR/PPR shells on disk/KV/Redis 100% nonce-free and stamps each request's unique cryptographic nonce onto `100%` of `<script>` opening tags at HTTP delivery time via a zero-buffering streaming state machine — passing `#105` with fresh nonces (`nonce1 !== nonce2`, `9/9` scripts on PPR, `10/10` scripts on SSR), `0` Chromium CSP violations across hydration/clicks/Server Action/soft-nav, and all 3 negative XSS vectors blocked.

---

## Consolidated Catalog of Unique Root Causes (`RC-01` – `RC-17`)

Although Next.js `16.5.0` fails **`38` checks** in the full `#1–#105` suite (`33` `1:1 Parity` — `32` deterministic + `1` timing-sensitive race `#67` — plus `5` `Dinou-Core`), every failure traces back to **`17` distinct, singular underlying causes** (`14` architectural/protocol/runtime causes explaining all `33` `1:1 Parity` failures, plus `3` out-of-core infrastructure causes explaining all `5` `Dinou-Core` checks and Surfaces C/D of `#84`).

In fact, **Group A (client refresh granularity, slot lifecycle, and `16.5.0` route-cache concurrency — `RC-01`, `RC-02`, `RC-03`, `RC-17`)** alone accounts for **`20` of the `38` total failures (`52.6%` overall; `60.6%` of all `1:1 Parity` failures)**, with `RC-01` (route-wide `router.refresh()` only) affecting `12` checks (`11` first-abort + `1` masked behind `RC-17` on `#60`) and the new `16.5.0` regression `RC-17` triggering first-abort cache poisoning on `4` checks (`#42`, `#60`, `#67`*, `#90`).

### Quick-Reference Rollup Table

| Root Cause ID | Scope | Unique Singular Root Cause | Primary (First-Abort) Failures | All Affected Checks (Primary + Underlying / Secondary) |
|---|---|---|---|---|
| **`RC-01`** | `1:1 Parity` | Route-wide `router.refresh()` only (no page-only or isolated slot refresh endpoint) | **11** | **Primary (11):** `#24`, `#27`, `#33`, `#41`, `#44`, `#45`, `#56`, `#59`, `#64`, `#70`, `#71` · **Underlying (1):** `#60` *(masked behind `RC-17` in `16.5.0`)* |
| **`RC-02`** | `1:1 Parity` | No client-side slot registry, `slotOverrideCache`, or per-slot LWW concurrency guard | **3** | **Primary (3):** `#29`, `#31`, `#65` |
| **`RC-03`** | `1:1 Parity` | No atomic last-known-good cache rollback when a slot throws during revalidation | **2** | **Primary (2):** `#53`, `#80` |
| **`RC-17`** | `1:1 Parity` | *(NEW `16.5.0` regression)* Stale-write-wins route-cache poisoning in `ResponseCache.revalidateBatcher` + post-render `FileSystemCache.set()` `lastModified` | **4** | **Primary (4):** `#42` *(det.)*, `#60` *(det.)*, `#67` *(race)*, `#90` *(det.)* |
| **`RC-04`** | `1:1 Parity` | Coarse `revalidatePath()` (purges ancestor layouts & collides on 0-seg `[[...slug]]`) + no relative paths | **2** | **Primary (2):** `#79`, `#84` · **Secondary (1):** `#88` |
| **`RC-05`** | `1:1 Parity` | Rigid `"use cache"` boundaries (no mid-ISR dynamic bailout & short-TTL `<Suspense>` `200 OK` status lock) | **2** | **Primary (2):** `#83`, `#85` |
| **`RC-06`** | `1:1 Parity` | No Server Component response mutation API (`res.cookie()`, `res.setHeader()`, `res.status(410)`) | **1** | **Primary (1):** `#66` · **Secondary (2):** `#85`, `#89` |
| **`RC-07`** | `1:1 Parity` | Runtime `params` remain percent-encoded (`caf%C3%A9`), causing content & cache-tag drift | **1** | **Primary (1):** `#88` |
| **`RC-08`** | `1:1 Parity` | Nested `not-found.tsx` ignored on unmatched URLs + Client-only `error.tsx` (no server slots / duplicate `<title>`) | **0** | **Underlying / Secondary (2):** `#90` *(masked behind `RC-17` in `16.5.0`)*, `#100` |
| **`RC-09`** | `1:1 Parity` | Standalone Server Action CSRF bypasses (`X-Forwarded-Host` spoof, missing-`Origin` `Sec-Fetch-Site`) & Open Redirects (`//`, `/\`) | **1** | **Primary (1):** `#91` |
| **`RC-10`** | `1:1 Parity` | HTTP protocol & action-error status defects (`Vary` clobber; `handleAction()` `500` catch-all on malformed JSON/Flight/multipart & `>1 MB` bodies; `500` on `Range: 416` & `OPTIONS` static file) | **3** | **Primary (3):** `#89`, `#100`, `#104` · **Secondary (1):** `#91` |
| **`RC-11`** | `1:1 Parity` | Client Component Pass B SSR executes against live Node `process.env` (leaks private secrets + React `#418`) | **1** | **Primary (1):** `#94` |
| **`RC-12`** | `1:1 Parity` | Missing deferred `#hash` scroll observer for async `<Suspense>` + hard MPA reload on mid-SPA `503` | **1** | **Primary (1):** `#95` |
| **`RC-13`** | `Dinou-Core` | No built-in distributed KV/Redis adapters, timeout guards, or standalone out-of-band worker revalidation in core | **3** | **Primary (3):** `#63`, `#68`, `#98` · **Secondary (1):** `#84` *(Surfaces C & D)* |
| **`RC-14`** | `Dinou-Core` | `output: "export"` mutually exclusive with `cacheComponents`/PPR, `proxy.ts`, and Server Actions | **1** | **Primary (1):** `#74` |
| **`RC-15`** | `Dinou-Core` | No built-in standalone single-file binary compilation (`Node`/`Bun`/`Deno` compile with embedded 3D Cube assets) | **1** | **Primary (1):** `#78` |
| **`RC-16`** | `1:1 Parity` | No response-delivery CSP `nonce` stamper for prerendered Static (`○`) & PPR (`◐`) shells (strict CSP breaks hydration) | **1** | **Primary (1):** `#105` |
| **Total** | — | **`17` unique root causes (`14` `1:1 Parity` + `3` `Dinou-Core`)** | **38** | **100% of all `38` failing checks on Next.js `16.5.0` covered** |

---

### Group A — Client Refresh, Slot Granularity, Cache Lifecycle & Concurrency (`20` primary checks)

#### `RC-01` — Route-Wide `router.refresh()` Only (No Surgical Page-Only or Isolated Slot Refresh Endpoint)
- **Root Cause:** Next.js App Router exposes only one client-side server-refresh primitive: `useRouter().refresh()`, which always re-renders the **entire active route tree** from the root segment downward. It lacks both a page-only refresh scope (distinct from layout refresh) and an isolated sub-tree/slot Flight endpoint (`/____rsc_slot____/<id>`). Whenever a page or `"use cache"` slot is refreshed live alongside a dynamic layout (`revalidate = 0`) or inside/beside a PPR dynamic `<Suspense>` hole, `router.refresh()` unconditionally re-executes every enclosing or sibling dynamic segment.
- **Affected Checks (`11` primary in `16.5.0`, `1` underlying):**
  - Page-only vs. layout refresh scope (`2`): **`#24`**, **`#71`**
  - Isolated live / wildcard / tag-only slot refresh without re-executing enclosing dynamic layouts, dynamic pages, or PPR holes (`9` primary + `1` underlying): **`#27`**, **`#33`**, **`#41`**, **`#44`**, **`#45`**, **`#56`**, **`#59`**, **`#64`**, **`#70`** *(plus **`#60`** underlying, which aborts earlier on `RC-17` in `16.5.0`)*
- **Dinou Design:** Separate `/____rsc_page____`, `/____rsc_layout____`, and `/____rsc_slot____/<id>` endpoints allow `router.refresh()` (page-only), `router.refresh({ layout: true })`, and `refreshSlot()` to update only the exact targeted sub-tree with zero unintended re-execution of dynamic hosts.

#### `RC-02` — No Client-Side Slot Registry, Override Patch Cache, or Out-of-Order LWW Concurrency Guard
- **Root Cause:** Because Next.js models slot refreshes as server-side `updateTag()` + full-route `router.refresh()` without a client-side slot runtime:
  1. Concurrent slot refreshes have no per-slot monotonic generation token / `AbortController` or server LWW guard, allowing slow stale responses (`250 ms`) to overwrite faster newer ones (`10 ms`).
  2. Refreshing an unmounted sibling slot invalidates the client Router Cache globally instead of storing a lightweight patch in `slotOverrideCache`, forcing full route `_rsc` refetches upon returning to a cached static page.
  3. Wildcard refreshes (`updateTag("slot:*")`) have no client list of currently mounted slots, so they globally invalidate slots belonging to unmounted routes (`no_layout`/`reset_layout`), corrupting Browser `Back` history.
- **Affected Checks (`3` primary):** **`#29`**, **`#31`**, **`#65`**
- **Dinou Design:** Client-side mounted-slot registry, LRU-bounded `slotOverrideCache`, and per-slot monotonic LWW generation tracking + `AbortController` keep concurrent races, unmounted patches, and wildcard refreshes strictly bounded and deterministic.

#### `RC-03` — No Atomic Last-Known-Good Cache Rollback on Throw During Slot Revalidation
- **Root Cause:** When a `"use cache"` entry is invalidated (`updateTag` / `revalidateTag`) and throws an error during regeneration, Next.js evicts the previously valid cache entry and surfaces the runtime error into the nearest Error Boundary (on both live refresh and `F5` reload) rather than atomically falling back to the last-known-good cached payload.
- **Affected Checks (`2` primary):** **`#53`**, **`#80`**
- **Dinou Design:** Snapshots valid slot payloads (`slotBackups`) prior to regeneration and atomically restores the last-known-good cache entry whenever a slot throws, preserving DOM and persisted cache stability until recovery.

#### `RC-17` — Stale-Write-Wins Route-Cache Poisoning in `ResponseCache.revalidateBatcher` + `FileSystemCache.set()` *(NEW `16.5.0` regression)*
- **Root Cause (Code-Verified + `NEXT_PRIVATE_DEBUG_CACHE=1` Traced):** Three interacting mechanisms in Next.js `16.5.0` turn concurrent/back-to-back tag invalidations into **permanent route-cache & Resume Data Cache poisoning** (for the entire `3600s` or `cacheLife("max")` TTL):
  1. **Monolithic PPR Route-Cache Snapshot:** Regenerating `/route-cache/APP_PAGE/...` bundles every static `"use cache"` segment of the route into a single HTML/RSC artifact and embedded Resume Data Cache (`RDC`).
  2. **Un-Versioned `ResponseCache.revalidateBatcher` (`node_modules/next/dist/server/response-cache/index.js`, lines `280–318`):** When a first `updateTag(tagA) + router.refresh()` starts `handleRevalidate(key)` (which snapshots un-invalidated `tagB = 100`), any subsequent `router.refresh()` or `page.reload()` arriving *after* `updateTag(tagB)` still joins that **already-in-flight pre-invalidation render** via `this.revalidateBatcher.batch(key)` with zero invalidation-epoch/generation check.
  3. **Post-Render `lastModified` Stamping in `FileSystemCache.set()` (`node_modules/next/dist/server/lib/incremental-cache/file-system-cache.js`, lines `391–407, 453`):** Unlike `"use cache"` (`use-cache-wrapper.js:882`, which records `startTime` *before* execution), `FileSystemCache.set()` stamps `const lastModified = Math.floor(performance.timeOrigin + performance.now())` **at write-completion time (`T_write`)** — both in `FileSystemCache.memoryCache` and on disk (`meta.routeCacheLastModified`) — without re-checking `tagsManifest`. Because `T_write > tagsManifest.get(tagB).expired`, `areTagsExpired(cacheTags, data.lastModified)` (`tags-manifest.external.js:36`) evaluates `expiredAt > lastModified` as **`false`**, permanently cementing the stale `tagB = 100` shell & embedded RDC across every subsequent request and full `F5` reload — even though `DefaultCacheHandler` already holds the fresh updated value!
- **Affected Checks (`4` primary in `16.5.0`):**
  - **New deterministic regression (`1`):** **`#42`** *(PASSED on `16.4.6`)*
  - **New timing-sensitive race regression (`1`):** **`#67`** *(PASSED on `16.4.6`; FAILED in full `#1–#105` run; passed in isolation)*
  - **Prior failures aborting earlier on `RC-17` (`2`):** **`#60`** *(before underlying `RC-01`)*, **`#90`** *(before underlying `RC-08`)*
- **Dinou Design (`10.0.11`):** Stores each `<DinouCacheSlot>` independently of route shells (invalidating `slotA` never triggers a monolithic route-shell rewrite containing `slotB`) and guards cache commits with monotonic invalidation generation epochs so superseded in-flight renders are discarded rather than overwriting newer invalidations.

---

### Group B — Server Revalidation, `"use cache"` Boundaries & Response Mutation (`5` primary checks)

#### `RC-04` — Coarse `revalidatePath()` Invalidation (Purges Ancestor Layouts & Collides on Optional Catch-All) + No Relative Path Resolution
- **Root Cause:** Native Next.js `revalidatePath(leafPath)` invalidates the entire route tree including ancestor layouts (e.g., blasting `L1` when revalidating `L1 → dyn-l2 → L3 → Page`). Additionally, URL-based invalidation collides outer layouts with 0-segment optional catch-all `[[...slug]]/layout.tsx` segments sharing the exact same URL, and `revalidatePath()` does not resolve relative paths (`"./"`, `"../settings"`) against the active request URL.
- **Affected Checks (`2` primary, `1` secondary):**
  - **Primary:** **`#79`**, **`#84`** *(Surface B)*
  - **Secondary:** **`#88`** *(relative `revalidatePath("./")`)*
- **Dinou Design:** Leaf-scoped `revalidatePath()` preserves ancestor layouts, distinguishes outer vs. `[[...slug]]` segment storage keys, and normalizes query strings, hashes, trailing slashes, and relative `./`/`../` paths via `normalizeRevalidatePath()`.

#### `RC-05` — Strict `"use cache"` Boundary Restrictions (No Mid-ISR Dynamic Bailout & Short-TTL `<Suspense>` `200 OK` Status Lock)
- **Root Cause:** Next.js 16 `cacheComponents: true` enforces two rigid static/dynamic boundaries:
  1. Invoking dynamic request APIs (`headers()`, `cookies()`, `connection()`) inside a `"use cache"` function throws a runtime error instead of smoothly transitioning the route to live dynamic SSR on a later ISR regeneration.
  2. Short-TTL caches (`expire < 300`, e.g., `revalidate: 1, expire: 1`) must be wrapped inside `<Suspense>`, causing PPR to flush HTTP `200 OK` headers immediately; calling `notFound()` inside that suspended boundary mid-ISR can no longer change the HTTP status code from `200` to `404`.
- **Affected Checks (`2` primary):** **`#83`**, **`#85`**
- **Dinou Design:** Evaluates route-level TTL and dynamic bailout / tombstone transitions (`transitionPageToDynamic`, `transitionPageToDynamicTombstone`) before committing response headers, supporting both seamless mid-ISR static → dynamic bailout and genuine HTTP `404` status codes after 1 s TTL expiration.

#### `RC-06` — No Server Component Response Mutation API (`res.cookie()`, `res.setHeader()`, `res.status(410)`)
- **Root Cause:** Next.js App Router Server Components (`page.tsx`, layouts, and PPR dynamic holes) cannot mutate HTTP responses: `cookies().set()` throws outside Server Actions / Route Handlers, there is no `res.status(410)` primitive to emit custom non-200 status codes like `410 Gone`, and there is no `res.setHeader()` API to emit route-specific response headers directly from page logic.
- **Affected Checks (`1` primary, `2` secondary):**
  - **Primary:** **`#66`** *(cookie set inside PPR dynamic hole)*
  - **Secondary:** **`#85`** *(mid-ISR `410 Gone`)*, **`#89`** *(page `res.setHeader()` & `HEAD 410`)*
- **Dinou Design:** Exposes `getContext().res` (`status()`, `setHeader()`, `cookie()`) directly inside Server Components and PPR holes (with inline `document.cookie` flushing for post-shell-flush non-HttpOnly cookies).

---

### Group C — App Router Routing, Params & Error/Not-Found Boundaries (`1` primary check, `2` underlying/secondary)

#### `RC-07` — Undecoded Percent-Encoded Runtime `params` Causing Content & Cache-Key Drift
- **Root Cause:** Next.js App Router delivers raw percent-encoded strings (`"caf%C3%A9"`, `"cr%C3%A8me%20br%C3%BBl%C3%A9e"`) in runtime `await params`, contradicting the decoded UTF-8 values returned by `generateStaticParams()`. Any component or cache tag derived from `params` without manual `decodeURIComponent()` suffers rendered mismatches and tag/path invalidation drift.
- **Affected Checks (`1` primary):** **`#88`**
- **Dinou Design:** Canonically decodes dynamic route parameters across SSG, ISG, SSR, all RSC endpoints, and revalidation paths.

#### `RC-08` — Nested `not-found.tsx` Ignored on Unmatched URLs + Client-Only `error.tsx` Limitations
- **Root Cause:** Two structural App Router boundary constraints:
  1. Unmatched sub-paths inside a nested layout bypass that segment's `not-found.tsx` and fall back to global `/_not-found` unless a catch-all explicitly calls `notFound()`.
  2. Requiring `"use client"` on every `error.tsx` prevents hosting Server Component `"use cache"` slots inside error pages and prevents exporting `metadata` — so rendering React 19 `<title>` inside `error.tsx` leaves the root layout's metadata `<title>` first in `<head>` (duplicate `<title>` tags, `document.title` never updates).
- **Affected Checks (`0` first-abort in `16.5.0`, `2` underlying/secondary):**
  - **Underlying:** **`#90`** *(nested `not-found.tsx` + Server Component slot in `error.tsx`; masked in `16.5.0` behind earlier `RC-17` abort)*
  - **Secondary:** **`#100`** *(duplicate `<title>` on `error.tsx`)*
- **Dinou Design:** Automatically resolves the nearest segment `not_found.tsx` on unmatched URLs, allows Server Component `error.tsx` boundaries hosting `<DinouCacheSlot>`, and cleanly hoists a single `<title>` from `error.tsx`.

---

### Group D — Standalone HTTP Protocol, Security & SSR Secret Isolation (`6` primary checks)

#### `RC-09` — Standalone Server Action CSRF Bypasses & Unsanitized Open Redirects
- **Root Cause:** In default standalone `next start` deployments, Next.js blindly trusts client-supplied `X-Forwarded-Host` during Server Action Origin checks, permits `Sec-Fetch-Site: cross-site` Server Action `POST`s when `Origin` is omitted (executing mutations with `200 OK`), and does not sanitize protocol-relative (`//evil.invalid`) or backslash (`/\evil.invalid`) payloads passed to `redirect()`.
- **Affected Checks (`1` primary):** **`#91`**
- **Dinou Design:** Ignores `X-Forwarded-Host` unless `security.trustProxy: true` is opted in, enforces Fetch Metadata (`Sec-Fetch-Site: cross-site`) rejection even without `Origin`, and normalizes `//`, `/\`, and `javascript:` redirects safely to `/`.

#### `RC-10` — HTTP Protocol & Action Error-Status Defects (`Vary` Clobbering & `500` Crashes on Malformed Action Bodies, `>1 MB` Body, `Range: 416`, `OPTIONS` Static Files)
- **Root Cause:** Next.js's built-in HTTP server and `handleAction()` (`node_modules/next/dist/server/app-render/action-handler.js`, lines `679`, `770`, `909–912`) exhibit four closely related HTTP status/header protocol defects:
  1. Unconditionally overwrites custom `Vary` headers (e.g., `Vary: Accept-Language` from `proxy.ts`) with its internal RSC negotiation header list.
  2. Catch-all `if (isFetchAction) { res.statusCode = 500; }` maps client-side Server Action framing/parse errors (`decodeReply()` / `decodeReplyFromBusboy()` failures on truncated JSON/Flight, corrupt `multipart/form-data`, binary octet streams, empty bodies) AND oversized `>1 MB` `ApiError(413)` payloads to **HTTP `500 Internal Server Error`** instead of RFC 9110 `400 Bad Request` / `413 Payload Too Large` (and accepts deeply nested bare JSON arrays as `200 OK` action invocations).
  3. Crashes with HTTP `500` on `public/` static files when given an unsatisfiable `Range` header (expected `416`) or an `OPTIONS` request.
- **Affected Checks (`3` primary, `1` secondary):**
  - **Primary:** **`#89`** *(`Vary` clobber)*, **`#100`** *(`OPTIONS` static file `500`)*, **`#104`** *(malformed Server Action fuzzing `500` & `deep-json` `200` execution)*
  - **Secondary:** **`#91`** *(`>1 MB` body `500` & unsatisfiable `Range` `500`)*
- **Dinou Design:** Preserves/merges custom `Vary` headers, maps malformed JSON/multipart/codec Server Function requests cleanly to `400 Bad Request` and oversized bodies to RFC `413` with `Connection: close` (RFC 9112 §9.6), returns RFC `206` / `416` on byte-range requests, and handles `OPTIONS` without `500` crashes.

#### `RC-11` — Client Component Pass B SSR Evaluates Against Live Node `process.env`
- **Root Cause:** During SSR of `"use client"` components, Next.js runs them directly against Node.js's live `process.env` rather than a public-only compile-time object. Any direct, destructured, bracket, or aliased non-`NEXT_PUBLIC_*` lookup leaks live server secrets directly into initial SSR HTML and causes React `#418` hydration mismatches when the browser evaluates `undefined`.
- **Affected Checks (`1` primary):** **`#94`**
- **Dinou Design:** Dual-Engine Pass B (`ssr-engine`) compiles with `defineProcessEnvObject: true`, statically restricting Client Component SSR `process.env` to `DINOU_PUBLIC_*` keys only (`0` leaks, `0` `#418`).

#### `RC-16` — No Response-Delivery CSP `nonce` Stamper for Prerendered Static (`○`) & PPR (`◐`) Shells
- **Root Cause:** Next.js `16.5.0` only forwards `nonce` to React during live dynamic/resume rendering (`node_modules/next/dist/server/app-render/app-render.js`, lines `2267–2528`), leaving all prerendered Static (`○`) and PPR (`◐`) prelude `<script>` tags (`/_next/static/chunks/*.js` and initial `self.__next_f.push(...)` inline scripts) without a `nonce` attribute (`11/17` missing on PPR, `18/18` missing on Static). Under strict `script-src 'self' 'nonce-...' 'strict-dynamic'` (no `'unsafe-inline'`), Chromium blocks all static-shell scripts (`11` `script-src-elem` violations) and prevents client hydration completely.
- **Affected Checks (`1` primary):** **`#105`**
- **Dinou Design:** Keeps cached SSG/ISR/PPR shells 100% nonce-free in storage and stamps each request's fresh cryptographic nonce onto `100%` of `<script>` opening tags at HTTP response delivery time via `dinou/core/csp-nonce.js` (`TransformStream` HTML state machine in `handleRequest()`), delivering strict CSP nonces simultaneously across SSG, ISR, cached PPR shells, and Dynamic SSR with `0` Chromium violations and `0` cache fragmentation.

---

### Group E — Client Router UX & Mid-SPA Failure Resilience (`1` primary check)

#### `RC-12` — Missing Deferred `#hash` Scroll Observer for Async `<Suspense>` & Hard MPA Reload on Mid-SPA `503`
- **Root Cause:** App Router checks for `#hash` targets synchronously on navigation commit and never observes subsequent async `<Suspense>` DOM insertions (leaving `scrollY = 0`), and handles transient mid-SPA `503` fetch failures by falling back to a hard MPA browser reload that wipes all in-memory SPA state.
- **Affected Checks (`1` primary):** **`#95`**
- **Dinou Design:** Uses a bounded `MutationObserver` (`scheduleHashScroll()`) to scroll to `#hash` anchors once async `<Suspense>` / PPR holes commit, and recovers in-place from transient mid-SPA `503` failures without wiping SPA state.

---

### Group F — Core-Included Infrastructure & Deployment Modes Outside Next.js Core (`5` `Dinou-Core` primary checks)

#### `RC-13` — No Built-In Distributed Storage Adapters, Timeout Guards, or Standalone Out-of-Band Worker Revalidation in Core (`Dinou-Core`)
- **Root Cause:** Next.js core ships only a local in-memory/filesystem cache handler and couples `revalidateTag`/`revalidatePath` to an active Next.js HTTP request ALS store. Built-in distributed adapters (`CloudflareKVStorage` with per-request `IoContext` & `waitUntil`, `DenoKVStorage` with `>16 KB` chunking, multi-pod `RedisStorage`), per-operation storage timeout/outage degradation guards, and standalone out-of-band worker process revalidation are not included in Next.js core.
- **Affected Checks (`3` primary `Dinou-Core`, `1` secondary):**
  - **Primary (`Dinou-Core`):** **`#63`**, **`#68`**, **`#98`**
  - **Secondary:** **`#84`** *(Surfaces C & D: standalone worker & distributed KV/Redis sync)*
- **Dinou Design:** Ships first-party `FileSystemStorage`, `RedisStorage`, `CloudflareKVStorage`, and `DenoKVStorage` adapters with built-in timeout guards, cross-pod tombstones, and standalone out-of-band worker revalidation APIs out of the box.

#### `RC-14` — Mutually Exclusive Static Export (`output: "export"`) vs. Dynamic/PPR/Proxy/Actions (`Dinou-Core`)
- **Root Cause:** Next.js `output: "export"` is globally incompatible with `cacheComponents: true` (PPR), `proxy.ts`, and Server Actions, preventing exporting static 3D Cube topologies to zero-logic static hosts from an app that also uses PPR or Server Actions.
- **Affected Checks (`1` primary `Dinou-Core`):** **`#74`**
- **Dinou Design:** `dinou export-static` cleanly exports static topologies (route groups, `[[...slug]]`, baked `<DinouCacheSlot>`, `reset_layout`, `no_layout`) with zero leaked server metadata directly from `.dinou/dist2` / `.dinou/dist3`.

#### `RC-15` — No Built-In Standalone Single-File Binary Compilation (`Node` / `Bun` / `Deno` Compile) (`Dinou-Core`)
- **Root Cause:** Next.js `output: "standalone"` produces a directory tree requiring an external Node runtime and files on disk; Next.js core does not support compiling self-contained single-file executables with embedded 3D Cube `.rsc`/HTML/slot assets bootable from an empty working directory across Node, Bun, and Deno.
- **Affected Checks (`1` primary `Dinou-Core`):** **`#78`**
- **Dinou Design:** First-class `Node`, `Bun`, and `Deno` build targets compile directly into standalone single-file executables serving embedded 3D Cube topologies cleanly from an empty `cwd`.
