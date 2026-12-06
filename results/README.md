# results/

Output directory populated by `pnpm bench`:

| File | Content |
| --- | --- |
| `build.json` | Build duration (`n = 5`), total output dir size, subdirectory breakdown, and runtime-only output size |
| `verify.json` / `verify.log` | The 100 functional & rigorous 3D caching verification checks (`5` runs) per framework |
| `dev-start.json` | Dev server cold-start duration (`/`) and first-visit uncompiled route latency (`/items/42`, `/rigorous/triple`) |
| `hmr.json` | Real-browser edit-to-DOM HMR measurement (`n = 5`) |
| `bundle.json` | Client-side JavaScript bundle sizes (raw, gzip, brotli) |
| `load.json` | Uncompressed TTFB (`Accept-Encoding: identity`), req/s throughput (`min`/`median`/`max`), and latency percentiles per route |
| `memory.json` | RSS memory consumption (idle, peak under load, and post-load) |
| `bench.log` / `env.txt` | Raw droplet pipeline log and hardware/OS environment fingerprint |
| `diagnose-ppr.log` | Direct `/rigorous/ppr` internal Node.js socket & request latency diagnostic |
| `bench-bun-*.log` / `bun-*.json` | Bonus Dinou standalone compiled Bun executable (`dinou build:bun:pure:compile`) load & memory logs/JSONs |
| `REPORT.md` | Generated comparative Markdown report |
| `charts.svg`, `ttfb.svg`, `bundle.svg` | Generated vector benchmark charts |

The JSON files in `results/` are git-ignored by default: they are regenerated on each run.
