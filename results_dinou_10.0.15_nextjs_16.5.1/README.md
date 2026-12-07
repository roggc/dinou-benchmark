# results_dinou_10.0.15_nextjs_16.5.1/

Archived official droplet benchmark artifacts comparing **Dinou `10.0.15`** vs. **Next.js `16.5.1`** (`cacheComponents: true`, `reactCompiler: true`, `compress: false`) on **React `19.3.1`** and **Node.js `v24.23.0` LTS** (commit `603fef384928a00f64f4f1f63051a9b6fa7aef69`, `2026-12-07 UTC`, DigitalOcean CPU-Optimized `ubuntu-c-4-sfo2`, 4 Dedicated Intel Xeon Platinum 8168 vCPUs / 8 GB RAM, Ubuntu 24.04 LTS, `n = 5` passes across all phases).

| File | Content |
| --- | --- |
| `REPORT.md` | Auto-generated comparative Markdown report from `scripts/report.mjs` |
| `charts.svg`, `ttfb.svg`, `bundle.svg` | Auto-generated vector benchmark charts |
| `build.json` | Cold build duration (`n = 5`), total output dir size, subdirectory breakdown, and runtime-only output size |
| `verify.json` / `verify.log` | 100 standard `1:1 Parity` E2E verification checks (`5` passes = `500` executions/framework) run on the droplet |
| `dev-start.json` | Cold dev server start (`/`) and uncompiled first-visit latency (`/items/42`, `/rigorous/triple`) (`n = 5`) |
| `hmr.json` | Real-Chromium edit-to-DOM HMR latency (`n = 5`) |
| `bundle.json` | Client-side JavaScript bundle sizes (raw, gzip level 9, brotli quality 11) |
| `load.json` | Uncompressed TTFB (`Accept-Encoding: identity`), req/s throughput (`min`/`median`/`max`), and latency percentiles (`p50`/`p97.5`/`p99`) across all 12 routes |
| `memory.json` | Node.js RSS memory consumption (idle, peak under load, post-load) |
| `bench.log` / `env.txt` | Raw droplet pipeline log (`4,209 s`) and exact hardware/OS/kernel fingerprint |
| `diagnose-ppr.log` | Direct `/rigorous/ppr` internal Node.js socket & request latency diagnostic |
| `bench-bun-load.log`, `bench-bun-memory.log`, `bun-load.json`, `bun-memory.json` | Bonus Dinou standalone compiled Bun executable (`dinou build:bun:pure:compile` → `./dist/server`) load & memory telemetry |
