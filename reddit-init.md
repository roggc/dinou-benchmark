dinou vs next.js: a comprehensive benchmark comparison

hola. he realizado una prueba de benchmark entre dinou 10.0.11 y nextjs 16.5.0. la prueba tiene dos partes o componentes diferenciados. por un lado está el script verify, que verifica funcionalidades y que se puede ejecutar en cualquier máquina (no depende de las condiciones de la misma) y por otro están el resto de scripts que se han ejecutado en droplet de digital ocean con dedicated-cpu-optimized, 4nucleos y 8gb de ram. estos son los resultados de la parte ejecutada en droplet:

▶ dev-start
Dinou 10.0.11: dev cold start 6.5 / 6.08 / 6.15 / 6.49 / 6.15 s (median 6.15 s)
Next.js 16.5.0: dev cold start 3.3 / 3.16 / 3.19 / 3.21 / 3.28 s (median 3.21 s)

▶ hmr
Dinou 10.0.11: HMR 611 / 527 / 552 / 543 / 591 ms (median 552 ms)
Next.js 16.5.0: HMR 334 / 340 / 293 / 353 / 289 ms (median 334 ms)

▶ build
Dinou 10.0.11: build 15.6 / 15.7 / 15.7 / 15.8 / 15.7 s · output 35.3 MB
Next.js 16.5.0: build 26.1 / 26.4 / 26 / 25.6 / 25.9 s · output 173.6 MB

▶ bundle
Dinou 10.0.11: 42 client JS files · 353.6 KiB raw · 120.9 KiB gzip · 105.6 KiB brotli
Next.js 16.5.0: 42 client JS files · 721 KiB raw · 238.2 KiB gzip · 205.6 KiB brotli

▶ load

=== load: Dinou 10.0.11 ===
  /                          ttfb    1.45 ms ·  1418.6 req/s · p50 126 / p99 165 ms · 0 errors (100% OK)
  /items/42                  ttfb    1.13 ms ·  1633.2 req/s · p50 110 / p99 146 ms · 0 errors (100% OK)
  /dashboard                 ttfb    3.77 ms ·   290.7 req/s · p50 641 / p99 2012 ms · 0 errors (100% OK)
  /ppr                       ttfb    2.79 ms ·   467.7 req/s · p50 403 / p99 550 ms · 0 errors (100% OK)
  /messages                  ttfb     2.9 ms ·     389 req/s · p50 491 / p99 2248 ms · 0 errors (100% OK)
  /rigorous/hs               ttfb    0.95 ms ·  1713.9 req/s · p50 106 / p99 146 ms · 0 errors (100% OK)
  /rigorous/cache-slot       ttfb     4.7 ms ·   245.3 req/s · p50 354 / p99 5209 ms · 0 errors (100% OK)
  /rigorous/ppr              ttfb    2.59 ms ·   241.4 req/s · p50 668 / p99 10486 ms · 0 errors (100% OK)
  /rigorous/ppr-cache-slot   ttfb    3.01 ms ·   214.3 req/s · p50 397 / p99 6222 ms · 0 errors (100% OK)
  /rigorous/hs-cache-slot    ttfb    4.52 ms ·   212.7 req/s · p50 366 / p99 6202 ms · 0 errors (100% OK)
  /rigorous/hs-ppr           ttfb    2.71 ms ·   274.7 req/s · p50 541 / p99 8639 ms · 0 errors (100% OK)
  /rigorous/triple           ttfb    3.22 ms ·   221.4 req/s · p50 386 / p99 5854 ms · 0 errors (100% OK)

=== load: Next.js 16.5.0 ===
  /                          ttfb    6.68 ms ·     681 req/s · p50 205 / p99 373 ms · 0 errors (100% OK)
  /items/42                  ttfb    2.03 ms ·  1263.6 req/s · p50 142 / p99 199 ms · 0 errors (100% OK)
  /dashboard                 ttfb    6.64 ms ·     258 req/s · p50 706 / p99 3800 ms · 0 errors (100% OK)
  /ppr                       ttfb     2.5 ms ·   285.7 req/s · p50 657 / p99 1996 ms · 0 errors (100% OK)
  /messages                  ttfb    5.42 ms ·   272.7 req/s · p50 688 / p99 3313 ms · 0 errors (100% OK)
  /rigorous/hs               ttfb    1.92 ms ·  1288.8 req/s · p50 139 / p99 205 ms · 0 errors (100% OK)
  /rigorous/cache-slot       ttfb    2.68 ms ·   150.4 req/s · p50 898 / p99 17720 ms · 0 errors (100% OK)
  /rigorous/ppr              ttfb    2.87 ms ·   186.4 req/s · p50 994 / p99 9975 ms · 0 errors (100% OK)
  /rigorous/ppr-cache-slot   ttfb    2.79 ms ·   149.9 req/s · p50 1214 / p99 12333 ms · 0 errors (100% OK)
  /rigorous/hs-cache-slot    ttfb    3.49 ms ·   102.7 req/s · p50 1093 / p99 19916 ms · 0 errors (100% OK)
  /rigorous/hs-ppr           ttfb    3.14 ms ·   152.7 req/s · p50 1099 / p99 13976 ms · 0 errors (100% OK)
  /rigorous/triple           ttfb    3.02 ms ·   115.2 req/s · p50 1375 / p99 17527 ms · 0 errors (100% OK)

