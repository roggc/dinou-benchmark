# Archived Benchmark Results: Dinou `10.1.0` vs. Next.js `16.5.1`

Frozen raw artifacts and generated reports from the official `n = 5` dedicated cloud benchmark run (`2026-12-08 UTC`, commit `8de8965448063812071bb767f711833c06e0d32d`, DigitalOcean CPU-Optimized `ubuntu-c-4-sfo2`, 4 Dedicated Intel Xeon Platinum 8168 vCPUs / 8 GB RAM, Ubuntu 24.04 LTS, Node.js `v24.23.0` LTS, React `19.3.1`).

Both frameworks run with React Compiler enabled (`reactCompiler: true`, Dinou default), uncompressed HTTP parity (`compress: false` + `Accept-Encoding: identity`), `12 / 12` inline RSC embedding (`0` extra hydration fetches), and HTML `ETag` + `304 Not Modified` enabled by default on cached static/ISR pages (precomputed at write/cache time in Dinou `10.1.0` vs. per-request `fnv1a52` in Next.js `16.5.1`).

| File | Content |
| --- | --- |
| [`REPORT.md`](./REPORT.md) | Auto-generated comparative Markdown report (`scripts/report.mjs`) |
| `charts.svg`, `ttfb.svg`, `bundle.svg` | Generated vector charts |
| `build.json` | Cold production build duration (`n = 5`), total output dir size (`28.9 MB` vs. `173.0 MB`), subdirectory breakdown, and runtime-only size (`8.18 MB` vs. `80.40 MB`) |
| `verify.json` / `verify.log` | 100 standard `1:1 Parity` checks × `5` passes (`Dinou 100/100 [500/500]` vs. `Next.js 66/100, 2 flaky, 32 det. fail [336/500]`) + warm/clean rebuild timings (`15.9 s` vs. `10.2 s`) |
| `dev-start.json` / `hmr.json` | Cold dev startup (`/`), cold first-visit latencies (`/items/42`, `/rigorous/triple`), and real-browser HMR (`n = 5`) |
| `bundle.json` | Client-side JavaScript bundle weights (`42` files each: `123.0` vs. `238.2 KiB` gzip; `107.4` vs. `205.5 KiB` brotli) |
| `load.json` | Node.js 1:1 production load across all 12 routes (`200` conn, `5 × 30s`, `0` errors) |
| `memory.json` | Node.js RSS footprint (idle `180.3` vs. `224.6 MB`, peak `539.5` vs. `694.6 MB`) |
| `bench.log` / `env.txt` | Raw droplet pipeline log (`4,213 s`) and hardware/kernel/runtime fingerprint |
| `diagnose-ppr.log` | Direct `/rigorous/ppr` internal Node.js socket & request latency diagnostic (`0` reqs `> 1s` inside Node across all 3 scenarios) |
| `bench-bun-load.log`, `bun-load.json`, `bench-bun-memory.log`, `bun-memory.json` | Bonus Dinou `10.1.0` standalone compiled executable (`dinou build:bun:pure:compile`) load & memory artifacts (non-1:1 runtime comparison) |
