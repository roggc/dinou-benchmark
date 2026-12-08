**Full disclosure:** I’m the creator of **Dinou** ([dinou.dev](https://dinou.dev) · [GitHub](https://github.com/roggc/dinou)), a full-stack React 19 framework. I ran a side-by-side benchmark of **Dinou 10.1.0** against **Next.js 16.5.1** on two equivalent React 19 apps with 160+ pages each.

Both apps use the same UI components, local JSON data and CSS. Dinou app: 167 pages / 96 layouts. Next.js app: 161 pages / 90 layouts. Tests ran on a dedicated DigitalOcean CPU-Optimized droplet (4 dedicated Intel Xeon Platinum 8168 vCPUs / 8 GB RAM, Ubuntu 24.04) with Node.js 24.23.0 LTS. All raw data is public.

### TL;DR

- **Dev experience**: Next.js has faster cold start of `/` (3.3 s vs 6.6 s) and faster HMR (318 ms vs 557 ms). Dinou’s eager compilation makes first visits to unvisited routes much faster (47–72 ms vs 1.3–2.2 s).
- **Production build**: Dinou cold build is 1.63× faster (15.9 s vs 25.9 s) and produces a significantly smaller output (28.9 MB total vs 173 MB; runtime artifacts 8.2 MB vs 80.4 MB).
- **Client JS**: Dinou ships ~48% less gzipped client JS (123 KiB vs 238 KiB).
- **Memory**: Dinou uses less RSS (idle 180 MB vs 225 MB; peak under load 540 MB vs 695 MB).
- **Throughput (Node.js, 12 routes, 200 connections)**: Dinou showed higher median req/s on all 12 routes (1.17×–2.35×). Both frameworks embed full RSC payloads inline (0 extra hydration fetches) and support ETag/304.
- **Bonus (not 1:1)**: Dinou’s standalone Bun-compiled executable drops idle RSS to ~87 MB and reaches 3.5k–5.6k req/s on static/ISR routes.

This is a synthetic single-machine benchmark, not a universal ranking. Full methodology, limitations and raw JSON/logs are in the repo.

### Key numbers (medians, n=5)

| Metric | Dinou 10.1.0 | Next.js 16.5.1 | Notes |
|---|---|---|---|
| Dev cold start `/` | 6.58 s | **3.31 s** | Next.js lazy compile |
| First visit `/items/42` | **47 ms** | 1,275 ms | Dinou already compiled |
| HMR (Chromium) | 557 ms | **318 ms** | |
| Cold production build | **15.88 s** | 25.88 s | caches wiped |
| Build size (total) | **28.9 MB** | 173.0 MB | |
| Runtime artifacts | **8.18 MB** | 80.40 MB | |
| Client JS (gzip) | **123 KiB** | 238 KiB | 42 files each |
| Idle / peak RSS | **180 / 540 MB** | 225 / 695 MB | |

Throughput on the 12 tested routes (SSG, ISR, SSR, PPR and combinations of horizontal segmentation + cache slots + PPR) consistently favored Dinou in median req/s under the same load conditions (`autocannon -c 200`, 5 × 30 s rounds, 0 errors). Full per-route numbers and percentiles are in the repo.

### Methodology notes & limitations

- Single Node.js process per framework, no clustering or reverse proxy.
- Closed-loop fixed concurrency (autocannon). Throughput and latency are coupled.
- Load generator and server on the same droplet (loopback).
- Synthetic workload (local JSON + artificial sleeps) to remove network jitter.
- Both frameworks configured for React Compiler and comparable RSC/static behavior.

I also ran an automated 100-check Playwright/HTTP verification suite. Because the suite was built around Dinou’s feature set, I don’t present a simple pass-rate comparison. The architectural differences it exercises (slot-level refresh, relative revalidation, response mutation, CSP nonces on cached shells, etc.) are documented in the repo.

### Links

- Raw results + logs: [results folder](https://github.com/roggc/dinou-benchmark/tree/master/results_dinou_10.1.0_nextjs_16.5.1)
- Benchmark repo: [dinou-benchmark](https://github.com/roggc/dinou-benchmark)

Happy to hear feedback, config corrections, or independent reproductions. What would you change in the methodology or what other axes would you like to see measured?