# Dinou v10.0.10 Proposed Fix — Sub-Routed Parallel `@slot` Segments Across Soft Navigation, Horizontal Segmentation, SSG/ISR & PPR

> **Status:** Design Proposal (Pre-Implementation Analysis)  
> **Target Version:** Dinou `10.0.10` (discovered while verifying Phase 3 Check `#64` against Dinou `10.0.9` in `dinou-benchmark`)  
> **Scope:** Full-stack support for Parallel Routes (`@slot`) containing **internal subroutes** (e.g., `@panel/tab-b/page.tsx`, `@modal/login/page.tsx`, `@sidebar/[section]/page.tsx`) attached to a parent `layout.tsx` when navigating to child pages that do **not** define their own `layout.tsx`.

---

## 1. Executive Summary & Problem Statement

During Phase 3 verification (`Check #64 — Parallel Routes Inside Asymmetric Chains S → D → S`), we built a standard Next.js-style Parallel Route tree where a single layout owns a `@panel` slot with subroute-specific files:

```text
src/rigorous/cube/parallel-asym/
├── layout.tsx                      # L1 (Static PPR 3600s, renders {sidebar} + {children})
├── @sidebar/
│   └── page.tsx                    # Static slot + PPR hole (constant across all subroutes)
└── dyn-l2/
    ├── layout.tsx                  # L2 (Dynamic revalidate = 0, renders {panel} + {children})
    ├── page.tsx                    # URL: /.../dyn-l2
    ├── @panel/
    │   ├── page.tsx                # Mode "main"  (matches /.../dyn-l2)
    │   └── tab-b/
    │       └── page.tsx            # Mode "tab-b" (matches /.../dyn-l2/tab-b)
    └── tab-b/
        └── page.tsx                # URL: /.../dyn-l2/tab-b (NO own layout.tsx!)
```

### Observed Behavior in Dinou `10.0.9`

Dinou `10.0.9` was originally designed for **layout-scoped slots** (`@slot/page.tsx`, plus zero-segment `(group)` and `[[optional]]` wrappers) rather than sub-routed `@slot/<subpath>/page.tsx` trees:

| Navigation Mode | Target URL | `@panel` Rendered in `10.0.9` | Desired with Sub-Routed `@slot` |
| --- | --- | --- | --- |
| Direct SSR / Hard reload (`F5`) | `/.../dyn-l2` | `"main"` (`@panel/page.tsx`) | `"main"` ✅ |
| Direct SSR / Hard reload (`F5`) | `/.../dyn-l2/tab-b` | **`"main"` (`getSlots()` ignores `/tab-b`!)** | `"tab-b"` ❌ |
| Soft `<Link>` navigation | `/.../dyn-l2` → `/.../dyn-l2/tab-b` | **`"main"` (layout cache reused + stripped URL)** | `"tab-b"` ❌ |
| Direct SSR on a **static/PPR** layout (`revalidate = 3600`) | `/.../static-l2` then `/.../static-l2/tab-b` | **`"main"` (shared `cleanLayoutKey` cache collision)** | `"tab-b"` ❌ |

### Why This Happens (Three Coupled Layers)

