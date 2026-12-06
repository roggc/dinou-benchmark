# results_dinou_10.0.13_nextjs_16.5.0/

Archived official benchmark artifacts for **Dinou `10.0.13`** vs. **Next.js `16.5.0`** (`compress: false`, `Accept-Encoding: identity`, DigitalOcean CPU-Optimized 4 Dedicated Intel Xeon vCPUs / 8 GB RAM, Node.js `v24.23.0` LTS, commit `a831faeb`):

| File | Content |
| --- | --- |
| `build.json` | Build duration (`n = 5`), total output dir size, subdirectory breakdown, and runtime-only output size |
| `verify.json` / `verify.log` | All `100` `1:1 Parity` E2E verification checks (`5` passes = `500` executions/framework, run on the droplet) |
| `dev-start.json` | Dev server cold-start duration (`/`) and first-visit uncompiled route latency (`/items/42`, `/rigorous/triple`, `n = 5`) |
| `hmr.json` | Real-browser edit-to-DOM HMR measurement (`n = 5`) |
| `bundle.json` | Client-side JavaScript bundle sizes (raw, gzip, brotli) |
| `load.json` | Uncompressed TTFB (`Accept-Encoding: identity`), req/s (`min`/`median`/`max`), and `p50` / `p97.5` / `p99` across all 12 routes (`200` conn, `5 × 30s`) |
| `memory.json` | RSS memory consumption (idle, peak, and post-load) |
| `bench.log` / `env.txt` | Raw droplet pipeline log and hardware/OS environment fingerprint |
| `diagnose-ppr.log` | Direct `/rigorous/ppr` internal Node.js socket & request latency diagnostic |
| `bench-bun-*.log` / `bun-*.json` | Bonus Dinou standalone compiled Bun executable (`dinou build:bun:pure:compile`) load & memory logs/JSONs |
| `REPORT.md` | Auto-generated comparative Markdown report (`scripts/report.mjs`) |
| `charts.svg`, `ttfb.svg`, `bundle.svg` | Auto-generated vector benchmark charts |
