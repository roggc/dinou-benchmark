#!/usr/bin/env node
/**
 * Dev server cold start & first-visit route latency:
 * - Deletes prior build/dev output directories before each pass for a true cold start.
 * - Measures time from `pnpm dev` until first 200 response on `/`.
 * - Immediately measures first-visit response time on two previously unvisited routes:
 *   - `/items/42` (simple route, 0 ms artificial sleep)
 *   - `/rigorous/triple` (complex 3D Cube route with nested layouts/slots/client widgets + 25 ms sleep)
 * Repeated N times and reports medians.
 */
import { rm } from "node:fs/promises";
import path from "node:path";
import { ROOT, selectedFrameworks } from "./config.mjs";
import { startServer, timedFetch, writeJson, round, median } from "./lib.mjs";

const frameworks = selectedFrameworks();
const runs = Number(process.env.DEV_RUNS || 5);
const firstVisitPaths = ["/items/42", "/rigorous/triple"];
const results = [];

for (const fw of frameworks) {
  const cwd = path.join(ROOT, fw.dir);
  const samples = [];
  const firstVisitSamples = Object.fromEntries(firstVisitPaths.map((p) => [p, []]));

  for (let i = 0; i < runs; i += 1) {
    // Wipe previous build/dev cache so every pass is a genuine cold start
    // (including lazy on-demand route compilation on first visit).
    for (const out of fw.outputDirs) {
      await rm(path.join(cwd, out), { recursive: true, force: true });
    }
    if (process.platform === "win32") await new Promise((r) => setTimeout(r, 400));

    const server = await startServer({
      cwd,
      cmd: "pnpm",
      args: ["run", "dev"],
      port: fw.port,
      readyPath: "/",
      timeoutMs: 240_000,
      env: { NODE_ENV: "development" },
    });

    try {
      samples.push(server.readyMs / 1000);

      for (const routePath of firstVisitPaths) {
        const res = await timedFetch(`${server.url}${routePath}`, {
          timeoutMs: 120_000,
          headers: { "accept-encoding": "identity" },
        });
        if (res.status !== 200) {
          throw new Error(
            `dev first-visit ${routePath} failed for ${fw.name} ${fw.version}: HTTP ${res.status}`
          );
        }
        firstVisitSamples[routePath].push(res.totalMs);
      }
    } finally {
      await new Promise((r) => setTimeout(r, 300));
      await server.stop();
    }
  }

  const firstVisit = {};
  const firstVisitSummary = [];
  for (const routePath of firstVisitPaths) {
    const msRuns = firstVisitSamples[routePath].map((m) => round(m, 0));
    const medMs = round(median(msRuns), 0);
    firstVisit[routePath] = { runsMs: msRuns, medianMs: medMs };
    firstVisitSummary.push(`${routePath} ${medMs} ms`);
  }

  console.log(
    `${fw.name} ${fw.version}: dev cold start ${samples.map((s) => round(s, 2)).join(" / ")} s (median ${round(median(samples), 2)} s) · first visit: ${firstVisitSummary.join(", ")}`
  );
  results.push({
    framework: fw.id,
    version: fw.version,
    runs: samples.map((s) => round(s, 2)),
    medianSeconds: round(median(samples), 2),
    firstVisit,
    at: new Date().toISOString(),
  });
}

await writeJson(path.join(ROOT, "results", "dev-start.json"), results);