1. **Server Slot Matcher (`get-file-path-and-dynamic-params.js`) & Typegen (`generate-route-types.js`):**
   - `getSlots(currentPath, reqSegments, query, dParams)` (`get-file-path-and-dynamic-params.js:182–192`) invokes `getFilePathAndDynamicParams(reqSegments, query, path.join(currentPath, entry.name), "page", true, true, undefined, reqSegments.length, dParams)`.
   - Because it passes `index = reqSegments.length` (instead of the owning layout's `step.index`), `matchRouteTree()` sees zero remaining URL segments and **only** resolves `@panel/page.tsx` (or zero-segment `(group)` / `[[opt]]`), never descending into `@panel/tab-b/page.tsx` even on direct SSR.
   - Similarly, `inspectSlotDirectory()` (`generate-route-types.js:156–174`) only traverses `(group)` and `[[opt]]` inside `@slot/`, ignoring static/dynamic subroutes.

2. **Client Router (`client.jsx` / `client-webpack.jsx`) + Discovery (`discover-layouts.js`):**
   - `discoverLayoutsFromFs()` (`discover-layouts.js:198`) skips all `@`-prefixed directories (`if (entry.name.startsWith("_") || entry.name.startsWith("@")) continue;`).
   - Therefore `window.__DINOU_LAYOUTS__` emits the **same** layout depth rule for both routes (`=.../dyn-l2:4` and `=.../dyn-l2/tab-b:4`), making `getLayoutKey("/.../dyn-l2") === getLayoutKey("/.../dyn-l2/tab-b") === "/.../dyn-l2"`.
   - On `<Link href="/.../dyn-l2/tab-b">`:
     - **Issue 2A (Cache reuse):** Because `nextLayoutKey === prevLayoutKey`, `client.jsx:1995` never re-evaluates `layoutPromise` (`0` layout fetches). `{children}` updates to `Page B`, while `{panel}` stays frozen on `"main"`.
     - **Issue 2B (Wrong fetch URL):** Even if a layout refresh were forced (`<Link fresh>` or `router.refresh({ layout: true })`), `getLayoutPayload()` (`client.jsx:1096–1101`) requests `/____rsc_layout____${cleanKey}` (`/.../dyn-l2`), stripping `/tab-b`. The server never receives `/tab-b` and resolves `@panel/page.tsx` (`"main"`) again.

3. **Server Layout Cache Keying (`handler.js`, `layout-composition.js`, `ppr-runtime.js`, `generate-static.js`, `cache-revalidate.js`):**
   - Even after fixing server slot matching and client fetch URLs, **static and PPR layouts** (`revalidate > 0` or `ppr = true`) store their per-level cache artifacts strictly under `entry.cleanLayoutKey` (`static-l2/layout.rsc`, `static-l2/shell.layout.own.json`, `static-l2/shell.layout.json`, `static-l2/layout.metadata.json`).
   - Because `/static-l2` and `/static-l2/tab-b` share `entry.cleanLayoutKey === "static-l2"`, caching one overwrites or shadows the `@panel` variant of the other!

---

## 2. Design Goals & Non-Negotiable Invariants

1. **Zero Regression on Normal Layouts (`0` layout fetches preserved):**
   - Any layout whose `@slot` folders contain **only** root-level `page.*` (e.g., `@sidebar/page.tsx`, `@badge/page.tsx`) — or no `@slot` folders at all — **must keep 100% identical behavior**: identical `layoutKey`, `0` layout fetches during sibling soft navigation, and zero extra disk/storage artifacts.
2. **Exact Next.js Parallel-Route Ergonomics for Sub-Routed `@slots`:**
   - Patterns like `@modal/login/page.tsx`, `@panel/tab-b/page.tsx`, `@drawer/[itemId]/page.tsx`, and optional `@modal/(.)photo/[id]/page.tsx` work identically across **SSR, SSG, ISG, PPR, Soft `<Link>`, `router.push()`, `Back`/`Forward`, and Static Export**.
3. **Preserve Ancestor & Own Client State Across Sub-Routed `@slot` Transitions:**
   - Navigating `/dashboard` → `/dashboard/tab-b` fetches `/____rsc_layout____/dashboard/tab-b`, reconciles the shared `DashboardLayout` and ancestor `L1` React Fibers **in place** (no `mountId` reset, no client `useState` loss), and swaps only the changed `{panel}` and `{children}` subtrees.
4. **Full 3D Caching Cube Compatibility:**
   - Works across Static, ISR (`revalidate = N`), Dynamic (`revalidate = 0`), Implicit Bailout, PPR (`ppr = true`), `<DinouCacheSlot>` inside `@slot` subroutes, `revalidateLayout()`, `revalidateTag()`, and all storage adapters (`FileSystemStorage`, `MemoryStorage`, `RedisStorage`, `CloudflareKVStorage`, `DenoKVStorage`).
5. **Cross-Bundler & Cross-Runtime Parity:**
   - Identical behavior across Esbuild, Rollup, and Webpack (`client.jsx` and `client-webpack.jsx`) and across Node, Bun, Bun Pure, Deno, and Cloudflare Workers (including VFS-based discovery where `fs` is unavailable at runtime).

---

## 3. Proposed Architecture (Layer-by-Layer Fix)

### 3.1. What Defines a "Sub-Routed `@slot`" Layout?

A layout directory `L` is classified as **`hasSubroutedSlots = true`** if and only if it contains at least one `@<slotName>` directory (directly under `L` or inside transparent `(group)` directories belonging to `L`) that contains **any** `page.(tsx|ts|jsx|js|mjs)` file **deeper than `@<slotName>/page.*`**, OR any `@<slotName>` that does not cover all child routes identically — specifically:

- There exists a file matching `L/.../@<slot>/<subpath>/page.*` where `<subpath>` (after stripping transparent `(group)` folders) has **at least 1 segment** (literal like `tab-b`, dynamic like `[id]`, optional catch-all, etc.); **OR**
- A `@<slot>` directory contains **only** subroute pages and no fallback `@<slot>/page.*` (e.g., `@modal/login/page.tsx` renders a modal on `/login` and `null` on `/`).

Conversely, if `L/@sidebar/` contains **only** `@sidebar/page.tsx` (and optionally `error.tsx` / `not_found.tsx` / helpers), then `L` has **`hasSubroutedSlots = false`** — it renders the exact same `@sidebar` for every child route, so it stays on the fast `0`-layout-fetch Horizontal Segmentation path!

> **Note on dynamic layouts:** Notice that a dynamic layout (`revalidate = 0`) with `@panel/tab-b/page.tsx` still needs `hasSubroutedSlots = true` so the **client router** knows to use the full pathname as the layout fetch URL during soft navigation!

---

### 3.1b. Layer 0 — Server Slot Resolution & Route Typegen (`get-file-path-and-dynamic-params.js`, `generate-route-types.js`)

**Files:**
- `dinou/core/get-file-path-and-dynamic-params.js`
- `dinou/core/generate-route-types.js`

**Changes:**
1. **`getSlots(currentPath, reqSegments, query, dParams, layoutSegIndex)` (`get-file-path-and-dynamic-params.js:173–211`):**
   - Pass the owning layout's segment index `layoutSegIndex` (e.g. `step.index` at line 756, `index` at lines 247/252/327/453/849) into `getSlots(...)`.
   - For each `@<slotName>` directory:
     1. **Exact subroute match first:** call `getFilePathAndDynamicParams(reqSegments, query, slotDir, "page", true, true, undefined, layoutSegIndex, dParams)` so remaining URL segments after the owning layout (e.g. `["tab-b"]` or `["items", "42"]`) match `@panel/tab-b/page.tsx` or `@panel/items/[id]/page.tsx`!
     2. **Fallback policy when no exact subroute matches** *(design decision to confirm before implementing)*:
        - **Option 1 (Dinou-ergonomic fallback — no mandatory `default.tsx` boilerplate):** If exact match fails, check for `@slot/default.*` (if present), else fall back to root `@slot/page.*` (`index = reqSegments.length`) **only when** the slot has no subroutes or root `page.*` is meant as persistent default — OR distinguish:
          - `@slot/default.tsx` = fallback for unmatched subroutes (e.g. `@modal/default.tsx` returns `null`, `@sidebar/default.tsx` renders persistent sidebar).
          - If no `default.*` exists and the slot **has** subroutes (e.g. `@modal/login/page.tsx` only), return `undefined` (`null` in JSX) instead of a Next.js-style hard 404!
          - If the slot has **only** root `@slot/page.*` (zero subroutes), keep today's exact behavior (`index = reqSegments.length`) so **100% of existing Dinou apps continue working identically without needing `default.tsx`!**
2. **`inspectSlotDirectory()` (`generate-route-types.js:135–194`):**
   - Traverse static and dynamic subdirectories inside `@slot/` (not only `(group)` and `[[opt]]`) so `./dinou` typed `PageProps` (`params`, `searchParams`) work inside `@panel/tab-b/page.tsx` and `@panel/[tab]/page.tsx`.

---

### 3.2. Layer 1 — Discovery & `window.__DINOU_LAYOUTS__` Encoding (`discover-layouts.js`)

**Files:**
- `dinou/core/discover-layouts.js`
- Bundler route-manifest generators that pass `rawPaths` to `discoverLayoutsFromFileRelPaths()` (verify Esbuild/Rollup/Webpack/Cloudflare VFS callers include `@slot/**` `page.*` files in `rawPaths` or pass them into a dedicated helper).

**How it works:**
1. In `discoverLayoutsFromFs(srcDir)` (`discover-layouts.js:183–212`):
   - Currently line 198 skips `@*` directories completely (`if (entry.name.startsWith("_") || entry.name.startsWith("@")) continue;`).
   - Change this so `_`-prefixed directories remain completely excluded (preserving Parking/Archiving), while `@`-prefixed directories are scanned **only** to record `page.*` files inside them (never treating files inside `@slot` as regular `pageDirs` or `layoutDirs`).
2. In `discoverLayoutsFromFileRelPaths(rawPaths)` (`discover-layouts.js:45–181`):
   - While iterating `normalized`, whenever a file matches `/^page\.(?:[jt]sx?|mjs)$/` inside an `@`-prefixed segment (and not inside any `_`-prefixed segment):
     - Locate the first `@<slot>` segment at index `atIdx`.
     - The owning layout directory is `ownerDir = dirParts.slice(0, atIdx).join("/")` (stripping trailing `(group)` segments if `@slot` lives inside a group belonging to that layout, matching `getSlots()` in `get-file-path-and-dynamic-params.js:201–207`).
     - The slot's internal relative path is `slotSubSegs = stripGroups(dirParts.slice(atIdx + 1).join("/"))`.
     - If `slotSubSegs.length > 0`, add `ownerDir` to a set `subroutedSlotLayoutDirs`.
3. When building `pageRules` for each `pageDir` (`discover-layouts.js:96–161`):
   - Walk the active ancestor chain of `pageDir` up to the root (stopping at `reset_layout`, skipping if `no_layout`).
   - Check if **any** active layout in that chain is in `subroutedSlotLayoutDirs`.
   - If **no** active layout in the chain has sub-routed `@slots`: emit the **exact existing rule** (`=${rule.pattern}:${rule.spec}`, e.g. `=rigorous/hs/sibling-a:2`).
   - If **at least one** active layout in the chain has sub-routed `@slots`: emit a **route-scoped layout spec** by appending `@` (or using the full pathname spec `"@"`)!
     - Example:
       - `=rigorous/cube/parallel-asym/dyn-l2:@`
       - `=rigorous/cube/parallel-asym/dyn-l2/tab-b:@`
   - Also emit a lightweight marker entry for dynamic/unlisted fallback matching (e.g., `@<ownerLayoutPattern>` in `discovered`) so even routes not matched by a literal `=pageRule` (e.g., 404s or dynamic catch-alls) know when an ancestor layout has sub-routed `@slots`.

**Why `spec === "@"` is backwards-compatible and minimal:**
- Existing clients/tests that parse `=` rules continue working untouched for all normal routes.
- Zero extra global `window.__DINOU_*__` variables are needed — everything rides inside the existing `window.__DINOU_LAYOUTS__` array!

---

### 3.3. Layer 2 — Client Router (`client.jsx` & `client-webpack.jsx`)

**Files:**
- `dinou/core/client.jsx`
- `dinou/core/client-webpack.jsx`

**Changes:**
1. In `getLayoutKey(pathname)` (`client.jsx:332–425` and matching lines in `client-webpack.jsx`):
   - When a `pageRule` matches and `spec === "@"`:
     ```js
     if (spec === "@") {
       return segments0.length === 0 ? "/" : "/" + segments0.join("/");
     }
     ```
   - In the fallback loop (when no `=` rule matched, lines 402–422), if any matched ancestor layout is in the `@`-prefixed sub-routed set (`subroutedSlotLayouts`), also return the full normalized pathname (`segments.length === 0 ? "/" : "/" + segments.join("/")`).
2. **Automatic cascade of benefits in `client.jsx` (with almost zero extra logic!):**
   - `getLayoutKey("/.../dyn-l2")` → `"/.../dyn-l2"`
   - `getLayoutKey("/.../dyn-l2/tab-b")` → `"/.../dyn-l2/tab-b"`
   - `navigate()` (`client.jsx:1664–1690`): sees `nextLayoutKey !== prevLayoutKey` automatically!
   - `getLayoutPayload()` (`client.jsx:1096–1101`): builds `/____rsc_layout____/rigorous/cube/parallel-asym/dyn-l2/tab-b` automatically!
   - `prefetch()` (`client.jsx:1783–1788`): prefetches `/____rsc_layout____/.../dyn-l2/tab-b` automatically!
   - `router.refresh({ layout: true })` (`client.jsx:1752`): invalidates `layoutCache` for the current full path automatically!
   - `Back` / `Forward` (`popstate`): restores cached `layoutKey` (`/.../dyn-l2` vs `/.../dyn-l2/tab-b`) automatically!
   - **Static Export (`isStaticExportMode()`):** `buildStaticExportRscUrl((cleanKey || "/") + searchPart, "layout.rsc")` requests `/.../dyn-l2/tab-b/layout.rsc` automatically!
3. **Bootstrap hydration alignment (`window.__DINOU_ACTIVE_LAYOUT__`):**
   - Verify `handler.js` sets `window.__DINOU_ACTIVE_LAYOUT__` (whenever emitted) using the exact same route-scoped key when `activeChain.some((e) => e.hasSubroutedSlots)` is true, so initial hydration never triggers a redundant `/____rsc_layout____` fetch!

---

### 3.4. Layer 3 — Server Layout Chain Resolution & Cache Keying (`layout-functions.js`, `layout-composition.js`, `handler.js`, `ppr-runtime.js`)

This is the most critical architectural piece to make **Static (`revalidate = 3600`) and PPR (`ppr = true`) layouts with sub-routed `@slots`** just as rock-solid as dynamic (`revalidate = 0`) layouts!

#### A. Annotating `activeChain` Entries (`layout-functions.js`)

In `getActiveLayoutChain(reqSegments, queryObj, srcFolder)`:
- For each layout entry `entry` in the returned chain:
  - Detect whether `entry.layoutDir` has any sub-routed `@slot` directories (`entry.hasSubroutedSlots = hasSubroutedSlotDirs(entry.layoutDir)`, memoized per `layoutDir` at module scope so runtime cost is `O(1)`!).
  - Compute two distinct keys on `entry`:
    1. **`entry.ownerLayoutKey`** (always the layout's own directory path, e.g. `"rigorous/cube/parallel-asym/static-l2"` — used for `revalidateLayout("/.../static-l2")` ownership and `sanitizeLayoutScope` / `useId()` stability).
    2. **`entry.cacheLayoutKey`** (effective storage key for `shell.layout.own.json`, `layout.metadata.json`, `layout.rsc`, `shell.layout.json`):
       - When `!entry.hasSubroutedSlots`: `entry.cacheLayoutKey = entry.cleanLayoutKey` *(100% unchanged from today!)*.
       - When `entry.hasSubroutedSlots`: `entry.cacheLayoutKey = cleanReqRel` (the full normalized request path, e.g. `"rigorous/cube/parallel-asym/static-l2/tab-b"`), **or** even cleaner:
         - What if `L1` (`parallel-asym`) has a sub-routed `@sidebar/tab-b/page.tsx` AND there is also a child `L2` (`parallel-asym/tab-b/layout.tsx`)?
         - If `L1` and `L2` both wrote to `parallel-asym/tab-b/shell.layout.own.json`, they would collide!
         - **Collision-free cache key formula for `shell.layout.own.json`:**
           - For a normal level (`!entry.hasSubroutedSlots`):
             `ownKey = entry.cleanLayoutKey ? "${entry.cleanLayoutKey}/shell.layout.own.json" : "shell.layout.own.json"` *(unchanged)*.
           - For a level with `entry.hasSubroutedSlots === true`:
             Derive the deterministic **slot-variant suffix** from the resolved `entry.slots` relative paths (e.g., `Object.entries(entry.slots).sort().map(([k, v]) => `${k}=${relSlotFile}`).join("|")`, hashed to 8 hex chars or sanitized slug `slotVariantId`):
             - Default `@panel/page.tsx` → `static-l2/shell.layout.own.json` *(zero change for root route!)*
             - Subroute `@panel/tab-b/page.tsx` → `static-l2/__slot_variants__/<variantId>/shell.layout.own.json` + `layout.metadata.json`!
           - **And for the composed route-level `layout.rsc` & `shell.layout.json`:**
             - If **any** ancestor in `activeChain` has `hasSubroutedSlots === true`, store the composed `layout.rsc` and `shell.layout.json` at **`<cleanReqRel>/layout.rsc`** and **`<cleanReqRel>/shell.layout.json`** (matching what `client.jsx` fetches via `/____rsc_layout____/<cleanReqRel>` and what Static Export expects!), with `layout.metadata.json` recording `ownerLayoutKeys: activeChain.map(e => e.cleanLayoutKey)`.

> **Why separating `ownKey` (by resolved `@slot` variant) from composed `layout.rsc` (by `cleanReqRel`) is SO powerful:**
> Suppose `L1` has `@sidebar/page.tsx` (default) and `@sidebar/admin/page.tsx` (admin), and 50 pages under `/admin/*` all resolve `@sidebar/admin/page.tsx`:
> - All 50 `/admin/*` pages **share ONE single cached `L1/__slot_variants__/<adminHash>/shell.layout.own.json`** (rendered ONCE, never 50×!).
> - Meanwhile `L2` (if present) still caches its own `shell.layout.own.json` at its own key with **zero collision**!
> - And `layout.rsc` at `<cleanReqRel>/layout.rsc` composes `L1 (admin variant) → L2 → ...` cleanly for client soft-nav and Static Export!

#### B. Updating Composition & PPR Resume (`layout-composition.js`, `handler.js`, `ppr-runtime.js`)

1. **`layout-composition.js`:**
   - Replace direct `${key}/shell.layout.own.json` lookups with a single shared helper `getLayoutOwnStorageKeys(entry)`:
     - Returns `{ ownKey, metaKey }` using the slot-variant path when `entry.hasSubroutedSlots` is true and the resolved slots differ from the root `@slot/page.*`, or the standard `${key}/shell.layout.own.json` otherwise.
   - `composeLayoutChainFromOwnFragments()` and `spliceSingleLayoutOwnHoles()` automatically read/write the right variant fragment without colliding across subroutes or across levels!
2. **`handler.js`:**
   - In `GET /____rsc_layout____/*` (`handler.js:3116–3350`):
     - When reading/checking metadata for each `entry` in `activeChain`, use `getLayoutOwnStorageKeys(entry)` for per-level `ownGeneratedAt` / `revalidate` / `slotTags` checks.
     - For the composed `layout.rsc` / `shell.layout.json`, `cleanRel` is already the full request path (`/.../dyn-l2/tab-b`) — so `handler.js` already reads `<cleanRel>/layout.rsc` when cached, and composes from `activeChain` when dynamic or expired!
     - Ensure that when `isLayoutReq` hits a dynamic `L2` (`revalidate = 0`) with a sub-routed `@panel/tab-b/page.tsx`, `activeChain` preserves `reqSegments = ["...", "dyn-l2", "tab-b"]` so `renderSingleLayoutLevel(dyn-l2)` renders `@panel/tab-b/page.tsx` fresh while reusing cached `L1/shell.layout.own.json`!
   - In `GET /*` (HTML SSR / PPR):
     - Same `getLayoutOwnStorageKeys(entry)` for per-level freshness checks and asymmetric composition.
     - When `activeChain.some((e) => e.hasSubroutedSlots)`, read/write composed `shell.layout.json` under `cleanRel` so `ppr-runtime.js` (`handlePprResume`) splices the right `@panel` variant into inline `__DINOU_RSC_L__`!
3. **`ppr-runtime.js` (`handlePprResume`):**
   - Line 802 currently reads:
     ```js
     const leafLayoutKey = hasActiveLayout ? activeChain[0].cleanLayoutKey : null;
     const shellLayoutKey = hasActiveLayout
       ? leafLayoutKey ? `${leafLayoutKey}/shell.layout.json` : "shell.layout.json"
       : null;
     ```
   - Update to:
     ```js
     const hasSubroutedAncestor = activeChain.some((e) => e.hasSubroutedSlots);
     const effectiveComposedLayoutKey = hasSubroutedAncestor ? cleanRel : leafLayoutKey;
     const shellLayoutKey = hasActiveLayout
       ? effectiveComposedLayoutKey
         ? `${effectiveComposedLayoutKey}/shell.layout.json`
         : "shell.layout.json"
       : null;
     ```
   - This guarantees **100% causal consistency** between SSR HTML and inline `__DINOU_RSC_L__` Flight chunks for PPR layouts with sub-routed `@slots` (zero `#418` hydration mismatches!).

---

### 3.5. Layer 4 — SSG Pre-Rendering & Static Export (`build-static-pages.js`, `generate-static.js`)

**Files:**
- `dinou/core/build-static-pages.js`
- `dinou/core/generate-static.js`

**Changes:**
1. In `build-static-pages.js`:
   - After discovering `staticRoutes` and `staticLayouts`, for every static route `routePath` whose `activeChain` contains any layout with `hasSubroutedSlots === true`:
     - If `routePath` is not already in `staticLayouts`, add a synthetic layout entry `{ routePath, layoutPath: activeChain[0].layoutPath, params: routeParams, isSubroutedVariant: true }` to `staticLayouts` (when `activeChain` has no dynamic layout blocking static pre-rendering — or for its own static fragments when an ancestor/descendant is dynamic, matching Pass 1 behavior).
2. In `generate-static.js` (Pass 1):
   - Pass 1 already iterates `sortedLayouts` ancestor-first and issues `GET /____rsc_layout____${layoutReqPath}`.
   - With `staticLayouts` including subroute variants (`/static-l2/tab-b`), Pass 1 automatically pre-renders both `static-l2/layout.rsc` (+ `shell.layout.own.json`) AND `static-l2/tab-b/layout.rsc` (+ `static-l2/__slot_variants__/<hash>/shell.layout.own.json`)!
   - Also works seamlessly for `dinou export-static` because every subroute has its own `<cleanRel>/layout.rsc` ready on disk.

---

### 3.6. Layer 5 — Surgical Revalidation (`cache-revalidate.js`)

**Files:**
- `dinou/core/cache-revalidate.js`

**Changes:**
1. **`revalidateLayout(layoutPath, options)`:**
   - When `layoutPath` targets a layout that has `hasSubroutedSlots === true` (e.g., `revalidateLayout("/dashboard")`):
     - Discover all persisted variant directories under `${cleanLayoutKey}/__slot_variants__/*` (via `storage.keys(...)`) and invalidate/regenerate each variant's `shell.layout.own.json` + composed `<subroute>/layout.rsc` (or mark them stale/deleted so the next request lazily recomposes from fresh fragments).
     - Preserve unrelated descendant layouts (that have their own `layout.tsx`) via `recomposeOnly: true`, maintaining Dinou's `O(1)` surgical Horizontal Segmentation invariant!
2. **`revalidateTag(tag)`:**
   - Because each variant's `layout.metadata.json` records its own `tags` and `slotTags` (including `<DinouCacheSlot>` tags rendered inside `@panel/tab-b/page.tsx`), `revalidateTag("tab-b-slot-tag")` surgically refreshes **only** the `tab-b` variant without re-executing `main` or `L1`!

---

## 4. Edge Cases & Subtle Risks to Watch During Implementation

| # | Edge Case | Risk | Mitigation |
| :-: | --- | --- | --- |
| 1 | **Client state preservation in `L1` & `L2` during soft-nav** | Switching `layoutKey` from `/dyn-l2` → `/dyn-l2/tab-b` replaces `layoutPromise`. If any wrapper element changes key or type, `L1` or `L2` client probes could remount. | Ensure `sanitizeLayoutScope` and element keys use `entry.ownerLayoutKey` (`dyn-l2`), **never** the variant path (`dyn-l2/tab-b`), so React Fiber reconciles `L1` and `L2` in place and only swaps `{panel}`! |
| 2 | **Unmatched `@modal` on sibling route (`@modal/login/page.tsx` without `@modal/page.tsx`)** | Navigating `/login` → `/` must clear `{modal}` back to `null` (not keep stale login modal mounted). | Because `=` rule on both `/` and `/login` gets `spec = "@"` whenever root layout owns a sub-routed `@modal`, soft-nav `/login` → `/` fetches `/____rsc_layout____/` where `modal` is `undefined`/`null` and unmounts the modal cleanly. |
| 3 | **Query strings on sub-routed `@slot` routes** | `/dyn-l2/tab-b?filter=1` must pass `?filter=1` through `searchPart` without breaking `layoutKey`. | Already preserved by `getLayoutPayload(layoutKey, searchPart, ...)` (`client.jsx:1074`). |
| 4 | **Dynamic params inside `@slot` (`@panel/[tab]/page.tsx`)** | `getSlots()` must receive `dParams` + full `reqSegments` on both SSR and `/____rsc_layout____`. | Pass full `reqSegments` from `/____rsc_layout____<fullPath>`; `discover-layouts.js` detects `[tab]` under `@panel/` (`slotSubSegs.length > 0`) and marks the owner layout `hasSubroutedSlots = true`. |
| 5 | **Cloudflare Workers / Bundled VFS (no `fs.readdirSync` at runtime)** | `hasSubroutedSlotDirs(layoutDir)` must not fail when `fs` is virtualized in Cloudflare Workers / Bun Pure / Deno Compile. | Derive `subroutedSlotLayoutDirs` at build time alongside `__DINOU_LAYOUTS__` (or from `globalThis.__DINOU_ROUTE_MANIFEST__` / `globalThis.__DINOU_LAYOUTS__` `@`-entries) with `fs` only as dev/Node fallback! |
| 6 | **404 / `not_found.tsx` under a sub-routed `@slot` layout** | Visiting `/dashboard/nonexistent` shouldn't cache garbage `layout.rsc` entries under arbitrary 404 paths. | Never persist `layout.rsc` / `shell.layout.own.json` when `isNotFound.value === true` (already guarded by `notFound` checks in `handler.js`, double-check in tests). |
| 7 | **Zero impact on normal `@sidebar/page.tsx` layouts** | Existing Check `#14`, `#42`, `#43`, `#48` assert `layoutFetches === 0` on sibling soft-nav. | Because `@sidebar/page.tsx` has `slotSubSegs.length === 0`, `hasSubroutedSlots` is strictly `false` — existing `0 layout fetches` invariant stays 100% untouched. |

---

## 5. Verification Plan (Unit + E2E Tests for `dinou-e2e` & `dinou-benchmark`)

### 5.1. Unit Tests (`tests/unit/subrouted-parallel-slots.test.mjs`)

1. **`discoverLayoutsFromFileRelPaths` classification:**
   - Normal `@sidebar/page.tsx` → emits standard `=dash/a:1`, `=dash/b:1` (NO `@` marker).
   - Sub-routed `@panel/page.tsx` + `@panel/tab-b/page.tsx` → emits `=dash:@`, `=dash/tab-b:@`, and `@dash`.
   - Modal-only `@modal/login/page.tsx` (no `@modal/page.tsx`) → emits `=:@`, `=login:@`, and `@`.
   - Parked `_hidden/@panel/tab-b/page.tsx` → completely ignored.
2. **Client `getLayoutKey()` parity (`client.jsx` & `client-webpack.jsx`):**
   - Verifies normal routes collapse to layout depth (`0` fetches), while `@`-marked routes return full normalized pathname (`"/dash"` vs `"/dash/tab-b"`).
3. **Storage key isolation (`getLayoutOwnStorageKeys`):**
   - Verifies `/dash` and `/dash/tab-b` map to distinct variant keys when `@panel` differs, and share the same variant key when two subroutes resolve the same `@panel/admin/page.tsx`.

### 5.2. E2E Playwright Tests (Chromium, Firefox, WebKit × Esbuild, Rollup, Webpack)

1. **Asymmetric Dynamic L2 + Sub-Routed `@panel` (the exact original `#64` case):**
   - Tree: `L1 (Static PPR + @sidebar) → Dyn L2 (revalidate=0 + @panel/page.tsx & @panel/tab-b/page.tsx) → Page A (PPR) & tab-b/page.tsx (PPR, NO tab-b/layout.tsx)`.
   - Verify SSR on both `/dyn-l2` (`main`) and `/dyn-l2/tab-b` (`tab-b`).
   - Verify **soft `<Link>`** `/dyn-l2 → /dyn-l2/tab-b → /dyn-l2` updates `@panel` (`main → tab-b → main`) while preserving **both** `L1` and `Dyn L2` client probe `mountId` & counters, keeping `L1` shell and `@sidebar` slot frozen, with **0 `#418` hydration errors** and **0 router warnings**.
   - Verify browser `Back` / `Forward` restores `"tab-b"` / `"main"` cleanly.
2. **Static / PPR L2 (`revalidate = 3600`, `ppr = true`) + Sub-Routed `@panel` + `<DinouCacheSlot>`:**
   - Tree: `Static PPR L2` with `@panel/page.tsx` (contains `<DinouCacheSlot id="panel-main-slot">`) and `@panel/tab-b/page.tsx` (contains `<DinouCacheSlot id="panel-tabb-slot">` + PPR dynamic hole).
   - Verify SSG pre-renders both variants without cache collision!
   - Poison `L2` shell & both `@panel` slots (`999`), reload `/static-l2` and `/static-l2/tab-b`, soft-nav between them → zero cross-variant cache leakage, dynamic hole streams fresh, `0` `#418`.
   - Call `revalidateLayout("/static-l2")` → updates **both** `/static-l2` and `/static-l2/tab-b` without re-executing `Page A` or `Page B`!
   - Call live `refreshSlot("panel-tabb-slot", { fresh: true })` → updates only `tab-b`'s slot and persists across F5!
3. **Optional `@modal` Pattern (`@modal/login/page.tsx` with no `@modal/page.tsx`):**
   - Soft-nav `/` → `/login` mounts modal; soft-nav `/login` → `/` unmounts modal back to `null`; `Back` remounts modal cleanly without losing root client state.
4. **Regression Guard on Normal `@sidebar`:**
   - Verify Check `#14`, `#42`, `#43`, and `#64` (`@sidebar/page.tsx` without subroutes) still perform **`0` `/____rsc_layout____` fetches** during sibling soft navigation.

---

## 6. Estimated Implementation Footprint

| File | Change Summary | Risk Level |
| --- | --- | :---: |
| `dinou/core/get-file-path-and-dynamic-params.js` | Pass owning layout's `layoutSegIndex` into `getSlots()` to match `@slot/<subpath>/page.*` first, with backwards-compatible fallback for `@slot/default.*` and root-only `@slot/page.*` | Medium |
| `dinou/core/generate-route-types.js` | Extend `inspectSlotDirectory()` to traverse static/dynamic subdirs inside `@slot/` for typed `./dinou` shims | Low |
| `dinou/core/discover-layouts.js` | Scan `@slot` subdirs for nested `page.*`, emit `spec = "@"` on affected `pageRules` + `@<owner>` markers | Low |
| `dinou/core/client.jsx` & `client-webpack.jsx` | Handle `spec === "@"` and `@<owner>` fallback in `getLayoutKey()` | Low |
| `dinou/core/layout-functions.js` | Add `hasSubroutedSlots` & `getLayoutOwnStorageKeys(entry)` (VFS-safe) | Medium |
| `dinou/core/layout-composition.js` | Use `getLayoutOwnStorageKeys(entry)` in `composeLayoutChainFromOwnFragments` / `spliceSingleLayoutOwnHoles`; keep `scopePrefix` anchored to `ownerLayoutKey` | Medium |
| `dinou/core/handler.js` & `ppr-runtime.js` | Key composed `layout.rsc` / `shell.layout.json` by `cleanRel` when `activeChain` has `hasSubroutedSlots`; align `window.__DINOU_ACTIVE_LAYOUT__` | Medium |
| `dinou/core/build-static-pages.js` & `generate-static.js` | Include sub-routed variant paths in `staticLayouts` for Pass 1 SSG & Static Export | Low |
| `dinou/core/cache-revalidate.js` | Fan out `revalidateLayout(ownerPath)` across `__slot_variants__/*` & subroute `layout.rsc` entries | Medium |
