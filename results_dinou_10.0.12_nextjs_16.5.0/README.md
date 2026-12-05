# results_dinou_10.0.12_nextjs_16.5.0/

Archived official benchmark artifacts for **Dinou `10.0.12`** vs. **Next.js `16.5.0`** (DigitalOcean CPU-Optimized 4 Dedicated Intel Xeon vCPUs / 8 GB RAM, Node.js `v24.23.0` LTS, commit `35569a0e`):

| File | Content |
| --- | --- |
| `build.json` | Build duration (`n = 5`) and output directory size per framework |
| `verify.json` | All `100` `1:1 Parity` E2E verification checks (`5` passes = `500` executions/framework) |
| `dev-start.json` | Dev server cold-start duration (`n = 5`) |
| `hmr.json` | Real-browser edit-to-DOM HMR measurement (`n = 5`) |
| `bundle.json` | Client-side JavaScript bundle sizes (raw, gzip, brotli) |
| `load.json` | TTFB, req/s throughput, and `p50` / `p97.5` / `p99` latency across all 12 routes (`200` conn, `5 × 30s`) |
| `memory.json` | RSS memory consumption (idle, peak, and post-load) |
| `bench.log` / `env.txt` | Raw droplet pipeline log and hardware/OS environment fingerprint |
| `diagnose-ppr.log` | Direct `/rigorous/ppr` internal Node.js socket & request latency diagnostic |
| `bench-bun-load.log` / `bench-bun-memory.log` | Bonus Dinou standalone compiled Bun binary (`dinou build:bun:pure:compile`) load & memory logs |
| `REPORT.md` | Auto-generated comparative Markdown report (`scripts/report.mjs`) |
| `charts.svg`, `ttfb.svg`, `bundle.svg` | Auto-generated vector benchmark charts |
