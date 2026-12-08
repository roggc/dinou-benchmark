# Dinou (10.1.0) vs Nextjs (16.5.1)! A benchmark comparison!

Hi everyone! I ran a benchmark of **Dinou (10.1.0)** against **Next.js (16.5.1)**. Dinou shows higher throughput (requests per second) across all 12 tested routes. In addition, the functional verification suite shows that Dinou correctly implements a 3D caching/streaming architecture, while Next.js does not handle it as cleanly. What do I mean by 3D? **Horizontal segmentation** (page vs. layout) + **vertical segmentation** (cache slot) + **temporal segmentation** (PPR) — all decoupled, independently addressable, and combinable in pairs or all three together (for a total of seven combinations).

Here are some of the numbers/results:

| Metric | Dinou 10.1.0 | Next.js 16.5.1 | Notes |
|---|---|---|---|
| Dev cold start `/` | 6.58 s | **3.31 s** | Next.js lazy compile |
| First visit `/items/42` | **47 ms** | 1,275 ms | Dinou already compiled |
| First visit `/rigorous/triple` | **72 ms** | 2,196 ms | Dinou already compiled |
| HMR (Chromium) | 557 ms | **318 ms** | |
| Cold production build | **15.88 s** | 25.88 s | caches wiped |
| Build size (total) | **28.9 MB** | 173.0 MB | |
| Runtime artifacts | **8.18 MB** | 80.40 MB | |
| Client JS (gzip) | **123 KiB** | 238 KiB | 42 files each |
| Idle / peak RSS | **180 / 540 MB** | 225 / 695 MB | |

| Route | Dinou req/s | Next.js req/s | Ratio | Notes |
|---|---|---|---|---|
| `/` (SSG) | **1,592** | 697 | **2.28×** | 50 cards |
| `/items/42` (ISR) | **2,567** | 1,091 | **2.35×** | |
| `/dashboard` (SSR) | **327** | 258 | **1.27×** | |
| `/ppr` | **540** | 283 | **1.91×** | |
| `/messages` (SSR) | **464** | 277 | **1.67×** | |
| `/rigorous/hs` (static) | **2,440** | 1,218 | **2.00×** | |
| `/rigorous/cache-slot` | **259** | 207 | **1.25×** | |
| `/rigorous/ppr` | **257** | 219 | **1.17×** | |
| `/rigorous/ppr-cache-slot` | **218** | 168 | **1.30×** | |
| `/rigorous/hs-cache-slot` | **227** | 187 | **1.22×** | |
| `/rigorous/hs-ppr` | **287** | 203 | **1.41×** | |
| `/rigorous/triple` | **222** | 168 | **1.33×** | most complex route |

The full, detailed technical [report](https://github.com/roggc/dinou-benchmark/blob/master/report-post.md) and all raw results are available in the [repo](https://github.com/roggc/dinou-benchmark).

As a bonus, I also ran the exact same load test against Dinou compiled into a standalone Bun executable, and the numbers are pretty wild:

| Route | Bun req/s | vs Dinou Node | vs Next.js Node | Notes |
|---|---|---|---|---|
| `/` (SSG) | **3,474** | 2.18× | 4.98× | 50 cards |
| `/items/42` (ISR) | **5,611** | 2.19× | 5.14× | |
| `/dashboard` (SSR) | **477** | 1.46× | 1.85× | |
| `/ppr` | **761** | 1.41× | 2.69× | |
| `/messages` (SSR) | **620** | 1.33× | 2.24× | |
| `/rigorous/hs` (static) | **4,468** | 1.83× | 3.67× | |
| `/rigorous/cache-slot` | **325** | 1.26× | 1.57× | |
| `/rigorous/ppr` | **343** | 1.33× | 1.57× | |
| `/rigorous/ppr-cache-slot` | **292** | 1.34× | 1.74× | |
| `/rigorous/hs-cache-slot` | **286** | 1.26× | 1.53× | |
| `/rigorous/hs-ppr` | **407** | 1.42× | 2.00× | |
| `/rigorous/triple` | **301** | 1.35× | 1.79× | most complex route |

[Dinou](https://dinou.dev) is a React 19 framework that I built myself. Running this benchmark actually helped me finish polishing several details in the framework — for example, version `10.1.0` now ships with precomputed `ETag` / `304` support for static/ISR HTML routes, and static routes embed the RSC payload inline in the initial HTML for hydration. All in all, it helped make the framework better.

There are still a few things on my roadmap to add, the main one being file-based routing for API endpoints (`route.ts`), which is planned for `10.2.0` or later (right now this is handled via plugins in `dinou.config.js`).

A lot of effort has gone into making this release as stable and reliable as possible.

A few other things that make Dinou different: it is completely ejectable/unejectable, you can develop and build apps with three different bundlers (`esbuild`, `Rollup`, and `Webpack`), and it aims to cover deployments across `Node.js`, `Bun`, `Deno`, `Cloudflare`, and `Netlify`, as well as pure static sites (no server required).

Any feedback or comments are very welcome. Thanks!