▶ memory
Dinou 10.0.11: RSS idle 180.6 MB · peak 549.7 MB · post-load 549.7 MB
Next.js 16.5.0: RSS idle 224.5 MB · peak 685.7 MB · post-load 685.2 MB

[aquí vendría guía para saber interpretar los resultados, sobretodo en el load, los req/s, ttfb, p50 y p99.]

esta es una tabla comparativa de la prueba de carga:
| Ruta | Dinou 10.0.11 (`req/s` · `p99`) | Next.js 16.5.0 (`req/s` · `p99`) | Ventaja Dinou |
| --- | :---: | :---: | :---: |
| `/` (SSG) | `1,418.6` · `165 ms` | `681.0` · `373 ms` | 2.08× req/s · 4.6× menor TTFB (`1.45` vs `6.68 ms`) |
| `/items/42` (ISR) | `1,633.2` · `146 ms` | `1,263.6` · `199 ms` | 1.29× req/s |
| `/rigorous/hs` (HS) | `1,713.9` · `146 ms` | `1,288.8` · `205 ms` | 1.33× req/s · TTFB sub-milisegundo (`0.95 ms`) |
| `/dashboard` (SSR) | `290.7` · `2.01 s` | `258.0` · `3.80 s` | 1.13× req/s · 1.9× mejor `p99` |
| `/ppr` (PPR) | `467.7` · `550 ms` | `285.7` · `2.00 s` | 1.64× req/s · 3.6× mejor `p99` |
| `/messages` (SSR) | `389.0` · `2.25 s` | `272.7` · `3.31 s` | 1.43× req/s |
| `/rigorous/cache-slot` | `245.3` · `5.21 s` | `150.4` · `17.72 s` | 1.63× req/s · 3.4× mejor `p99` |
| `/rigorous/ppr` | `241.4` · `10.49 s` | `186.4` · `9.98 s` | 1.30× req/s (`p50` `668` vs `994 ms`) |
| `/rigorous/ppr-cache-slot` | `214.3` · `6.22 s` | `149.9` · `12.33 s` | 1.43× req/s · 2.0× mejor `p99` |
| `/rigorous/hs-cache-slot` | `212.7` · `6.20 s` | `102.7` · `19.92 s` | 2.07× req/s · 3.2× mejor `p99` |
| `/rigorous/hs-ppr` | `274.7` · `8.64 s` | `152.7` · `13.98 s` | 1.80× req/s · 1.6× mejor `p99` |
| `/rigorous/triple` | `221.4` · `5.85 s` | `115.2` · `17.53 s` | 1.92× req/s · 3.0× mejor `p99` |

la parte del verified dinou pasó el cien por cien de las pruebas en verde, mientras que nextjs no:

| Framework | Version | Checks Passed (5/5) | Flaky Checks | Deterministic Failures (0/5) | Total Executions Passed | Status |
| --- | --- | :---: | :---: | :---: | :---: | :---: |
| Dinou 10.0.11 | `10.0.11` | **100/100** | 0 | 0 | `500/500` (`100.0%`) | ✅ |
| Next.js 16.5.0 | `16.5.0` | **66/100** | 2 | 32 | `337/500` (`67.4%`) | ⚠️ |

como se ve el script verify consta de cien checks y se hicieron 5 pasadas del mismo en cada framework para detectar flaky results (a veces positivo, a veces negativo)

en dinou-benchmark hay un análisis de los fallos de nextjs, el motivo por el que se producen etc. También hay una explicación detallada de la estructura del script verify, además de otros reports y los resultados oficiales, sin tocar o analizar.

Respecto a la parte ejecutada en droplet, la explicación de por que dev-start y hmr es peor en dinou que en nextjs según aumenta tamaño de las apps es por el eager compilation que hace dinou respecto al lazy compilation que hace nextjs. eso tiene una contrapartida, y es que en dinou las paginas están ready en desarrollo desde el primer momento mientras que en nextjs no.

esta prueba de benchmark ha sido realizada con la asistencia de Gemini neon antigravity y los report-*.md generados (análisis) también. Si hay algo que está mal o requiera corrección, por favor, hacédmelo saber.

Gracias!