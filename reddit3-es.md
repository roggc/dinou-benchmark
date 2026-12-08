Hola! He hecho una prueba benchmark de Dinou (10.1.0) contra Next.js (16.5.1). Dinou muestra mayor throughput ratio en todas las rutas probadas (12). Además, de las pruebas de verificación funcional, se desprende que Dinou implementa arquitectura 3D pura mientras que nextjs no. Que es 3D pura? pues segmentación horizontal (page vs layout) + segmentación vertical (cache slot) + temporal segmentation (ppr).

Aquí van algunos datos/resultados:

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

el [informe](url to reddit.md) completo técnico y detallado se encuentra en el [repo](url to repo).

Además, como extra, he probado a lanzar la misma prueba de carga contra Dinou compilado en binario bun, y los resultados son espectaculares:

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

[Dinou](dinou.dev) es un framework de React 19 que he desarrollado yo. Esta prueba benchmark me ha servido para acabar de completar algunos detalles en el framework, como por ejemplo la versión 10.1.0 ya incluye el ETag para el HTML de rutas estáticas. También las rutas estáticas sirven el rsc payload inline en el mismo HTML para la hidratación inicial. En definitiva, me ha servido para hacer el framework mejor. 

Hay algunas cosas adicionales que tengo pendientes de añadir al framework, entre ellas y la principal es un file-based system para los api endpoints (route.ts). Eso será en 10.2.0 o posterior. Actualmente esta funcionalidad se consigue mediante plugins en dinou.config.js.

Pero se ha hecho un esfuerzo por ofrecer una versión lo más estable y fiable posible!

Otras características especiales de Dinou que lo hacen diferente son que es completamente eyectable/deseyectable, puede compilarse y desarrollarse las apps con tres bundlers distintos (esbuild, rollup y webpack) y pretende abarcar despliegues tanto en node.js, bun, deno, cloudflare y netlify, así como también sitios estáticos puros (sin servidor).
