#!/usr/bin/env node
/**
 * Load testing with autocannon against the production build launched by this script.
 * Measures per route and framework: TTFB (sequential sampling), req/s, and latencies.
 *
 * ALWAYS production: `pnpm build` + `pnpm start`, with warmup before measuring.
 */
import path from "node:path";
import autocannon from "autocannon";
import { ROOT, routes, setup, frameworks as allConfiguredFrameworks, selectedFrameworks } from "./config.mjs";
import { startServer, timedFetch, writeJson, readJson, round, median, percentile } from "./lib.mjs";

const frameworks = selectedFrameworks();
const routesArg = process.argv.find((a) => a.startsWith("--routes="));
const outArg = process.argv.find((a) => a.startsWith("--out="));
const requestedRouteKeys = routesArg
  ? routesArg.slice("--routes=".length).split(",").map((s) => s.trim()).filter(Boolean)
  : null;
const activeRoutes = requestedRouteKeys
  ? routes.filter((r) => requestedRouteKeys.includes(r.path) || requestedRouteKeys.includes(r.id))
  : routes;
if (requestedRouteKeys && activeRoutes.length === 0) {
  throw new Error(`No matching routes for ${routesArg}. Available: ${routes.map((r) => r.path).join(", ")}`);
}
const outPath = outArg ? path.resolve(ROOT, outArg.slice("--out=".length)) : null;
const results = [];

function runAutocannon(opts) {
  return new Promise((resolve, reject) => {
    const instance = autocannon(opts, (error, result) => (error ? reject(error) : resolve(result)));
    instance.on("error", reject);
  });
}

function percentilesOf(latency) {
  return {
    p50: round(latency.p50 ?? latency.p75 ?? 0, 2),
    p95: round(latency.p95 ?? latency.p97_5 ?? latency.p99 ?? 0, 2),
    p97_5: round(latency.p97_5 ?? latency.p99 ?? 0, 2),
    p99: round(latency.p99 ?? 0, 2),
  };
}

