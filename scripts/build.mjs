#!/usr/bin/env node
/**
 * Measures production build: wall clock time, total output directory size,
 * per-subdirectory breakdown, and runtime-only output size (excluding build-only caches/types).
 */
import { readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { ROOT, selectedFrameworks } from "./config.mjs";
import { runCommand, writeJson, round, median } from "./lib.mjs";

const frameworks = selectedFrameworks();
const runs = Number(process.env.BUILD_RUNS || 5);
const results = [];

/**
 * Top-level entries inside each framework's build output directory that are
 * build-time caches, diagnostics, or TS typegen artifacts not needed by the
 * production server at runtime (`dinou start` / `next start`).
 */
const BUILD_ONLY_ENTRIES = {
  ".dinou": new Set(["dist1", "netlify", "types", "routes", "deps-client-cache.json"]),
  ".next": new Set(["cache", "types", "diagnostics", "trace", "trace-build", "turbopack"]),
};

async function dirSize(dir) {
  let total = 0;
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += await dirSize(full);
    else total += (await stat(full)).size;
  }
  return total;
}

async function measureOutputBreakdown(cwd, outDirName) {
  const baseDir = path.join(cwd, outDirName);
  const excludedSet = BUILD_ONLY_ENTRIES[outDirName] ?? new Set();
  const entriesObj = {};
  const excludedPresent = [];
  let totalBytes = 0;
  let runtimeBytes = 0;

  let entries;
  try {
    entries = await readdir(baseDir, { withFileTypes: true });
  } catch {
    return { totalBytes: 0, runtimeBytes: 0, entries: {}, excludedPresent: [] };
  }

  const measured = [];
  for (const entry of entries) {
    const full = path.join(baseDir, entry.name);
    const bytes = entry.isDirectory() ? await dirSize(full) : (await stat(full)).size;
    totalBytes += bytes;
    if (excludedSet.has(entry.name)) {
      excludedPresent.push(entry.name);
    } else {
      runtimeBytes += bytes;
    }
    measured.push([entry.name, bytes]);
  }

  measured.sort((a, b) => b[1] - a[1]);
  for (const [name, bytes] of measured) {
    entriesObj[name] = bytes;
  }
  excludedPresent.sort();

  return { totalBytes, runtimeBytes, entries: entriesObj, excludedPresent };
}

for (const fw of frameworks) {
  const cwd = path.join(ROOT, fw.dir);
  const times = [];

  for (let i = 0; i < runs; i += 1) {
    for (const out of fw.outputDirs) await rm(path.join(cwd, out), { recursive: true, force: true });
    if (process.platform === "win32") await new Promise((r) => setTimeout(r, 400));

    const run = await runCommand({ cwd, cmd: "pnpm", args: ["run", "build"], timeoutMs: 900_000 });
    if (run.code !== 0) {
      console.error(run.stdout.slice(-2500), run.stderr.slice(-2500));
      throw new Error(`build failed: ${fw.name} ${fw.version}`);
    }
    times.push(run.ms / 1000);
  }

  let size = 0;
  let runtimeSize = 0;
  const sizePerDir = {};
  const breakdownByDir = {};
  const excludedByDir = {};

  for (const out of fw.outputDirs) {
    const info = await measureOutputBreakdown(cwd, out);
    sizePerDir[out] = info.totalBytes;
    breakdownByDir[out] = info.entries;
    excludedByDir[out] = info.excludedPresent;
    size += info.totalBytes;
    runtimeSize += info.runtimeBytes;
  }

  console.log(
    `${fw.name} ${fw.version}: build ${times.map((t) => round(t, 1)).join(" / ")} s (median ${round(median(times), 2)} s) · output ${round(size / 1e6, 1)} MB (runtime ${round(runtimeSize / 1e6, 1)} MB)`
  );
  results.push({
    framework: fw.id,
    version: fw.version,
    runs: times.map((t) => round(t, 2)),
    medianSeconds: round(median(times), 2),
    outputBytes: size,
    runtimeOutputBytes: runtimeSize,
    outputBytesByDir: sizePerDir,
    outputBreakdown: breakdownByDir,
    runtimeExcludedEntries: excludedByDir,
    at: new Date().toISOString(),
  });
}

await writeJson(path.join(ROOT, "results", "build.json"), results);
