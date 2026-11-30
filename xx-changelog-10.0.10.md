# Changelog — Dinou `10.0.10`

All notable core fixes included in Dinou `10.0.10` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [10.0.10] - Unreleased

### Fixed

- **Fixed stale `"use server"` proxy cache poisoning in Esbuild Dev HMR (`dinou/esbuild/plugins-esbuild/server-functions-plugin.js`)**:
  - Previously, when `build.onEnd()` detected a modified `"use server"` file (`cached.mtimeMs !== stat.mtimeMs`), it re-parsed the updated exports for the manifest but wrote `proxyCode: cached?.proxyCode || ""` back into `sfCache` paired with the new `mtimeMs`. On POSIX systems (Linux/macOS), where `onLoad`'s `args.path` and `onEnd`'s normalized `filePath` share the exact same `sfCache` key, a subsequent `onLoad` could hit the cache and serve stale proxy code missing newly added or renamed Server Function exports until the file was edited again.
  - Extracted a shared `buildProxyCode(relativePath, exports)` helper so `build.onEnd()` always regenerates fresh proxy code alongside `exportsSet` whenever a `"use server"` module changes on disk.
  - Normalized all `sfCache` keys via `normalizeNormPath()` for cross-OS parity (Linux, macOS, and Windows) and validated cache hits against both `mtimeMs` and `size` to guard against same-tick file modifications.
  - Verified via TDD regression test (`tests/unit/server-functions-advanced.test.mjs` — Test 3, plus full 3/3 PASS), `scripts/verify-sf-fixes-ci.mjs` (PASS), and live browser Esbuild HMR (`tests/e2e/live-hmr.spec.ts`, 2/2 PASS).
- **Fixed concurrent SSR `500 ReadableStream is locked` crash and cross-request plugin context leakage in `inFlightGenerations` coalescing (`dinou/core/handler.js`, `dinou/core/request-context.js`)**:
  - Previously, `canUseInFlight` in `dinou/core/handler.js` checked only page-level `!isDynamicConfig` and ignored ancestor dynamic layouts (`hasDynamicLayoutConfig` / `hasStaticDynamicConfig`), PPR streaming routes (`isPprConfig`), dynamic tombstones (`dynamicState.value`), and custom request-scoped properties injected by `onRequest` plugins onto `rootContext` or `rootContext.req`.
  - When two concurrent requests hit a cold asymmetric route (e.g., Static PPR `L1` → Dynamic `L2` `revalidate = 0` → Static PPR `Page` with distinct `x-cube-tenant` headers attached via `onRequest`), Request B coalesced onto Request A's `inFlightGenerations` promise. Because the render returned a single-consumer `{ type: "stream", stream: ReadableStream }`, Request A locked the stream in `bridge.setEdgeStream(result.stream)` and Request B crashed with `TypeError [ERR_INVALID_STATE]: Invalid state: ReadableStream is locked` (HTTP `500`) — and for buffered renders, coalescing would also have leaked Request A's custom plugin context into Request B.
  - Added `hasCustomContextProperties(ctx)` in `dinou/core/request-context.js` (checking `Object.keys(ctx)` and `Object.keys(ctx.req)` against `RESERVED_CTX_KEYS` / `RESERVED_REQ_KEYS`) and hardened `canUseInFlight` in `dinou/core/handler.js` to bypass `inFlightGenerations` whenever `!hasCustomPluginContext`, `!hasDynamicLayoutConfig`, `!hasStaticDynamicConfig`, `!dynamicState.value`, or `!isPprConfig` does not hold.
  - Added defense-in-depth for cold implicit-bailout routes: extracted `runEdgeIsgRender()`, tracked `isInFlightOwner`, and ensured any coalesced follower receiving a `{ type: "stream" }` result executes its own independent per-request render rather than touching an already-locked stream, while restricting `finally` cleanup of `inFlightGenerations` to the owning promise.
  - Verified via `dinou-benchmark` Check `#70` (concurrent SSR `tenant-alpha` / `tenant-beta` with 0 leaks, soft-nav, live `refreshSlot`, and clean background revalidation) plus full **`72 / 72` (100%)** regression suite (including `#28` cache-slot stampede, `#49` implicit dynamic bailout, `#54` 12-way PPR stampede, and `#67–#72` Phase 4).