for (const fw of frameworks) {
  const cwd = path.join(ROOT, fw.dir);
  console.log(`\n=== load: ${fw.name} ${fw.version} ===`);
  const server = await startServer({
    cwd,
    cmd: "pnpm",
    args: ["run", "start"],
    port: fw.port,
    readyPath: "/",
    timeoutMs: 180_000,
  });

  const perRoute = [];

  try {
    for (const route of activeRoutes) {
      const url = `${server.url}${route.path}`;

      if (fw.id === "next" && process.env.NEXT_DISABLE_ETAGS === "1") {
        const probe = await fetch(url, { headers: { "accept-encoding": "identity" } });
        const etag = probe.headers.get("etag");
        if (etag !== null) {
          throw new Error(`NEXT_DISABLE_ETAGS=1 is set, but ${route.path} still returned ETag: ${etag} (rebuild Next.js with NEXT_DISABLE_ETAGS=1 first)`);
        }
      }

      // warmup
      if (setup.load.warmupSeconds > 0) {
        await runAutocannon({
          url,
          connections: setup.load.connections,
          duration: setup.load.warmupSeconds,
          timeout: Math.max(60, setup.load.durationSeconds * 2),
          pipelining: 1,
        });
      }

      const ttfbSamples = [];
      for (let i = 0; i < 30; i += 1) {
        // Request identity encoding so TTFB probes measure uncompressed server latency
        // on both frameworks (matching autocannon, which sends no Accept-Encoding).
        const res = await timedFetch(url, { headers: { "accept-encoding": "identity" } });
        ttfbSamples.push(res.firstChunkMs);
      }

      const runs = [];
      for (let i = 0; i < setup.load.runs; i += 1) {
        const result = await runAutocannon({
          url,
          connections: setup.load.connections,
          duration: setup.load.durationSeconds,
          timeout: Math.max(60, setup.load.durationSeconds * 2),
          pipelining: 1,
        });
        runs.push({
          rps: result.requests.average,
          latency: percentilesOf(result.latency),
          totalRequests: result.requests.total,
          errors: result.errors,
          non2xx: result.non2xx,
          timeouts: result.timeouts,
        });
      }

      const totalRequests = runs.reduce((a, r) => a + (r.totalRequests || 0), 0);
      const timeouts = runs.reduce((a, r) => a + (r.timeouts || 0), 0);
      const socketErrors = runs.reduce((a, r) => a + Math.max(0, (r.errors || 0) - (r.timeouts || 0)), 0);
      const non2xx = runs.reduce((a, r) => a + (r.non2xx || 0), 0);
      const totalErrors = timeouts + socketErrors + non2xx;
      const errorRatePct = totalRequests > 0 ? round((totalErrors / (totalRequests + timeouts)) * 100, 2) : 0;

      const entry = {
        route: route.id,
        path: route.path,
        kind: route.kind,
        ttfbMs: {
          median: round(median(ttfbSamples), 2),
          p95: round(percentile(ttfbSamples, 95), 2),
        },
        rps: {
          median: round(median(runs.map((r) => r.rps)), 1),
          min: round(Math.min(...runs.map((r) => r.rps)), 1),
          max: round(Math.max(...runs.map((r) => r.rps)), 1),
        },
        latencyMs: {
          p50: round(median(runs.map((r) => r.latency.p50)), 2),
          p95: round(median(runs.map((r) => r.latency.p97_5 ?? r.latency.p95)), 2),
          p97_5: round(median(runs.map((r) => r.latency.p97_5 ?? r.latency.p95)), 2),
          p99: round(median(runs.map((r) => r.latency.p99)), 2),
        },
        runs: runs.length,
        totalRequests,
        errors: totalErrors,
        timeouts,
        socketErrors,
        non2xx,
        errorRatePct,
      };

      const errSummary =
        totalErrors === 0
          ? "· 0 errors (100% OK)"
          : `· ${totalErrors} err (${errorRatePct}%)${timeouts > 0 ? ` [${timeouts} timeouts]` : ""}`;

      console.log(
        `  ${route.path.padEnd(26)} ttfb ${String(entry.ttfbMs.median).padStart(7)} ms · ${String(entry.rps.median).padStart(7)} req/s · p50 ${entry.latencyMs.p50} / p99 ${entry.latencyMs.p99} ms ${errSummary}`
      );
      perRoute.push(entry);
    }
  } finally {
    await server.stop();
    await new Promise((r) => setTimeout(r, 2000));
  }

  results.push({
    framework: fw.id,
    version: fw.version,
    connections: setup.load.connections,
    durationSeconds: setup.load.durationSeconds,
    runs: setup.load.runs,
    routes: perRoute,
    at: new Date().toISOString(),
    note: "TTFB probes send Accept-Encoding: identity (uncompressed parity with autocannon). autocannon does not expose exact p95; p97.5 is used as an upper bound. Percentiles reported are the median of that percentile across runs.",
  });
}

// Write results: custom --out file, skip overwrite on partial --routes, or merge into results/load.json.
if (outPath) {
  await writeJson(outPath, results);
  console.log(`\nSaved filtered load results to ${path.relative(ROOT, outPath)}`);
} else if (requestedRouteKeys) {
  console.log("\n(Filtered --routes run without --out; skipping results/load.json overwrite.)");
} else {
  const validIds = new Set(allConfiguredFrameworks.map((f) => f.id));
  const previous = (await readJson(path.join(ROOT, "results", "load.json"), [])) ?? [];
  const merged = [
    ...previous.filter((p) => validIds.has(p.framework) && !results.some((r) => r.framework === p.framework)),
    ...results,
  ];
  await writeJson(path.join(ROOT, "results", "load.json"), merged.sort((a, b) => a.framework.localeCompare(b.framework)));
}
