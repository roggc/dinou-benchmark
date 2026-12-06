# results/

Output directory populated by `pnpm bench`:

| File | Content |
| --- | --- |
| `build.json` | Build duration and output directory size per framework |
| `verify.json` | The 100 functional & rigorous 3D caching verification checks (`5` runs) per framework |
| `dev-start.json` | Dev server cold-start duration |
| `hmr.json` | Real-browser edit-to-DOM HMR measurement |
| `bundle.json` | Client-side JavaScript bundle sizes (raw, gzip, brotli) |
| `load.json` | TTFB, req/s throughput, and latency percentiles per route |
| `memory.json` | RSS memory consumption (idle and peak under load) |
| `bench.log` / `env.txt` | Raw droplet pipeline log and hardware/OS environment fingerprint |
| `diagnose-ppr.log` | Direct `/rigorous/ppr` internal Node.js socket & request latency diagnostic |
| `bench-bun-load.log` / `bench-bun-memory.log` | Bonus Dinou standalone compiled Bun binary (`dinou build:bun:pure:compile`) load & memory logs |
| `REPORT.md` | Generated comparative Markdown report |
| `charts.svg`, `ttfb.svg`, `bundle.svg` | Generated vector benchmark charts |

The JSON files in `results/` are git-ignored by default: they are regenerated on each run.
