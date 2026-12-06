#!/usr/bin/env node
/**
 * Functional & Rigorous 3D Caching Verification:
 * Checks that all apps pass both the baseline benchmark checks and the 7
 * rigorous suites (Horizontal Segmentation, Cache-Slot, PPR, Pairwise Synergies,
 * and Triple Synergy).
 *
 * Usage:
 *   node scripts/verify.mjs [--only=dinou|next] [--skip-build] [--runs=10]
 *                           [--dinou-core=only|all]
 *                           [--checks=62-66|14,56,62-66|62-] [--filter=text]
 *
 * Scope & persistence rules:
 *   - Default (no --dinou-core, no --checks, no --filter): runs the 100 standard
 *     1:1 Parity checks (#1–#100) and writes results/verify.json.
 *   - --dinou-core=only: runs ONLY the 5 Dinou-Core exclusive checks (#101–#105);
 *     results/verify.json is NOT overwritten.
 *   - --dinou-core=all: runs all 105 checks (#1–#100 1:1 Parity + #101–#105 Dinou-Core);
 *     results/verify.json is NOT overwritten.
 *   - Whenever --dinou-core, --checks, or --filter is passed, results/verify.json
 *     is NOT overwritten (protecting standard 100-check 1:1 parity reports).
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";
import { chromium } from "playwright";
import { ROOT, setup, frameworks as allFrameworks, selectedFrameworks } from "./config.mjs";
import { runCommand, startServer, timedFetch, writeJson, readJson, round } from "./lib.mjs";

const skipBuild = process.argv.includes("--skip-build");
const runsArg = process.argv.find((a) => a.startsWith("--runs="));
const totalRuns = Math.max(1, Number.parseInt(runsArg ? runsArg.slice("--runs=".length) : "1", 10) || 1);
const checksArg = process.argv.find((a) => a.startsWith("--checks="));
const filterArg = process.argv.find((a) => a.startsWith("--filter="));
const dinouCoreArg = process.argv.find((a) => a === "--dinou-core" || a.startsWith("--dinou-core="));

function parseDinouCoreMode(arg) {
  if (!arg) return "none";
  if (!arg.startsWith("--dinou-core=")) {
    throw new Error(`Invalid flag "${arg}": specify --dinou-core=only or --dinou-core=all`);
  }
  const value = arg.slice("--dinou-core=".length).trim().toLowerCase();
  if (value === "only" || value === "all") return value;
  throw new Error(`Invalid --dinou-core value "${value}": expected "only" or "all"`);
}

const dinouCoreMode = parseDinouCoreMode(dinouCoreArg);

function parseCheckRanges(raw) {
  const tokens = raw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) {
    throw new Error(`Invalid --checks value "${raw}": expected numbers or ranges like 62-66 or 14,62-66`);
  }
  const ranges = [];
  for (const tok of tokens) {
    if (/^\d+$/.test(tok)) {
      const n = Number.parseInt(tok, 10);
      if (n < 1) throw new Error(`Invalid --checks value "${tok}": check numbers are 1-based`);
      ranges.push({ start: n, end: n });
    } else if (/^(\d*)-(\d*)$/.test(tok)) {
      const [, startStr, endStr] = tok.match(/^(\d*)-(\d*)$/);
      if (!startStr && !endStr) {
        throw new Error(`Invalid --checks range "${tok}": specify at least a start or end`);
      }
      const start = startStr ? Number.parseInt(startStr, 10) : 1;
      const end = endStr ? Number.parseInt(endStr, 10) : Number.POSITIVE_INFINITY;
      if (start < 1 || end < start) {
        throw new Error(`Invalid --checks range "${tok}": expected 1 <= start <= end`);
      }
      ranges.push({ start, end });
    } else {
      throw new Error(`Invalid --checks token "${tok}": expected N, A-B, A-, or -B`);
    }
  }
  return ranges;
}

const checkRanges = checksArg ? parseCheckRanges(checksArg.slice("--checks=".length)) : null;
const filterTerms = filterArg
  ? filterArg
      .slice("--filter=".length)
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
  : null;
if (filterArg && (!filterTerms || filterTerms.length === 0)) {
  throw new Error(`Invalid --filter value "${filterArg}": provide a non-empty substring`);
}
const isFilteredRun = Boolean(checkRanges || filterTerms || dinouCoreMode !== "none");
const filterSummary = [dinouCoreArg, checksArg, filterArg].filter(Boolean).join(" ");

function shouldRunCheck(index, name, isDinouCore = false) {
  if (dinouCoreMode === "only" && !isDinouCore) {
    return false;
  }
  if (dinouCoreMode === "none" && isDinouCore) {
    // Default standard verify runs only the 100 1:1 Parity checks (#1–#100).
    // Allow Dinou-Core checks (#101–#105) without --dinou-core ONLY if --checks
    // explicitly addresses a finite index range covering this check.
    const explicitlyRequested =
      checkRanges &&
      checkRanges.some((r) => Number.isFinite(r.end) && index >= r.start && index <= r.end);
    if (!explicitlyRequested) {
      return false;
    }
  }
  if (checkRanges && !checkRanges.some((r) => index >= r.start && index <= r.end)) {
    return false;
  }
  if (filterTerms) {
    const lower = name.toLowerCase();
    if (!filterTerms.some((term) => lower.includes(term))) {
      return false;
    }
  }
  return true;
}

function resolveDinouCoreDir(appDir) {
  const candidates = [
    path.join(ROOT, appDir, "dinou", "core"),
    path.join(ROOT, appDir, "node_modules", "dinou", "core"),
    path.join(ROOT, appDir, "node_modules", "dinou", "dinou", "core"),
    path.join(ROOT, "node_modules", "dinou", "dinou", "core"),
    path.join(ROOT, "node_modules", "dinou", "core"),
  ];
  for (const dir of candidates) {
    if (existsSync(path.join(dir, "storage-adapter.js")) && existsSync(path.join(dir, "request-context.js"))) {
      return dir;
    }
  }
  throw new Error(`Could not locate Dinou core directory (checked: ${candidates.join(", ")})`);
}

const frameworks = selectedFrameworks();
const results = [];
let currentCheckIndex = 0;

if (isFilteredRun) {
  console.log(`Non-default scope/filter active: ${filterSummary} (results/verify.json will NOT be overwritten)`);
}

async function resetMessages(app) {
  await cp(
    path.join(ROOT, "shared/data/messages.json"),
    path.join(ROOT, app.dir, "data/messages.json")
  );
}

function getBuildCachePaths(fw, cwd) {
  if (fw.id.startsWith("dinou")) {
    return {
      live: path.join(cwd, ".dinou", "dist2"),
      snapshot: path.join(cwd, ".dinou", "dist2-clean-snapshot"),
      extraClean: [],
    };
  }
  return {
    live: path.join(cwd, ".next", "server", "app"),
    snapshot: path.join(cwd, ".next", "server", "app-clean-snapshot"),
    extraClean: [path.join(cwd, ".next", "cache")],
  };
}

async function createCleanSnapshot(fw, cwd) {
  const { live, snapshot } = getBuildCachePaths(fw, cwd);
  await rm(snapshot, { recursive: true, force: true });
  if (existsSync(live)) {
    await cp(live, snapshot, { recursive: true });
  }
}

async function restoreCleanSnapshot(fw, cwd) {
  const { live, snapshot, extraClean } = getBuildCachePaths(fw, cwd);
  for (const extra of extraClean) {
    await rm(extra, { recursive: true, force: true });
  }
  if (existsSync(snapshot)) {
    await rm(live, { recursive: true, force: true });
    await cp(snapshot, live, { recursive: true });
  }
}

async function removeCleanSnapshot(fw, cwd) {
  const { snapshot } = getBuildCachePaths(fw, cwd);
  await rm(snapshot, { recursive: true, force: true });
}

async function check(name, fn, { dinouCore = false } = {}) {
  currentCheckIndex += 1;
  const index = currentCheckIndex;
  if (!shouldRunCheck(index, name, dinouCore)) {
    return { index, name, skipped: true, ok: true, ms: 0, detail: "" };
  }
  const started = Date.now();
  try {
    const detail = await fn();
    return { index, name, skipped: false, ok: true, ms: Date.now() - started, detail: detail ?? "" };
  } catch (error) {
    return { index, name, skipped: false, ok: false, ms: Date.now() - started, detail: error.message };
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function countOccurrences(haystack, needle) {
  return haystack.split(needle).length - 1;
}

async function waitForText(page, selector, expected, timeout = 12_000) {
  const target = String(expected);
  try {
    await page.waitForFunction(
      ({ sel, exp }) => {
        const el = document.querySelector(sel);
        return el && (el.textContent ?? "").trim() === exp;
      },
      { sel: selector, exp: target },
      { timeout }
    );
  } catch (err) {
    let actual = "<missing>";
    try {
      actual = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        return el ? (el.textContent ?? "").trim() : "<missing>";
      }, selector);
    } catch {}
    throw new Error(`waitForText(${selector} === "${target}") timed out (actual="${actual}"): ${err.message}`);
  }
}

async function readText(page, selector) {
  await page.waitForSelector(selector, { timeout: 12_000 });
  const raw = await page.textContent(selector);
  return (raw ?? "").trim();
}

for (const fw of frameworks) {
  console.log(`\n=== ${fw.name} ${fw.version} (${fw.dir}) ===`);
  const cwd = path.join(ROOT, fw.dir);

  if (!skipBuild) {
    const { runCommand } = await import("./lib.mjs");
    const build = await runCommand({
      cwd,
      cmd: "pnpm",
      args: ["run", "build"],
      timeoutMs: 900_000,
    });
    if (build.code !== 0) {
      console.error(build.stdout.slice(-3000), build.stderr.slice(-3000));
      throw new Error(`build failed for ${fw.name}`);
    }
    console.log(`build ok in ${round(build.ms / 1000, 1)} s`);
  }

  await createCleanSnapshot(fw, cwd);
  const allRunChecks = [];
  let lastPprFirst = 0;
  let lastPprTotal = 0;

  try {
  for (let runIdx = 1; runIdx <= totalRuns; runIdx += 1) {
    if (totalRuns > 1) {
      console.log(`\n--- ${fw.name} · Run ${runIdx}/${totalRuns} ---`);
      if (runIdx > 1) {
        await restoreCleanSnapshot(fw, cwd);
      }
    }

    await resetMessages(fw);

    const server = await startServer({
      cwd,
      cmd: "pnpm",
      args: ["run", "start"],
      port: fw.port,
      readyPath: "/",
      timeoutMs: 180_000,
    });

    const base = server.url;
    const checks = [];
    currentCheckIndex = 0;
    const token = `ping-${fw.id}-r${runIdx}-${Date.now().toString(36)}`;

  // --- Baseline Checks (1–12) ---
  checks.push(
    await check("ssg: / responds 200", async () => {
      const res = await timedFetch(`${base}/`);
      assert(res.status === 200, `status ${res.status}`);
      return `${round(res.totalMs)} ms`;
    })
  );

  checks.push(
    await check("ssg: / 50 items listing", async () => {
      const { body } = await timedFetch(`${base}/`);
      const n = countOccurrences(body, 'data-item-id="');
      assert(n === 50, `found ${n} items, expected 50`);
      return `${n} items`;
    })
  );

  checks.push(
    await check("ssg: stable HTML across requests", async () => {
      const runs = [];
      for (let i = 0; i < setup.thresholds.staticStabilityRuns; i += 1) {
        runs.push((await timedFetch(`${base}/`)).body);
      }
      assert(new Set(runs).size === 1, "HTML changes between requests");
      return `${runs.length} identical requests`;
    })
  );

  checks.push(
    await check("isr: /items/1 responds 200", async () => {
      const res = await timedFetch(`${base}/items/1`);
      assert(res.status === 200, `status ${res.status}`);
      return `${round(res.totalMs)} ms`;
    })
  );

  checks.push(
    await check("isr: cached and stable HTML", async () => {
      const a = await timedFetch(`${base}/items/1`);
      const b = await timedFetch(`${base}/items/1`);
      assert(a.body === b.body, "HTML changes within 60s window");
      assert(a.body.includes('data-testid="item-stamp"'), "missing render timestamp");
      return "2 identical requests";
    })
  );

  checks.push(
    await check("isr: prerendered route /items/42", async () => {
      const res = await timedFetch(`${base}/items/42`);
      assert(res.status === 200, `status ${res.status}`);
      assert(/Resource 042/.test(res.body), "does not contain item 42");
      return "correct content";
    })
  );

  checks.push(
    await check("404: nonexistent & validateParams/allowISG routes", async () => {
      const statuses = [];
      for (const p of setup.notFoundPaths) {
        const res = await timedFetch(`${base}${p}`);
        statuses.push(`${p}=${res.status}`);
        assert(res.status === 404, `${p} returned ${res.status}`);
      }
      return statuses.join(" ");
    })
  );

  checks.push(
    await check("dashboard: responds 200", async () => {
      const res = await timedFetch(`${base}/dashboard`);
      assert(res.status === 200, `status ${res.status}`);
      return `${round(res.totalMs)} ms`;
    })
  );

  checks.push(
    await check("dashboard: is dynamic (two requests differ)", async () => {
      const a = await timedFetch(`${base}/dashboard`);
      const b = await timedFetch(`${base}/dashboard`);
      assert(a.body !== b.body, "HTML is identical: response is being cached");
      return "different timestamps";
    })
  );

  checks.push(
    await check("dashboard: streams 3 holes after fallback", async () => {
      const res = await timedFetch(`${base}/dashboard`);
      const fallbacks = countOccurrences(res.body, "data-skeleton=");
      const holes = countOccurrences(res.body, "data-hole=");
      assert(fallbacks >= 3, `fallbacks ${fallbacks}`);
      assert(holes >= 3, `resolved holes ${holes}`);
      assert(res.totalMs >= setup.holeDelayMs * 0.7, `too fast: ${res.totalMs}`);
      return `${fallbacks} fallbacks · ${holes} holes · ${round(res.totalMs)} ms`;
    })
  );

  let pprFirst = 0;
  let pprTotal = 0;
  checks.push(
    await check("ppr: static shell in first chunk", async () => {
      const res = await timedFetch(`${base}/ppr`);
      pprFirst = res.firstChunkMs;
      pprTotal = res.totalMs;
      assert(res.status === 200, `status ${res.status}`);
      assert(res.body.includes("ppr-shell-stamp"), "shell does not include stamp");
      assert(
        res.firstChunkMs < setup.thresholds.pprShellMs,
        `first chunk in ${round(res.firstChunkMs)} ms (threshold ${setup.thresholds.pprShellMs})`
      );
      return `first chunk ${round(res.firstChunkMs, 2)} ms`;
    })
  );

  checks.push(
    await check("ppr: hole arrives later (streaming)", async () => {
      const first = (await timedFetch(`${base}/ppr`)).firstChunkMs;
      const res = await timedFetch(`${base}/ppr`);
      pprFirst = res.firstChunkMs;
      pprTotal = res.totalMs;
      assert(res.body.includes('data-hole="live quote"'), "hole was not resolved");
      assert(
        res.totalMs - res.firstChunkMs >= setup.thresholds.pprHoleMs,
        `hole too fast: ${round(res.totalMs - res.firstChunkMs)} ms after shell`
      );
      assert(first < setup.thresholds.pprShellMs, `slow shell: ${round(first)} ms`);
      return `shell ${round(res.firstChunkMs, 2)} ms · total ${round(res.totalMs, 2)} ms`;
    })
  );

  // --- Browser E2E Checks (Baseline #13 + 7 Rigorous Suites) ---
  // Lazy Playwright launch so HTTP/Node-only filtered runs (e.g. --checks=1-12 or --checks=63) skip Chromium startup.
  let _browser = null;
  const browser = {
    async newPage(...args) {
      if (!_browser) _browser = await chromium.launch();
      return _browser.newPage(...args);
    },
    async newContext(...args) {
      if (!_browser) _browser = await chromium.launch();
      return _browser.newContext(...args);
    },
    async close() {
      if (_browser) await _browser.close();
    },
  };
  try {
    checks.push(
      await check("mutation: Server Function visible in browser", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/messages`, { waitUntil: "networkidle" });
          await page.fill('input[name="body"]', token);
          await page.click('[data-testid="submit"]');
          await page.waitForSelector('[data-testid="feedback"]', { timeout: 15_000 });
          const feedback = await page.textContent('[data-testid="feedback"]');
          assert(feedback && feedback.includes("Saved"), `feedback: ${feedback}`);
          await page.reload({ waitUntil: "networkidle" });
          const html = await page.content();
          assert(html.includes(token), "message does not appear after reload");
          return "persisted and rendered";
        } finally {
          await page.close();
        }
      })
    );

    // Suite 1: Horizontal Segmentation (/rigorous/hs)
    checks.push(
      await check("rigorous-hs: sibling soft nav preserves layout client state & mountId", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/hs`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await page.waitForFunction(
            () => (document.querySelector("#hs-l1-client-mount")?.textContent ?? "").startsWith("m-")
          );
          const l1Mount0 = await readText(page, "#hs-l1-client-mount");
          await page.click("#hs-l1-client-btn");
          await waitForText(page, "#hs-l1-client-count", "1");

          const rscLayoutRequests = [];
          page.on("request", (req) => {
            if (req.url().includes("____rsc_layout____")) rscLayoutRequests.push(req.url());
          });

          await page.click('[data-testid="nav-sibling-a"]');
          await waitForText(page, "#hs-sibling-a-seq", "100");
          const l1Mount1 = await readText(page, "#hs-l1-client-mount");
          const l1Count1 = await readText(page, "#hs-l1-client-count");
          assert(l1Mount1 === l1Mount0, `L1 remounted: ${l1Mount0} -> ${l1Mount1}`);
          assert(l1Count1 === "1", `L1 count lost: ${l1Count1}`);
          if (fw.id.startsWith("dinou")) {
            assert(rscLayoutRequests.length === 0, `unexpected layout fetches: ${rscLayoutRequests.length}`);
          }
          return `mountId=${l1Mount0} preserved · layoutFetches=${rscLayoutRequests.length}`;
        } finally {
          await page.close();
        }
      })
    );

    checks.push(
      await check("rigorous-hs: nested L2 layout, @badge slot, dynamic [deptId], locked [code] & escape hatches", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/hs/nested`, { waitUntil: "networkidle" });
          await waitForText(page, "#hs-l2-seq", "100");
          await waitForText(page, "#hs-badge-slot-seq", "100");
          await waitForText(page, "#hs-nested-page1-seq", "100");

          await page.waitForFunction(
            () => (document.querySelector("#hs-l2-client-mount")?.textContent ?? "").startsWith("m-")
          );
          const l2Mount0 = await readText(page, "#hs-l2-client-mount");
          await page.click('[data-testid="nav-nested-p2"]');
          await waitForText(page, "#hs-nested-page2-seq", "100");
          const l2Mount1 = await readText(page, "#hs-l2-client-mount");
          assert(l2Mount1 === l2Mount0, `L2 remounted on nested sibling nav`);

          await page.click('[data-testid="nav-dept-eng"]');
          await waitForText(page, "#hs-dept-param", "eng");
          await waitForText(page, "#hs-dept-page-param", "eng");

          await page.click('[data-testid="nav-locked-alpha"]');
          await waitForText(page, "#hs-locked-code", "alpha");

          await page.goto(`${base}/rigorous/hs/reset-branch`, { waitUntil: "networkidle" });
          await waitForText(page, "#hs-reset-layout-seq", "100");
          assert((await page.$("#hs-l1-layout")) === null, "reset-branch should not render #hs-l1-layout");

          await page.goto(`${base}/rigorous/hs/no-layout-page`, { waitUntil: "networkidle" });
          await waitForText(page, "#hs-no-layout-seq", "100");
          assert((await page.$("#hs-l1-layout")) === null, "no-layout-page should not render #hs-l1-layout");
          return "L2 + @badge + [deptId] + [code] + reset_layout + no_layout OK";
        } finally {
          await page.close();
        }
      })
    );

    checks.push(
      await check("rigorous-hs: surgical revalidatePage vs revalidateLayout & lazy HTML re-composition", async () => {
        const page = await browser.newPage();
        const hydrationErrors = [];
        page.on("console", (msg) => {
          if (msg.type() === "error" && /hydrat|418|425/i.test(msg.text())) {
            hydrationErrors.push(msg.text());
          }
        });
        page.on("pageerror", (err) => {
          if (/hydrat|418|425/i.test(err.message)) {
            hydrationErrors.push(err.message);
          }
        });
        try {
          await page.goto(`${base}/rigorous/hs/sibling-b`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          // 1. Mutate both layout and sibling-b, then revalidate ONLY page
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hsL1LayoutSeq: 101,
              hsSiblingBSeq: 101,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/hs/sibling-b");
            window.__BENCH_RIGOROUS__.refreshPage();
          });
          await waitForText(page, "#hs-sibling-b-seq", "101");
          assert((await readText(page, "#hs-l1-seq")) === "100", "layout should remain 100 on revalidatePage");

          // 2. Mutate layout=102 and sibling-b=999, then revalidate ONLY layout
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hsL1LayoutSeq: 102,
              hsSiblingBSeq: 999,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/hs");
          });

          // Hard reload (F5) tests lazy index.html re-composition (layout=102 + cached page=101)
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#hs-l1-seq", "102");
          await waitForText(page, "#hs-sibling-b-seq", "101");
          assert(hydrationErrors.length === 0, `hydration errors: ${hydrationErrors.join("; ")}`);

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/hs");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/hs/sibling-b");
            }
          });
          return "page=101 preserved · layout=102 recomposed · 0 hydration errors";
        } finally {
          await page.close();
        }
      })
    );

    // Suite 2: Cache-Slot (/rigorous/cache-slot)
    checks.push(
      await check("rigorous-cache-slot: dynamic bypass, surgical slot refresh, shared tag, nested slots & server action prop", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/cache-slot`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          // Verify "use server" action prop inside cached slot
          await page.click("#cs-alpha-widget-btn");
          await waitForText(page, "#cs-alpha-widget-count", "1");
          await page.click("#cs-alpha-widget-ping");
          await page.waitForFunction(
            () => (document.querySelector("#cs-alpha-widget-pong")?.textContent ?? "").startsWith("pong:cs-alpha-widget:")
          );

          // Mutate state without revalidating tags: dynamic host & revalidate=0 slot update immediately
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              csDynamicHostSeq: 110,
              csNoCacheSeq: 110,
              csAlphaSeq: 110,
              csBetaSeq: 110,
              csGammaSeq: 110,
              csNestedOuterSeq: 110,
              csNestedInnerSeq: 110,
            });
            window.__BENCH_RIGOROUS__.refreshPage();
          });
          await waitForText(page, "#cs-dynamic-host-seq", "110");
          await waitForText(page, "#cs-nocache-seq", "110");
          assert((await readText(page, "#cs-alpha-seq")) === "100", "alpha slot should remain cached at 100");
          assert((await readText(page, "#cs-beta-seq")) === "100", "beta slot should remain cached at 100");

          // Surgical refreshSlot("cs-slot-alpha", true) preserves client widget state
          await page.evaluate(() => window.__BENCH_RIGOROUS__.refreshSlot("cs-slot-alpha", true));
          await waitForText(page, "#cs-alpha-seq", "110");
          assert((await readText(page, "#cs-alpha-widget-count")) === "1", "widget local state preserved");
          assert((await readText(page, "#cs-beta-seq")) === "100", "beta slot untouched");

          // Shared tag invalidates both beta & gamma simultaneously
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-shared");
            await window.__BENCH_RIGOROUS__.refreshSlot("cs-tag-shared", false);
          });
          await waitForText(page, "#cs-beta-seq", "110");
          await waitForText(page, "#cs-gamma-seq", "110");

          // Nested inner slot invalidation keeps outer slot cached at 100
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-nested-inner");
            await window.__BENCH_RIGOROUS__.refreshSlot("cs-slot-nested-inner", false);
          });
          await waitForText(page, "#cs-nested-inner-seq", "110");
          assert((await readText(page, "#cs-nested-outer-seq")) === "100", "nested outer slot should stay 100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-alpha");
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-shared");
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-nested-inner");
            }
          });
          return "alpha/shared/nested slots + server action prop OK";
        } finally {
          await page.close();
        }
      })
    );

    // Suite 3: Rigorous PPR (/rigorous/ppr)
    checks.push(
      await check("rigorous-ppr: static shell, collapsed static Suspense, concurrent holes, inherited/opt-out & XSS guard", async () => {
        const res = await timedFetch(`${base}/rigorous/ppr?theme=cyber`);
        assert(res.status === 200, `status ${res.status}`);
        assert(res.body.includes('id="ppr-rig-shell-seq"'), "missing static shell seq");
        assert(res.body.includes('id="ppr-rig-static-suspense-seq"'), "missing static suspense seq");

        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/ppr?theme=cyber`, { waitUntil: "networkidle" });
          await waitForText(page, "#ppr-rig-shell-seq", "100");
          await waitForText(page, "#ppr-rig-static-suspense-seq", "100");
          await waitForText(page, "#ppr-hole-query-theme", "cyber");
          await waitForText(page, "#ppr-outer-static-val", "100");
          await waitForText(page, "#ppr-inner-dynamic-val", "100");
          await waitForText(page, "#ppr-deep-inner-val", "100");
          await waitForText(page, "#ppr-hole-memo-val", "100");

          const xssTriggered = await page.evaluate(() => Boolean(window.__XSS_PPR));
          assert(!xssTriggered, "XSS guard failed: script executed");

          await page.goto(`${base}/rigorous/ppr/inherited`, { waitUntil: "networkidle" });
          await waitForText(page, "#ppr-inherited-shell-seq", "100");
          await waitForText(page, "#ppr-inherited-hole-seq", "100");

          await page.goto(`${base}/rigorous/ppr/inherited/opt-out`, { waitUntil: "networkidle" });
          await waitForText(page, "#ppr-optout-seq", "100");
          return `shell ${round(res.firstChunkMs, 2)} ms · total ${round(res.totalMs, 2)} ms · XSS safe`;
        } finally {
          await page.close();
        }
      })
    );

    // Suite 4: Pairwise Synergy #1 — PPR + Cache-Slot (/rigorous/ppr-cache-slot)
    checks.push(
      await check("rigorous-ppr-cache-slot: shell slots vs dynamic hole slots & nested hole slot isolation", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/ppr-cache-slot`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await waitForText(page, "#syn-shell-seq", "100");
          await waitForText(page, "#syn-shell-slot-seq", "100");
          await waitForText(page, "#syn-hole-slot-a-seq", "100");
          await waitForText(page, "#syn-nested-outer-seq", "100");
          await waitForText(page, "#syn-nested-inner-seq", "100");

          // Mutate state and invalidate ONLY dynamic hole slot A + nested inner slot
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              synShellSeq: 999,
              synShellSlotSeq: 999,
              synHole1HostSeq: 120,
              synHoleSlotASeq: 120,
              synNestedOuterSeq: 999,
              synNestedInnerSeq: 120,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("syn-tag-hole-slot-a");
            await window.__BENCH_RIGOROUS__.revalidateTag("syn-tag-nested-inner");
          });

          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#syn-hole1-host-seq", "120");
          await waitForText(page, "#syn-hole-slot-a-seq", "120");
          await waitForText(page, "#syn-nested-inner-seq", "120");
          assert((await readText(page, "#syn-shell-seq")) === "100", "PPR shell should stay 100");
          assert((await readText(page, "#syn-shell-slot-seq")) === "100", "shell slot should stay 100");
          assert((await readText(page, "#syn-nested-outer-seq")) === "100", "nested outer hole slot should stay 100");

          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return "shell=100 · holeSlotA=120 · nestedInner=120";
        } finally {
          await page.close();
        }
      })
    );

    // Suite 5: Pairwise Synergy #2 — HS + Cache-Slot (/rigorous/hs-cache-slot)
    checks.push(
      await check("rigorous-hs-cache-slot: cross-axis shared tag, round-trip A->B->A slot persistence & LWW race", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/hs-cache-slot`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await waitForText(page, "#hscs-l1-host-seq", "100");
          await waitForText(page, "#hscs-page-a-host-seq", "100");
          await waitForText(page, "#hscs-page-a-slot-seq", "100");

          // 1. Cross-axis shared tag updates L1 shared slot + Page A shared slot while keeping hosts at 100
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hscsL1HostSeq: 999,
              hscsPageAHostSeq: 999,
              hscsL1SharedSeq: 130,
              hscsPageASharedSeq: 130,
              hscsPageASlotSeq: 131,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-shared");
            await window.__BENCH_RIGOROUS__.refreshSlot("hscs-page-a-slot", true);
          });
          await waitForText(page, "#hscs-page-a-slot-seq", "131");
          assert((await readText(page, "#hscs-l1-host-seq")) === "100", "L1 host should stay 100");
          assert((await readText(page, "#hscs-page-a-host-seq")) === "100", "Page A host should stay 100");

          // 2. Round-trip soft navigation Page A -> Page B -> Page A preserves refreshed slot=131
          await page.click("#nav-hscs-page-b");
          await waitForText(page, "#hscs-page-b-host-seq", "100");
          await page.click("#nav-hscs-page-a");
          await waitForText(page, "#hscs-page-a-slot-seq", "131");

          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return "cross-axis shared tag + round-trip A->B->A slot=131 preserved";
        } finally {
          await page.close();
        }
      })
    );

    // Suite 6: Pairwise Synergy #3 — HS + PPR (/rigorous/hs-ppr)
    checks.push(
      await check("rigorous-hs-ppr: L1 PPR layout + @sidebar hole + PPR pages + surgical revalidateLayout/Page", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/hs-ppr?filter=active`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await waitForText(page, "#hsppr-l1-shell-seq", "100");
          await waitForText(page, "#hsppr-sidebar-shell-seq", "100");
          await waitForText(page, "#hsppr-page-a-shell-seq", "100");
          await waitForText(page, "#hsppr-page-a-hole1-filter", "active");

          // Revalidate Page A only: Page A shell updates to 140, L1 shell stays 100
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hspprL1ShellSeq: 999,
              hspprPageAShellSeq: 140,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/hs-ppr");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#hsppr-page-a-shell-seq", "140");
          assert((await readText(page, "#hsppr-l1-shell-seq")) === "100", "L1 PPR shell should stay 100");

          // Revalidate Layout only: L1 shell updates to 141, Page A shell stays 140
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hspprL1ShellSeq: 141,
              hspprPageAShellSeq: 888,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/hs-ppr");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#hsppr-l1-shell-seq", "141");
          assert((await readText(page, "#hsppr-page-a-shell-seq")) === "140", "Page A PPR shell should stay 140");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/hs-ppr");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/hs-ppr");
            }
          });
          return "L1 PPR=141 · Page A PPR=140 · @sidebar hole OK";
        } finally {
          await page.close();
        }
      })
    );

    // Suite 7: Triple Synergy — HS + Cache-Slot + PPR (/rigorous/triple)
    checks.push(
      await check("rigorous-triple: 3D matrix surgical isolation (HS + Cache-Slot + PPR + 1s clock TTL)", async () => {
        const page = await browser.newPage();
        const hydrationErrors = [];
        page.on("console", (msg) => {
          if (msg.type() === "error" && /hydrat|418|425/i.test(msg.text())) {
            hydrationErrors.push(msg.text());
          }
        });
        page.on("pageerror", (err) => {
          if (/hydrat|418|425/i.test(err.message)) {
            hydrationErrors.push(err.message);
          }
        });
        try {
          await page.goto(`${base}/rigorous/triple?mode=turbo`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await waitForText(page, "#ts-l1-shell-seq", "100");
          await waitForText(page, "#ts-layout-shell-slot-seq", "100");
          await waitForText(page, "#ts-ppr-a-shell-seq", "100");
          await waitForText(page, "#ts-ppr-a-shell-slot-seq", "100");
          await waitForText(page, "#ts-ppr-a-hole-mode", "turbo");
          await waitForText(page, "#ts-ppr-a-hole-slot-seq", "100");
          await waitForText(page, "#ts-hole-nested-outer-seq", "100");
          await waitForText(page, "#ts-hole-nested-inner-seq", "100");

          // 1. Mutate all 3D layers and invalidate ONLY hole slot + nested inner hole slot
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              tsL1ShellSeq: 999,
              tsLayoutShellSlotSeq: 999,
              tsPprAShellSeq: 999,
              tsPprAShellSlotSeq: 999,
              tsPprAHoleHostSeq: 150,
              tsPprAHoleSlotSeq: 150,
              tsHoleNestedOuterSeq: 999,
              tsHoleNestedInnerSeq: 150,
              tsPprATtlShellSlotSeq: 151,
              tsPprATtlHoleSlotSeq: 151,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-ppr-a-hole-slot");
            await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-hole-nested-inner");
          });

          // Wait 1.25s so 1s Clock-TTL slots also expire naturally
          await new Promise((r) => setTimeout(r, 1250));

          await page.reload({ waitUntil: "networkidle" });
          if ((await readText(page, "#ts-ppr-a-ttl-shell-slot-seq")) !== "151") {
            await new Promise((r) => setTimeout(r, 300));
            await page.reload({ waitUntil: "networkidle" });
          }
          await waitForText(page, "#ts-ppr-a-hole-host-seq", "150");
          await waitForText(page, "#ts-ppr-a-hole-slot-seq", "150");
          await waitForText(page, "#ts-hole-nested-inner-seq", "150");
          await waitForText(page, "#ts-ppr-a-ttl-shell-slot-seq", "151");
          await waitForText(page, "#ts-ppr-a-ttl-hole-slot-seq", "151");

          assert((await readText(page, "#ts-l1-shell-seq")) === "100", "L1 shell should stay 100");
          assert((await readText(page, "#ts-layout-shell-slot-seq")) === "100", "L1 shell slot should stay 100");
          assert((await readText(page, "#ts-ppr-a-shell-seq")) === "100", "Page A shell should stay 100");
          assert((await readText(page, "#ts-ppr-a-shell-slot-seq")) === "100", "Page A shell slot should stay 100");
          assert((await readText(page, "#ts-hole-nested-outer-seq")) === "100", "Nested outer hole slot should stay 100");
          assert(hydrationErrors.length === 0, `hydration errors: ${hydrationErrors.join("; ")}`);

          // 2. Verify sibling static-a and nested L2 PPR routes under Triple layout
          await page.click("#nav-ts-static-a");
          await waitForText(page, "#ts-static-a-host-seq", "100");
          await waitForText(page, "#ts-static-a-slot-seq", "100");

          await page.click("#nav-ts-nested");
          await waitForText(page, "#ts-l2-shell-seq", "100");
          await waitForText(page, "#ts-nested-layout-slot-seq", "100");
          await waitForText(page, "#ts-nested-ppr-shell-seq", "100");

          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return "3D isolation + 1s TTL slots + nested L2 + 0 hydration errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 23: Deep Stress #1 — Client pageCache deduplication vs <Link fresh> bypass
    checks.push(
      await check("rigorous-hs: client pageCache deduplication vs <Link fresh> bypass", async () => {
        const page = await browser.newPage();
        const backChannel = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/hs`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await backChannel.goto(`${base}/rigorous/hs`, { waitUntil: "networkidle" });
          await backChannel.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));

          await page.click("#hs-l1-client-btn");
          await waitForText(page, "#hs-l1-client-count", "1");
          const l1Mount = await readText(page, "#hs-l1-client-mount");

          // 1. Soft-navigate to Sibling A (populates client pageCache with seq=100)
          await page.click('[data-testid="nav-sibling-a"]');
          await waitForText(page, "#hs-sibling-a-seq", "100");

          // 2. Soft-navigate away to Sibling B
          await page.click('[data-testid="nav-sibling-b"]');
          await waitForText(page, "#hs-sibling-b-seq", "100");

          // 3. Out-of-band server mutation + revalidatePage("/rigorous/hs/sibling-a")
          await backChannel.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hsL1LayoutSeq: 999,
              hsSiblingASeq: 260,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/hs/sibling-a");
          });

          // 4. Normal <Link href="/rigorous/hs/sibling-a"> must reuse client pageCache (100) with 0 server fetches
          let siblingARequestsOnCachedLink = 0;
          const onReq = (req) => {
            if (req.url().includes("sibling-a")) siblingARequestsOnCachedLink += 1;
          };
          page.on("request", onReq);
          await page.click('[data-testid="nav-sibling-a"]');
          await page.waitForSelector("#hs-sibling-a-seq");
          page.off("request", onReq);

          const seqFromCache = await readText(page, "#hs-sibling-a-seq");
          assert(
            seqFromCache === "100" && siblingARequestsOnCachedLink === 0,
            `expected normal <Link> to serve 100 from client pageCache with 0 requests, got seq=${seqFromCache} reqs=${siblingARequestsOnCachedLink}`
          );

          // 5. <Link href="/rigorous/hs/sibling-a" fresh> must bypass client pageCache and fetch 260 while keeping L1 layout at 100
          await page.click('[data-testid="nav-sibling-b"]');
          await waitForText(page, "#hs-sibling-b-seq", "100");
          await page.click('[data-testid="nav-sibling-a-fresh"]');
          await waitForText(page, "#hs-sibling-a-seq", "260");
          assert((await readText(page, "#hs-l1-seq")) === "100", "L1 layout seq should stay 100 on <Link fresh>");
          assert((await readText(page, "#hs-l1-client-mount")) === l1Mount, "L1 mount should persist");
          assert((await readText(page, "#hs-l1-client-count")) === "1", "L1 client state should persist");

          await backChannel.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/hs/sibling-a");
            }
          });
          return "normal <Link>=100 (0 reqs) · <Link fresh>=260 · L1=100 preserved";
        } finally {
          await backChannel.close();
          await page.close();
        }
      })
    );

    // Check 24: Deep Stress #2 — router.refresh() page-only vs router.refresh({ layout: true }) & ?buildId/?v query guard
    checks.push(
      await check("rigorous-hs: router.refresh() page-only vs router.refresh({ layout: true }) & ?buildId/?v guard", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(
            `${base}/rigorous/hs/refresh-lab?filter=active&buildId=custom_b1&v=custom_v1`,
            { waitUntil: "networkidle" }
          );
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await waitForText(page, "#hs-refresh-layout-seq", "100");
          await waitForText(page, "#hs-refresh-page-seq", "100");
          assert((await readText(page, "#hs-refresh-query-filter")) === "active", "query filter=active");
          assert((await readText(page, "#hs-refresh-query-buildid")) === "custom_b1", "query buildId=custom_b1");
          assert((await readText(page, "#hs-refresh-query-v")) === "custom_v1", "query v=custom_v1");

          await page.click("#hs-refresh-lab-client-btn");
          await page.click("#hs-l1-client-btn");
          await waitForText(page, "#hs-refresh-lab-client-count", "1");
          await waitForText(page, "#hs-l1-client-count", "1");
          const layoutMount = await readText(page, "#hs-refresh-lab-client-mount");
          const l1Mount = await readText(page, "#hs-l1-client-mount");

          // Mutate both dynamic layout seq and dynamic page seq to 270
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hsRefreshLabLayoutSeq: 270,
              hsRefreshLabPageSeq: 270,
            });
          });

          // 1. Page-only router.refresh() must update page to 270 while keeping dynamic layout at 100
          await page.click("#btn-refresh-page");
          await waitForText(page, "#hs-refresh-page-seq", "270");
          const layoutSeqAfterPageRefresh = await readText(page, "#hs-refresh-layout-seq");
          assert(
            layoutSeqAfterPageRefresh === "100",
            `router.refresh() (page-only) must NOT re-execute layout (expected 100, got ${layoutSeqAfterPageRefresh})`
          );
          assert(
            (await readText(page, "#hs-refresh-query-buildid")) === "custom_b1" &&
              (await readText(page, "#hs-refresh-query-v")) === "custom_v1",
            "user ?buildId and ?v query params must not be clobbered on router.refresh()"
          );
          assert((await readText(page, "#hs-refresh-lab-client-mount")) === layoutMount, "refresh-lab layout mount preserved");
          assert((await readText(page, "#hs-l1-client-mount")) === l1Mount, "L1 layout mount preserved");

          // 2. router.refresh({ layout: true }) must now update layout to 270 while preserving client state
          await page.click("#btn-refresh-layout");
          await waitForText(page, "#hs-refresh-layout-seq", "270");
          assert((await readText(page, "#hs-refresh-lab-client-count")) === "1", "refresh-lab layout state preserved");
          assert((await readText(page, "#hs-l1-client-count")) === "1", "L1 layout state preserved");

          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return "page-only refresh (layout=100, page=270) · layout refresh (270) · ?buildId/?v intact";
        } finally {
          await page.close();
        }
      })
    );

    // Check 25: Deep Stress #3 — Page error.tsx containment inside outlet & soft-nav recovery
    checks.push(
      await check("rigorous-hs: page error.tsx containment inside outlet & soft-nav recovery", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/hs/error-isolation/healthy`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await page.waitForSelector("#hs-error-healthy-page");
          await page.click("#hs-l1-client-btn");
          await waitForText(page, "#hs-l1-client-count", "1");
          const l1Mount = await readText(page, "#hs-l1-client-mount");

          // Trigger broken page and soft-navigate to /rigorous/hs/error-isolation/broken
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ hsTriggerBrokenPage: true });
          });
          await page.click('[data-testid="nav-error-broken"]');
          await page.waitForSelector("#hs-page-error-boundary");

          assert((await readText(page, "#hs-l1-client-mount")) === l1Mount, "L1 layout mount must survive child page error");
          assert((await readText(page, "#hs-l1-client-count")) === "1", "L1 layout state must survive child page error");

          // Soft-navigate back to healthy sibling and verify recovery without remounting L1 layout
          await page.click('[data-testid="nav-error-healthy"]');
          await page.waitForSelector("#hs-error-healthy-page");
          assert((await readText(page, "#hs-l1-client-mount")) === l1Mount, "L1 layout mount preserved after error recovery");
          assert((await readText(page, "#hs-l1-client-count")) === "1", "L1 layout state preserved after error recovery");

          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return "error.tsx contained in outlet · L1 state=1 preserved across break & recovery";
        } finally {
          await page.close();
        }
      })
    );

    // Check 26: Deep Stress #4 — Clock-based 1s Layout TTL vs 1s Page TTL surgical expiration (Table 1 Scenarios 1.1 & 1.4)
    checks.push(
      await check("rigorous-hs-ttl: clock-based 1s Layout TTL vs 1s Page TTL surgical expiration", async () => {
        const page = await browser.newPage();
        try {
          // Part A: 1s Layout TTL + 3600s Child Page (/rigorous/hs/ttl-layout)
          await page.goto(`${base}/rigorous/hs/ttl-layout`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await waitForText(page, "#hs-ttl-layout-seq", "100");
          await waitForText(page, "#hs-ttl-child-page-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hsTtlLayoutSeq: 280,
              hsTtlChildPageSeq: 999,
            });
          });

          await new Promise((r) => setTimeout(r, 1300));
          await page.reload({ waitUntil: "networkidle" });
          if ((await readText(page, "#hs-ttl-layout-seq")) !== "280") {
            await new Promise((r) => setTimeout(r, 250));
            await page.reload({ waitUntil: "networkidle" });
          }
          await waitForText(page, "#hs-ttl-layout-seq", "280");
          assert(
            (await readText(page, "#hs-ttl-child-page-seq")) === "100",
            "3600s child page must stay 100 when 1s layout TTL expires"
          );

          // Part B: 3600s L1 Layout + 1s Child Page TTL (/rigorous/hs/ttl-page)
          await page.goto(`${base}/rigorous/hs/ttl-page`, { waitUntil: "networkidle" });
          await waitForText(page, "#hs-l1-seq", "100");
          await waitForText(page, "#hs-ttl-page-only-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hsL1LayoutSeq: 999,
              hsTtlPageOnlySeq: 281,
            });
          });

          await new Promise((r) => setTimeout(r, 1300));
          await page.reload({ waitUntil: "networkidle" });
          if ((await readText(page, "#hs-ttl-page-only-seq")) !== "281") {
            await new Promise((r) => setTimeout(r, 250));
            await page.reload({ waitUntil: "networkidle" });
          }
          await waitForText(page, "#hs-ttl-page-only-seq", "281");
          assert(
            (await readText(page, "#hs-l1-seq")) === "100",
            "3600s L1 layout must stay 100 when 1s child page TTL expires"
          );

          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return "1s layout TTL=280 (child=100) · 1s page TTL=281 (L1=100)";
        } finally {
          await page.close();
        }
      })
    );

    // Check 27: Deep Stress #5 — Wildcard refreshSlot("*", { fresh: true }), layout banner slot & static-host 1s slot TTL
    checks.push(
      await check("rigorous-cache-slot-advanced: wildcard refreshSlot('*', { fresh: true }) & static-host 1s slot TTL", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/cache-slot`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-banner");
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-alpha");
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-beta");
            }
          });
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#cs-layout-host-seq", "100");
          await waitForText(page, "#cs-dynamic-host-seq", "100");
          await waitForText(page, "#cs-banner-seq", "100");
          await waitForText(page, "#cs-alpha-seq", "100");
          await waitForText(page, "#cs-beta-seq", "100");

          await page.click("#cs-layout-client-btn");
          await page.click("#cs-page-client-btn");
          await waitForText(page, "#cs-layout-client-count", "1");
          await waitForText(page, "#cs-page-client-count", "1");

          // Mutate dynamic host counters (999) + slot counters (301, 302, 303) and trigger wildcard slot refresh
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              csLayoutHostSeq: 999,
              csDynamicHostSeq: 999,
              csBannerSeq: 301,
              csAlphaSeq: 302,
              csBetaSeq: 303,
            });
          });
          await page.click("#btn-refresh-all-slots");
          await waitForText(page, "#cs-banner-seq", "301");
          await waitForText(page, "#cs-alpha-seq", "302");
          await waitForText(page, "#cs-beta-seq", "303");

          const layoutHostAfterWildcard = await readText(page, "#cs-layout-host-seq");
          const pageHostAfterWildcard = await readText(page, "#cs-dynamic-host-seq");
          assert(
            layoutHostAfterWildcard === "100" && pageHostAfterWildcard === "100",
            `wildcard refreshSlot('*', { fresh: true }) must NOT re-execute host layout or host page (got layout=${layoutHostAfterWildcard}, page=${pageHostAfterWildcard})`
          );
          assert((await readText(page, "#cs-layout-client-count")) === "1", "layout client state preserved");
          assert((await readText(page, "#cs-page-client-count")) === "1", "page client state preserved");

          // Part B: /rigorous/cache-slot/static-host (1s slot TTL inside 3600s static host page)
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await page.goto(`${base}/rigorous/cache-slot/static-host`, { waitUntil: "networkidle" });
          await waitForText(page, "#cs-static-host-seq", "100");
          await waitForText(page, "#cs-static-slot-seq", "100");
          await waitForText(page, "#cs-static-fast-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              csStaticHostSeq: 999,
              csStaticSlotSeq: 999,
              csStaticFastSeq: 305,
            });
          });

          await new Promise((r) => setTimeout(r, 1300));
          await page.reload({ waitUntil: "networkidle" });
          if ((await readText(page, "#cs-static-fast-seq")) !== "305") {
            await new Promise((r) => setTimeout(r, 250));
            await page.reload({ waitUntil: "networkidle" });
          }
          await waitForText(page, "#cs-static-fast-seq", "305");
          assert((await readText(page, "#cs-static-host-seq")) === "100", "3600s static host page must stay 100");
          assert((await readText(page, "#cs-static-slot-seq")) === "100", "3600s sibling slot must stay 100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-banner");
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-alpha");
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-beta");
            }
          });
          return "wildcard refreshSlot('*')=301/302/303 (hosts=100) · static-host 1s slot=305 (host=100)";
        } finally {
          await page.close();
        }
      })
    );

    // Check 28: Deep Stress #6 — Concurrency stampede protection (6 simultaneous cold-miss requests execute 150ms slot once)
    checks.push(
      await check("rigorous-cache-slot-stampede: 6 concurrent cold-miss requests coalesce into 1 slot execution", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/cache-slot`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          const execCount = await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              csStampedeExecCount: 0,
              csStampedeDelayMs: 150,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-stampede");
            await Promise.all(
              Array.from({ length: 6 }, () =>
                fetch("/rigorous/cache-slot", { cache: "no-store" }).then((r) => r.text())
              )
            );
            const s = await window.__BENCH_RIGOROUS__.getState();
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-stampede");
            }
            return s.csStampedeExecCount;
          });

          assert(
            execCount === 1,
            `expected stampede protection to execute cold 150ms slot exactly once across 6 concurrent requests, got ${execCount}`
          );
          return `6 concurrent cold requests -> ${execCount} slot execution`;
        } finally {
          await page.close();
        }
      })
    );

    // Check 29: Deep Stress #7 — Out-of-order Last-Write-Wins (LWW) concurrency race on slot refresh
    checks.push(
      await check("rigorous-hs-cache-slot-lww: out-of-order concurrency race (250ms slow vs 10ms fast slot refresh)", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/hs-cache-slot`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-page-a-slot");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#hscs-page-a-slot-seq", "100");

          // Fire Request #1 (slow 250ms, seq=401, label="stale-slow") then 50ms later Request #2 (fast 10ms, seq=402, label="fresh-fast")
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hscsPageASlotSeq: 401,
              hscsPageASlotLabel: "stale-slow",
              hscsPageASlotDelayMs: 250,
            });
            // Do not await Request #1 before firing Request #2
            const p1 = Promise.resolve(window.__BENCH_RIGOROUS__.refreshSlot("hscs-page-a-slot", true));
            await new Promise((r) => setTimeout(r, 50));

            await window.__BENCH_RIGOROUS__.mutateState({
              hscsPageASlotSeq: 402,
              hscsPageASlotLabel: "fresh-fast",
              hscsPageASlotDelayMs: 10,
            });
            const p2 = Promise.resolve(window.__BENCH_RIGOROUS__.refreshSlot("hscs-page-a-slot", true));
            await Promise.allSettled([p1, p2]);
            await new Promise((r) => setTimeout(r, 400));
          });

          const domSeq = await readText(page, "#hscs-page-a-slot-seq");
          const domLabel = await readText(page, "#hscs-page-a-slot-label");
          assert(
            domSeq === "402" && domLabel === "fresh-fast",
            `LWW race failed in DOM: late slow request (401/stale-slow) overwrote fast request (402/fresh-fast); got seq=${domSeq} label=${domLabel}`
          );

          // Reload to verify server-side slot cache also retained 402/fresh-fast
          await page.reload({ waitUntil: "networkidle" });
          const reloadedSeq = await readText(page, "#hscs-page-a-slot-seq");
          const reloadedLabel = await readText(page, "#hscs-page-a-slot-label");
          assert(
            reloadedSeq === "402" && reloadedLabel === "fresh-fast",
            `LWW race failed in server cache: got seq=${reloadedSeq} label=${reloadedLabel}`
          );

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-page-a-slot");
            }
          });
          return "LWW race won by Request #2 (402/fresh-fast) in both DOM and server cache";
        } finally {
          await page.close();
        }
      })
    );

    // Check 30: Deep Stress #8 — 1s PPR layout/page clock TTLs + surgical static-shell slot revalidateTag across PPR & static children
    checks.push(
      await check("rigorous-hs-ppr-ttl & triple-shell-slot: 1s PPR clock TTLs + surgical static-shell slot revalidateTag", async () => {
        const page = await browser.newPage();
        try {
          // Part A: 1s PPR Layout TTL + 3600s PPR Child Page (/rigorous/hs-ppr/ttl-ppr)
          await page.goto(`${base}/rigorous/hs-ppr/ttl-ppr`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await waitForText(page, "#hsppr-ttl-layout-shell-seq", "100");
          await waitForText(page, "#hsppr-ttl-child-shell-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hspprTtlLayoutShellSeq: 330,
              hspprTtlChildShellSeq: 999,
            });
          });
          await new Promise((r) => setTimeout(r, 1300));
          await page.reload({ waitUntil: "networkidle" });
          if ((await readText(page, "#hsppr-ttl-layout-shell-seq")) !== "330") {
            await new Promise((r) => setTimeout(r, 250));
            await page.reload({ waitUntil: "networkidle" });
          }
          await waitForText(page, "#hsppr-ttl-layout-shell-seq", "330");
          assert(
            (await readText(page, "#hsppr-ttl-child-shell-seq")) === "100",
            "3600s PPR child shell must stay 100 when 1s PPR layout TTL expires"
          );

          // Part B: 3600s PPR L1 Layout + 1s PPR Page TTL (/rigorous/hs-ppr/page-ttl-ppr)
          await page.goto(`${base}/rigorous/hs-ppr/page-ttl-ppr`, { waitUntil: "networkidle" });
          await waitForText(page, "#hsppr-l1-shell-seq", "100");
          await waitForText(page, "#hsppr-page-ttl-shell-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hspprL1ShellSeq: 999,
              hspprPageTtlShellSeq: 331,
            });
          });
          await new Promise((r) => setTimeout(r, 1300));
          await page.reload({ waitUntil: "networkidle" });
          if ((await readText(page, "#hsppr-page-ttl-shell-seq")) !== "331") {
            await new Promise((r) => setTimeout(r, 250));
            await page.reload({ waitUntil: "networkidle" });
          }
          await waitForText(page, "#hsppr-page-ttl-shell-seq", "331");
          assert(
            (await readText(page, "#hsppr-l1-shell-seq")) === "100",
            "3600s PPR L1 layout shell must stay 100 when 1s PPR page TTL expires"
          );

          // Part C: Surgical revalidateTag on static-shell slots in Triple Synergy without re-executing layout.tsx or page.tsx
          await page.goto(`${base}/rigorous/triple`, { waitUntil: "networkidle" });
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await waitForText(page, "#ts-l1-shell-seq", "100");
          await waitForText(page, "#ts-layout-shell-slot-seq", "100");
          await waitForText(page, "#ts-ppr-a-shell-seq", "100");
          await waitForText(page, "#ts-ppr-a-shell-slot-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              tsL1ShellSeq: 999,
              tsPprAShellSeq: 999,
              tsStaticBHostSeq: 999,
              tsLayoutShellSlotSeq: 340,
              tsPprAShellSlotSeq: 341,
              tsStaticBSlotSeq: 342,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-layout-shell-slot");
            await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-ppr-a-shell-slot");
            await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-static-b-slot");
          });

          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#ts-layout-shell-slot-seq", "340");
          await waitForText(page, "#ts-ppr-a-shell-slot-seq", "341");
          assert((await readText(page, "#ts-l1-shell-seq")) === "100", "L1 PPR shell must stay 100 on slot-only revalidateTag");
          assert((await readText(page, "#ts-ppr-a-shell-seq")) === "100", "Page A PPR shell must stay 100 on slot-only revalidateTag");

          await page.goto(`${base}/rigorous/triple/static-b`, { waitUntil: "networkidle" });
          await waitForText(page, "#ts-layout-shell-slot-seq", "340");
          await waitForText(page, "#ts-static-b-slot-seq", "342");
          assert((await readText(page, "#ts-l1-shell-seq")) === "100", "L1 shell on Static B must stay 100");
          assert((await readText(page, "#ts-static-b-host-seq")) === "100", "Static B host page must stay 100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-layout-shell-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-ppr-a-shell-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-static-b-slot");
            }
          });
          return "PPR TTLs (330/331) · shell slots=340/341/342 (hosts=100)";
        } finally {
          await page.close();
        }
      })
    );

    // Check 31: Deep Stress #9 — Unmounted sibling slot refresh on static Page B while viewing Page A + soft-nav back
    checks.push(
      await check("rigorous-hs-cache-slot-unmounted: refreshSlot for static Page B while unmounted on Page A + soft-nav back", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/hs-cache-slot/page-b`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-page-b-slot");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#hscs-page-b-host-seq", "100");
          await waitForText(page, "#hscs-page-b-slot-seq", "100");

          // Soft-navigate Page B -> Page A -> Page B -> Page A so static Page B (revalidate=3600) is warm in client pageCache
          await page.click("#nav-hscs-page-a");
          await waitForText(page, "#hscs-page-a-host-seq", "100");
          await page.click("#nav-hscs-page-b");
          await waitForText(page, "#hscs-page-b-host-seq", "100");
          await page.click("#nav-hscs-page-a");
          await waitForText(page, "#hscs-page-a-host-seq", "100");

          // While viewing Page A, mutate static Page B's slot to 410 (and poison Page B host to 999) and refresh Page B's unmounted slot
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hscsPageBHostSeq: 999,
              hscsPageBSlotSeq: 410,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("hscs-tag-page-b-slot", true);
          });

          // Soft-navigate back to static Page B: must reuse client pageCache (0 page RSC fetches) while applying slotOverrideCache (410)
          let pageRscRequestsOnReturn = 0;
          const onReturnReq = (req) => {
            const u = req.url();
            if (u.includes("____rsc_page____") || u.includes("_rsc=")) {
              pageRscRequestsOnReturn += 1;
            }
          };
          page.on("request", onReturnReq);
          await page.click("#nav-hscs-page-b");
          await waitForText(page, "#hscs-page-b-slot-seq", "410");
          page.off("request", onReturnReq);

          const pageBHostAfterReturn = await readText(page, "#hscs-page-b-host-seq");
          assert(
            pageBHostAfterReturn === "100" && pageRscRequestsOnReturn === 0,
            `expected static Page B to be served from client pageCache with 0 page RSC fetches (host=100) + slotOverride=410, got host=${pageBHostAfterReturn} pageRscReqs=${pageRscRequestsOnReturn}`
          );

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-page-b-slot");
            }
          });
          return "unmounted slot refreshed on Page A -> 410 on static Page B (host=100, 0 page RSC fetches)";
        } finally {
          await page.close();
        }
      })
    );

    // Check 32: Deep Stress #10 — slotOverrideCache shadowing guard after refreshSlot followed by revalidateTag + router.refresh()
    checks.push(
      await check("rigorous-hs-cache-slot-shadow-guard: slotOverrideCache yields to newer server children on router.refresh()", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/hs-cache-slot`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-page-a-slot");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#hscs-page-a-slot-seq", "100");

          await page.click("#hscs-page-a-slot-widget-btn");
          await waitForText(page, "#hscs-page-a-slot-widget-count", "1");
          const widgetMount = await readText(page, "#hscs-page-a-slot-widget-mount");

          // 1. Client refreshSlot sets slotOverrideCache to 420
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ hscsPageASlotSeq: 420 });
            await window.__BENCH_RIGOROUS__.refreshSlot("hscs-page-a-slot", true);
          });
          await waitForText(page, "#hscs-page-a-slot-seq", "420");
          assert((await readText(page, "#hscs-page-a-slot-widget-count")) === "1", "widget state preserved after refreshSlot");

          // 2. Server revalidateTag + router.refresh() delivers 421; slotOverrideCache (420) must NOT shadow 421
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hscsPageAHostSeq: 100,
              hscsPageASlotSeq: 421,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-page-a-slot");
            window.__BENCH_RIGOROUS__.refreshPage();
          });
          await waitForText(page, "#hscs-page-a-slot-seq", "421");
          assert((await readText(page, "#hscs-page-a-slot-widget-mount")) === widgetMount, "widget mount preserved");
          assert((await readText(page, "#hscs-page-a-slot-widget-count")) === "1", "widget state preserved after router.refresh()");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-page-a-slot");
            }
          });
          return "slotOverride (420) yielded to router.refresh() (421) · widget state=1 intact";
        } finally {
          await page.close();
        }
      })
    );

    // Check 33: Deep Stress #11 — Tag-only <DinouCacheSlot tags={["cs-tag-only"]}> (no id prop) live refreshSlot & revalidateTag
    checks.push(
      await check("rigorous-cache-slot-tagonly: tag-only slot (no id prop) live refreshSlot & revalidateTag", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/cache-slot`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-only");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cs-tagonly-seq", "100");
          await waitForText(page, "#cs-dynamic-host-seq", "100");

          // 1. Live client refreshSlot("cs-tag-only", { fresh: true }) without re-executing dynamic host page
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              csDynamicHostSeq: 999,
              csTagOnlySeq: 430,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cs-tag-only", true);
          });
          await waitForText(page, "#cs-tagonly-seq", "430");
          const hostAfterTagOnlyRefresh = await readText(page, "#cs-dynamic-host-seq");
          assert(
            hostAfterTagOnlyRefresh === "100",
            `tag-only refreshSlot must NOT re-execute dynamic host page (expected 100, got ${hostAfterTagOnlyRefresh})`
          );

          // 2. Server revalidateTag("cs-tag-only") + reload
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              csDynamicHostSeq: 100,
              csTagOnlySeq: 431,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-only");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cs-tagonly-seq", "431");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-only");
            }
          });
          return "tag-only slot refreshSlot=430 (host=100) · revalidateTag=431";
        } finally {
          await page.close();
        }
      })
    );

    // Check 34: Deep Stress #12 — Multi-level ancestor L1 revalidateLayout cascade (L1 -> L2 -> Nested PPR & Static children)
    checks.push(
      await check("rigorous-triple-cascade: ancestor L1 revalidateLayout cascades through L2 to nested PPR & static children", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/triple/nested`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await waitForText(page, "#ts-l1-shell-seq", "100");
          await waitForText(page, "#ts-l2-shell-seq", "100");
          await waitForText(page, "#ts-nested-layout-slot-seq", "100");
          await waitForText(page, "#ts-nested-ppr-shell-seq", "100");

          // Bump ancestor L1 to 440 while poisoning L1 slot, L2 slot, nested PPR page, and nested Static page to 999
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              tsL1ShellSeq: 440,
              tsLayoutShellSlotSeq: 999,
              tsNestedLayoutSlotSeq: 999,
              tsNestedPprShellSeq: 999,
              tsNestedStaticHostSeq: 999,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/triple");
          });

          // 1. Reload nested PPR child (/rigorous/triple/nested)
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#ts-l1-shell-seq", "440");
          assert((await readText(page, "#ts-layout-shell-slot-seq")) === "100", "L1 slot must stay 100");
          assert((await readText(page, "#ts-nested-layout-slot-seq")) === "100", "L2 slot must stay 100");
          assert((await readText(page, "#ts-nested-ppr-shell-seq")) === "100", "nested PPR child shell must stay 100");

          // 2. Visit nested Static child (/rigorous/triple/nested/static-child)
          await page.goto(`${base}/rigorous/triple/nested/static-child`, { waitUntil: "networkidle" });
          await waitForText(page, "#ts-l1-shell-seq", "440");
          assert((await readText(page, "#ts-nested-layout-slot-seq")) === "100", "L2 slot on static-child must stay 100");
          assert(
            (await readText(page, "#ts-nested-static-host-seq")) === "100",
            "nested static-child host page must stay 100"
          );

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/triple");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/triple/nested");
            }
          });
          return "L1=440 cascaded through L2 to nested PPR (100) & nested static-child (100)";
        } finally {
          await page.close();
        }
      })
    );

    // Check 35: Deep Stress #13 — Simultaneous Promise.all([revalidateLayout, revalidatePage]) serialization + 0 hydration errors
    checks.push(
      await check("rigorous-hs-concurrent-reval: simultaneous revalidateLayout + revalidatePage serialization & F5 hydration", async () => {
        const page = await browser.newPage();
        const hydrationErrors = [];
        page.on("console", (msg) => {
          if (msg.type() === "error" && /hydrat|418|425/i.test(msg.text())) {
            hydrationErrors.push(msg.text());
          }
        });
        page.on("pageerror", (err) => {
          if (/hydrat|418|425/i.test(err.message)) {
            hydrationErrors.push(err.message);
          }
        });
        try {
          await page.goto(`${base}/rigorous/hs/sibling-b`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hsL1LayoutSeq: 450,
              hsSiblingBSeq: 451,
            });
            await Promise.all([
              window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/hs"),
              window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/hs/sibling-b"),
            ]);
          });

          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#hs-l1-seq", "450");
          await waitForText(page, "#hs-sibling-b-seq", "451");
          assert(hydrationErrors.length === 0, `hydration errors: ${hydrationErrors.join("; ")}`);

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/hs");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/hs/sibling-b");
            }
          });
          return "concurrent revalidateLayout(450) + revalidatePage(451) aligned · 0 hydration errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 36: Deep Stress #14 — Lazy index.html regeneration & 0 hydration errors on hard reload / direct URL access for co-located page & descendant pages after revalidateLayout
    checks.push(
      await check("rigorous-hs-lazy-html-hydration: revalidateLayout lazy index.html recomposition & 0 hydration errors on co-located & child pages (hard nav)", async () => {
        const page = await browser.newPage();
        const hydrationErrors = [];
        page.on("console", (msg) => {
          const text = msg.text();
          if (
            (msg.type() === "error" || msg.type() === "warning") &&
            (/hydrat|did not match|server rendered html|react\.dev\/errors\/(418|425)/i.test(text))
          ) {
            hydrationErrors.push(text);
          }
        });
        page.on("pageerror", (err) => {
          if (/hydrat|418|425/i.test(err.message)) {
            hydrationErrors.push(err.message);
          }
        });
        try {
          await page.goto(`${base}/rigorous/hs`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await waitForText(page, "#hs-l1-seq", "100");
          await waitForText(page, "#hs-index-seq", "100");

          // Part 1: Revalidate L1 layout (/rigorous/hs) to 460 while poisoning co-located index page (999), direct child sibling-a (999), L2 co-located page-1 (999), and deep child page-2 (999)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hsL1LayoutSeq: 460,
              hsL1PropsSeq: 460,
              hsIndexPageSeq: 999,
              hsIndexPropsSeq: 999,
              hsSiblingASeq: 999,
              hsNestedPage1Seq: 999,
              hsNestedPage2Seq: 999,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/hs");
          });

          // 1A. Hard reload on co-located page (/rigorous/hs next to /rigorous/hs/layout.tsx)
          const resColocatedL1 = await page.reload({ waitUntil: "networkidle" });
          const htmlColocatedL1 = await resColocatedL1.text();
          assert(
            htmlColocatedL1.includes("460") && !htmlColocatedL1.includes(">999<"),
            "co-located /rigorous/hs SSR HTML must contain updated L1=460 and cached page=100"
          );
          await waitForText(page, "#hs-l1-seq", "460");
          assert((await readText(page, "#hs-index-seq")) === "100", "co-located index page must stay 100");
          assert((await readText(page, "#hs-index-props-seq")) === "100", "co-located index props must stay 100");

          // 1B. Direct hard URL navigation (page.goto) to direct child page (/rigorous/hs/sibling-a)
          const resSiblingA = await page.goto(`${base}/rigorous/hs/sibling-a`, { waitUntil: "networkidle" });
          const htmlSiblingA = await resSiblingA.text();
          assert(
            htmlSiblingA.includes("460") && !htmlSiblingA.includes(">999<"),
            "direct child /rigorous/hs/sibling-a SSR HTML must lazily recompose L1=460 with cached sibling-a=100"
          );
          await waitForText(page, "#hs-l1-seq", "460");
          assert((await readText(page, "#hs-sibling-a-seq")) === "100", "direct child sibling-a must stay 100");

          // 1C. Direct hard URL navigation (page.goto) to child route with L2 layout + co-located page (/rigorous/hs/nested)
          const resNestedP1 = await page.goto(`${base}/rigorous/hs/nested`, { waitUntil: "networkidle" });
          const htmlNestedP1 = await resNestedP1.text();
          assert(
            htmlNestedP1.includes("460") && !htmlNestedP1.includes(">999<"),
            "child /rigorous/hs/nested SSR HTML must lazily recompose L1=460 with cached L2=100 & page1=100"
          );
          await waitForText(page, "#hs-l1-seq", "460");
          assert((await readText(page, "#hs-l2-seq")) === "100", "L2 layout must stay 100");
          assert((await readText(page, "#hs-nested-page1-seq")) === "100", "nested co-located page-1 must stay 100");

          // 1D. Direct hard URL navigation (page.goto) to deep child page (/rigorous/hs/nested/page-2)
          const resNestedP2 = await page.goto(`${base}/rigorous/hs/nested/page-2`, { waitUntil: "networkidle" });
          const htmlNestedP2 = await resNestedP2.text();
          assert(
            htmlNestedP2.includes("460") && !htmlNestedP2.includes(">999<"),
            "deep child /rigorous/hs/nested/page-2 SSR HTML must lazily recompose L1=460 with cached L2=100 & page2=100"
          );
          await waitForText(page, "#hs-l1-seq", "460");
          assert((await readText(page, "#hs-l2-seq")) === "100", "L2 layout on page-2 must stay 100");
          assert((await readText(page, "#hs-nested-page2-seq")) === "100", "deep child page-2 must stay 100");

          // Part 2: Revalidate nested L2 layout (/rigorous/hs/nested) to 461 while poisoning co-located & child pages (999)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hsL2Seq: 461,
              hsIndexPageSeq: 999,
              hsNestedPage1Seq: 999,
              hsNestedPage2Seq: 999,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/hs/nested");
          });

          // 2A. Hard reload on deep child page (/rigorous/hs/nested/page-2)
          const resNestedP2AfterL2 = await page.reload({ waitUntil: "networkidle" });
          const htmlNestedP2AfterL2 = await resNestedP2AfterL2.text();
          assert(
            htmlNestedP2AfterL2.includes("461") && !htmlNestedP2AfterL2.includes(">999<"),
            "deep child /rigorous/hs/nested/page-2 SSR HTML must lazily recompose L2=461 with cached L1=460 & page2=100"
          );
          await waitForText(page, "#hs-l1-seq", "460");
          await waitForText(page, "#hs-l2-seq", "461");
          assert((await readText(page, "#hs-nested-page2-seq")) === "100", "deep child page-2 must stay 100 after L2 reval");

          // 2B. Direct hard URL navigation (page.goto) to co-located L2 page (/rigorous/hs/nested)
          const resNestedP1AfterL2 = await page.goto(`${base}/rigorous/hs/nested`, { waitUntil: "networkidle" });
          const htmlNestedP1AfterL2 = await resNestedP1AfterL2.text();
          assert(
            htmlNestedP1AfterL2.includes("461") && !htmlNestedP1AfterL2.includes(">999<"),
            "co-located /rigorous/hs/nested SSR HTML must lazily recompose L2=461 with cached L1=460 & page1=100"
          );
          await waitForText(page, "#hs-l1-seq", "460");
          await waitForText(page, "#hs-l2-seq", "461");
          assert((await readText(page, "#hs-nested-page1-seq")) === "100", "co-located L2 page-1 must stay 100 after L2 reval");

          assert(
            hydrationErrors.length === 0,
            `expected 0 hydration errors across co-located & child hard navigations, got: ${hydrationErrors.join("; ")}`
          );

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/hs");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/hs/nested");
            }
          });
          return "co-located (/rigorous/hs, /nested) & child (/nested/page-2) lazy HTML recomposed (L1=460, L2=461, pages=100) · 0 hydration errors";
        } finally {
          await page.close();
        }
      })
    );

    const attachHydrationErrors = (page) => {
      const errs = [];
      page.on("console", (msg) => {
        const text = msg.text();
        if (
          (msg.type() === "error" || msg.type() === "warning") &&
          /hydrat|did not match|server rendered html|react\.dev\/errors\/(418|425)/i.test(text)
        ) {
          errs.push(text);
        }
      });
      page.on("pageerror", (err) => {
        if (/hydrat|418|425/i.test(err.message)) errs.push(err.message);
      });
      return errs;
    };

    const attachStrictPageGuards = (page, { allowErrorBoundary = false } = {}) => {
      const hydrationErrors = [];
      const routerWarnings = [];
      const pageErrors = [];
      page.on("console", (msg) => {
        const text = msg.text();
        if (msg.type() === "error" || msg.type() === "warning") {
          if (/hydrat|didn't match|did not match|server rendered html|418|419|422|423|425/i.test(text)) {
            hydrationErrors.push(text);
          }
          if (/navigate called outside Router/i.test(text)) {
            routerWarnings.push(text);
          }
        }
      });
      page.on("pageerror", (err) => {
        const msg = err?.message || String(err);
        if (/hydrat|didn't match|did not match|418|419|422|423|425/i.test(msg)) {
          hydrationErrors.push(msg);
        } else if (!allowErrorBoundary) {
          pageErrors.push(msg);
        }
      });
      return {
        hydrationErrors,
        routerWarnings,
        pageErrors,
        assertClean(label = "") {
          const pfx = label ? `[${label}] ` : "";
          assert(hydrationErrors.length === 0, `${pfx}hydration errors: ${hydrationErrors.join("; ")}`);
          assert(routerWarnings.length === 0, `${pfx}router warnings: ${routerWarnings.join("; ")}`);
          assert(pageErrors.length === 0, `${pfx}uncaught pageerrors: ${pageErrors.join("; ")}`);
        },
      };
    };

    // Check 37: Pure HS (Axis X) — Asymmetric Dynamic Layout (revalidate=0) + Static Page (3600s) & revalidatePath
    checks.push(
      await check("rigorous-hs-asymmetric: dynamic layout (revalidate=0) + static page (3600s) isolation & revalidatePath", async () => {
        const page = await browser.newPage();
        const hydrationErrors = attachHydrationErrors(page);
        try {
          await page.goto(`${base}/rigorous/hs/dyn-layout-static-page`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/hs/dyn-layout-static-page");
            }
          });
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#hs-l1-seq", "100");
          await waitForText(page, "#hs-asym-dyn-layout-seq", "100");
          await waitForText(page, "#hs-asym-static-page-seq", "100");

          // 1. Mutate dynamic layout to 510 while poisoning L1 (999) and static child page (999)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hsL1LayoutSeq: 999,
              hsAsymDynLayoutSeq: 510,
              hsAsymStaticPageSeq: 999,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#hs-asym-dyn-layout-seq", "510");
          assert((await readText(page, "#hs-l1-seq")) === "100", "L1 static layout must stay 100");
          assert(
            (await readText(page, "#hs-asym-static-page-seq")) === "100",
            "static child page (3600s) must stay cached at 100 under dynamic layout"
          );

          // 2. Surgically revalidatePage on the static child page -> updates to 511 while dynamic layout stays fresh (512)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hsL1LayoutSeq: 999,
              hsAsymDynLayoutSeq: 512,
              hsAsymStaticPageSeq: 511,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/hs/dyn-layout-static-page");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#hs-asym-dyn-layout-seq", "512");
          await waitForText(page, "#hs-asym-static-page-seq", "511");
          assert((await readText(page, "#hs-l1-seq")) === "100", "L1 layout must stay 100 on child revalidatePage");

          // 3. revalidatePath("/rigorous/hs") invalidates BOTH L1 layout and co-located index page together
          await page.goto(`${base}/rigorous/hs`, { waitUntil: "networkidle" });
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hsL1LayoutSeq: 513,
              hsIndexPageSeq: 514,
            });
            await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/hs");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#hs-l1-seq", "513");
          await waitForText(page, "#hs-index-seq", "514");
          assert(hydrationErrors.length === 0, `hydration errors: ${hydrationErrors.join("; ")}`);

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/hs");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/hs/dyn-layout-static-page");
            }
          });
          return "dynLayout=510/512 + staticPage=100->511 · revalidatePath(513/514) · 0 hydration errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 38: Pure Vertical (Axis Y) — Bidirectional Nested Slots (Invalidate Outer -> Inner stays 100) + Dynamic-Host 1s Slot TTL
    checks.push(
      await check("rigorous-cache-slot-bidirectional: outer slot invalidation preserves inner slot + dynamic-host 1s slot TTL", async () => {
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/cache-slot`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-nested-outer");
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-nested-inner");
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-alpha");
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-fast");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cs-nested-outer-seq", "100");
          await waitForText(page, "#cs-nested-inner-seq", "100");
          await waitForText(page, "#cs-fast-seq", "100");

          // Part A: Invalidate ONLY outer nested slot while poisoning inner nested slot (999)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              csNestedOuterSeq: 520,
              csNestedInnerSeq: 999,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-nested-outer");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cs-nested-outer-seq", "520");
          assert(
            (await readText(page, "#cs-nested-inner-seq")) === "100",
            "inner nested slot must remain cached at 100 when only outer nested slot is invalidated"
          );

          // Part B: Dynamic-host 1s slot TTL (#cs-fast-seq) expires naturally while 3600s sibling (#cs-alpha-seq) stays 100
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              csAlphaSeq: 999,
              csFastSeq: 521,
            });
          });
          await new Promise((r) => setTimeout(r, 1300));
          await page.reload({ waitUntil: "networkidle" });
          if ((await readText(page, "#cs-fast-seq")) !== "521") {
            await new Promise((r) => setTimeout(r, 250));
            await page.reload({ waitUntil: "networkidle" });
          }
          await waitForText(page, "#cs-fast-seq", "521");
          assert((await readText(page, "#cs-alpha-seq")) === "100", "3600s alpha slot must stay 100 when 1s fast slot expires");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-nested-outer");
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-nested-inner");
              await window.__BENCH_RIGOROUS__.revalidateTag("cs-tag-fast");
            }
          });
          return "outer=520 preserved inner=100 · dynamic-host 1s slot=521 (alpha=100)";
        } finally {
          await page.close();
        }
      })
    );

    // Check 39: Pure PPR (Axis Z) — Shell + Collapsed Static Suspense Freeze vs Mutated Dynamic Holes (cookie/query/nested/memo/client widget) + 1s PPR Shell TTL
    checks.push(
      await check("rigorous-ppr-deep: shell & noDynamic() collapsed Suspense freeze vs dynamic holes (cookie/query/widget) + 1s shell TTL", async () => {
        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        const hydrationErrors = attachHydrationErrors(page);
        try {
          await page.goto(`${base}/rigorous/ppr`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#ppr-rig-shell-seq", "100");
          await waitForText(page, "#ppr-rig-static-suspense-seq", "100");
          await waitForText(page, "#ppr-outer-static-val", "100");

          // Poison static shell + both collapsed static Suspense boundaries; bump all dynamic holes
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              pprShellSeq: 999,
              pprStaticSuspenseSeq: 999,
              pprOuterStaticSeq: 999,
              pprHoleCookieSeq: 530,
              pprHoleQuerySeq: 531,
              pprHoleClientSeq: 532,
              pprInnerDynamicSeq: 533,
              pprOuterDynamicSeq: 534,
              pprDeepInnerSeq: 535,
              pprMemoHoleSeq: 536,
            });
          });
          await ctx.addCookies([{ name: "rig_user", value: "alice", url: base }]);
          await page.goto(`${base}/rigorous/ppr?theme=neon`, { waitUntil: "networkidle" });

          // Static shell and collapsed static Suspense boundaries MUST stay frozen at 100
          assert((await readText(page, "#ppr-rig-shell-seq")) === "100", "PPR static shell must stay frozen at 100");
          assert(
            (await readText(page, "#ppr-rig-static-suspense-seq")) === "100",
            "collapsed static Suspense (noDynamic / use cache) must stay frozen at 100"
          );
          assert(
            (await readText(page, "#ppr-outer-static-val")) === "100",
            "outer collapsed static Suspense must stay frozen at 100"
          );

          // All dynamic holes MUST stream fresh request-time values
          await waitForText(page, "#ppr-hole-cookie-user", "alice");
          await waitForText(page, "#ppr-hole-cookie-seq", "530");
          await waitForText(page, "#ppr-hole-query-theme", "neon");
          await waitForText(page, "#ppr-hole-query-seq", "531");
          await waitForText(page, "#ppr-hole-client-widget-token", "ppr-client-532");
          await waitForText(page, "#ppr-inner-dynamic-val", "533");
          await waitForText(page, "#ppr-outer-dynamic-val", "534");
          await waitForText(page, "#ppr-deep-inner-val", "535");
          await waitForText(page, "#ppr-hole-memo-val", "536");

          // Client widget inside streamed dynamic hole must hydrate and remain interactive
          await page.click("#ppr-hole-client-widget-btn");
          await waitForText(page, "#ppr-hole-client-widget-count", "1");

          // Part B: 1s PPR Shell TTL (/rigorous/ppr/ttl-shell)
          const ttlPage = await ctx.newPage();
          const ttlHydrationErrors = attachHydrationErrors(ttlPage);
          try {
            await ttlPage.goto(`${base}/rigorous/ppr/ttl-shell`, { waitUntil: "networkidle" });
            await waitForText(ttlPage, "#ppr-ttl-shell-seq", "100");
            await page.evaluate(async () => {
              await window.__BENCH_RIGOROUS__.mutateState({
                pprTtlShellSeq: 538,
                pprTtlHoleSeq: 539,
              });
            });
            await new Promise((r) => setTimeout(r, 1300));
            await ttlPage.reload({ waitUntil: "networkidle" });
            if ((await readText(ttlPage, "#ppr-ttl-shell-seq")) !== "538") {
              await new Promise((r) => setTimeout(r, 250));
              await ttlPage.reload({ waitUntil: "networkidle" });
            }
            await waitForText(ttlPage, "#ppr-ttl-shell-seq", "538");
            await waitForText(ttlPage, "#ppr-ttl-hole-seq", "539");
            assert(ttlHydrationErrors.length === 0, `ttl hydration errors: ${ttlHydrationErrors.join("; ")}`);
          } finally {
            await ttlPage.close();
          }
          assert(hydrationErrors.length === 0, `hydration errors: ${hydrationErrors.join("; ")}`);

          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return "shell & 2 static-Suspense frozen=100 · 7 dynamic holes + cookie=alice + widget interactive + 1s TTL shell=538";
        } finally {
          await ctx.close();
        }
      })
    );

    // Check 40: Per-Segment Mixed-PPR Chain (Axis Z × Axis X) — L1(ppr=false) -> L2(ppr=true) -> Static Page(ppr=false) & PPR Leaf(ppr=true)
    checks.push(
      await check("rigorous-ppr-mixed-segments: per-segment PPR chains (false->true->false & false->true->true) + surgical L1 reval", async () => {
        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        const hydrationErrors = attachHydrationErrors(page);
        try {
          await ctx.addCookies([{ name: "mixed_user", value: "neo", url: base }]);
          await page.goto(`${base}/rigorous/ppr/mixed/l2-ppr`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/ppr/mixed");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/ppr/mixed/l2-ppr");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/ppr/mixed/l2-ppr");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/ppr/mixed/l2-ppr/ppr-leaf");
            }
          });
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#ppr-mixed-l1-seq", "100");
          await waitForText(page, "#ppr-mixed-l2-shell-seq", "100");
          await waitForText(page, "#ppr-mixed-l2-hole-seq", "100");
          await waitForText(page, "#ppr-mixed-l2-hole-user", "neo");
          await waitForText(page, "#ppr-mixed-static-page-seq", "100");

          // 1. Chain false -> true -> false: poison L1, L2 shell, Static leaf (999); bump L2 dynamic hole to 540 + cookie trinity
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              pprMixedL1Seq: 999,
              pprMixedL2ShellSeq: 999,
              pprMixedStaticPageSeq: 999,
              pprMixedL2HoleSeq: 540,
            });
          });
          await ctx.addCookies([{ name: "mixed_user", value: "trinity", url: base }]);
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#ppr-mixed-l2-hole-seq", "540");
          await waitForText(page, "#ppr-mixed-l2-hole-user", "trinity");
          assert((await readText(page, "#ppr-mixed-l1-seq")) === "100", "L1 static layout (ppr=false) must stay 100");
          assert((await readText(page, "#ppr-mixed-l2-shell-seq")) === "100", "L2 PPR shell (ppr=true) must stay 100");
          assert((await readText(page, "#ppr-mixed-static-page-seq")) === "100", "leaf static page (ppr=false) must stay 100");

          // 2. Surgically revalidate ONLY L1 static layout -> 541; L2 shell & static leaf stay 100, L2 hole still streams 540
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              pprMixedL1Seq: 541,
              pprMixedL2ShellSeq: 999,
              pprMixedStaticPageSeq: 999,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/ppr/mixed");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#ppr-mixed-l1-seq", "541");
          await waitForText(page, "#ppr-mixed-l2-hole-seq", "540");
          assert((await readText(page, "#ppr-mixed-l2-shell-seq")) === "100", "L2 PPR shell must stay 100 after L1 reval");
          assert((await readText(page, "#ppr-mixed-static-page-seq")) === "100", "static leaf must stay 100 after L1 reval");

          // 3. Chain false -> true -> true: /rigorous/ppr/mixed/l2-ppr/ppr-leaf?mode=hyper
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              pprMixedLeafShellSeq: 999,
              pprMixedLeafHoleSeq: 542,
              pprMixedL2HoleSeq: 543,
            });
          });
          await page.goto(`${base}/rigorous/ppr/mixed/l2-ppr/ppr-leaf?mode=hyper`, { waitUntil: "networkidle" });
          await waitForText(page, "#ppr-mixed-l1-seq", "541");
          await waitForText(page, "#ppr-mixed-l2-shell-seq", "100");
          await waitForText(page, "#ppr-mixed-l2-hole-seq", "543");
          await waitForText(page, "#ppr-mixed-leaf-shell-seq", "100");
          await waitForText(page, "#ppr-mixed-leaf-hole-seq", "542");
          await waitForText(page, "#ppr-mixed-leaf-hole-mode", "hyper");

          // 4. Verify explicit per-segment PPR on /rigorous/ppr/inherited (true -> true) & opt-out (true -> false) with real mutations
          await page.goto(`${base}/rigorous/ppr/inherited/opt-out`, { waitUntil: "networkidle" });
          await waitForText(page, "#ppr-optout-seq", "100");
          await page.goto(`${base}/rigorous/ppr/inherited`, { waitUntil: "networkidle" });
          await waitForText(page, "#ppr-inherited-layout-seq", "100");
          await waitForText(page, "#ppr-inherited-shell-seq", "100");
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              pprInheritedLayoutSeq: 999,
              pprInheritedShellSeq: 999,
              pprOptOutSeq: 999,
              pprInheritedHoleSeq: 544,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#ppr-inherited-hole-seq", "544");
          assert((await readText(page, "#ppr-inherited-layout-seq")) === "100", "inherited PPR layout must stay 100");
          assert((await readText(page, "#ppr-inherited-shell-seq")) === "100", "inherited PPR page shell must stay 100");

          await page.goto(`${base}/rigorous/ppr/inherited/opt-out`, { waitUntil: "networkidle" });
          assert((await readText(page, "#ppr-inherited-layout-seq")) === "100", "PPR layout on opt-out must stay 100");
          assert((await readText(page, "#ppr-optout-seq")) === "100", "opt-out static page (ppr=false) must stay 100");
          assert(hydrationErrors.length === 0, `hydration errors: ${hydrationErrors.join("; ")}`);

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/ppr/mixed");
            }
          });
          return "false->true->false (L1=541, L2hole=540/trinity, leaf=100) · false->true->true (543/542/hyper) · 0 hydration errors";
        } finally {
          await ctx.close();
        }
      })
    );

    // Check 41: Pairwise #1 Deep (PPR + Cache-Slot) — Shell Slot, Static-Suspense Slot, 1s Shell & Hole TTLs, Live refreshSlot + Cookie Sibling + F5 Hydration
    checks.push(
      await check("rigorous-ppr-cache-slot-deep: shell/static-susp slots, 1s shell & hole TTLs, live refreshSlot in PPR hole + F5 hydration", async () => {
        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        const hydrationErrors = attachHydrationErrors(page);
        try {
          await ctx.addCookies([
            { name: "syn_user", value: "bob", url: base },
            { name: "syn_session", value: "s-99", url: base },
          ]);
          await page.goto(`${base}/rigorous/ppr-cache-slot`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("syn-tag-shell-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("syn-tag-static-susp-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("syn-tag-hole-slot-a");
              await window.__BENCH_RIGOROUS__.revalidateTag("syn-tag-client-slot");
            }
          });
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#syn-shell-seq", "100");
          await waitForText(page, "#syn-shell-slot-seq", "100");
          await waitForText(page, "#syn-static-susp-seq", "100");
          await waitForText(page, "#syn-static-susp-slot-seq", "100");
          await waitForText(page, "#syn-hole1-user", "bob");
          await waitForText(page, "#syn-hole3-session", "s-99");

          // Part A: Surgical revalidateTag on static-shell slot & noDynamic() static-Suspense slot without touching shell or static-susp host
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              synShellSeq: 999,
              synStaticSuspSeq: 999,
              synShellSlotSeq: 550,
              synStaticSuspSlotSeq: 551,
              synHoleSlotNoCacheSeq: 552,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("syn-tag-shell-slot");
            await window.__BENCH_RIGOROUS__.revalidateTag("syn-tag-static-susp-slot");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#syn-shell-slot-seq", "550");
          await waitForText(page, "#syn-static-susp-slot-seq", "551");
          await waitForText(page, "#syn-hole-slot-nocache-seq", "552");
          assert((await readText(page, "#syn-shell-seq")) === "100", "PPR static shell must stay 100 on shell-slot revalidateTag");
          assert((await readText(page, "#syn-static-susp-seq")) === "100", "collapsed static Suspense host must stay 100");

          // Part B: 1s TTL slots inside BOTH PPR Static Shell (#syn-shell-ttl-slot) & PPR Dynamic Hole (#syn-hole-ttl-slot)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              synShellTtlSlotSeq: 553,
              synHoleTtlSlotSeq: 554,
              synHoleSlotASeq: 999,
            });
          });
          await new Promise((r) => setTimeout(r, 1300));
          await page.reload({ waitUntil: "networkidle" });
          if (
            (await readText(page, "#syn-shell-ttl-slot-seq")) !== "553" ||
            (await readText(page, "#syn-hole-ttl-slot-seq")) !== "554"
          ) {
            await new Promise((r) => setTimeout(r, 300));
            await page.reload({ waitUntil: "networkidle" });
          }
          await waitForText(page, "#syn-shell-ttl-slot-seq", "553");
          await waitForText(page, "#syn-hole-ttl-slot-seq", "554");
          assert((await readText(page, "#syn-hole-slot-a-seq")) === "100", "3600s hole slot A must stay 100");

          // Part C: Live refreshSlot("syn-client-slot", true) inside PPR dynamic hole #3 preserves shell & hole client widgets + server action ping + does NOT re-execute sibling hole host
          await page.click("#syn-shell-client-btn");
          await page.click("#syn-hole-client-widget-btn");
          await waitForText(page, "#syn-shell-client-count", "1");
          await waitForText(page, "#syn-hole-client-widget-count", "1");
          await page.click("#syn-hole-client-widget-ping");
          await page.waitForFunction(() =>
            (document.querySelector("#syn-hole-client-widget-pong")?.textContent ?? "").startsWith("pong:syn-hole-client-widget:")
          );
          const hole3HostBefore = await readText(page, "#syn-hole3-host-seq");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              synHole3HostSeq: 999,
              synClientSlotSeq: 555,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("syn-client-slot", true);
          });
          await waitForText(page, "#syn-client-slot-seq", "555");
          const hole3HostAfter = await readText(page, "#syn-hole3-host-seq");
          assert(
            hole3HostAfter === hole3HostBefore,
            `live refreshSlot inside PPR dynamic hole must NOT re-execute enclosing hole host (expected ${hole3HostBefore}, got ${hole3HostAfter})`
          );
          assert((await readText(page, "#syn-shell-client-count")) === "1", "PPR shell client state preserved");
          assert((await readText(page, "#syn-hole-client-widget-count")) === "1", "PPR hole widget state preserved");

          await new Promise((r) => setTimeout(r, 300));
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#syn-client-slot-seq", "555");
          await waitForText(page, "#syn-hole3-session", "s-99");
          assert(hydrationErrors.length === 0, `hydration errors: ${hydrationErrors.join("; ")}`);

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("syn-tag-shell-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("syn-tag-static-susp-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("syn-tag-client-slot");
            }
          });
          return "shellSlot=550 · staticSuspSlot=551 · 1s TTLs=553/554 · live hole refreshSlot=555 (host untouched) · 0 hydration errors";
        } finally {
          await ctx.close();
        }
      })
    );

    // Check 42: Pairwise #2 Deep (HS + Cache-Slot) — @sidebar Slot, L1 Nested Slots, L2 Layout & Nested Page Slots Live Isolation
    checks.push(
      await check("rigorous-hs-cache-slot-deep: @sidebar, L1 nested & L2 layout/page slots live refresh preserving L1/L2 state + F5", async () => {
        const page = await browser.newPage();
        const hydrationErrors = attachHydrationErrors(page);
        try {
          await page.goto(`${base}/rigorous/hs-cache-slot/nested`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-sidebar-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-l2-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-nested-page-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-l1-inner");
            }
          });
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#hscs-l1-host-seq", "100");
          await waitForText(page, "#hscs-sidebar-host-seq", "100");
          await waitForText(page, "#hscs-sidebar-slot-seq", "100");
          await waitForText(page, "#hscs-l1-outer-seq", "100");
          await waitForText(page, "#hscs-l1-inner-seq", "100");
          await waitForText(page, "#hscs-l2-host-seq", "100");
          await waitForText(page, "#hscs-l2-slot-seq", "100");
          await waitForText(page, "#hscs-nested-page-host-seq", "100");
          await waitForText(page, "#hscs-nested-page-slot-seq", "100");

          await page.click("#hscs-l1-client-btn");
          await page.click("#hscs-l2-client-btn");
          await waitForText(page, "#hscs-l1-client-count", "1");
          await waitForText(page, "#hscs-l2-client-count", "1");
          const l1Mount = await readText(page, "#hscs-l1-client-mount");
          const l2Mount = await readText(page, "#hscs-l2-client-mount");

          // Poison ALL 4 hosts + L1 outer slot; bump 4 targeted slots across @sidebar, L1 inner, L2, and Nested Page
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hscsL1HostSeq: 999,
              hscsSidebarHostSeq: 999,
              hscsL1OuterSeq: 999,
              hscsL2HostSeq: 999,
              hscsNestedPageHostSeq: 999,
              hscsSidebarSlotSeq: 560,
              hscsL2SlotSeq: 561,
              hscsNestedPageSlotSeq: 562,
              hscsL1InnerSeq: 563,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("hscs-sidebar-slot", true);
            await window.__BENCH_RIGOROUS__.refreshSlot("hscs-l2-slot", true);
            await window.__BENCH_RIGOROUS__.refreshSlot("hscs-nested-page-slot", true);
            await window.__BENCH_RIGOROUS__.refreshSlot("hscs-l1-inner-slot", true);
          });

          await waitForText(page, "#hscs-sidebar-slot-seq", "560");
          await waitForText(page, "#hscs-l2-slot-seq", "561");
          await waitForText(page, "#hscs-nested-page-slot-seq", "562");
          await waitForText(page, "#hscs-l1-inner-seq", "563");

          assert((await readText(page, "#hscs-l1-host-seq")) === "100", "L1 host must stay 100");
          assert((await readText(page, "#hscs-sidebar-host-seq")) === "100", "@sidebar host must stay 100");
          assert((await readText(page, "#hscs-l1-outer-seq")) === "100", "L1 outer nested slot must stay 100");
          assert((await readText(page, "#hscs-l2-host-seq")) === "100", "L2 host must stay 100");
          assert((await readText(page, "#hscs-nested-page-host-seq")) === "100", "Nested page host must stay 100");
          assert((await readText(page, "#hscs-l1-client-mount")) === l1Mount, "L1 client mount preserved");
          assert((await readText(page, "#hscs-l2-client-mount")) === l2Mount, "L2 client mount preserved");
          assert((await readText(page, "#hscs-l1-client-count")) === "1", "L1 client state preserved");
          assert((await readText(page, "#hscs-l2-client-count")) === "1", "L2 client state preserved");

          await new Promise((r) => setTimeout(r, 300));
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#hscs-sidebar-slot-seq", "560");
          await waitForText(page, "#hscs-l2-slot-seq", "561");
          await waitForText(page, "#hscs-nested-page-slot-seq", "562");
          await waitForText(page, "#hscs-l1-inner-seq", "563");
          assert((await readText(page, "#hscs-l1-host-seq")) === "100", "L1 host must stay 100 after F5");
          assert(hydrationErrors.length === 0, `hydration errors: ${hydrationErrors.join("; ")}`);

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-sidebar-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-l2-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-nested-page-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("hscs-tag-l1-inner");
            }
          });
          return "@sidebar=560 · L2=561 · nestedPage=562 · L1inner=563 (all 4 hosts=100) · 0 hydration errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 43: Pairwise #3 Deep (HS + PPR) — Soft Nav PPR A -> PPR B -> Static Opt-Out -> Nested L2 PPR + L1/Sidebar Dynamic Holes + F5 Hydration
    checks.push(
      await check("rigorous-hs-ppr-deep: soft nav PPR A->B->static-optout->nested L2 PPR + L1/@sidebar dynamic holes + 0 hydration errors", async () => {
        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        const hydrationErrors = attachHydrationErrors(page);
        try {
          await ctx.addCookies([{ name: "hsppr_user", value: "dana", url: base }]);
          await page.goto(`${base}/rigorous/hs-ppr`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/hs-ppr/nested");
            }
          });
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#hsppr-l1-shell-seq", "100");
          await waitForText(page, "#hsppr-l1-hole-user", "dana");
          await waitForText(page, "#hsppr-page-a-static-susp-seq", "100");

          await page.click("#hsppr-l1-client-btn");
          await waitForText(page, "#hsppr-l1-client-count", "1");
          const l1Mount = await readText(page, "#hsppr-l1-client-mount");

          // Poison ALL static shells + Page A static collapsed Suspense; bump ALL dynamic holes
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              hspprL1ShellSeq: 999,
              hspprSidebarShellSeq: 999,
              hspprPageAShellSeq: 999,
              hspprPageAStaticSuspSeq: 999,
              hspprPageBShellSeq: 999,
              hspprStaticOptOutSeq: 999,
              hspprL2ShellSeq: 999,
              hspprNestedPageShellSeq: 999,
              hspprL1HoleSeq: 570,
              hspprSidebarHoleSeq: 571,
              hspprPageBHoleSeq: 572,
              hspprL2HoleSeq: 573,
              hspprNestedPageHoleSeq: 574,
            });
          });

          // 1. Soft-nav PPR Page A -> PPR Page B
          await page.click("#nav-hsppr-page-b");
          await waitForText(page, "#hsppr-page-b-shell-seq", "100");
          await waitForText(page, "#hsppr-page-b-hole-seq", "572");
          assert((await readText(page, "#hsppr-l1-client-mount")) === l1Mount, "L1 remounted on PPR A->B");
          assert((await readText(page, "#hsppr-l1-client-count")) === "1", "L1 state lost on PPR A->B");

          // 2. Soft-nav PPR Page B -> Static Opt-Out (ppr=false under PPR L1)
          await page.click("#nav-hsppr-optout");
          await waitForText(page, "#hsppr-static-optout-seq", "100");
          assert((await readText(page, "#hsppr-l1-client-mount")) === l1Mount, "L1 remounted on PPR->Static opt-out");
          assert((await readText(page, "#hsppr-l1-client-count")) === "1", "L1 state lost on PPR->Static opt-out");

          // 3. Soft-nav Static Opt-Out -> Nested L2 PPR (/rigorous/hs-ppr/nested)
          await page.click("#nav-hsppr-nested");
          await waitForText(page, "#hsppr-l2-shell-seq", "100");
          await waitForText(page, "#hsppr-l2-hole-seq", "573");
          await waitForText(page, "#hsppr-nested-page-shell-seq", "100");
          await waitForText(page, "#hsppr-nested-page-hole-seq", "574");
          assert((await readText(page, "#hsppr-l1-client-mount")) === l1Mount, "L1 remounted on ->Nested L2 PPR");
          assert((await readText(page, "#hsppr-l1-client-count")) === "1", "L1 state lost on ->Nested L2 PPR");

          // 4. Hard reload /rigorous/hs-ppr/nested -> all 4 dynamic holes (L1, @sidebar, L2, Page) stream fresh while all 4 shells stay 100
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#hsppr-l1-hole-seq", "570");
          await waitForText(page, "#hsppr-l1-hole-user", "dana");
          await waitForText(page, "#hsppr-sidebar-hole-seq", "571");
          await waitForText(page, "#hsppr-l2-hole-seq", "573");
          await waitForText(page, "#hsppr-nested-page-hole-seq", "574");
          assert((await readText(page, "#hsppr-l1-shell-seq")) === "100", "L1 shell must stay 100 on hard reload");
          assert((await readText(page, "#hsppr-sidebar-shell-seq")) === "100", "@sidebar shell must stay 100");
          assert((await readText(page, "#hsppr-l2-shell-seq")) === "100", "L2 shell must stay 100");
          assert((await readText(page, "#hsppr-nested-page-shell-seq")) === "100", "Nested page shell must stay 100");
          assert(hydrationErrors.length === 0, `hydration errors: ${hydrationErrors.join("; ")}`);

          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return "soft-nav A->B->optout->L2 preserved L1 · 4 PPR holes streamed (570/571/573/574) · shells=100 · 0 hydration errors";
        } finally {
          await ctx.close();
        }
      })
    );

    // Check 44: Triple Synergy Deep #1 — Real L1 PPR Dynamic Hole (cookie) + Live refreshSlot Across All 3 Layers (L1 Shell, Page Shell, Page Hole) + F5 Hydration
    checks.push(
      await check("rigorous-triple-live-slots: real L1 PPR hole (cookie) + live refreshSlot across L1/Page shells & hole + F5 hydration", async () => {
        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        const hydrationErrors = attachHydrationErrors(page);
        try {
          await ctx.addCookies([{ name: "ts_user", value: "vega", url: base }]);
          await page.goto(`${base}/rigorous/triple`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-layout-shell-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-ppr-a-shell-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-ppr-a-hole-slot");
            }
          });
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#ts-l1-shell-seq", "100");
          await waitForText(page, "#ts-l1-hole-user", "vega");
          await waitForText(page, "#ts-layout-shell-slot-seq", "100");
          await waitForText(page, "#ts-ppr-a-shell-slot-seq", "100");
          await waitForText(page, "#ts-ppr-a-hole-slot-seq", "100");

          // Increment all 5 client widgets across L1 shell, L1 shell slot, Page shell, Page shell slot, and Page dynamic hole slot
          await page.click("#ts-l1-client-btn");
          await page.click("#ts-ppr-a-client-btn");
          await page.click("#ts-layout-shell-widget-btn");
          await page.click("#ts-ppr-a-shell-widget-btn");
          await page.click("#ts-ppr-a-hole-widget-btn");
          await page.click("#ts-ppr-a-hole-widget-ping");
          await page.waitForFunction(() =>
            (document.querySelector("#ts-ppr-a-hole-widget-pong")?.textContent ?? "").startsWith("pong:ts-ppr-a-hole-widget:")
          );

          // Mutate: poison L1 shell, Page A shell, and Hole host (999); bump L1 dynamic hole (580) & 3 slots (581/582/583)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              tsL1ShellSeq: 999,
              tsPprAShellSeq: 999,
              tsPprAHoleHostSeq: 999,
              tsL1HoleSeq: 580,
              tsLayoutShellSlotSeq: 581,
              tsPprAShellSlotSeq: 582,
              tsPprAHoleSlotSeq: 583,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("ts-layout-shell-slot", true);
            await window.__BENCH_RIGOROUS__.refreshSlot("ts-ppr-a-shell-slot", true);
            await window.__BENCH_RIGOROUS__.refreshSlot("ts-ppr-a-hole-slot", true);
          });

          await waitForText(page, "#ts-layout-shell-slot-seq", "581");
          await waitForText(page, "#ts-ppr-a-shell-slot-seq", "582");
          await waitForText(page, "#ts-ppr-a-hole-slot-seq", "583");

          assert((await readText(page, "#ts-l1-shell-seq")) === "100", "L1 PPR shell must stay 100");
          assert((await readText(page, "#ts-ppr-a-shell-seq")) === "100", "Page A PPR shell must stay 100");
          const holeHostAfterLive = await readText(page, "#ts-ppr-a-hole-host-seq");
          assert(
            holeHostAfterLive === "100",
            `live refreshSlot across 3D matrix must NOT re-execute dynamic hole host (expected 100, got ${holeHostAfterLive})`
          );
          assert((await readText(page, "#ts-l1-client-count")) === "1", "L1 client state preserved");
          assert((await readText(page, "#ts-ppr-a-client-count")) === "1", "Page A client state preserved");
          assert((await readText(page, "#ts-layout-shell-widget-count")) === "1", "L1 shell slot widget state preserved");
          assert((await readText(page, "#ts-ppr-a-shell-widget-count")) === "1", "Page shell slot widget state preserved");
          assert((await readText(page, "#ts-ppr-a-hole-widget-count")) === "1", "Page hole slot widget state preserved");

          // Hard reload (F5): L1 dynamic hole streams 580/vega, all 3 refreshed slots persist (581/582/583), shells stay 100, 0 hydration errors
          await new Promise((r) => setTimeout(r, 350));
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#ts-l1-hole-seq", "580");
          await waitForText(page, "#ts-l1-hole-user", "vega");
          await waitForText(page, "#ts-layout-shell-slot-seq", "581");
          await waitForText(page, "#ts-ppr-a-shell-slot-seq", "582");
          await waitForText(page, "#ts-ppr-a-hole-slot-seq", "583");
          assert((await readText(page, "#ts-l1-shell-seq")) === "100", "L1 PPR shell must stay 100 after F5");
          assert((await readText(page, "#ts-ppr-a-shell-seq")) === "100", "Page A PPR shell must stay 100 after F5");
          assert(hydrationErrors.length === 0, `hydration errors: ${hydrationErrors.join("; ")}`);

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-layout-shell-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-ppr-a-shell-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-ppr-a-hole-slot");
            }
          });
          return "L1 hole=580/vega · 3-layer live refreshSlot=581/582/583 (hosts=100, 5 widgets intact) · F5 0 hydration errors";
        } finally {
          await ctx.close();
        }
      })
    );

    // Check 45: Triple Synergy Deep #2 — Wildcard refreshSlot("*", { fresh: true }) Across Full 3D Matrix + PPR <-> Static Soft-Nav Round-Trip
    checks.push(
      await check("rigorous-triple-wildcard-nav: wildcard refreshSlot('*') across 3D layers + PPR A->B->Static A->PPR A round-trip", async () => {
        const page = await browser.newPage();
        const hydrationErrors = attachHydrationErrors(page);
        try {
          await page.goto(`${base}/rigorous/triple`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-layout-shell-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-ppr-a-shell-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-ppr-a-hole-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-hole-nested-inner");
            }
          });
          await page.reload({ waitUntil: "networkidle" });

          await page.click("#ts-l1-client-btn");
          await waitForText(page, "#ts-l1-client-count", "1");
          const l1Mount = await readText(page, "#ts-l1-client-mount");

          // Poison all hosts; bump 4 mounted 3D slots + wildcard refreshSlot("*")
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              tsL1ShellSeq: 999,
              tsPprAShellSeq: 999,
              tsPprAHoleHostSeq: 999,
              tsLayoutShellSlotSeq: 590,
              tsPprAShellSlotSeq: 591,
              tsPprAHoleSlotSeq: 592,
              tsHoleNestedInnerSeq: 593,
            });
          });
          await page.click("#btn-refresh-all-slots");
          await waitForText(page, "#ts-layout-shell-slot-seq", "590");
          await waitForText(page, "#ts-ppr-a-shell-slot-seq", "591");
          await waitForText(page, "#ts-ppr-a-hole-slot-seq", "592");
          await waitForText(page, "#ts-hole-nested-inner-seq", "593");

          assert((await readText(page, "#ts-l1-shell-seq")) === "100", "L1 shell must stay 100 on wildcard refreshSlot");
          assert((await readText(page, "#ts-ppr-a-shell-seq")) === "100", "Page A shell must stay 100 on wildcard refreshSlot");
          const holeHostAfterWildcard = await readText(page, "#ts-ppr-a-hole-host-seq");
          assert(
            holeHostAfterWildcard === "100",
            `wildcard refreshSlot('*') in Triple Synergy must NOT re-execute dynamic hole host (got ${holeHostAfterWildcard})`
          );

          // Soft-nav round-trip: PPR A -> PPR B -> Static Child A -> PPR A
          await page.click("#nav-ts-ppr-b");
          await waitForText(page, "#ts-ppr-b-shell-seq", "100");
          await waitForText(page, "#ts-ppr-b-hole-slot-seq", "100");
          assert((await readText(page, "#ts-l1-client-mount")) === l1Mount, "L1 remounted on PPR A->B");

          await page.click("#nav-ts-static-a");
          await waitForText(page, "#ts-static-a-host-seq", "100");
          await waitForText(page, "#ts-static-a-slot-seq", "100");
          assert((await readText(page, "#ts-l1-client-mount")) === l1Mount, "L1 remounted on PPR B->Static A");

          await page.click("#nav-ts-ppr-a");
          await waitForText(page, "#ts-layout-shell-slot-seq", "590");
          await waitForText(page, "#ts-ppr-a-shell-slot-seq", "591");
          assert((await readText(page, "#ts-l1-client-mount")) === l1Mount, "L1 remounted on Static A->PPR A");
          assert((await readText(page, "#ts-l1-client-count")) === "1", "L1 client state lost across PPR<->Static round-trip");
          assert(hydrationErrors.length === 0, `hydration errors: ${hydrationErrors.join("; ")}`);

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-layout-shell-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-ppr-a-shell-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-ppr-a-hole-slot");
              await window.__BENCH_RIGOROUS__.revalidateTag("ts-tag-hole-nested-inner");
            }
          });
          return "wildcard refreshSlot('*')=590/591/592/593 (hosts=100) · round-trip PPR A->B->Static A->PPR A preserved L1";
        } finally {
          await page.close();
        }
      })
    );

    // Check 46: Triple Synergy Deep #3 — Surgical L2 revalidateLayout + Real L2 PPR Dynamic Hole + Static & PPR Descendants + 0 Hydration Errors
    checks.push(
      await check("rigorous-triple-l2-reval: surgical L2 revalidateLayout + real L2 PPR hole + nested PPR & static children + 0 hydration errors", async () => {
        const page = await browser.newPage();
        const hydrationErrors = attachHydrationErrors(page);
        try {
          await page.goto(`${base}/rigorous/triple/nested`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/triple");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/triple/nested");
            }
          });
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#ts-l1-shell-seq", "100");
          await waitForText(page, "#ts-l2-shell-seq", "100");
          await waitForText(page, "#ts-l2-hole-seq", "100");
          await waitForText(page, "#ts-nested-layout-slot-seq", "100");
          await waitForText(page, "#ts-nested-ppr-shell-seq", "100");

          // Mutate: poison L1 shell, L1 slot, L2 slot, Nested PPR shell, Nested Static host (999); bump L2 shell=600, L2 dynamic hole=601, Nested PPR hole host=602
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              tsL1ShellSeq: 999,
              tsLayoutShellSlotSeq: 999,
              tsNestedLayoutSlotSeq: 999,
              tsNestedPprShellSeq: 999,
              tsNestedStaticHostSeq: 999,
              tsL2ShellSeq: 600,
              tsL2HoleSeq: 601,
              tsNestedPprHoleHostSeq: 602,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/triple/nested");
          });

          // 1. Hard reload nested PPR child (/rigorous/triple/nested)
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#ts-l2-shell-seq", "600");
          await waitForText(page, "#ts-l2-hole-seq", "601");
          await waitForText(page, "#ts-nested-ppr-hole-host-seq", "602");
          assert((await readText(page, "#ts-l1-shell-seq")) === "100", "L1 shell must stay 100 on L2 revalidateLayout");
          assert((await readText(page, "#ts-layout-shell-slot-seq")) === "100", "L1 slot must stay 100");
          assert((await readText(page, "#ts-nested-layout-slot-seq")) === "100", "L2 slot must stay 100");
          assert((await readText(page, "#ts-nested-ppr-shell-seq")) === "100", "nested PPR shell must stay 100");

          // 2. Direct hard URL navigation to nested Static child (/rigorous/triple/nested/static-child) under PPR L2
          await page.goto(`${base}/rigorous/triple/nested/static-child`, { waitUntil: "networkidle" });
          await waitForText(page, "#ts-l2-shell-seq", "600");
          await waitForText(page, "#ts-l2-hole-seq", "601");
          assert((await readText(page, "#ts-l1-shell-seq")) === "100", "L1 shell on static-child must stay 100");
          assert((await readText(page, "#ts-nested-layout-slot-seq")) === "100", "L2 slot on static-child must stay 100");
          assert((await readText(page, "#ts-nested-static-host-seq")) === "100", "nested static-child must stay 100");
          assert(hydrationErrors.length === 0, `hydration errors: ${hydrationErrors.join("; ")}`);

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/triple/nested");
            }
          });
          return "L2 shell=600 + L2 PPR hole=601 · L1=100, slots=100, nested PPR & static children=100 · 0 hydration errors";
        } finally {
          await page.close();
        }
      })
    );

    const delayMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    // =========================================================================
    // Phase 2 — 3D Caching Cube Exhaustive Completion Checks (#47–#61)
    // =========================================================================

    // Check 47 (Stage 1 — Axis X): Multi-Level Alternating Static/Dynamic Layout Chains (S->D->S->S & S->D->S->D)
    checks.push(
      await check("rigorous-cube-47-hs-alt: alternating S->D->S->S & S->D->S->D chains, surgical L3/L1 reval, soft nav & RSC wire", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/hs-alt/dyn-l2/static-l3`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-alt");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-alt/dyn-l2/static-l3");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/hs-alt/dyn-l2/static-l3");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hsalt-l1-seq", "100");
          await waitForText(page, "#cube-hsalt-l2-seq", "100");
          await waitForText(page, "#cube-hsalt-l3-seq", "100");
          await waitForText(page, "#cube-hsalt-static-page-seq", "100");

          // 1. Direct SSR on S->D->S->S: poison L1, L3, StaticPage; bump L2 -> ONLY L2 updates
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeHsAltL1Seq: 999,
              cubeHsAltL3Seq: 999,
              cubeHsAltStaticPageSeq: 999,
              cubeHsAltL2Seq: 501,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hsalt-l2-seq", "501");
          assert((await readText(page, "#cube-hsalt-l1-seq")) === "100", "L1 must stay 100 on S->D->S->S reload");
          assert((await readText(page, "#cube-hsalt-l3-seq")) === "100", "L3 under dynamic L2 must stay 100");
          assert((await readText(page, "#cube-hsalt-static-page-seq")) === "100", "Static Page must stay 100");

          // 2. Surgical revalidateLayout(L3) under dynamic L2: poison L1 & StaticPage; bump L2 & L3
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeHsAltL1Seq: 999,
              cubeHsAltStaticPageSeq: 999,
              cubeHsAltL2Seq: 502,
              cubeHsAltL3Seq: 503,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-alt/dyn-l2/static-l3");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hsalt-l2-seq", "502");
          await waitForText(page, "#cube-hsalt-l3-seq", "503");
          assert((await readText(page, "#cube-hsalt-l1-seq")) === "100", "L1 must stay 100 after revalidateLayout(L3)");
          assert((await readText(page, "#cube-hsalt-static-page-seq")) === "100", "Static Page must stay 100 after revalidateLayout(L3)");

          // 3. Surgical revalidateLayout(L1) above dynamic L2: poison L3 & StaticPage; bump L1 & L2
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeHsAltL3Seq: 999,
              cubeHsAltStaticPageSeq: 999,
              cubeHsAltL1Seq: 504,
              cubeHsAltL2Seq: 505,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-alt");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hsalt-l1-seq", "504");
          await waitForText(page, "#cube-hsalt-l2-seq", "505");
          assert((await readText(page, "#cube-hsalt-l3-seq")) === "503", "L3 must stay 503 after revalidateLayout(L1)");
          assert((await readText(page, "#cube-hsalt-static-page-seq")) === "100", "Static Page must stay 100 after revalidateLayout(L1)");
          if (fw.id.startsWith("dinou")) {
            const dynL2Dir = path.join(cwd, ".dinou", "dist2", "rigorous", "cube", "hs-alt", "dyn-l2");
            assert(!existsSync(path.join(dynL2Dir, "layout.rsc")), "dynamic L2 must never write layout.rsc");
            assert(!existsSync(path.join(dynL2Dir, "shell.layout.own.json")), "dynamic L2 must never write shell.layout.own.json");
          }

          // 4. Direct SSR on S->D->S->D: poison L1 & L3; bump L2 & DynPage
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeHsAltL1Seq: 999,
              cubeHsAltL3Seq: 999,
              cubeHsAltL2Seq: 506,
              cubeHsAltDynPageSeq: 507,
            });
          });
          await page.goto(`${base}/rigorous/cube/hs-alt/dyn-l2/static-l3/dyn-page`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-hsalt-l2-seq", "506");
          await waitForText(page, "#cube-hsalt-dyn-page-seq", "507");
          assert((await readText(page, "#cube-hsalt-l1-seq")) === "504", "L1 must stay 504 on S->D->S->D direct SSR");
          assert((await readText(page, "#cube-hsalt-l3-seq")) === "503", "L3 must stay 503 on S->D->S->D direct SSR");

          // 5. Soft <Link> navigation S->D->S->D <-> S->D->S->S preserving L1 & L3 client state
          await page.click("#cube-hsalt-l1-client-btn");
          await page.click("#cube-hsalt-l3-client-btn");
          const l1Mount = await readText(page, "#cube-hsalt-l1-client-mount");
          const l3Mount = await readText(page, "#cube-hsalt-l3-client-mount");

          await page.click("#nav-hsalt-static");
          await waitForText(page, "#cube-hsalt-static-page-seq", "100");
          assert((await readText(page, "#cube-hsalt-l1-seq")) === "504", "L1 must stay 504 on soft nav to static");
          assert((await readText(page, "#cube-hsalt-l3-seq")) === "503", "L3 must stay 503 on soft nav to static");
          assert((await readText(page, "#cube-hsalt-l1-client-mount")) === l1Mount, "L1 remounted on soft nav to static");
          assert((await readText(page, "#cube-hsalt-l1-client-count")) === "1", "L1 count lost on soft nav to static");
          assert((await readText(page, "#cube-hsalt-l3-client-mount")) === l3Mount, "L3 remounted on soft nav to static");
          assert((await readText(page, "#cube-hsalt-l3-client-count")) === "1", "L3 count lost on soft nav to static");

          await page.click("#nav-hsalt-dyn");
          await waitForText(page, "#cube-hsalt-dyn-page-seq", "507");
          assert((await readText(page, "#cube-hsalt-l1-client-mount")) === l1Mount, "L1 remounted on soft nav back to dyn");
          assert((await readText(page, "#cube-hsalt-l3-client-mount")) === l3Mount, "L3 remounted on soft nav back to dyn");

          // 6. Dinou direct /____rsc_layout____ wire check
          if (fw.id.startsWith("dinou")) {
            await page.evaluate(async () => {
              await window.__BENCH_RIGOROUS__.mutateState({
                cubeHsAltL1Seq: 999,
                cubeHsAltL3Seq: 999,
                cubeHsAltL2Seq: 508,
              });
            });
            const wireRes = await fetch(`${base}/____rsc_layout____/rigorous/cube/hs-alt/dyn-l2/static-l3`);
            assert(wireRes.status === 200, `/____rsc_layout____ returned ${wireRes.status}`);
            const wireText = await wireRes.text();
            assert(wireText.includes("504"), "RSC layout wire missing cached L1=504");
            assert(wireText.includes("508"), "RSC layout wire missing live L2=508");
            assert(wireText.includes("503"), "RSC layout wire missing cached L3=503");
            assert(!wireText.includes("999"), "RSC layout wire leaked poisoned 999");
          }

          guards.assertClean("cube-47-hs-alt");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-alt");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-alt/dyn-l2/static-l3");
            }
          });
          return "S->D->S->S & S->D->S->D isolated · surgical L3(503)/L1(504) reval · soft nav preserved L1/L3 · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 48 (Stage 1 — Axis X): Static Layout Chain + Dynamic Page (S->S->D explicit & implicit bailout)
    checks.push(
      await check("rigorous-cube-48-hs-sdp: S->S->D explicit (revalidate=0) & implicit cookie bailout + soft-nav + L2 reval", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/hs-static-dyn-page/l2`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-static-dyn-page");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-static-dyn-page/l2");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/hs-static-dyn-page/l2");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hssdp-l1-seq", "100");
          await waitForText(page, "#cube-hssdp-l2-seq", "100");
          await waitForText(page, "#cube-hssdp-static-page-seq", "100");

          // 1. Direct SSR on dyn-explicit across 2 consecutive hard reloads with L1 & L2 poisoned
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeHsSdpL1Seq: 999,
              cubeHsSdpL2Seq: 999,
              cubeHsSdpDynExplicitSeq: 511,
            });
          });
          await page.goto(`${base}/rigorous/cube/hs-static-dyn-page/l2/dyn-explicit`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-hssdp-dyn-explicit-seq", "511");
          assert((await readText(page, "#cube-hssdp-l1-seq")) === "100", "L1 leaked 999 on dyn-explicit reload #1");
          assert((await readText(page, "#cube-hssdp-l2-seq")) === "100", "L2 leaked 999 on dyn-explicit reload #1");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeHsSdpDynExplicitSeq: 512 });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hssdp-dyn-explicit-seq", "512");
          assert((await readText(page, "#cube-hssdp-l1-seq")) === "100", "L1 leaked 999 on dyn-explicit reload #2");
          assert((await readText(page, "#cube-hssdp-l2-seq")) === "100", "L2 leaked 999 on dyn-explicit reload #2");

          // 2. Direct SSR on dyn-bailout across 2 consecutive hard reloads with cookie sdp_user
          await page.context().addCookies([{ name: "sdp_user", value: "alpha", url: base }]);
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeHsSdpDynBailoutSeq: 513 });
          });
          await page.goto(`${base}/rigorous/cube/hs-static-dyn-page/l2/dyn-bailout`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-hssdp-dyn-bailout-seq", "513");
          await waitForText(page, "#cube-hssdp-dyn-bailout-user", "alpha");
          assert((await readText(page, "#cube-hssdp-l1-seq")) === "100", "L1 leaked 999 on dyn-bailout reload #1");
          assert((await readText(page, "#cube-hssdp-l2-seq")) === "100", "L2 leaked 999 on dyn-bailout reload #1");

          await page.context().addCookies([{ name: "sdp_user", value: "beta", url: base }]);
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeHsSdpDynBailoutSeq: 514 });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hssdp-dyn-bailout-seq", "514");
          await waitForText(page, "#cube-hssdp-dyn-bailout-user", "beta");
          assert((await readText(page, "#cube-hssdp-l1-seq")) === "100", "L1 leaked 999 on dyn-bailout reload #2");
          assert((await readText(page, "#cube-hssdp-l2-seq")) === "100", "L2 leaked 999 on dyn-bailout reload #2");

          // 3. Soft <Link> nav Static -> DynExplicit -> DynBailout -> Static preserving L1 & L2 mountId + counts
          await page.goto(`${base}/rigorous/cube/hs-static-dyn-page/l2`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-hssdp-static-page-seq", "100");
          await page.click("#cube-hssdp-l1-client-btn");
          await page.click("#cube-hssdp-l2-client-btn");
          const l1Mount = await readText(page, "#cube-hssdp-l1-client-mount");
          const l2Mount = await readText(page, "#cube-hssdp-l2-client-mount");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeHsSdpDynExplicitSeq: 515,
              cubeHsSdpDynBailoutSeq: 516,
            });
          });
          await page.click("#nav-sdp-dyn-explicit");
          await waitForText(page, "#cube-hssdp-dyn-explicit-seq", "515");
          assert((await readText(page, "#cube-hssdp-l1-client-mount")) === l1Mount, "L1 remounted on Static->DynExplicit");
          assert((await readText(page, "#cube-hssdp-l2-client-mount")) === l2Mount, "L2 remounted on Static->DynExplicit");

          await page.click("#nav-sdp-dyn-bailout");
          await waitForText(page, "#cube-hssdp-dyn-bailout-seq", "516");
          await waitForText(page, "#cube-hssdp-dyn-bailout-user", "beta");
          assert((await readText(page, "#cube-hssdp-l1-client-mount")) === l1Mount, "L1 remounted on DynExplicit->DynBailout");
          assert((await readText(page, "#cube-hssdp-l2-client-mount")) === l2Mount, "L2 remounted on DynExplicit->DynBailout");

          await page.click("#nav-sdp-static");
          await waitForText(page, "#cube-hssdp-static-page-seq", "100");
          assert((await readText(page, "#cube-hssdp-l1-client-mount")) === l1Mount, "L1 remounted on DynBailout->Static");
          assert((await readText(page, "#cube-hssdp-l2-client-mount")) === l2Mount, "L2 remounted on DynBailout->Static");
          assert((await readText(page, "#cube-hssdp-l1-client-count")) === "1", "L1 count lost across round-trip");
          assert((await readText(page, "#cube-hssdp-l2-client-count")) === "1", "L2 count lost across round-trip");

          // 4. Surgical revalidateLayout(L2) updates only L2; L1 stays 100; dynamic pages remain live
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeHsSdpL1Seq: 999,
              cubeHsSdpStaticPageSeq: 999,
              cubeHsSdpL2Seq: 517,
              cubeHsSdpDynExplicitSeq: 518,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-static-dyn-page/l2");
          });
          await page.goto(`${base}/rigorous/cube/hs-static-dyn-page/l2/dyn-explicit`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-hssdp-l2-seq", "517");
          await waitForText(page, "#cube-hssdp-dyn-explicit-seq", "518");
          assert((await readText(page, "#cube-hssdp-l1-seq")) === "100", "L1 must stay 100 after L2 reval");

          if (fw.id.startsWith("dinou")) {
            const l2Dist = path.join(cwd, ".dinou", "dist2", "rigorous", "cube", "hs-static-dyn-page", "l2");
            assert(!existsSync(path.join(l2Dist, "dyn-explicit", "index.html")), "dyn-explicit must not cache index.html");
            assert(!existsSync(path.join(l2Dist, "dyn-explicit", "page.rsc")), "dyn-explicit must not cache page.rsc");
            assert(!existsSync(path.join(l2Dist, "dyn-bailout", "index.html")), "dyn-bailout must not cache index.html");
            assert(!existsSync(path.join(l2Dist, "dyn-bailout", "page.rsc")), "dyn-bailout must not cache page.rsc");
          }

          guards.assertClean("cube-48-hs-sdp");

          await page.context().clearCookies();
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-static-dyn-page/l2");
            }
          });
          return "S->S->D explicit(511/512) & bailout(alpha/beta) kept L1/L2=100 · soft-nav round-trip & L2 reval=517 OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 49 (Stage 1 — Axis X): Implicit Dynamic Bailout Layout (Cookie Read without revalidate=0) + Static Page
    checks.push(
      await check("rigorous-cube-49-hs-implicit-dyn: implicit cookie-bailout L2 + cached L1 & static page + revalidatePage", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/hs-implicit-dyn/cookie-l2`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-implicit-dyn");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/hs-implicit-dyn/cookie-l2");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hsimp-l1-seq", "100");
          await waitForText(page, "#cube-hsimp-l2-seq", "100");
          await waitForText(page, "#cube-hsimp-page-seq", "100");

          // 1. Cookie nova with L1 & Page poisoned 999
          await page.context().addCookies([{ name: "hs_imp_user", value: "nova", url: base }]);
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeHsImpL1Seq: 999,
              cubeHsImpStaticPageSeq: 999,
              cubeHsImpL2Seq: 521,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hsimp-l2-seq", "521");
          await waitForText(page, "#cube-hsimp-l2-user", "nova");
          assert((await readText(page, "#cube-hsimp-l1-seq")) === "100", "L1 must stay 100 on implicit cookie-L2 reload #1");
          assert((await readText(page, "#cube-hsimp-page-seq")) === "100", "Static Page must stay 100 under implicit cookie-L2");

          // 2. Cookie orion with L1 & Page still poisoned
          await page.context().addCookies([{ name: "hs_imp_user", value: "orion", url: base }]);
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeHsImpL2Seq: 522 });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hsimp-l2-seq", "522");
          await waitForText(page, "#cube-hsimp-l2-user", "orion");
          assert((await readText(page, "#cube-hsimp-l1-seq")) === "100", "L1 must stay 100 on cookie swap to orion");
          assert((await readText(page, "#cube-hsimp-page-seq")) === "100", "Static Page must stay 100 on cookie swap");

          // 3. revalidatePage updates ONLY Page without caching L2 or re-executing L1
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeHsImpL1Seq: 999,
              cubeHsImpL2Seq: 523,
              cubeHsImpStaticPageSeq: 524,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/hs-implicit-dyn/cookie-l2");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hsimp-l2-seq", "523");
          await waitForText(page, "#cube-hsimp-l2-user", "orion");
          await waitForText(page, "#cube-hsimp-page-seq", "524");
          assert((await readText(page, "#cube-hsimp-l1-seq")) === "100", "L1 must stay 100 after revalidatePage");

          if (fw.id.startsWith("dinou")) {
            const l2Dist = path.join(cwd, ".dinou", "dist2", "rigorous", "cube", "hs-implicit-dyn", "cookie-l2");
            assert(!existsSync(path.join(l2Dist, "layout.rsc")), "implicit cookie-L2 must not write layout.rsc");
          }

          guards.assertClean("cube-49-hs-implicit-dyn");

          await page.context().clearCookies();
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/hs-implicit-dyn/cookie-l2");
            }
          });
          return "implicit cookie L2 live (nova/521 -> orion/522 -> 523) while L1=100 & static page=100->524 · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 50 (Stage 1 — Axis X): Asymmetric Per-Level Layout ISR TTLs (1s L1 & 1s L2)
    checks.push(
      await check("rigorous-cube-50-hs-ttl: per-level layout ISR TTLs (L1 1s->L2 3600s & L1 3600s->L2 1s)", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          // Branch A: L1 (1s) -> L2 (3600s) -> Page (3600s)
          await page.goto(`${base}/rigorous/cube/hs-ttl/fast-l1/l2`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-ttl/fast-l1");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-ttl/fast-l1/l2");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/hs-ttl/fast-l1/l2");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hsttl-a-l1-seq", "100");
          await waitForText(page, "#cube-hsttl-a-l2-seq", "100");
          await waitForText(page, "#cube-hsttl-a-page-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeHsTtlA_L2Seq: 999,
              cubeHsTtlA_PageSeq: 999,
              cubeHsTtlA_L1Seq: 531,
            });
          });
          await delayMs(1350);
          // Reload #1 (SWR trigger)
          await page.reload({ waitUntil: "networkidle" });
          assert((await readText(page, "#cube-hsttl-a-l2-seq")) === "100", "Branch A L2 must stay 100 on SWR #1");
          assert((await readText(page, "#cube-hsttl-a-page-seq")) === "100", "Branch A Page must stay 100 on SWR #1");
          await delayMs(400);
          // Reload #2 (post-SWR settle)
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hsttl-a-l1-seq", "531");
          assert((await readText(page, "#cube-hsttl-a-l2-seq")) === "100", "Branch A L2 leaked 999 after L1 1s TTL regen");
          assert((await readText(page, "#cube-hsttl-a-page-seq")) === "100", "Branch A Page leaked 999 after L1 1s TTL regen");

          // Branch B: L1 (3600s) -> L2 (1s) -> Page (3600s)
          await page.goto(`${base}/rigorous/cube/hs-ttl/fast-l2/l2`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-ttl/fast-l2");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/hs-ttl/fast-l2/l2");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/hs-ttl/fast-l2/l2");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hsttl-b-l1-seq", "100");
          await waitForText(page, "#cube-hsttl-b-l2-seq", "100");
          await waitForText(page, "#cube-hsttl-b-page-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeHsTtlB_L1Seq: 999,
              cubeHsTtlB_PageSeq: 999,
              cubeHsTtlB_L2Seq: 532,
            });
          });
          await delayMs(1350);
          await page.reload({ waitUntil: "networkidle" });
          assert((await readText(page, "#cube-hsttl-b-l1-seq")) === "100", "Branch B L1 must stay 100 on SWR #1");
          assert((await readText(page, "#cube-hsttl-b-page-seq")) === "100", "Branch B Page must stay 100 on SWR #1");
          await delayMs(400);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-hsttl-b-l2-seq", "532");
          assert((await readText(page, "#cube-hsttl-b-l1-seq")) === "100", "Branch B L1 leaked 999 after L2 1s TTL regen");
          assert((await readText(page, "#cube-hsttl-b-page-seq")) === "100", "Branch B Page leaked 999 after L2 1s TTL regen");

          guards.assertClean("cube-50-hs-ttl");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
          });
          return "Branch A L1(1s)=531 (L2/Page=100) · Branch B L2(1s)=532 (L1/Page=100) · 0 hydration errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 51 (Stage 2 — Axis Y): 3-Level Nested CacheSlot (Outer -> Middle -> Inner) & Deep 1s TTL
    checks.push(
      await check("rigorous-cube-51-cs-deep: 3-level nested slots (Middle-only tag & live refreshSlot preserving Inner) + deep 1s TTL", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/cs-deep`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-cs-deep-outer-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-cs-deep-middle-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-cs-deep-inner-tag");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/cs-deep");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-cs-deep-host-seq", "100");
          await waitForText(page, "#cube-cs-deep-outer-seq", "100");
          await waitForText(page, "#cube-cs-deep-middle-seq", "100");
          await waitForText(page, "#cube-cs-deep-inner-seq", "100");
          await waitForText(page, "#cube-cs-deep-ttl-outer-seq", "100");
          await waitForText(page, "#cube-cs-deep-ttl-middle-seq", "100");
          await waitForText(page, "#cube-cs-deep-ttl-inner-fast-seq", "100");

          // 1. Middle-only revalidateTag: poison Host, Outer, Inner; bump Middle -> ONLY Middle updates
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeCsDeepHostSeq: 999,
              cubeCsDeepOuterSeq: 999,
              cubeCsDeepInnerSeq: 999,
              cubeCsDeepMiddleSeq: 541,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-cs-deep-middle-tag");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-cs-deep-middle-seq", "541");
          assert((await readText(page, "#cube-cs-deep-host-seq")) === "100", "Host leaked 999 on Middle tag reval");
          assert((await readText(page, "#cube-cs-deep-outer-seq")) === "100", "Outer leaked 999 on Middle tag reval");
          assert((await readText(page, "#cube-cs-deep-inner-seq")) === "100", "Inner leaked 999 on Middle tag reval");

          // 2. Middle-only live refreshSlot("cube-cs-deep-middle", true) preserving Outer, Inner, and client counters + F5
          await page.click("#cube-cs-deep-outer-client-btn");
          await page.click("#cube-cs-deep-middle-client-btn");
          await page.click("#cube-cs-deep-inner-client-btn");
          const outerMount = await readText(page, "#cube-cs-deep-outer-client-mount");
          const middleMount = await readText(page, "#cube-cs-deep-middle-client-mount");
          const innerMount = await readText(page, "#cube-cs-deep-inner-client-mount");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeCsDeepHostSeq: 999,
              cubeCsDeepOuterSeq: 999,
              cubeCsDeepInnerSeq: 999,
              cubeCsDeepMiddleSeq: 542,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-cs-deep-middle", true);
          });
          await waitForText(page, "#cube-cs-deep-middle-seq", "542");
          assert((await readText(page, "#cube-cs-deep-host-seq")) === "100", "Host leaked 999 on live Middle refresh");
          assert((await readText(page, "#cube-cs-deep-outer-seq")) === "100", "Outer leaked 999 on live Middle refresh");
          assert((await readText(page, "#cube-cs-deep-inner-seq")) === "100", "Inner leaked 999 on live Middle refresh");
          assert((await readText(page, "#cube-cs-deep-outer-client-mount")) === outerMount, "Outer client remounted");
          assert((await readText(page, "#cube-cs-deep-outer-client-count")) === "1", "Outer client count lost");
          assert((await readText(page, "#cube-cs-deep-middle-client-mount")) === middleMount, "Middle client remounted");
          assert((await readText(page, "#cube-cs-deep-middle-client-count")) === "1", "Middle client count lost");
          assert((await readText(page, "#cube-cs-deep-inner-client-mount")) === innerMount, "Inner client remounted");
          assert((await readText(page, "#cube-cs-deep-inner-client-count")) === "1", "Inner client count lost");

          // F5 persistence check
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-cs-deep-middle-seq", "542");
          assert((await readText(page, "#cube-cs-deep-outer-seq")) === "100", "Outer did not stay 100 across F5");
          assert((await readText(page, "#cube-cs-deep-inner-seq")) === "100", "Inner did not stay 100 across F5");

          // 3. Deep 1s TTL InnerFast inside 3600s -> 3600s parents
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeCsDeepTtlOuterSeq: 999,
              cubeCsDeepTtlMiddleSeq: 999,
              cubeCsDeepTtlInnerFastSeq: 543,
            });
          });
          await delayMs(1350);
          await page.reload({ waitUntil: "networkidle" });
          assert((await readText(page, "#cube-cs-deep-ttl-outer-seq")) === "100", "TTL Outer leaked 999 on SWR #1");
          assert((await readText(page, "#cube-cs-deep-ttl-middle-seq")) === "100", "TTL Middle leaked 999 on SWR #1");
          await delayMs(400);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-cs-deep-ttl-inner-fast-seq", "543");
          assert((await readText(page, "#cube-cs-deep-ttl-outer-seq")) === "100", "TTL Outer leaked 999 after InnerFast 1s regen");
          assert((await readText(page, "#cube-cs-deep-ttl-middle-seq")) === "100", "TTL Middle leaked 999 after InnerFast 1s regen");

          guards.assertClean("cube-51-cs-deep");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-cs-deep-middle-tag");
            }
          });
          return "Middle tag(541) & live refreshSlot(542) kept Outer/Inner=100 & all 3 client probes · deep 1s TTL=543 OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 52 (Stage 2 — Axis Y): Shared CacheSlot Across Multiple Routes (route-a & route-b)
    checks.push(
      await check("rigorous-cube-52-cs-shared: shared slot propagation across route-a & route-b via live refreshSlot and revalidateTag", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/cs-shared/route-a`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-shared-global-tag");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/cs-shared/route-a");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/cs-shared/route-b");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-cs-shared-a-host-seq", "100");
          await waitForText(page, "#cube-cs-shared-global-seq", "100");

          // Warm route-b baseline too
          await page.goto(`${base}/rigorous/cube/cs-shared/route-b`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-cs-shared-b-host-seq", "100");
          await waitForText(page, "#cube-cs-shared-global-seq", "100");

          // 1. On route-a: poison BOTH hosts (999), bump shared slot -> live refreshSlot on route-a
          await page.goto(`${base}/rigorous/cube/cs-shared/route-a`, { waitUntil: "networkidle" });
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeCsSharedRouteAHostSeq: 999,
              cubeCsSharedRouteBHostSeq: 999,
              cubeCsSharedGlobalSlotSeq: 551,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-shared-global-slot", true);
          });
          await waitForText(page, "#cube-cs-shared-global-seq", "551");
          assert((await readText(page, "#cube-cs-shared-a-host-seq")) === "100", "route-a host leaked 999 on live refreshSlot");

          // Hard-navigate to route-b: MUST reflect refreshed shared slot (551) while route-b host stays 100!
          await page.goto(`${base}/rigorous/cube/cs-shared/route-b`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-cs-shared-global-seq", "551");
          assert((await readText(page, "#cube-cs-shared-b-host-seq")) === "100", "route-b host leaked 999 on shared slot propagation");

          // 2. revalidateTag("cube-shared-global-tag") updates BOTH routes while keeping both hosts frozen
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeCsSharedRouteAHostSeq: 999,
              cubeCsSharedRouteBHostSeq: 999,
              cubeCsSharedGlobalSlotSeq: 552,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-shared-global-tag");
          });
          await page.goto(`${base}/rigorous/cube/cs-shared/route-a`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-cs-shared-global-seq", "552");
          assert((await readText(page, "#cube-cs-shared-a-host-seq")) === "100", "route-a host leaked 999 on revalidateTag");

          await page.goto(`${base}/rigorous/cube/cs-shared/route-b`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-cs-shared-global-seq", "552");
          assert((await readText(page, "#cube-cs-shared-b-host-seq")) === "100", "route-b host leaked 999 on revalidateTag");

          guards.assertClean("cube-52-cs-shared");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-shared-global-tag");
            }
          });
          return "live refreshSlot on route-a propagated 551 -> route-b (hosts=100) · revalidateTag propagated 552 to both";
        } finally {
          await page.close();
        }
      })
    );

    // Check 53 (Stage 2 — Axis Y): CacheSlot Error Resilience During refreshSlot / revalidateTag
    checks.push(
      await check("rigorous-cube-53-cs-error: fragile slot throws during refresh -> preserves last-known-good cache & healthy sibling, then recovers", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page, { allowErrorBoundary: true });
        try {
          await page.goto(`${base}/rigorous/cube/cs-error`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-cs-fragile-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-cs-healthy-tag");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/cs-error");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-cs-err-host-seq", "100");
          await waitForText(page, "#cube-cs-err-fragile-seq", "100");
          await waitForText(page, "#cube-cs-err-healthy-seq", "100");

          // 1. Toggle throw=true + trigger refreshSlot("cube-cs-fragile", true): MUST preserve last-known-good 100!
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeCsErrHostSeq: 999,
              cubeCsErrHealthySeq: 999,
              cubeCsErrFragileShouldThrow: true,
              cubeCsErrFragileSeq: 561,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-cs-fragile", true);
          });
          await delayMs(500);

          const liveHost = await readText(page, "#cube-cs-err-host-seq");
          const liveHealthy = await readText(page, "#cube-cs-err-healthy-seq");
          assert(liveHost === "100", `Host must stay 100 during fragile throw (got ${liveHost})`);
          assert(liveHealthy === "100", `Healthy sibling slot must stay 100 (got ${liveHealthy})`);
          const hasFragileSeqLive = (await page.locator("#cube-cs-err-fragile-seq").count()) > 0;
          assert(
            hasFragileSeqLive && (await readText(page, "#cube-cs-err-fragile-seq")) === "100",
            "fragile slot did NOT fall back to last-known-good cached value 100 on throw during refreshSlot"
          );

          // Hard reload while still throwing must also keep last-known-good 100 intact on disk
          await page.reload({ waitUntil: "networkidle" });
          assert((await readText(page, "#cube-cs-err-host-seq")) === "100", "Host must stay 100 across F5 after fragile throw");
          assert((await readText(page, "#cube-cs-err-healthy-seq")) === "100", "Healthy slot must stay 100 across F5");
          assert(
            (await page.locator("#cube-cs-err-fragile-seq").count()) > 0 &&
              (await readText(page, "#cube-cs-err-fragile-seq")) === "100",
            "fragile cached slot corrupted on disk after throw"
          );

          // 2. Toggle throw=false + bump to 562 + refreshSlot -> seamless recovery & F5 persistence
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeCsErrFragileShouldThrow: false,
              cubeCsErrFragileSeq: 562,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-cs-fragile", true);
          });
          await waitForText(page, "#cube-cs-err-fragile-seq", "562");
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-cs-err-fragile-seq", "562");
          assert((await readText(page, "#cube-cs-err-host-seq")) === "100", "Host must stay 100 after recovery");
          assert((await readText(page, "#cube-cs-err-healthy-seq")) === "100", "Healthy slot must stay 100 after recovery");

          guards.assertClean("cube-53-cs-error");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-cs-fragile-tag");
            }
          });
          return "fragile throw kept last-known-good 100 (live + F5) & healthy sibling=100 · recovered cleanly to 562";
        } finally {
          await page.close();
        }
      })
    );

    // Check 54 (Stage 3 — Axis Z): High-Concurrency Stampede During 1s PPR Shell TTL Expiration
    checks.push(
      await check("rigorous-cube-54-ppr-stampede: 12 concurrent fetches + browser during 1s PPR shell TTL expiry (dedup <=1 & causal consistency)", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/ppr-stampede`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
          });
          await delayMs(1150);
          await page.reload({ waitUntil: "networkidle" });
          await delayMs(350);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ppr-stampede-shell-seq", "100");
          await waitForText(page, "#cube-ppr-stampede-hole-seq", "100");

          // Prepare stampede: reset execCount=0, set delay=80ms, mutate shell=571 & hole=572, wait past 1s TTL
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubePprStampedeShellSeq: 571,
              cubePprStampedeHoleSeq: 572,
              cubePprStampedeExecCount: 0,
              cubePprStampedeDelayMs: 80,
            });
          });
          await delayMs(1350);

          // Fire 12 simultaneous HTTP requests + 1 concurrent Playwright page load!
          const stampedeUrl = `${base}/rigorous/cube/ppr-stampede`;
          const httpPromises = Array.from({ length: 12 }, () =>
            fetch(stampedeUrl).then(async (r) => ({ status: r.status, html: await r.text() }))
          );
          const browserPromise = page.goto(stampedeUrl, { waitUntil: "networkidle" });
          const [httpResults] = await Promise.all([Promise.all(httpPromises), browserPromise]);

          for (let i = 0; i < httpResults.length; i += 1) {
            const { status, html } = httpResults[i];
            assert(status === 200, `concurrent request #${i + 1} returned HTTP ${status}`);
            const domShellMatch = html.match(/id="cube-ppr-stampede-shell-seq"[^>]*>(\d+)</);
            assert(domShellMatch, `concurrent request #${i + 1} missing shell seq in SSR HTML`);
            const domShellVal = domShellMatch[1];
            assert(
              domShellVal === "100" || domShellVal === "571",
              `unexpected shell seq ${domShellVal} on request #${i + 1}`
            );
            assert(html.includes("572"), `concurrent request #${i + 1} missing live dynamic hole 572`);

            // Causal snapshot invariant on Dinou: inline __DINOU_RSC_P__ must match SSR DOM shell seq!
            if (fw.id.startsWith("dinou")) {
              const flightChunks = [...html.matchAll(/__DINOU_RSC_P__\s*=\s*window\.__DINOU_RSC_P__\s*\|\|\s*\[\]\);\s*window\.__DINOU_RSC_P__\.push\(([\s\S]*?)\)<\/script>/g)].map(
                (m) => m[1]
              );
              const flightText = flightChunks.join("\n");
              if (flightText.includes("cube-ppr-stampede-shell-seq")) {
                const flightHas571 = /cube-ppr-stampede-shell-seq[^}]{0,120}571/.test(flightText);
                const flightHas100 = /cube-ppr-stampede-shell-seq[^}]{0,120}100/.test(flightText);
                if (domShellVal === "100") {
                  assert(!flightHas571, `causal mismatch on req #${i + 1}: SSR DOM had 100 but inline Flight had 571!`);
                } else if (domShellVal === "571") {
                  assert(!flightHas100, `causal mismatch on req #${i + 1}: SSR DOM had 571 but inline Flight had 100!`);
                }
              }
            }
          }

          // Wait for background SWR regen to settle, then check stampede dedup counter!
          await delayMs(500);
          const stateAfterStampede = await page.evaluate(async () => window.__BENCH_RIGOROUS__.getState());
          const execCount = Number(stateAfterStampede.cubePprStampedeExecCount);
          assert(
            execCount >= 1 && execCount <= 1,
            `PPR shell stampede dedup violated: expected exactly 1 regeneration under 13 concurrent requests, got ${execCount}`
          );

          // Post-settle reload must serve fresh shell=571 + live hole=572 with 0 hydration errors
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ppr-stampede-shell-seq", "571");
          await waitForText(page, "#cube-ppr-stampede-hole-seq", "572");

          guards.assertClean("cube-54-ppr-stampede");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
          });
          return `12 concurrent HTTP + browser all 200 OK & causally consistent · shell regen count=${execCount} (deduped) · post-settle=571/572`;
        } finally {
          await page.close();
        }
      })
    );

    // Check 55 (Stage 3 — Axis Z): Error Isolation & redirect() Inside a PPR Dynamic Hole
    checks.push(
      await check("rigorous-cube-55-ppr-hole-edge: PPR dynamic hole error isolation (sibling Hole A healthy), recovery & redirect()", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page, { allowErrorBoundary: true });
        try {
          await page.goto(`${base}/rigorous/cube/ppr-hole-edge`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/ppr-hole-edge");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ppr-edge-shell-seq", "100");
          await waitForText(page, "#cube-ppr-edge-hole-a-ok", "default-ok");
          await waitForText(page, "#cube-ppr-edge-hole-b-seq", "100");

          // 1. ?ok=healthy&failHole=1: shell stays 100, Hole A streams healthy/581, Hole B isolated
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubePprEdgeShellSeq: 999,
              cubePprEdgeHoleASeq: 581,
              cubePprEdgeHoleBSeq: 582,
            });
          });
          const failRes = await page.goto(`${base}/rigorous/cube/ppr-hole-edge?ok=healthy&failHole=1`, {
            waitUntil: "networkidle",
          });
          assert(failRes && failRes.status() === 200, `failHole=1 returned HTTP ${failRes?.status()}`);
          await waitForText(page, "#cube-ppr-edge-shell-seq", "100");
          await waitForText(page, "#cube-ppr-edge-hole-a-ok", "healthy");
          await waitForText(page, "#cube-ppr-edge-hole-a-seq", "581");
          const holeBText = await readText(page, "#cube-ppr-edge-hole-b-container");
          assert(
            /PPR Error|Isolated Hole Error|Simulated PPR Hole B crash/i.test(holeBText),
            `Hole B error not isolated cleanly in container (got: ${holeBText})`
          );

          // 2. Recovery on clean page with strict zero-error guards: ?ok=recovered
          const cleanPage = await browser.newPage();
          const cleanGuards = attachStrictPageGuards(cleanPage);
          try {
            await page.evaluate(async () => {
              await window.__BENCH_RIGOROUS__.mutateState({
                cubePprEdgeShellSeq: 999,
                cubePprEdgeHoleASeq: 583,
                cubePprEdgeHoleBSeq: 584,
              });
            });
            await cleanPage.goto(`${base}/rigorous/cube/ppr-hole-edge?ok=recovered`, { waitUntil: "networkidle" });
            await waitForText(cleanPage, "#cube-ppr-edge-shell-seq", "100");
            await waitForText(cleanPage, "#cube-ppr-edge-hole-a-ok", "recovered");
            await waitForText(cleanPage, "#cube-ppr-edge-hole-a-seq", "583");
            await waitForText(cleanPage, "#cube-ppr-edge-hole-b-seq", "584");
            cleanGuards.assertClean("cube-55-recovery");

            // 3. ?redirHole=1: redirects cleanly to /rigorous/ppr
            await cleanPage.goto(`${base}/rigorous/cube/ppr-hole-edge?redirHole=1`, { waitUntil: "domcontentloaded" });
            await cleanPage.waitForURL((u) => new URL(u).pathname === "/rigorous/ppr", { timeout: 10_000 });
            await cleanPage.waitForSelector("#ppr-rig-shell-seq", { timeout: 10_000 });
            cleanGuards.assertClean("cube-55-redirect");
          } finally {
            await cleanPage.close();
          }

          guards.assertClean("cube-55-failHole");

          await page.goto(`${base}/rigorous/cube/ppr-hole-edge`, { waitUntil: "networkidle" });
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
          });
          return "failHole isolated while shell=100 & Hole A=healthy/581 · recovered 583/584 (0 errors) · redirHole -> /rigorous/ppr";
        } finally {
          await page.close();
        }
      })
    );

    // Check 56 (Stage 4 — Pairwise X+Y Asymmetric): CacheSlot Inside a Dynamic Layout (revalidate=0) + Static L1 & Page
    checks.push(
      await check("rigorous-cube-56-pair-xy-asym: cached slot inside dynamic L2 (revalidate=0) + static L1/Page + live refreshSlot & tags", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/pair-xy-asym/dyn-l2`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-xy-l1-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-xy-dyn-l2-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-xy-page-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/pair-xy-asym");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/pair-xy-asym/dyn-l2");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-xy-l1-host-seq", "100");
          await waitForText(page, "#cube-xy-l1-slot-seq", "100");
          await waitForText(page, "#cube-xy-dyn-l2-host-seq", "100");
          await waitForText(page, "#cube-xy-dyn-l2-slot-seq", "100");
          await waitForText(page, "#cube-xy-page-host-seq", "100");
          await waitForText(page, "#cube-xy-page-slot-seq", "100");

          // 1. Poison all static hosts & all 3 slots; bump ONLY Dyn L2 host -> ONLY Dyn L2 host updates!
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeXyL1HostSeq: 999,
              cubeXyL1SlotSeq: 999,
              cubeXyDynL2SlotSeq: 999,
              cubeXyPageHostSeq: 999,
              cubeXyPageSlotSeq: 999,
              cubeXyDynL2HostSeq: 611,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-xy-dyn-l2-host-seq", "611");
          assert((await readText(page, "#cube-xy-l1-host-seq")) === "100", "L1 host leaked 999");
          assert((await readText(page, "#cube-xy-l1-slot-seq")) === "100", "L1 slot leaked 999");
          assert((await readText(page, "#cube-xy-dyn-l2-slot-seq")) === "100", "cached slot inside dynamic L2 leaked 999!");
          assert((await readText(page, "#cube-xy-page-host-seq")) === "100", "Page host leaked 999");
          assert((await readText(page, "#cube-xy-page-slot-seq")) === "100", "Page slot leaked 999");

          // 2. Live refreshSlot("cube-xy-dyn-l2-slot", true) preserving L2 client counter & NOT re-executing dynamic L2 host + F5 persistence
          await page.click("#cube-xy-dyn-l2-client-btn");
          const l2Mount = await readText(page, "#cube-xy-dyn-l2-client-mount");
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeXyDynL2HostSeq: 999,
              cubeXyDynL2SlotSeq: 613,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-xy-dyn-l2-slot", true);
          });
          await waitForText(page, "#cube-xy-dyn-l2-slot-seq", "613");
          assert(
            (await readText(page, "#cube-xy-dyn-l2-host-seq")) === "611",
            `live refreshSlot inside dynamic L2 must NOT re-execute dynamic L2 host (expected 611, got ${await readText(page, "#cube-xy-dyn-l2-host-seq")})`
          );
          assert((await readText(page, "#cube-xy-dyn-l2-client-mount")) === l2Mount, "Dyn L2 client remounted on slot refresh");
          assert((await readText(page, "#cube-xy-dyn-l2-client-count")) === "1", "Dyn L2 client count lost");
          assert((await readText(page, "#cube-xy-l1-host-seq")) === "100", "L1 host changed on L2 slot refresh");
          assert((await readText(page, "#cube-xy-page-host-seq")) === "100", "Page host changed on L2 slot refresh");

          // F5 with Dyn L2 slot poisoned 999 & Dyn L2 host=614 -> slot persists 613 while L2 host executes fresh 614!
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeXyDynL2SlotSeq: 999,
              cubeXyDynL2HostSeq: 614,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-xy-dyn-l2-host-seq", "614");
          assert((await readText(page, "#cube-xy-dyn-l2-slot-seq")) === "613", "L2 slot did not persist 613 across F5");

          // 3. revalidateTag on L1 slot & Page slot updates only those slots without touching L2 slot or caching L2
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeXyL1HostSeq: 999,
              cubeXyPageHostSeq: 999,
              cubeXyDynL2SlotSeq: 999,
              cubeXyL1SlotSeq: 615,
              cubeXyPageSlotSeq: 616,
              cubeXyDynL2HostSeq: 617,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-xy-l1-slot-tag");
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-xy-page-slot-tag");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-xy-l1-slot-seq", "615");
          await waitForText(page, "#cube-xy-page-slot-seq", "616");
          await waitForText(page, "#cube-xy-dyn-l2-host-seq", "617");
          assert((await readText(page, "#cube-xy-l1-host-seq")) === "100", "L1 host leaked 999 on slot tag reval");
          assert((await readText(page, "#cube-xy-dyn-l2-slot-seq")) === "613", "L2 slot changed on unrelated slot tag reval");
          assert((await readText(page, "#cube-xy-page-host-seq")) === "100", "Page host leaked 999 on slot tag reval");

          guards.assertClean("cube-56-pair-xy-asym");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-xy-l1-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-xy-dyn-l2-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-xy-page-slot-tag");
            }
          });
          return "Dyn L2 host live (611->614->617) while embedded L2 slot cached (100->613) + L1/Page slots surgical (615/616)";
        } finally {
          await page.close();
        }
      })
    );

    // Check 57 (Stage 4 — Pairwise X+Z Asymmetric): PPR L1 -> Dynamic L2 (revalidate=0) -> PPR Page (noDynamic + Hole)
    checks.push(
      await check("rigorous-cube-57-pair-xz-asym: PPR L1 + hole -> Dynamic L2 -> PPR Page (noDynamic + hole) & surgical revalidatePage", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/pair-xz-asym/dyn-l2`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/pair-xz-asym");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/pair-xz-asym/dyn-l2");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-xz-l1-shell-seq", "100");
          await waitForText(page, "#cube-xz-l1-hole-seq", "100");
          await waitForText(page, "#cube-xz-dyn-l2-seq", "100");
          await waitForText(page, "#cube-xz-page-shell-seq", "100");
          await waitForText(page, "#cube-xz-page-static-susp-seq", "100");
          await waitForText(page, "#cube-xz-page-hole-seq", "100");

          // 1. Poison all 3 static regions; set xz_user=zephyr & bump L1 hole, Dyn L2, Page hole
          await page.context().addCookies([{ name: "xz_user", value: "zephyr", url: base }]);
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeXzL1ShellSeq: 999,
              cubeXzPageShellSeq: 999,
              cubeXzPageStaticSuspSeq: 999,
              cubeXzL1HoleSeq: 621,
              cubeXzDynL2Seq: 622,
              cubeXzPageHoleSeq: 623,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-xz-l1-hole-seq", "621");
          await waitForText(page, "#cube-xz-l1-hole-user", "zephyr");
          await waitForText(page, "#cube-xz-dyn-l2-seq", "622");
          await waitForText(page, "#cube-xz-page-hole-seq", "623");
          assert((await readText(page, "#cube-xz-l1-shell-seq")) === "100", "L1 PPR shell leaked 999");
          assert((await readText(page, "#cube-xz-page-shell-seq")) === "100", "Page PPR shell under Dyn L2 leaked 999!");
          assert((await readText(page, "#cube-xz-page-static-susp-seq")) === "100", "Page noDynamic static Suspense leaked 999!");

          // 2. Surgical revalidatePage updates ONLY Page shell + static Suspense without caching L2 or re-executing L1 shell
          await page.context().addCookies([{ name: "xz_user", value: "solaris", url: base }]);
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeXzL1ShellSeq: 999,
              cubeXzL1HoleSeq: 624,
              cubeXzDynL2Seq: 625,
              cubeXzPageShellSeq: 626,
              cubeXzPageStaticSuspSeq: 627,
              cubeXzPageHoleSeq: 628,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/pair-xz-asym/dyn-l2");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-xz-l1-hole-seq", "624");
          await waitForText(page, "#cube-xz-l1-hole-user", "solaris");
          await waitForText(page, "#cube-xz-dyn-l2-seq", "625");
          await waitForText(page, "#cube-xz-page-shell-seq", "626");
          await waitForText(page, "#cube-xz-page-static-susp-seq", "627");
          await waitForText(page, "#cube-xz-page-hole-seq", "628");
          assert((await readText(page, "#cube-xz-l1-shell-seq")) === "100", "L1 PPR shell must stay 100 after revalidatePage");

          // 3. Verify L2 remains dynamic on subsequent reload
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeXzL1ShellSeq: 999,
              cubeXzPageShellSeq: 999,
              cubeXzDynL2Seq: 629,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-xz-dyn-l2-seq", "629");
          assert((await readText(page, "#cube-xz-l1-shell-seq")) === "100", "L1 PPR shell must stay 100 on post-reval reload");
          assert((await readText(page, "#cube-xz-page-shell-seq")) === "626", "Page PPR shell must stay 626 on post-reval reload");

          guards.assertClean("cube-57-pair-xz-asym");

          await page.context().clearCookies();
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/pair-xz-asym/dyn-l2");
            }
          });
          return "PPR L1(100)+hole(zephyr->solaris) -> Dyn L2(622->625->629) -> PPR Page(100->626, noDynamic=627)+hole · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 58 (Stage 4 — Pairwise X+Z Per-Level TTL): L1 PPR 1s -> L2 PPR 3600s -> Page PPR 3600s
    checks.push(
      await check("rigorous-cube-58-pair-xz-ttl: PPR layout chain with 1s L1 TTL (L1 1s -> L2 3600s -> Page 3600s) + 3 live holes", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/pair-xz-ttl/l2`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/pair-xz-ttl");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/pair-xz-ttl/l2");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/pair-xz-ttl/l2");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-xzttl-l1-shell-seq", "100");
          await waitForText(page, "#cube-xzttl-l2-shell-seq", "100");
          await waitForText(page, "#cube-xzttl-page-shell-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeXzTtlL2ShellSeq: 999,
              cubeXzTtlPageShellSeq: 999,
              cubeXzTtlL1ShellSeq: 631,
              cubeXzTtlL1HoleSeq: 632,
              cubeXzTtlL2HoleSeq: 633,
              cubeXzTtlPageHoleSeq: 634,
            });
          });
          await delayMs(1350);

          // Reload #1 (SWR trigger)
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-xzttl-l1-hole-seq", "632");
          await waitForText(page, "#cube-xzttl-l2-hole-seq", "633");
          await waitForText(page, "#cube-xzttl-page-hole-seq", "634");
          assert((await readText(page, "#cube-xzttl-l2-shell-seq")) === "100", "L2 PPR shell leaked 999 on SWR #1");
          assert((await readText(page, "#cube-xzttl-page-shell-seq")) === "100", "Page PPR shell leaked 999 on SWR #1");

          await delayMs(400);
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeXzTtlL1HoleSeq: 635,
              cubeXzTtlL2HoleSeq: 636,
              cubeXzTtlPageHoleSeq: 637,
            });
          });
          // Reload #2 (post-SWR)
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-xzttl-l1-shell-seq", "631");
          await waitForText(page, "#cube-xzttl-l1-hole-seq", "635");
          await waitForText(page, "#cube-xzttl-l2-hole-seq", "636");
          await waitForText(page, "#cube-xzttl-page-hole-seq", "637");
          assert((await readText(page, "#cube-xzttl-l2-shell-seq")) === "100", "L2 PPR shell leaked 999 after L1 1s regen");
          assert((await readText(page, "#cube-xzttl-page-shell-seq")) === "100", "Page PPR shell leaked 999 after L1 1s regen");

          guards.assertClean("cube-58-pair-xz-ttl");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
          });
          return "L1 PPR 1s TTL updated to 631 while L2/Page PPR shells stayed 100 + all 3 dynamic holes streamed live · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 59 (Stage 4 — Pairwise Y+Z Deep): Nested CacheSlots (Outer -> Inner + 1s InnerTtl) Inside a PPR Dynamic Hole
    checks.push(
      await check("rigorous-cube-59-pair-yz-nested-hole: nested Outer->Inner + 1s InnerTtl CacheSlots inside a PPR dynamic hole", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/pair-yz-nested-hole`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-yz-hole-outer-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-yz-hole-inner-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-yz-hole-inner-ttl-tag");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/pair-yz-nested-hole");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-yz-shell-seq", "100");
          await waitForText(page, "#cube-yz-hole-host-seq", "100");
          await waitForText(page, "#cube-yz-hole-outer-seq", "100");
          await waitForText(page, "#cube-yz-hole-inner-seq", "100");
          await waitForText(page, "#cube-yz-hole-inner-ttl-seq", "100");

          // 1. Live refreshSlot("cube-yz-hole-outer", true) with Inner & enclosing hole host poisoned -> Outer=642, Inner=100, HoleHost=100!
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeYzShellSeq: 999,
              cubeYzHoleInnerSeq: 999,
              cubeYzHoleHostSeq: 999,
              cubeYzHoleOuterSeq: 642,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-yz-hole-outer", true);
          });
          await waitForText(page, "#cube-yz-hole-outer-seq", "642");
          assert((await readText(page, "#cube-yz-shell-seq")) === "100", "PPR shell leaked 999 on Outer hole-slot refresh");
          assert((await readText(page, "#cube-yz-hole-inner-seq")) === "100", "Inner hole-slot leaked 999 on Outer refresh!");
          assert(
            (await readText(page, "#cube-yz-hole-host-seq")) === "100",
            `live refreshSlot(outer) inside PPR hole must NOT re-execute enclosing hole host (expected 100, got ${await readText(page, "#cube-yz-hole-host-seq")})`
          );

          // F5 persistence
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeYzHoleOuterSeq: 999,
              cubeYzHoleInnerSeq: 999,
              cubeYzHoleHostSeq: 643,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-yz-hole-host-seq", "643");
          assert((await readText(page, "#cube-yz-shell-seq")) === "100", "Shell changed across F5");
          assert((await readText(page, "#cube-yz-hole-outer-seq")) === "642", "Outer slot did not persist 642 across F5");
          assert((await readText(page, "#cube-yz-hole-inner-seq")) === "100", "Inner slot did not stay 100 across F5");

          // 2. Live refreshSlot("cube-yz-hole-inner", true) with Outer & enclosing hole host poisoned -> Inner=645, Outer=642, HoleHost=643!
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeYzShellSeq: 999,
              cubeYzHoleOuterSeq: 999,
              cubeYzHoleHostSeq: 999,
              cubeYzHoleInnerSeq: 645,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-yz-hole-inner", true);
          });
          await waitForText(page, "#cube-yz-hole-inner-seq", "645");
          assert(
            (await readText(page, "#cube-yz-hole-host-seq")) === "643",
            `live refreshSlot(inner) inside PPR hole must NOT re-execute enclosing hole host (expected 643, got ${await readText(page, "#cube-yz-hole-host-seq")})`
          );
          assert((await readText(page, "#cube-yz-shell-seq")) === "100", "Shell changed on Inner refresh");
          assert((await readText(page, "#cube-yz-hole-outer-seq")) === "642", "Outer slot leaked 999 on Inner refresh");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeYzHoleOuterSeq: 999,
              cubeYzHoleInnerSeq: 999,
              cubeYzHoleHostSeq: 646,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-yz-hole-host-seq", "646");
          assert((await readText(page, "#cube-yz-hole-outer-seq")) === "642", "Outer slot lost 642 across F5");
          assert((await readText(page, "#cube-yz-hole-inner-seq")) === "645", "Inner slot lost 645 across F5");

          // 3. 1s TTL InnerTtl inside 3600s Outer inside PPR Hole expires cleanly via 2-reload SWR
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeYzShellSeq: 999,
              cubeYzHoleOuterSeq: 999,
              cubeYzHoleInnerSeq: 999,
              cubeYzHoleHostSeq: 647,
              cubeYzHoleInnerTtlSeq: 648,
            });
          });
          await delayMs(1350);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-yz-hole-host-seq", "647");
          assert((await readText(page, "#cube-yz-shell-seq")) === "100", "Shell leaked 999 on InnerTtl SWR #1");
          assert((await readText(page, "#cube-yz-hole-outer-seq")) === "642", "Outer leaked 999 on InnerTtl SWR #1");
          assert((await readText(page, "#cube-yz-hole-inner-seq")) === "645", "Inner leaked 999 on InnerTtl SWR #1");

          await delayMs(400);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-yz-hole-inner-ttl-seq", "648");
          assert((await readText(page, "#cube-yz-shell-seq")) === "100", "Shell leaked 999 after InnerTtl regen");
          assert((await readText(page, "#cube-yz-hole-outer-seq")) === "642", "Outer leaked 999 after InnerTtl regen");
          assert((await readText(page, "#cube-yz-hole-inner-seq")) === "645", "Inner leaked 999 after InnerTtl regen");

          guards.assertClean("cube-59-pair-yz-nested-hole");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-yz-hole-outer-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-yz-hole-inner-tag");
            }
          });
          return "inside PPR hole: Outer=642 kept Inner=100 · Inner=645 kept Outer=642 · 1s InnerTtl=648 · Shell=100 · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 60 (Stage 5 — Triple Synergy X+Y+Z): Ultimate Asymmetric Triple Synergy
    checks.push(
      await check("rigorous-cube-60-triple-asym: L1 PPR+Slot+Hole -> Dyn L2+Slot -> L3 PPR+Slot+Hole -> Page PPR+ShellSlot+Hole+HoleSlot", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/triple-asym/dyn-l2/l3`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-ta-l1-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-ta-dyn-l2-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-ta-l3-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-ta-page-shell-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-ta-page-hole-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/triple-asym");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/triple-asym/dyn-l2/l3");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/triple-asym/dyn-l2/l3");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ta-l1-shell-seq", "100");
          await waitForText(page, "#cube-ta-l1-slot-seq", "100");
          await waitForText(page, "#cube-ta-dyn-l2-host-seq", "100");
          await waitForText(page, "#cube-ta-dyn-l2-slot-seq", "100");
          await waitForText(page, "#cube-ta-l3-shell-seq", "100");
          await waitForText(page, "#cube-ta-l3-slot-seq", "100");
          await waitForText(page, "#cube-ta-page-shell-seq", "100");
          await waitForText(page, "#cube-ta-page-shell-slot-seq", "100");
          await waitForText(page, "#cube-ta-page-hole-slot-seq", "100");

          // 1. Poison all 3 static shells & all 5 slots; bump Dyn L2 & all 3 PPR holes
          await page.context().addCookies([{ name: "ta_user", value: "atlas", url: base }]);
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTaL1ShellSeq: 999,
              cubeTaL1SlotSeq: 999,
              cubeTaDynL2SlotSeq: 999,
              cubeTaL3ShellSeq: 999,
              cubeTaL3SlotSeq: 999,
              cubeTaPageShellSeq: 999,
              cubeTaPageShellSlotSeq: 999,
              cubeTaPageHoleSlotSeq: 999,
              cubeTaL1HoleSeq: 651,
              cubeTaDynL2HostSeq: 652,
              cubeTaL3HoleSeq: 653,
              cubeTaPageHoleHostSeq: 654,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ta-l1-hole-seq", "651");
          await waitForText(page, "#cube-ta-l1-hole-user", "atlas");
          await waitForText(page, "#cube-ta-dyn-l2-host-seq", "652");
          await waitForText(page, "#cube-ta-l3-hole-seq", "653");
          await waitForText(page, "#cube-ta-page-hole-host-seq", "654");
          assert((await readText(page, "#cube-ta-l1-shell-seq")) === "100", "L1 shell leaked 999");
          assert((await readText(page, "#cube-ta-l1-slot-seq")) === "100", "L1 slot leaked 999");
          assert((await readText(page, "#cube-ta-dyn-l2-slot-seq")) === "100", "Dyn L2 slot leaked 999");
          assert((await readText(page, "#cube-ta-l3-shell-seq")) === "100", "L3 shell under Dyn L2 leaked 999");
          assert((await readText(page, "#cube-ta-l3-slot-seq")) === "100", "L3 slot leaked 999");
          assert((await readText(page, "#cube-ta-page-shell-seq")) === "100", "Page shell leaked 999");
          assert((await readText(page, "#cube-ta-page-shell-slot-seq")) === "100", "Page shell slot leaked 999");
          assert((await readText(page, "#cube-ta-page-hole-slot-seq")) === "100", "Page hole slot leaked 999");

          // 2. Live refreshSlot on ALL 5 slots preserving all 3 client counters + F5 persistence
          await page.click("#cube-ta-l1-client-btn");
          await page.click("#cube-ta-dyn-l2-client-btn");
          await page.click("#cube-ta-l3-client-btn");
          const m1 = await readText(page, "#cube-ta-l1-client-mount");
          const m2 = await readText(page, "#cube-ta-dyn-l2-client-mount");
          const m3 = await readText(page, "#cube-ta-l3-client-mount");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTaL1HoleSeq: 999,
              cubeTaDynL2HostSeq: 999,
              cubeTaL3HoleSeq: 999,
              cubeTaPageHoleHostSeq: 999,
              cubeTaL1SlotSeq: 661,
              cubeTaDynL2SlotSeq: 662,
              cubeTaL3SlotSeq: 663,
              cubeTaPageShellSlotSeq: 664,
              cubeTaPageHoleSlotSeq: 665,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-ta-l1-slot", true);
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-ta-dyn-l2-slot", true);
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-ta-l3-slot", true);
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-ta-page-shell-slot", true);
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-ta-page-hole-slot", true);
          });
          await waitForText(page, "#cube-ta-l1-slot-seq", "661");
          await waitForText(page, "#cube-ta-dyn-l2-slot-seq", "662");
          await waitForText(page, "#cube-ta-l3-slot-seq", "663");
          await waitForText(page, "#cube-ta-page-shell-slot-seq", "664");
          await waitForText(page, "#cube-ta-page-hole-slot-seq", "665");

          assert((await readText(page, "#cube-ta-l1-shell-seq")) === "100", "L1 shell mutated on live slot refreshes");
          assert((await readText(page, "#cube-ta-l3-shell-seq")) === "100", "L3 shell mutated on live slot refreshes");
          assert((await readText(page, "#cube-ta-page-shell-seq")) === "100", "Page shell mutated on live slot refreshes");
          assert(
            (await readText(page, "#cube-ta-dyn-l2-host-seq")) === "652" &&
              (await readText(page, "#cube-ta-page-hole-host-seq")) === "654",
            `live refreshSlot across 4-level asymmetric triple synergy must NOT re-execute dynamic L2 or PPR hole hosts (got dynL2=${await readText(page, "#cube-ta-dyn-l2-host-seq")}, pageHole=${await readText(page, "#cube-ta-page-hole-host-seq")})`
          );
          assert((await readText(page, "#cube-ta-l1-client-mount")) === m1 && (await readText(page, "#cube-ta-l1-client-count")) === "1", "L1 client state lost");
          assert((await readText(page, "#cube-ta-dyn-l2-client-mount")) === m2 && (await readText(page, "#cube-ta-dyn-l2-client-count")) === "1", "L2 client state lost");
          assert((await readText(page, "#cube-ta-l3-client-mount")) === m3 && (await readText(page, "#cube-ta-l3-client-count")) === "1", "L3 client state lost");

          // F5 persistence of all 5 slots while Dyn L2 executes fresh
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTaL1SlotSeq: 999,
              cubeTaDynL2SlotSeq: 999,
              cubeTaL3SlotSeq: 999,
              cubeTaPageShellSlotSeq: 999,
              cubeTaPageHoleSlotSeq: 999,
              cubeTaDynL2HostSeq: 666,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ta-dyn-l2-host-seq", "666");
          assert((await readText(page, "#cube-ta-l1-slot-seq")) === "661", "L1 slot lost 661 across F5");
          assert((await readText(page, "#cube-ta-dyn-l2-slot-seq")) === "662", "L2 slot lost 662 across F5");
          assert((await readText(page, "#cube-ta-l3-slot-seq")) === "663", "L3 slot lost 663 across F5");
          assert((await readText(page, "#cube-ta-page-shell-slot-seq")) === "664", "Page shell slot lost 664 across F5");
          assert((await readText(page, "#cube-ta-page-hole-slot-seq")) === "665", "Page hole slot lost 665 across F5");

          // 3. Surgical revalidateLayout(L3): updates ONLY L3 shell while preserving L1, Page, and ALL 5 refreshed slots!
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTaL1ShellSeq: 999,
              cubeTaPageShellSeq: 999,
              cubeTaL3ShellSeq: 670,
              cubeTaDynL2HostSeq: 671,
              cubeTaL1HoleSeq: 672,
              cubeTaL3HoleSeq: 673,
              cubeTaPageHoleHostSeq: 674,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/triple-asym/dyn-l2/l3");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ta-l3-shell-seq", "670");
          await waitForText(page, "#cube-ta-dyn-l2-host-seq", "671");
          await waitForText(page, "#cube-ta-l1-hole-seq", "672");
          await waitForText(page, "#cube-ta-l3-hole-seq", "673");
          await waitForText(page, "#cube-ta-page-hole-host-seq", "674");
          assert((await readText(page, "#cube-ta-l1-shell-seq")) === "100", "L1 shell leaked 999 on L3 reval");
          assert((await readText(page, "#cube-ta-page-shell-seq")) === "100", "Page shell leaked 999 on L3 reval");
          assert((await readText(page, "#cube-ta-l1-slot-seq")) === "661", "L1 slot lost 661 on L3 reval");
          assert((await readText(page, "#cube-ta-dyn-l2-slot-seq")) === "662", "Dyn L2 slot lost 662 on L3 reval");
          assert((await readText(page, "#cube-ta-l3-slot-seq")) === "663", "L3 slot lost 663 on L3 reval");
          assert((await readText(page, "#cube-ta-page-shell-slot-seq")) === "664", "Page shell slot lost 664 on L3 reval");
          assert((await readText(page, "#cube-ta-page-hole-slot-seq")) === "665", "Page hole slot lost 665 on L3 reval");

          guards.assertClean("cube-60-triple-asym");

          await page.context().clearCookies();
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-ta-l1-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-ta-dyn-l2-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-ta-l3-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-ta-page-shell-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-ta-page-hole-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/triple-asym/dyn-l2/l3");
            }
          });
          return "4-level asym triple synergy: 5 live slots (661..665) + 3 probes + Dyn L2(671) + 3 holes + surgical L3(670) · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 61 (Stage 5 — Triple Synergy X+Y+Z): Shared Multi-Layer Cache Tag Ordering (slot -> layout -> page)
    checks.push(
      await check("rigorous-cube-61-triple-shared-tag: single revalidateTag('cube-shared-all') across L1 PPR + Slot + Page PPR (unrelated frozen)", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/triple-shared-tag`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-shared-all");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-st-unrelated");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-st-sibling");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-st-l1-shell-seq", "100");
          await waitForText(page, "#cube-st-shared-slot-seq", "100");
          await waitForText(page, "#cube-st-unrelated-slot-seq", "100");
          await waitForText(page, "#cube-st-page-shell-seq", "100");
          await waitForText(page, "#cube-st-page-hole-seq", "100");

          // Confirm sibling page baseline
          await page.goto(`${base}/rigorous/cube/triple-shared-tag/sibling`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-st-sibling-page-seq", "100");

          // Return to main page, poison unrelated slot & sibling page, bump shared L1 + Slot + Page + Hole
          await page.goto(`${base}/rigorous/cube/triple-shared-tag`, { waitUntil: "networkidle" });
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeStUnrelatedSlotSeq: 999,
              cubeStSiblingPageSeq: 999,
              cubeStL1ShellSeq: 681,
              cubeStSharedSlotSeq: 682,
              cubeStPageShellSeq: 683,
              cubeStPageHoleSeq: 684,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-shared-all");
          });

          // Hard reload main page: deterministic slot -> layout -> page consistency!
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-st-l1-shell-seq", "681");
          await waitForText(page, "#cube-st-shared-slot-seq", "682");
          await waitForText(page, "#cube-st-page-shell-seq", "683");
          await waitForText(page, "#cube-st-page-hole-seq", "684");
          assert((await readText(page, "#cube-st-unrelated-slot-seq")) === "100", "unrelated slot leaked 999 on shared tag reval");

          // Hard navigate to sibling page: L1 & shared slot reflect 681/682, unrelated slot=100, sibling page stays 100!
          await page.goto(`${base}/rigorous/cube/triple-shared-tag/sibling`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-st-l1-shell-seq", "681");
          await waitForText(page, "#cube-st-shared-slot-seq", "682");
          assert((await readText(page, "#cube-st-unrelated-slot-seq")) === "100", "unrelated slot leaked 999 on sibling page");
          assert((await readText(page, "#cube-st-sibling-page-seq")) === "100", "unrelated sibling page leaked 999 on shared tag reval");

          guards.assertClean("cube-61-triple-shared-tag");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-shared-all");
            }
          });
          return "single revalidateTag('cube-shared-all') updated L1(681)+Slot(682)+Page(683)+Hole(684) · unrelated slot & sibling=100 · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // =========================================================================
    // Phase 3 — Final Hardening & Edge-Case Checks (#62–#65)
    // =========================================================================

    // Check 62 (Phase 3 — Stage 1): Dynamic Route Params [id] + On-Demand ISG Under 3D Triple Synergy
    checks.push(
      await check("rigorous-cube-62-isg-param: dynamic [id] on-demand ISG (alpha & beta) under 3D Triple Synergy, per-instance reval & soft-nav", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          // 1. Cold on-demand ISG creation for /alpha?v=1 and /beta?v=2
          await page.goto(`${base}/rigorous/cube/isg-param/alpha?v=1`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/isg-param");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/isg-param/alpha");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/isg-param/alpha");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-isg-l1-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-isg-l2-slot-tag-alpha");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-isg-page-slot-tag-alpha");
            }
          });
          await page.goto(`${base}/rigorous/cube/isg-param/alpha?v=1`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-isg-l1-shell-seq", "100");
          await waitForText(page, "#cube-isg-l1-slot-seq", "100");
          await waitForText(page, "#cube-isg-l2-id", "alpha");
          await waitForText(page, "#cube-isg-l2-shell-seq", "100");
          await waitForText(page, "#cube-isg-l2-slot-seq", "100");
          await waitForText(page, "#cube-isg-l2-hole-v", "1");
          await waitForText(page, "#cube-isg-page-id", "alpha");
          await waitForText(page, "#cube-isg-page-shell-seq", "100");
          await waitForText(page, "#cube-isg-page-slot-seq", "100");

          // Cold on-demand ISG for /beta?v=2
          await page.goto(`${base}/rigorous/cube/isg-param/beta?v=2`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-isg-l2-id", "beta");
          await waitForText(page, "#cube-isg-l2-shell-seq", "100");
          await waitForText(page, "#cube-isg-l2-slot-seq", "100");
          await waitForText(page, "#cube-isg-l2-hole-v", "2");
          await waitForText(page, "#cube-isg-page-id", "beta");
          await waitForText(page, "#cube-isg-page-shell-seq", "100");
          await waitForText(page, "#cube-isg-page-slot-seq", "100");

          if (fw.id.startsWith("dinou")) {
            const isgDist = path.join(cwd, ".dinou", "dist2", "rigorous", "cube", "isg-param");
            assert(existsSync(path.join(isgDist, "alpha", "shell.layout.own.json")), "alpha missing persisted shell.layout.own.json");
            assert(existsSync(path.join(isgDist, "alpha", "shell.page.json")), "alpha missing persisted shell.page.json");
            assert(existsSync(path.join(isgDist, "beta", "shell.layout.own.json")), "beta missing persisted shell.layout.own.json");
            assert(existsSync(path.join(isgDist, "beta", "shell.page.json")), "beta missing persisted shell.page.json");
          }

          // 2. Per-instance isolation & poisoning: poison all shells & slots; bump ONLY dynamic holes
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeIsgL1ShellSeq: 999,
              cubeIsgL1SlotSeq: 999,
              cubeIsgAlphaL2ShellSeq: 999,
              cubeIsgAlphaL2SlotSeq: 999,
              cubeIsgAlphaPageShellSeq: 999,
              cubeIsgAlphaPageSlotSeq: 999,
              cubeIsgBetaL2ShellSeq: 999,
              cubeIsgBetaL2SlotSeq: 999,
              cubeIsgBetaPageShellSeq: 999,
              cubeIsgBetaPageSlotSeq: 999,
              cubeIsgL1HoleSeq: 701,
              cubeIsgAlphaL2HoleSeq: 702,
              cubeIsgAlphaPageHoleSeq: 703,
              cubeIsgBetaL2HoleSeq: 704,
              cubeIsgBetaPageHoleSeq: 705,
            });
          });

          await page.goto(`${base}/rigorous/cube/isg-param/alpha?v=3`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-isg-l1-hole-seq", "701");
          await waitForText(page, "#cube-isg-l2-hole-seq", "702");
          await waitForText(page, "#cube-isg-l2-hole-v", "3");
          await waitForText(page, "#cube-isg-page-hole-seq", "703");
          assert((await readText(page, "#cube-isg-l1-shell-seq")) === "100", "L1 shell leaked 999 on /alpha");
          assert((await readText(page, "#cube-isg-l1-slot-seq")) === "100", "L1 slot leaked 999 on /alpha");
          assert((await readText(page, "#cube-isg-l2-shell-seq")) === "100", "alpha L2 shell leaked 999");
          assert((await readText(page, "#cube-isg-l2-slot-seq")) === "100", "alpha L2 slot leaked 999");
          assert((await readText(page, "#cube-isg-page-shell-seq")) === "100", "alpha Page shell leaked 999");
          assert((await readText(page, "#cube-isg-page-slot-seq")) === "100", "alpha Page slot leaked 999");

          await page.goto(`${base}/rigorous/cube/isg-param/beta?v=4`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-isg-l1-hole-seq", "701");
          await waitForText(page, "#cube-isg-l2-hole-seq", "704");
          await waitForText(page, "#cube-isg-l2-hole-v", "4");
          await waitForText(page, "#cube-isg-page-hole-seq", "705");
          assert((await readText(page, "#cube-isg-l2-shell-seq")) === "100", "beta L2 shell leaked 999");
          assert((await readText(page, "#cube-isg-page-shell-seq")) === "100", "beta Page shell leaked 999");
          assert((await readText(page, "#cube-isg-page-slot-seq")) === "100", "beta Page slot leaked 999");

          // 3. Surgical per-instance live refreshSlot on /alpha -> updates ONLY alpha page slot & persists across F5
          await page.goto(`${base}/rigorous/cube/isg-param/alpha?v=3`, { waitUntil: "networkidle" });
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeIsgAlphaPageSlotSeq: 706 });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-isg-page-slot-alpha", true);
          });
          await waitForText(page, "#cube-isg-page-slot-seq", "706");
          assert((await readText(page, "#cube-isg-l1-shell-seq")) === "100", "L1 shell changed on alpha slot refresh");
          assert((await readText(page, "#cube-isg-l2-shell-seq")) === "100", "alpha L2 shell changed on alpha slot refresh");
          assert((await readText(page, "#cube-isg-page-shell-seq")) === "100", "alpha Page shell changed on alpha slot refresh");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeIsgAlphaPageSlotSeq: 999 });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-isg-page-slot-seq", "706");

          await page.goto(`${base}/rigorous/cube/isg-param/beta?v=4`, { waitUntil: "networkidle" });
          assert((await readText(page, "#cube-isg-page-slot-seq")) === "100", "beta page slot was affected by alpha refreshSlot!");

          // 4. Surgical revalidateLayout("/rigorous/cube/isg-param/alpha") -> updates ONLY alpha L2 shell
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeIsgAlphaL2ShellSeq: 707 });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/isg-param/alpha");
          });
          await page.goto(`${base}/rigorous/cube/isg-param/alpha?v=3`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-isg-l2-shell-seq", "707");
          assert((await readText(page, "#cube-isg-l1-shell-seq")) === "100", "L1 shell leaked 999 on alpha L2 reval");
          assert((await readText(page, "#cube-isg-page-shell-seq")) === "100", "alpha Page shell leaked 999 on alpha L2 reval");
          assert((await readText(page, "#cube-isg-page-slot-seq")) === "706", "alpha Page slot lost 706 on alpha L2 reval");

          // 5. Soft <Link> nav /alpha <-> /beta preserving L1 client probe
          await page.click("#cube-isg-l1-client-btn");
          const l1Mount = await readText(page, "#cube-isg-l1-client-mount");

          await page.click("#nav-isg-beta");
          await waitForText(page, "#cube-isg-l2-id", "beta");
          await waitForText(page, "#cube-isg-page-id", "beta");
          assert((await readText(page, "#cube-isg-l2-shell-seq")) === "100", "beta L2 shell leaked on soft-nav");
          assert((await readText(page, "#cube-isg-page-slot-seq")) === "100", "beta Page slot leaked on soft-nav");
          assert((await readText(page, "#cube-isg-l1-client-mount")) === l1Mount, "L1 remounted on alpha->beta soft-nav");
          assert((await readText(page, "#cube-isg-l1-client-count")) === "1", "L1 client count lost on alpha->beta");

          await page.click("#nav-isg-alpha");
          await waitForText(page, "#cube-isg-l2-id", "alpha");
          await waitForText(page, "#cube-isg-l2-shell-seq", "707");
          await waitForText(page, "#cube-isg-page-slot-seq", "706");
          assert((await readText(page, "#cube-isg-l1-client-mount")) === l1Mount, "L1 remounted on beta->alpha soft-nav");
          assert((await readText(page, "#cube-isg-l1-client-count")) === "1", "L1 client count lost on beta->alpha");

          guards.assertClean("cube-62-isg-param");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/isg-param/alpha");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-isg-page-slot-tag-alpha");
            }
          });
          return "cold ISG alpha/beta isolated · alpha slot=706 + L2=707 (beta=100) · soft-nav preserved L1 · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 63 (Phase 3 — Stage 3): Parallel Routes (@sidebar / @panel) Inside Asymmetric Chains (S -> D -> S)
    checks.push(
      await check("rigorous-cube-63-parallel-asym: parallel @sidebar (PPR+Slot) & @panel across S->D->S asymmetric chain + soft-nav", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/parallel-asym/dyn-l2`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-pa-sidebar-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/parallel-asym");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/parallel-asym/dyn-l2");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/parallel-asym/tab-b");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-pa-l1-shell-seq", "100");
          await waitForText(page, "#cube-pa-sidebar-slot-seq", "100");
          await waitForText(page, "#cube-pa-dyn-l2-seq", "100");
          await waitForText(page, "#cube-pa-panel-mode", "main");
          await waitForText(page, "#cube-pa-panel-seq", "100");
          await waitForText(page, "#cube-pa-page-a-shell-seq", "100");

          // 1. Direct SSR & reload: poison L1 shell, @sidebar slot, Page A shell; bump @sidebar hole, Dyn L2, @panel, Page A hole
          await page.context().addCookies([{ name: "pa_user", value: "luna", url: base }]);
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubePaL1ShellSeq: 999,
              cubePaSidebarSlotSeq: 999,
              cubePaPageAShellSeq: 999,
              cubePaPageBShellSeq: 999,
              cubePaSidebarHoleSeq: 721,
              cubePaDynL2Seq: 722,
              cubePaPanelMainSeq: 723,
              cubePaPageAHoleSeq: 724,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-pa-sidebar-hole-seq", "721");
          await waitForText(page, "#cube-pa-sidebar-hole-user", "luna");
          await waitForText(page, "#cube-pa-dyn-l2-seq", "722");
          await waitForText(page, "#cube-pa-panel-seq", "723");
          await waitForText(page, "#cube-pa-page-a-hole-seq", "724");
          assert((await readText(page, "#cube-pa-l1-shell-seq")) === "100", "L1 PPR shell leaked 999");
          assert((await readText(page, "#cube-pa-sidebar-slot-seq")) === "100", "@sidebar slot leaked 999");
          assert((await readText(page, "#cube-pa-page-a-shell-seq")) === "100", "Page A PPR shell under Dyn L2 leaked 999");

          // 2. Live refreshSlot("cube-pa-sidebar-slot", true) without re-executing L1/Page shells or dynamic L2 / sidebar hole + F5
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubePaL1ShellSeq: 999,
              cubePaPageAShellSeq: 999,
              cubePaDynL2Seq: 999,
              cubePaSidebarHoleSeq: 999,
              cubePaSidebarSlotSeq: 725,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-pa-sidebar-slot", true);
          });
          await waitForText(page, "#cube-pa-sidebar-slot-seq", "725");
          assert((await readText(page, "#cube-pa-l1-shell-seq")) === "100", "L1 shell mutated on @sidebar refreshSlot");
          assert((await readText(page, "#cube-pa-page-a-shell-seq")) === "100", "Page A shell mutated on @sidebar refreshSlot");
          assert(
            (await readText(page, "#cube-pa-dyn-l2-seq")) === "722",
            `live refreshSlot on @sidebar must NOT re-execute dynamic L2 (expected 722, got ${await readText(page, "#cube-pa-dyn-l2-seq")})`
          );

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubePaSidebarSlotSeq: 999,
              cubePaDynL2Seq: 726,
              cubePaSidebarHoleSeq: 721,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-pa-sidebar-slot-seq", "725");
          await waitForText(page, "#cube-pa-dyn-l2-seq", "726");

          // 3. Soft <Link> navigation between sibling routes with different @panel content preserving L1 client probe
          await page.click("#cube-pa-l1-client-btn");
          const l1Mount = await readText(page, "#cube-pa-l1-client-mount");
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubePaPanelTabBSeq: 727,
              cubePaPageBHoleSeq: 728,
              cubePaDynL2Seq: 729,
            });
          });
          await page.click("#nav-pa-tab-b");
          await waitForText(page, "#cube-pa-page-b-shell-seq", "100");
          await waitForText(page, "#cube-pa-page-b-hole-seq", "728");
          await waitForText(page, "#cube-pa-panel-mode", "tab-b");
          await waitForText(page, "#cube-pa-panel-seq", "727");
          assert((await readText(page, "#cube-pa-sidebar-slot-seq")) === "725", "@sidebar slot lost 725 on soft-nav to tab-b");
          assert((await readText(page, "#cube-pa-l1-client-mount")) === l1Mount, "L1 remounted on soft-nav to tab-b");
          assert((await readText(page, "#cube-pa-l1-client-count")) === "1", "L1 client count lost on soft-nav to tab-b");

          await page.click("#nav-pa-main");
          await waitForText(page, "#cube-pa-page-a-shell-seq", "100");
          await waitForText(page, "#cube-pa-panel-mode", "main");
          assert((await readText(page, "#cube-pa-l1-client-mount")) === l1Mount, "L1 remounted on soft-nav back to main");
          assert((await readText(page, "#cube-pa-l1-client-count")) === "1", "L1 client count lost on soft-nav back to main");

          guards.assertClean("cube-64-parallel-asym");

          await page.context().clearCookies();
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-pa-sidebar-slot-tag");
            }
          });
          return "S->D->S @sidebar(slot=725, hole=721/luna) + @panel(main<->tab-b) + L1 preserved · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 64 (Phase 3 — Stage 4): Client Lifecycle Stress (refreshSlot -> no_layout / reset_layout -> Browser Back / Forward)
    checks.push(
      await check("rigorous-cube-64-client-lifecycle: refreshSlot -> no_layout / reset_layout -> wildcard isolation -> Back/Forward history", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        const slotReqs = [];
        page.on("request", (req) => {
          const url = req.url();
          if (url.includes("/____rsc_slot____/")) {
            slotReqs.push(url);
          }
        });
        try {
          await page.goto(`${base}/rigorous/cube/lifecycle`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-lc-l1-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-lc-page-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-lc-nolayout-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-lc-reset-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/lifecycle");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/lifecycle");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/lifecycle/no-layout-dest");
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/lifecycle/reset-dest");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/lifecycle/reset-dest");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-lc-l1-shell-seq", "100");
          await waitForText(page, "#cube-lc-l1-slot-seq", "100");
          await waitForText(page, "#cube-lc-page-shell-seq", "100");
          await waitForText(page, "#cube-lc-page-slot-seq", "100");

          // 1. Live refreshSlot on L1 & Page slots -> V2 (731 / 732)
          await page.click("#cube-lc-l1-client-btn");
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeLcL1SlotSeq: 731,
              cubeLcPageSlotSeq: 732,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-lc-l1-slot", true);
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-lc-page-slot", true);
          });
          await waitForText(page, "#cube-lc-l1-slot-seq", "731");
          await waitForText(page, "#cube-lc-page-slot-seq", "732");

          // 2. Navigate to no_layout route -> wildcard refreshSlot('*') must NOT fetch unmounted previous slots!
          slotReqs.length = 0;
          await page.click("#nav-lc-nolayout");
          await waitForText(page, "#cube-lc-nolayout-slot-seq", "100");
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          slotReqs.length = 0;

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeLcL1SlotSeq: 999,
              cubeLcPageSlotSeq: 999,
              cubeLcNoLayoutHostSeq: 999,
              cubeLcNoLayoutSlotSeq: 733,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("*", true);
          });
          await waitForText(page, "#cube-lc-nolayout-slot-seq", "733");
          assert((await readText(page, "#cube-lc-nolayout-host-seq")) === "100", "no-layout host leaked 999 on wildcard refresh");
          if (fw.id.startsWith("dinou")) {
            const leaked = slotReqs.filter((u) => u.includes("cube-lc-l1-slot") || u.includes("cube-lc-page-slot"));
            assert(leaked.length === 0, `wildcard refreshSlot('*') on no_layout leaked fetches for unmounted slots: ${leaked.join(", ")}`);
          }

          // 3. Browser Back -> must display fresh V2 (731/732), NOT stale 100 or poisoned 999, and V2->V3 fires exactly 1 slot fetch!
          await page.goBack({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-lc-l1-slot-seq", "731");
          await waitForText(page, "#cube-lc-page-slot-seq", "732");
          assert((await readText(page, "#cube-lc-l1-shell-seq")) === "100", "L1 shell leaked after goBack");

          slotReqs.length = 0;
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeLcPageSlotSeq: 734 });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-lc-page-slot", true);
          });
          await waitForText(page, "#cube-lc-page-slot-seq", "734");
          if (fw.id.startsWith("dinou")) {
            const pageSlotReqs = slotReqs.filter((u) => u.includes("cube-lc-page-slot"));
            assert(pageSlotReqs.length === 1, `expected exactly 1 slot fetch after goBack remount, got ${pageSlotReqs.length}`);
          }

          // 4. Repeat cycle with reset_layout + Back + Forward
          await page.click("#nav-lc-reset");
          await waitForText(page, "#cube-lc-reset-slot-seq", "100");
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          slotReqs.length = 0;

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeLcL1SlotSeq: 999,
              cubeLcPageSlotSeq: 999,
              cubeLcResetLayoutSeq: 999,
              cubeLcResetPageSeq: 999,
              cubeLcResetSlotSeq: 735,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("*", true);
          });
          await waitForText(page, "#cube-lc-reset-slot-seq", "735");
          if (fw.id.startsWith("dinou")) {
            const leakedReset = slotReqs.filter((u) => u.includes("cube-lc-l1-slot") || u.includes("cube-lc-page-slot"));
            assert(leakedReset.length === 0, `wildcard refreshSlot('*') on reset_layout leaked unmounted slots: ${leakedReset.join(", ")}`);
          }

          await page.goBack({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-lc-l1-slot-seq", "731");
          await waitForText(page, "#cube-lc-page-slot-seq", "734");

          await page.goForward({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-lc-reset-slot-seq", "735");

          guards.assertClean("cube-65-client-lifecycle");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-lc-l1-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-lc-page-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-lc-nolayout-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-lc-reset-slot-tag");
            }
          });
          return "V2(731/732) -> no_layout(733, 0 leaks) -> Back(731/732->734, 1 req) -> reset_layout(735) -> Back/Forward · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 65 (Phase 3 — Stage 5): 404 / not_found.tsx Under Cached PPR Layout & res.status(404) / res.cookie() Inside PPR Dynamic Holes
    checks.push(
      await check("rigorous-cube-65-ppr-not-found: 404 not_found.tsx under cached PPR L1 + missing/res.status(404) & res.cookie() inside PPR dynamic hole", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/ppr-not-found`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/ppr-not-found");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/ppr-not-found");
            }
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-nf-l1-shell-seq", "100");
          await waitForText(page, "#cube-nf-page-shell-seq", "100");
          await waitForText(page, "#cube-nf-hole-a-ok", "default-ok");
          await waitForText(page, "#cube-nf-hole-b-seq", "100");

          // 1. 404 route under cached PPR L1 layout: HTTP 404 + not_found.tsx + L1 shell reused (100) + L1 hole live
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeNfL1ShellSeq: 999,
              cubeNfL1HoleSeq: 741,
              cubeNf404Seq: 742,
            });
          });
          const res404 = await page.goto(`${base}/rigorous/cube/ppr-not-found/missing-route`, {
            waitUntil: "networkidle",
          });
          assert(res404 && res404.status() === 404, `expected HTTP 404 on missing-route, got ${res404?.status()}`);
          await waitForText(page, "#cube-nf-404-seq", "742");
          await waitForText(page, "#cube-nf-l1-hole-seq", "741");
          assert((await readText(page, "#cube-nf-l1-shell-seq")) === "100", "cached PPR L1 shell leaked 999 on 404 not_found route");

          // 2. ?missing=1&ok=healthy inside PPR dynamic hole: stream terminates cleanly, static shell intact
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeNfL1ShellSeq: 999,
              cubeNfPageShellSeq: 999,
              cubeNfL1HoleSeq: 743,
              cubeNfHoleASeq: 744,
            });
          });
          const resMissing = await page.goto(`${base}/rigorous/cube/ppr-not-found?missing=1&ok=healthy`, {
            waitUntil: "networkidle",
          });
          assert(resMissing !== null, "stream hung or aborted on ?missing=1");
          assert((await readText(page, "#cube-nf-l1-shell-seq")) === "100", "L1 shell leaked 999 on ?missing=1");
          const hasHoleBMissing = (await page.locator("#cube-nf-hole-b-missing").count()) > 0;
          const hasNotFoundView = (await page.locator("#cube-nf-404-view").count()) > 0;
          assert(hasHoleBMissing || hasNotFoundView, "expected isolated 404/not-found UI on ?missing=1");
          if (hasHoleBMissing) {
            await waitForText(page, "#cube-nf-page-shell-seq", "100");
            await waitForText(page, "#cube-nf-hole-a-ok", "healthy");
            await waitForText(page, "#cube-nf-hole-a-seq", "744");
          }

          // 3. Recovery ?ok=recovered: cached static shell on disk intact (100), both holes resolve cleanly
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeNfL1ShellSeq: 999,
              cubeNfPageShellSeq: 999,
              cubeNfL1HoleSeq: 745,
              cubeNfHoleASeq: 746,
              cubeNfHoleBSeq: 747,
            });
          });
          await page.goto(`${base}/rigorous/cube/ppr-not-found?ok=recovered`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-nf-l1-shell-seq", "100");
          await waitForText(page, "#cube-nf-page-shell-seq", "100");
          await waitForText(page, "#cube-nf-l1-hole-seq", "745");
          await waitForText(page, "#cube-nf-hole-a-ok", "recovered");
          await waitForText(page, "#cube-nf-hole-a-seq", "746");
          await waitForText(page, "#cube-nf-hole-b-seq", "747");

          // 4. ?setCookie=1: non-HttpOnly cookie set inside PPR dynamic hole after shell flush
          await page.context().clearCookies();
          await page.goto(`${base}/rigorous/cube/ppr-not-found?setCookie=1`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-nf-page-shell-seq", "100");
          const docCookie = await page.evaluate(() => document.cookie);
          assert(
            docCookie.includes("ppr_hole_ck=from-ppr-hole"),
            `cookie set inside PPR dynamic hole did not flush to document.cookie (got: "${docCookie}")`
          );

          guards.assertClean("cube-66-ppr-not-found");

          await page.context().clearCookies();
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
          });
          return "404 under cached PPR L1(100) OK · ?missing=1 isolated & recovered(100) · PPR hole cookie flushed · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // =========================================================================
    // Phase 4 — Orthogonal Hardening & Edge-Case Tests (#66–#70)
    // =========================================================================

    // Check 66 (Phase 4 — Stage 1): Sibling Route Groups (alpha)/(beta) & Optional Catch-All [[...slug]] ISG
    checks.push(
      await check("rigorous-cube-66-groups-catchall: sibling route groups (alpha)/(beta) & [[...slug]] catch-all cold ISG under 3D Triple Synergy", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          // Part A: Sibling Route Groups (alpha) / (beta)
          await page.goto(`${base}/rigorous/cube/group-collision/promo?v=a1`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#cube-grp-outer-shell-seq", "100");
          await waitForText(page, "#cube-grp-alpha-shell-seq", "100");
          await waitForText(page, "#cube-grp-alpha-slot-seq", "100");
          await waitForText(page, "#cube-grp-alpha-hole-v", "a1");
          await waitForText(page, "#cube-grp-promo-shell-seq", "100");

          await page.click("#grp-outer-btn");
          await waitForText(page, "#grp-outer-count", "1");
          const outerMount = await readText(page, "#grp-outer-mount");

          // Soft-nav to sibling group (beta)/settings
          await page.click("#link-grp-settings");
          await waitForText(page, "#cube-grp-beta-shell-seq", "100");
          await waitForText(page, "#cube-grp-beta-slot-seq", "100");
          await waitForText(page, "#cube-grp-settings-shell-seq", "100");
          assert((await readText(page, "#grp-outer-mount")) === outerMount, "outer L1 mount must persist across group switch");
          assert((await readText(page, "#grp-outer-count")) === "1", "outer L1 client state must persist across group switch");
          assert(!(await page.locator("#cube-grp-alpha").isVisible()), "(alpha) layout must not be visible when visiting (beta)");

          // Direct SSR reload on both sibling groups to verify zero storage collision
          await page.goto(`${base}/rigorous/cube/group-collision/settings?v=b1`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-grp-beta-shell-seq", "100");
          await waitForText(page, "#cube-grp-beta-hole-v", "b1");
          await page.goto(`${base}/rigorous/cube/group-collision/promo?v=a2`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-grp-alpha-shell-seq", "100");
          await waitForText(page, "#cube-grp-alpha-hole-v", "a2");

          // Poison both groups & refresh/revalidate ONLY (alpha) — (beta) must stay 100% untouched
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeGrpOuterShellSeq: 999,
              cubeGrpAlphaShellSeq: 762,
              cubeGrpAlphaSlotSeq: 761,
              cubeGrpAlphaHoleSeq: 763,
              cubeGrpPromoShellSeq: 999,
              cubeGrpBetaShellSeq: 999,
              cubeGrpBetaSlotSeq: 999,
              cubeGrpSettingsShellSeq: 999,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-grp-alpha-slot", true);
          });
          await waitForText(page, "#cube-grp-alpha-slot-seq", "761");
          await waitForText(page, "#cube-grp-alpha-shell-seq", "100");
          await waitForText(page, "#cube-grp-promo-shell-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-grp-alpha");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-grp-alpha-shell-seq", "762");
          await waitForText(page, "#cube-grp-alpha-slot-seq", "761");
          await waitForText(page, "#cube-grp-alpha-hole-seq", "763");
          await waitForText(page, "#cube-grp-promo-shell-seq", "100");
          await waitForText(page, "#cube-grp-outer-shell-seq", "100");

          // Verify (beta) remained completely untouched (100)
          await page.goto(`${base}/rigorous/cube/group-collision/settings?v=b2`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-grp-beta-shell-seq", "100");
          await waitForText(page, "#cube-grp-beta-slot-seq", "100");
          await waitForText(page, "#cube-grp-settings-shell-seq", "100");
          await waitForText(page, "#cube-grp-outer-shell-seq", "100");

          // Part B: Optional Catch-All [[...slug]] cold on-demand ISG for 0, 1, and 2 segments
          await page.goto(`${base}/rigorous/cube/catchall-isg?v=r1`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ca-outer-shell-seq", "100");
          await waitForText(page, "#cube-ca-slug-key", "root");
          await waitForText(page, "#cube-ca-l2-shell-seq", "100");
          await waitForText(page, "#cube-ca-l2-slot-seq", "100");
          await waitForText(page, "#cube-ca-l2-hole-v", "r1");
          await waitForText(page, "#cube-ca-page-shell-seq", "100");

          await page.goto(`${base}/rigorous/cube/catchall-isg/docs?v=d1`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ca-slug-key", "docs");
          await waitForText(page, "#cube-ca-l2-shell-seq", "100");
          await waitForText(page, "#cube-ca-l2-slot-seq", "100");
          await waitForText(page, "#cube-ca-l2-hole-v", "d1");
          await waitForText(page, "#cube-ca-page-shell-seq", "100");

          await page.goto(`${base}/rigorous/cube/catchall-isg/docs/v2?v=v1`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ca-slug-key", "docs/v2");
          await waitForText(page, "#cube-ca-l2-shell-seq", "100");
          await waitForText(page, "#cube-ca-l2-slot-seq", "100");
          await waitForText(page, "#cube-ca-l2-hole-v", "v1");
          await waitForText(page, "#cube-ca-page-shell-seq", "100");

          // Poison all catch-all depths; target ONLY "docs" slot + L2 layout
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeCaOuterShellSeq: 999,
              cubeCaRootL2ShellSeq: 999,
              cubeCaRootL2SlotSeq: 999,
              cubeCaRootPageShellSeq: 999,
              cubeCaDocsL2ShellSeq: 772,
              cubeCaDocsL2SlotSeq: 771,
              cubeCaDocsL2HoleSeq: 773,
              cubeCaDocsPageShellSeq: 999,
              cubeCaDocsPageHoleSeq: 774,
              cubeCaV2L2ShellSeq: 999,
              cubeCaV2L2SlotSeq: 999,
              cubeCaV2PageShellSeq: 999,
            });
          });

          await page.goto(`${base}/rigorous/cube/catchall-isg/docs?v=d2`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ca-l2-shell-seq", "100");
          await waitForText(page, "#cube-ca-l2-slot-seq", "100");
          await waitForText(page, "#cube-ca-page-shell-seq", "100");
          await waitForText(page, "#cube-ca-l2-hole-seq", "773");
          await waitForText(page, "#cube-ca-l2-hole-v", "d2");
          await waitForText(page, "#cube-ca-page-hole-seq", "774");

          await page.click("#ca-outer-btn");
          await waitForText(page, "#ca-outer-count", "1");
          const caOuterMount = await readText(page, "#ca-outer-mount");

          // Live refreshSlot on docs L2 slot
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-ca-l2-slot-docs", true);
          });
          await waitForText(page, "#cube-ca-l2-slot-seq", "771");
          await waitForText(page, "#cube-ca-l2-shell-seq", "100");

          // Surgical L2 layout revalidation for docs
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-ca-l2-docs");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ca-l2-shell-seq", "772");
          await waitForText(page, "#cube-ca-l2-slot-seq", "771");
          await waitForText(page, "#cube-ca-page-shell-seq", "100");

          // Soft-nav to root (0 seg) and docs/v2 (2 segs) — both stay 100% frozen & preserve outer probe
          await page.click("#ca-outer-btn");
          const caMount2 = await readText(page, "#ca-outer-mount");
          await page.click("#link-ca-root");
          await waitForText(page, "#cube-ca-slug-key", "root");
          await waitForText(page, "#cube-ca-l2-shell-seq", "100");
          await waitForText(page, "#cube-ca-l2-slot-seq", "100");
          await waitForText(page, "#cube-ca-page-shell-seq", "100");
          assert((await readText(page, "#ca-outer-mount")) === caMount2, "catchall outer mount must persist to root");

          await page.click("#link-ca-v2");
          await waitForText(page, "#cube-ca-slug-key", "docs/v2");
          await waitForText(page, "#cube-ca-l2-shell-seq", "100");
          await waitForText(page, "#cube-ca-l2-slot-seq", "100");
          await waitForText(page, "#cube-ca-page-shell-seq", "100");
          assert((await readText(page, "#ca-outer-mount")) === caMount2, "catchall outer mount must persist to docs/v2");
          assert(caOuterMount.length > 0, "outer mount captured");

          guards.assertClean("cube-67-groups-catchall");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-grp-alpha");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-grp-alpha-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-ca-l2-docs");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-ca-l2-slot-tag-docs");
            }
          });
          return "(alpha)/(beta) isolated (762/761 vs beta=100) · [[...slug]] 0/1/2 segs isolated (docs=772/771, root & v2=100) · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 67 (Phase 4 — Stage 3): Server Functions (Imported, Bound Inline Closure, .bind(), useActionState & PPR Hole redirect()) Inside 3D Cube
    checks.push(
      await check("rigorous-cube-67-sf-in-cube: Server Functions, bound inline closures, useActionState & PPR hole redirect() inside CacheSlot & PPR", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/sf-in-cube?v=1`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#cube-sf-l1-shell-seq", "100");
          await waitForText(page, "#cube-sf-l1-slot-seq", "100");
          await waitForText(page, "#cube-sf-page-shell-seq", "100");
          await waitForText(page, "#cube-sf-page-slot-seq", "100");
          await waitForText(page, "#cube-sf-hole-seq", "100");

          // 1. Initial load: call imported SF, inline "use server" closure (L1 slot), and .bind() SF (Page slot)
          await page.click("#btn-sf-l1-imported");
          await page.waitForFunction(() =>
            (document.querySelector("#sf-l1-imported-out")?.textContent ?? "").startsWith("imported:l1#")
          );
          await page.click("#btn-sf-l1-bound");
          await page.waitForFunction(() =>
            (document.querySelector("#sf-l1-bound-out")?.textContent ?? "").startsWith("l1-inline-closure:client-arg#")
          );
          await page.click("#btn-sf-page-imported");
          await page.waitForFunction(() =>
            (document.querySelector("#sf-page-imported-out")?.textContent ?? "").startsWith("imported:page#")
          );
          await page.click("#btn-sf-page-bound");
          await page.waitForFunction(() =>
            (document.querySelector("#sf-page-bound-out")?.textContent ?? "").startsWith("page-bound-item:client-arg#")
          );

          // 2. Poison all cached shells & slots, then full F5 reload (deserialized shell.layout.own.json, shell.page.json, slot.json)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeSfL1ShellSeq: 999,
              cubeSfL1SlotSeq: 999,
              cubeSfPageShellSeq: 999,
              cubeSfPageSlotSeq: 999,
              cubeSfHoleSeq: 780,
            });
          });
          await page.goto(`${base}/rigorous/cube/sf-in-cube?v=2`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-sf-l1-shell-seq", "100");
          await waitForText(page, "#cube-sf-l1-slot-seq", "100");
          await waitForText(page, "#cube-sf-page-shell-seq", "100");
          await waitForText(page, "#cube-sf-page-slot-seq", "100");
          await waitForText(page, "#cube-sf-hole-seq", "780");

          // Re-invoke imported + inline closure + .bind() AFTER F5 deserialization
          await page.click("#btn-sf-l1-imported");
          await page.waitForFunction(() =>
            (document.querySelector("#sf-l1-imported-out")?.textContent ?? "").startsWith("imported:l1#")
          );
          await page.click("#btn-sf-l1-bound");
          await page.waitForFunction(() =>
            (document.querySelector("#sf-l1-bound-out")?.textContent ?? "").startsWith("l1-inline-closure:client-arg#")
          );
          await page.click("#btn-sf-page-bound");
          await page.waitForFunction(() =>
            (document.querySelector("#sf-page-bound-out")?.textContent ?? "").startsWith("page-bound-item:client-arg#")
          );

          // 3. Submit useActionState <form> in PPR static shell -> mutates page slot to 781 + revalidateTag -> live refreshSlot
          await page.click("#btn-sf-form-submit");
          await waitForText(page, "#sf-form-status", "saved:from-shell-form");
          await waitForText(page, "#sf-form-seq", "781");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-sf-page-slot", true);
          });
          await waitForText(page, "#cube-sf-page-slot-seq", "781");
          await waitForText(page, "#cube-sf-l1-shell-seq", "100");
          await waitForText(page, "#cube-sf-page-shell-seq", "100");

          // Verify bound SF inside refreshed slot STILL works after live refreshSlot
          const prevBoundOut = await readText(page, "#sf-page-bound-out");
          await page.click("#btn-sf-page-bound");
          await page.waitForFunction(
            (prev) => {
              const txt = (document.querySelector("#sf-page-bound-out")?.textContent ?? "").trim();
              return txt.startsWith("page-bound-item:client-arg#") && txt !== prev;
            },
            prevBoundOut,
            { timeout: 12_000 }
          );

          // 4. Submit <form action={sfHoleRedirectAction}> inside PPR dynamic hole -> redirects cleanly to /done
          await Promise.all([
            page.waitForURL(/\/rigorous\/cube\/sf-in-cube\/done/, { timeout: 15_000 }),
            page.click("#btn-sf-hole-redirect"),
          ]);
          await waitForText(page, "#cube-sf-done-mutation", "redirect:hole-ok");

          guards.assertClean("cube-69-sf-in-cube");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-sf-page-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-sf-l1-slot-tag");
            }
          });
          return "imported + inline closure + .bind() survived F5 deserialization · useActionState + refreshSlot(781) OK · PPR hole redirect() OK · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 68 (Phase 4 — Stage 4): Custom Middleware / Plugin Context Propagation Across Every 3D Cube Path
    checks.push(
      await check("rigorous-cube-68-plugin-ctx: custom plugin/proxy context propagation across SSR, soft-nav, live refreshSlot & background reval", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          // Warm & reset baseline
          await page.goto(`${base}/rigorous/cube/plugin-ctx`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          // 1. Concurrent direct SSR requests with distinct x-cube-tenant headers (zero cross-request leakage)
          const [resA, resB] = await Promise.all([
            fetch(`${base}/rigorous/cube/plugin-ctx/dyn-l2`, { headers: { "x-cube-tenant": "tenant-alpha" } }),
            fetch(`${base}/rigorous/cube/plugin-ctx/dyn-l2`, { headers: { "x-cube-tenant": "tenant-beta" } }),
          ]);
          const [htmlA, htmlB] = await Promise.all([resA.text(), resB.text()]);
          assert(
            resA.status === 200 && resB.status === 200,
            `SSR statuses: A=${resA.status}, B=${resB.status} (A=${htmlA.slice(0, 180)}, B=${htmlB.slice(0, 180)})`
          );

          assert(htmlA.includes("tenant-alpha") && htmlA.includes("trace-tenant-alpha"), "Response A missing tenant-alpha");
          assert(!htmlA.includes("tenant-beta"), "Response A leaked tenant-beta!");
          assert(htmlB.includes("tenant-beta") && htmlB.includes("trace-tenant-beta"), "Response B missing tenant-beta");
          assert(!htmlB.includes("tenant-alpha"), "Response B leaked tenant-alpha!");

          // 2. Soft <Link> navigation with cube_tenant=tenant-soft cookie (propagates to both layout & page RSC endpoints)
          await page.context().addCookies([{ name: "cube_tenant", value: "tenant-soft", url: base }]);
          await page.goto(`${base}/rigorous/cube/plugin-ctx`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-plug-l1-shell-seq", "100");
          await waitForText(page, "#cube-plug-l1-shell-tenant", "none");
          await waitForText(page, "#cube-plug-l1-hole-tenant", "tenant-soft");
          await waitForText(page, "#cube-plug-l1-slot-tenant", "tenant-soft");

          await page.click("#plug-l1-btn");
          await waitForText(page, "#plug-l1-count", "1");
          const l1Mount = await readText(page, "#plug-l1-mount");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubePlugL1ShellSeq: 999,
              cubePlugPageShellSeq: 999,
              cubePlugDynL2HostSeq: 791,
              cubePlugPageHoleSeq: 792,
            });
          });

          await page.click("#link-plug-dyn-l2");
          await waitForText(page, "#cube-plug-l2-host-seq", "791");
          await waitForText(page, "#cube-plug-l2-host-tenant", "tenant-soft");
          await waitForText(page, "#cube-plug-l2-host-trace", "trace-tenant-soft");
          await waitForText(page, "#cube-plug-l2-slot-tenant", "tenant-soft");
          await waitForText(page, "#cube-plug-page-shell-seq", "100");
          await waitForText(page, "#cube-plug-page-shell-tenant", "none");
          await waitForText(page, "#cube-plug-page-hole-seq", "792");
          await waitForText(page, "#cube-plug-page-hole-tenant", "tenant-soft");
          assert((await readText(page, "#plug-l1-mount")) === l1Mount, "L1 mount must persist on soft-nav to dyn-l2");
          assert((await readText(page, "#plug-l1-count")) === "1", "L1 client state must persist");

          // 3. Live refreshSlot with switched cookie (tenant-slot) while poisoning enclosing dynamic L2 host (999)
          await page.context().addCookies([{ name: "cube_tenant", value: "tenant-slot", url: base }]);
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubePlugDynL2HostSeq: 999,
              cubePlugDynL2SlotSeq: 795,
              cubePlugL1SlotSeq: 796,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-plug-l2-dyn-slot", true);
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-plug-l1-dyn-slot", true);
          });
          await waitForText(page, "#cube-plug-l2-slot-seq", "795");
          await waitForText(page, "#cube-plug-l2-slot-tenant", "tenant-slot");
          await waitForText(page, "#cube-plug-l2-slot-trace", "trace-tenant-slot");
          await waitForText(page, "#cube-plug-l1-slot-seq", "796");
          await waitForText(page, "#cube-plug-l1-slot-tenant", "tenant-slot");
          const l2HostAfterSlot = await readText(page, "#cube-plug-l2-host-seq");
          assert(
            l2HostAfterSlot === "791",
            `live refreshSlot must NOT re-execute poisoned enclosing dynamic L2 host (expected 791, got ${l2HostAfterSlot})`
          );

          // 4. Background revalidateLayout & revalidatePage must keep cached static shells clean (shell-tenant === "none")
          await page.context().clearCookies();
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubePlugL1ShellSeq: 797,
              cubePlugPageShellSeq: 798,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/plugin-ctx");
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/plugin-ctx/dyn-l2");
          });
          await page.context().addCookies([{ name: "cube_tenant", value: "tenant-after", url: base }]);
          await page.goto(`${base}/rigorous/cube/plugin-ctx/dyn-l2`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-plug-l1-shell-seq", "797");
          await waitForText(page, "#cube-plug-l1-shell-tenant", "none");
          await waitForText(page, "#cube-plug-page-shell-seq", "798");
          await waitForText(page, "#cube-plug-page-shell-tenant", "none");
          await waitForText(page, "#cube-plug-l1-hole-tenant", "tenant-after");
          await waitForText(page, "#cube-plug-page-hole-tenant", "tenant-after");

          guards.assertClean("cube-70-plugin-ctx");

          await page.context().clearCookies();
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/plugin-ctx");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/plugin-ctx/dyn-l2");
            }
          });
          return "concurrent SSR (alpha/beta 0 leaks) · soft-nav(tenant-soft) · live refreshSlot(tenant-slot, L2=791) · reval shells clean(none) · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 69 (Phase 4 — Stage 5): Same-Pathname Query Transitions (?tab=a <-> ?tab=b -> Back) + router.refresh() / router.refresh({ layout: true })
    checks.push(
      await check("rigorous-cube-69-query-ppr: same-pathname query transitions (?tab=a<->?tab=b->Back) & surgical router.refresh() vs { layout: true }", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          // 1. Pure 3D PPR query transitions
          await page.goto(`${base}/rigorous/cube/query-ppr?tab=overview&sort=asc`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#cube-qp-l1-shell-seq", "100");
          await waitForText(page, "#cube-qp-l1-slot-seq", "100");
          await waitForText(page, "#cube-qp-l1-hole-tab", "overview");
          await waitForText(page, "#cube-qp-page-shell-seq", "100");
          await waitForText(page, "#cube-qp-page-hole-tab", "overview");
          await waitForText(page, "#cube-qp-page-hole-sort", "asc");
          await waitForText(page, "#cube-qp-client-tab", "overview");
          await waitForText(page, "#cube-qp-client-sort", "asc");

          await page.click("#qp-l1-btn");
          await page.click("#qp-page-btn");
          await waitForText(page, "#qp-l1-count", "1");
          await waitForText(page, "#qp-page-count", "1");
          const l1Mount = await readText(page, "#qp-l1-mount");

          // Poison shells & slot, bump holes
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeQpL1ShellSeq: 999,
              cubeQpL1SlotSeq: 999,
              cubeQpPageShellSeq: 999,
              cubeQpL1HoleSeq: 811,
              cubeQpPageHoleSeq: 812,
            });
          });

          // Soft-nav same pathname with new query string (?tab=metrics&sort=desc)
          await page.click("#link-qp-metrics");
          await waitForText(page, "#cube-qp-l1-hole-tab", "metrics");
          await waitForText(page, "#cube-qp-page-hole-tab", "metrics");
          await waitForText(page, "#cube-qp-page-hole-sort", "desc");
          await waitForText(page, "#cube-qp-page-hole-seq", "812");
          await waitForText(page, "#cube-qp-client-tab", "metrics");
          await waitForText(page, "#cube-qp-client-sort", "desc");
          await waitForText(page, "#cube-qp-l1-shell-seq", "100");
          await waitForText(page, "#cube-qp-l1-slot-seq", "100");
          await waitForText(page, "#cube-qp-page-shell-seq", "100");
          assert((await readText(page, "#qp-l1-mount")) === l1Mount, "L1 mount must survive same-pathname query transition");
          assert((await readText(page, "#qp-l1-count")) === "1", "L1 client state must survive same-pathname query transition");

          // Browser Back -> returns cleanly to overview/asc
          await page.goBack({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-qp-l1-hole-tab", "overview");
          await waitForText(page, "#cube-qp-page-hole-tab", "overview");
          await waitForText(page, "#cube-qp-page-hole-sort", "asc");
          await waitForText(page, "#cube-qp-client-tab", "overview");
          await waitForText(page, "#cube-qp-l1-shell-seq", "100");
          assert((await readText(page, "#qp-l1-mount")) === l1Mount, "L1 mount must survive Back");

          // 2. Surgical router.refresh() vs router.refresh({ layout: true })
          const l1HoleBeforeRefresh = await readText(page, "#cube-qp-l1-hole-seq");
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeQpL1HoleSeq: 815,
              cubeQpPageHoleSeq: 816,
            });
          });

          // Page-only refresh updates Page hole (816) while L1 hole stays at previous value & shells stay 100
          await page.click("#btn-refresh-page");
          await waitForText(page, "#cube-qp-page-hole-seq", "816");
          await waitForText(page, "#cube-qp-l1-shell-seq", "100");
          await waitForText(page, "#cube-qp-l1-slot-seq", "100");
          await waitForText(page, "#cube-qp-page-shell-seq", "100");
          const l1HoleAfterPageRefresh = await readText(page, "#cube-qp-l1-hole-seq");
          assert(
            l1HoleAfterPageRefresh === l1HoleBeforeRefresh,
            `router.refresh() (page-only) must NOT re-execute L1 PPR hole (expected ${l1HoleBeforeRefresh}, got ${l1HoleAfterPageRefresh})`
          );

          // Layout refresh updates L1 hole (815) while L1 shell & slot stay 100 and L1 client state survives
          await page.click("#btn-refresh-layout");
          await waitForText(page, "#cube-qp-l1-hole-seq", "815");
          await waitForText(page, "#cube-qp-l1-shell-seq", "100");
          await waitForText(page, "#cube-qp-l1-slot-seq", "100");
          assert((await readText(page, "#qp-l1-mount")) === l1Mount, "L1 mount must survive layout refresh");
          assert((await readText(page, "#qp-l1-count")) === "1", "L1 counter must survive layout refresh");

          // 3. Asymmetric 3D PPR query transitions (/asym?tab=alpha <-> ?tab=beta -> Back -> Forward)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeQpAsymPageShellSeq: 999,
              cubeQpAsymL2Seq: 821,
              cubeQpAsymPageHoleSeq: 822,
            });
          });
          await page.click("#link-qp-asym-alpha");
          await waitForText(page, "#cube-qp-asym-l2-seq", "821");
          await waitForText(page, "#cube-qp-asym-l2-tab", "alpha");
          await waitForText(page, "#cube-qp-asym-page-shell-seq", "100");
          await waitForText(page, "#cube-qp-asym-page-hole-seq", "822");
          await waitForText(page, "#cube-qp-asym-page-hole-tab", "alpha");
          await waitForText(page, "#cube-qp-asym-page-hole-sort", "up");
          assert((await readText(page, "#qp-l1-mount")) === l1Mount, "L1 mount must persist into asym route");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeQpAsymL2Seq: 823,
              cubeQpAsymPageHoleSeq: 824,
            });
          });
          await page.click("#link-qp-asym-beta");
          await waitForText(page, "#cube-qp-asym-l2-seq", "823");
          await waitForText(page, "#cube-qp-asym-l2-tab", "beta");
          await waitForText(page, "#cube-qp-asym-page-shell-seq", "100");
          await waitForText(page, "#cube-qp-asym-page-hole-seq", "824");
          await waitForText(page, "#cube-qp-asym-page-hole-tab", "beta");
          await waitForText(page, "#cube-qp-asym-page-hole-sort", "down");

          await page.goBack({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-qp-asym-page-hole-tab", "alpha");
          await page.goForward({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-qp-asym-page-hole-tab", "beta");
          assert((await readText(page, "#qp-l1-mount")) === l1Mount, "L1 mount must persist across asym Back/Forward");

          guards.assertClean("cube-71-query-ppr");

          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return "overview<->metrics->Back OK · surgical refreshPage(816, L1 unchanged) + refreshLayout(815) OK · asym alpha<->beta Back/Forward OK · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 70 (Phase 4 — Stage 6): Staggered Slow/Fast PPR Streaming Holes + Mid-Flight Navigation Abort & Concurrent refreshSlot Resilience
    checks.push(
      await check("rigorous-cube-70-staggered-ppr: staggered fast/slow PPR holes, mid-stream HTTP & soft-nav abort, and concurrent refreshSlot", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          // Setup via fast static hub first so we can configure a deterministic 800ms slow hole window
          await page.goto(`${base}/rigorous/cube/staggered-ppr/hub`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.mutateState({ cubeStagSlowDelayMs: 800 });
          });

          // 1. Staggered arrival integrity: Fast Hole A resolves BEFORE Slow Hole B (fallback still visible)
          // Use waitUntil: "commit" so Playwright returns as soon as streaming HTML begins instead of waiting for </html>
          await page.goto(`${base}/rigorous/cube/staggered-ppr`, { waitUntil: "commit" });
          await page.waitForSelector("#stag-hole-a", { timeout: 12_000 });
          const slowFallbackStillVisible = await page.locator("#stag-hole-b-fb").isVisible();
          assert(
            slowFallbackStillVisible,
            "Fast Hole A must resolve while Slow Hole B fallback (#stag-hole-b-fb) is still streaming"
          );
          await page.waitForSelector("#stag-hole-b", { timeout: 12_000 });
          await waitForText(page, "#cube-stag-l1-shell-seq", "100");
          await waitForText(page, "#cube-stag-page-shell-seq", "100");
          await waitForText(page, "#cube-stag-shell-slot-seq", "100");
          await waitForText(page, "#cube-stag-fast-seq", "100");
          await waitForText(page, "#cube-stag-slow-seq", "100");
          await waitForText(page, "#cube-stag-slow-slot-seq", "100");

          // 2. Mid-stream direct SSR HTTP abort: read first shell chunk, abort immediately, verify server stays healthy
          const ac = new AbortController();
          try {
            const abortRes = await fetch(`${base}/rigorous/cube/staggered-ppr?stream=http-abort`, {
              signal: ac.signal,
            });
            assert(abortRes.status === 200, `mid-stream abort target returned ${abortRes.status}`);
            const reader = abortRes.body.getReader();
            const decoder = new TextDecoder();
            let firstText = "";
            for (let i = 0; i < 6; i += 1) {
              const { value, done } = await reader.read();
              if (done) break;
              firstText += decoder.decode(value, { stream: true });
              if (firstText.includes("cube-stag-page-shell-seq")) break;
            }
            assert(firstText.includes("cube-stag-page-shell-seq"), "first streamed chunk did not contain PPR static shell");
            ac.abort();
            await reader.cancel().catch(() => {});
          } catch (err) {
            if (err?.name !== "AbortError") throw err;
          }
          const healthRes = await timedFetch(`${base}/rigorous/cube/staggered-ppr/hub`);
          assert(healthRes.status === 200, `server unhealthy after mid-stream HTTP abort (status=${healthRes.status})`);

          // 3. Mid-stream soft <Link> abort: start streaming /staggered-ppr?stream=abort, abort mid-stream to /hub
          await page.goto(`${base}/rigorous/cube/staggered-ppr/hub`, { waitUntil: "networkidle" });
          await page.click("#stag-l1-btn");
          await waitForText(page, "#stag-l1-count", "1");
          const l1Mount = await readText(page, "#stag-l1-mount");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeStagSlowDelayMs: 900 });
          });

          await page.click("#link-stag-abort");
          await waitForText(page, "#cube-stag-fast-stream", "abort");
          assert(
            await page.locator("#stag-hole-b-fb").isVisible(),
            "Slow Hole B fallback should still be streaming before mid-flight <Link> abort"
          );
          await page.click("#link-stag-away");
          await waitForText(page, "#cube-stag-hub-seq", "100");
          // Wait past the aborted slow hole's 900ms timer to ensure no late DOM corruption or errors
          await new Promise((r) => setTimeout(r, 1050));
          await waitForText(page, "#cube-stag-hub-seq", "100");
          assert((await readText(page, "#stag-l1-mount")) === l1Mount, "L1 mount must survive mid-stream soft-nav abort");
          assert((await readText(page, "#stag-l1-count")) === "1", "L1 counter must survive mid-stream soft-nav abort");

          const orphanedSsrStreams = await page.evaluate(() => {
            const rb = window.$RB;
            return rb && typeof rb === "object" ? Object.keys(rb).length : 0;
          });
          assert(orphanedSsrStreams === 0, `orphaned window.$RB entries leaked after mid-stream abort: ${orphanedSsrStreams}`);

          // 4. Mid-stream concurrent refreshSlot while Slow Hole B is still streaming
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeStagL1ShellSeq: 999,
              cubeStagPageShellSeq: 999,
              cubeStagSlowSlotSeq: 999,
              cubeStagShellSlotSeq: 841,
              cubeStagSlowDelayMs: 800,
            });
          });
          await page.click("#link-stag-slot");
          await waitForText(page, "#cube-stag-fast-stream", "slot");
          assert(
            await page.locator("#stag-hole-b-fb").isVisible(),
            "Slow Hole B fallback should still be streaming before mid-stream refreshSlot"
          );
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-stag-shell-slot", true);
          });
          await waitForText(page, "#cube-stag-shell-slot-seq", "841");
          await page.waitForSelector("#stag-hole-b", { timeout: 12_000 });
          await waitForText(page, "#cube-stag-slow-slot-seq", "100");
          await waitForText(page, "#cube-stag-page-shell-seq", "100");
          await waitForText(page, "#cube-stag-l1-shell-seq", "100");
          assert((await readText(page, "#stag-l1-mount")) === l1Mount, "L1 mount must survive mid-stream refreshSlot");

          guards.assertClean("cube-72-staggered-ppr");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-stag-shell-slot-tag");
            }
          });
          return "staggered Fast<Slow OK · mid-stream HTTP abort healthy · mid-stream soft-nav abort (L1 preserved, 0 $RB leaks) · mid-stream refreshSlot(841) + Slow Hole B OK · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // =========================================================================
    // Phase 5 — Remaining Orthogonal Attack Angles & Runtime Parity (#71–#74)
    // =========================================================================

    // Check 71 (Phase 5 — Stage 1): Unbundled Classic Node Runtime (isEdgeRuntime() === false) & revalidating.js 3D Cube Parity
    checks.push(
      await check("rigorous-cube-71-classic-node-reval: unbundled classic Node runtime (isEdgeRuntime=false) & revalidating.js 3D PPR/HS parity", async () => {
        // 1. Live 3D route parity check on production server (both frameworks)
        const probeRoutes = [
          "/rigorous/cube/triple-asym/dyn-l2/l3",
          "/rigorous/cube/group-collision/promo",
          "/rigorous/cube/sf-in-cube",
        ];
        for (const r of probeRoutes) {
          const res = await timedFetch(`${base}${r}`);
          assert(res.status === 200, `${r} returned HTTP ${res.status}`);
        }

        if (!fw.id.startsWith("dinou")) {
          // Next.js runs unbundled Node natively via `next start`; verify 1s L1 TTL preserves L2/Page shells
          const page = await browser.newPage();
          const guards = attachStrictPageGuards(page);
          try {
            await page.goto(`${base}/rigorous/cube/pair-xz-ttl/l2`, { waitUntil: "networkidle" });
            await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
            await page.evaluate(async () => {
              await window.__BENCH_RIGOROUS__.resetState();
            });
            await delayMs(1150);
            await page.reload({ waitUntil: "networkidle" });
            await waitForText(page, "#cube-xzttl-l1-shell-seq", "100");
            await waitForText(page, "#cube-xzttl-l2-shell-seq", "100");
            await waitForText(page, "#cube-xzttl-page-shell-seq", "100");
            await page.evaluate(async () => {
              await window.__BENCH_RIGOROUS__.mutateState({
                cubeXzTtlL1ShellSeq: 851,
                cubeXzTtlL2ShellSeq: 999,
                cubeXzTtlPageShellSeq: 999,
              });
            });
            await delayMs(1150);
            await page.reload({ waitUntil: "networkidle" });
            await waitForText(page, "#cube-xzttl-l1-shell-seq", "851");
            await waitForText(page, "#cube-xzttl-l2-shell-seq", "100");
            await waitForText(page, "#cube-xzttl-page-shell-seq", "100");
            guards.assertClean("cube-73-classic-node-next");
            await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
            return "Next.js unbundled Node server serves 3D routes & 1s L1 TTL cleanly (L1=851, L2/Page=100)";
          } finally {
            await page.close();
          }
        }

        // 2. Dinou classic unbundled Node path (DINOU_RUNTIME unset -> isEdgeRuntime() === false):
        //    Verify revalidating.js inspects per-level layout.metadata.json (ownGeneratedAt) & metadata.json (pageRevalidate),
        //    regenerates expired 1s L1 layout & 1s PPR page WITHOUT wiping shell.layout.own.json / shell.page.json / PPR holes.
        const dinouCoreDir = resolveDinouCoreDir(fw.dir);
        const rscRendererUrl = pathToFileURL(path.join(dinouCoreDir, "rsc-renderer.js")).href;
        const revalUrl = pathToFileURL(path.join(dinouCoreDir, "revalidating.js")).href;
        const script = `
          import fs from "node:fs";
          import path from "node:path";
          const { isEdgeRuntime } = await import(${JSON.stringify(rscRendererUrl)});
          const { revalidating } = await import(${JSON.stringify(revalUrl)});
          if (isEdgeRuntime() !== false) {
            throw new Error("Expected isEdgeRuntime() === false when DINOU_RUNTIME is unset");
          }
          const dist2 = path.resolve(process.cwd(), ".dinou/dist2");
          const l1MetaPath = path.join(dist2, "rigorous/cube/pair-xz-ttl/layout.metadata.json");
          const l2OwnPath = path.join(dist2, "rigorous/cube/pair-xz-ttl/l2/shell.layout.own.json");
          const pageShellPath = path.join(dist2, "rigorous/cube/pair-xz-ttl/l2/shell.page.json");
          const pprPageMetaPath = path.join(dist2, "rigorous/cube/ppr-stampede/metadata.json");
          const pprPageShellPath = path.join(dist2, "rigorous/cube/ppr-stampede/shell.page.json");
          if (!fs.existsSync(l1MetaPath) || !fs.existsSync(l2OwnPath) || !fs.existsSync(pageShellPath)) {
            throw new Error("Missing expected 3D dist2 artifacts for pair-xz-ttl");
          }
          // Backdate L1 layout ownGeneratedAt by 5s so revalidating() triggers surgical 1s L1 expiration
          const origL1Meta = JSON.parse(fs.readFileSync(l1MetaPath, "utf8"));
          const oldTs = Date.now() - 5000;
          fs.writeFileSync(l1MetaPath, JSON.stringify({ ...origL1Meta, generatedAt: oldTs, layoutGeneratedAt: oldTs, ownGeneratedAt: oldTs }));
          const l2MtimeBefore = fs.statSync(l2OwnPath).mtimeMs;
          const ranTtl = await revalidating("/rigorous/cube/pair-xz-ttl/l2", { value: false });
          if (!ranTtl) throw new Error("revalidating() did not regenerate expired 1s L1 layout");
          const afterL1Meta = JSON.parse(fs.readFileSync(l1MetaPath, "utf8"));
          if (Number(afterL1Meta.ownGeneratedAt || afterL1Meta.generatedAt || 0) <= oldTs) {
            throw new Error("L1 ownGeneratedAt did not advance after classic Node revalidating()");
          }
          if (!fs.existsSync(l2OwnPath) || !fs.existsSync(pageShellPath)) {
            throw new Error("classic Node revalidating() wiped L2 shell.layout.own.json or page shell.page.json!");
          }
          if (fs.statSync(l2OwnPath).mtimeMs !== l2MtimeBefore) {
            throw new Error("classic Node revalidating() unnecessarily re-wrote frozen 3600s L2 shell.layout.own.json");
          }
          // Backdate 1s PPR page metadata and verify revalidating() preserves shell.page.json & ppr=true
          const origPprMeta = JSON.parse(fs.readFileSync(pprPageMetaPath, "utf8"));
          fs.writeFileSync(pprPageMetaPath, JSON.stringify({ ...origPprMeta, generatedAt: oldTs, pageGeneratedAt: oldTs }));
          const ranPpr = await revalidating("/rigorous/cube/ppr-stampede", { value: false });
          if (!ranPpr) throw new Error("revalidating() did not regenerate expired 1s PPR page");
          const afterPprMeta = JSON.parse(fs.readFileSync(pprPageMetaPath, "utf8"));
          if (!afterPprMeta.ppr || !fs.existsSync(pprPageShellPath)) {
            throw new Error("classic Node revalidating() downgraded PPR metadata or wiped shell.page.json");
          }
          console.log("CLASSIC_NODE_OK");
        `;
        const childEnv = { ...process.env, NODE_ENV: "production" };
        delete childEnv.DINOU_RUNTIME;
        const tmpScriptPath = path.join(os.tmpdir(), `dinou-classic-node-73-${Date.now()}.mjs`);
        await writeFile(tmpScriptPath, script, "utf8");
        try {
          const run = await runCommand({
            cwd,
            cmd: process.execPath,
            args: [tmpScriptPath],
            env: childEnv,
            timeoutMs: 60_000,
          });
          assert(
            run.code === 0 && run.stdout.includes("CLASSIC_NODE_OK"),
            `classic Node revalidating.js parity failed (code=${run.code}): ${run.stderr || run.stdout}`
          );
        } finally {
          await rm(tmpScriptPath, { force: true }).catch(() => {});
        }
        return "isEdgeRuntime()=false verified · revalidating.js surgical 1s L1 & PPR regen preserved L2 & shell.*.json";
      })
    );

    // Check 72 (Phase 5 — Stage 3): Perimeter Guard Contracts (validateParams, allowISG=false, getProps redirect(), 404) Inside 3D PPR
    checks.push(
      await check("rigorous-cube-72-perimeter-guards: validateParams, allowISG=false, getProps redirect() & 404 isolation under cached PPR L1", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/guards/item/allowed-1`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#cube-guards-l1-shell-seq", "100");
          await waitForText(page, "#cube-guards-l1-slot-seq", "100");
          await waitForText(page, "#cube-guards-item-id", "allowed-1");
          await waitForText(page, "#cube-guards-item-label", "item:allowed-1");

          await page.click("#guards-l1-btn");
          await waitForText(page, "#guards-l1-count", "1");
          const l1Mount = await readText(page, "#guards-l1-mount");

          // Poison L1 shell & slot so any re-execution is caught immediately
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeGuardsL1ShellSeq: 999,
              cubeGuardsL1SlotSeq: 999,
              cubeGuardsLandedHoleSeq: 855,
            });
          });

          // 1. validateParams() === false: direct SSR 404 + soft-nav 404 + zero dist2 artifacts
          const forbRes = await timedFetch(`${base}/rigorous/cube/guards/item/forbidden`);
          assert(forbRes.status === 404, `forbidden direct SSR expected 404, got ${forbRes.status}`);
          const badCharRes = await timedFetch(`${base}/rigorous/cube/guards/item/bad$char`);
          assert(badCharRes.status === 404, `bad$char direct SSR expected 404, got ${badCharRes.status}`);

          await page.click("#link-guards-forbidden");
          await page.waitForSelector("#cube-guards-404", { timeout: 12_000 });
          await waitForText(page, "#cube-guards-l1-shell-seq", "100");
          await waitForText(page, "#cube-guards-l1-slot-seq", "100");

          if (fw.id.startsWith("dinou")) {
            const forbDir = path.join(cwd, ".dinou", "dist2", "rigorous", "cube", "guards", "item", "forbidden");
            assert(!existsSync(forbDir), `Rejected validateParams route wrote cache artifacts to ${forbDir}`);
          }

          // 2. allowISG = false: /strict/known (200) vs /strict/unknown-id (404)
          const knownRes = await timedFetch(`${base}/rigorous/cube/guards/strict/known`);
          assert(knownRes.status === 200, `/strict/known expected 200, got ${knownRes.status}`);
          const unknownRes = await timedFetch(`${base}/rigorous/cube/guards/strict/unknown-id`);
          assert(unknownRes.status === 404, `/strict/unknown-id expected 404, got ${unknownRes.status}`);

          await page.click("#link-guards-known");
          await waitForText(page, "#cube-guards-strict-id", "known");
          await waitForText(page, "#cube-guards-strict-hole", "live-ok");
          await waitForText(page, "#cube-guards-l1-shell-seq", "100");

          await page.click("#link-guards-unknown");
          await page.waitForSelector("#cube-guards-404", { timeout: 12_000 });
          await waitForText(page, "#cube-guards-l1-shell-seq", "100");

          if (fw.id.startsWith("dinou")) {
            const unkDir = path.join(cwd, ".dinou", "dist2", "rigorous", "cube", "guards", "strict", "unknown-id");
            assert(!existsSync(unkDir), `allowISG=false cold miss wrote cache artifacts to ${unkDir}`);
          }

          // 3. getProps redirect(): direct SSR 302/307 + soft <Link> following redirect while preserving L1 probe
          const bounceRes = await fetch(`${base}/rigorous/cube/guards/item/bounce`, { redirect: "manual" });
          assert(
            bounceRes.status === 302 || bounceRes.status === 307 || bounceRes.status === 303,
            `bounce SSR expected 302/307 redirect, got ${bounceRes.status}`
          );
          const loc = bounceRes.headers.get("location") || "";
          assert(loc.includes("/rigorous/cube/guards/landed"), `bounce redirect Location mismatch: "${loc}"`);

          await page.click("#link-guards-allowed");
          await waitForText(page, "#cube-guards-item-id", "allowed-1");
          const preBounceMount = await readText(page, "#guards-l1-mount");
          const preBounceCount = await readText(page, "#guards-l1-count");

          await Promise.all([
            page.waitForURL(/\/rigorous\/cube\/guards\/landed/, { timeout: 15_000 }),
            page.click("#link-guards-bounce"),
          ]);
          await waitForText(page, "#cube-guards-landed-shell-seq", "100");
          await waitForText(page, "#cube-guards-landed-hole-seq", "855");
          await waitForText(page, "#cube-guards-l1-shell-seq", "100");
          await waitForText(page, "#cube-guards-l1-slot-seq", "100");
          assert((await readText(page, "#guards-l1-mount")) === preBounceMount, "L1 mount must persist across soft-nav getProps redirect");
          assert((await readText(page, "#guards-l1-count")) === preBounceCount, "L1 counter must persist across soft-nav getProps redirect");
          assert(l1Mount.length > 0, "initial mount captured");

          if (fw.id.startsWith("dinou")) {
            const bounceDir = path.join(cwd, ".dinou", "dist2", "rigorous", "cube", "guards", "item", "bounce");
            assert(!existsSync(path.join(bounceDir, "index.html")), `redirect route persisted index.html in ${bounceDir}`);
          }

          guards.assertClean("cube-75-perimeter-guards");

          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return "validateParams 404 (0 dist2 leaks) · allowISG=false 404 · getProps 302/307 & soft x-rsc-redirect preserved L1(100) · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 73 (Phase 5 — Stage 4): React 19 useId() Global Uniqueness & Label-Input Focus Integrity Across 9 3D Cube Regions
    checks.push(
      await check("rigorous-cube-73-use-id: React 19 useId() uniqueness, 0 duplicate DOM IDs & accessible label->input focus across 9 3D Cube regions", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        const owners = [
          "l1-shell",
          "l1-slot",
          "l1-inner",
          "l1-hole",
          "l2-host",
          "l2-slot",
          "page-shell",
          "page-slot",
          "page-hole",
        ];

        const assertAllUniqueAndFocusable = async (stageLabel) => {
          for (const owner of owners) {
            await page.waitForSelector(`[data-uid-owner="${owner}"]`, { timeout: 12_000 });
          }
          const report = await page.evaluate((ownerList) => {
            const uidMap = {};
            for (const owner of ownerList) {
              const el = document.querySelector(`[data-uid-owner="${owner}"]`);
              uidMap[owner] = el?.getAttribute("data-uid-value") || "";
            }
            const allIdEls = Array.from(document.querySelectorAll("[id]"));
            const seen = new Set();
            const duplicates = [];
            for (const el of allIdEls) {
              const id = el.getAttribute("id");
              if (!id) continue;
              if (seen.has(id)) duplicates.push(id);
              seen.add(id);
            }
            return { uidMap, duplicates };
          }, owners);

          const vals = owners.map((o) => report.uidMap[o]);
          assert(
            vals.every((v) => typeof v === "string" && v.length > 0),
            `[${stageLabel}] empty useId() value detected: ${JSON.stringify(report.uidMap)}`
          );
          assert(
            new Set(vals).size === owners.length,
            `[${stageLabel}] colliding useId() values across 9 regions: ${JSON.stringify(report.uidMap)}`
          );
          assert(
            report.duplicates.length === 0,
            `[${stageLabel}] duplicate DOM id attributes found: ${JSON.stringify(report.duplicates)}`
          );

          // Click every <label htmlFor={uid}> and assert it focuses its exact paired <input data-uid-input={owner}>
          for (const owner of owners) {
            await page.click(`#lbl-${owner}`);
            const activeOwner = await page.evaluate(() =>
              document.activeElement?.getAttribute("data-uid-input")
            );
            assert(
              activeOwner === owner,
              `[${stageLabel}] clicking #lbl-${owner} focused "${activeOwner}" instead of "${owner}"`
            );
          }
        };

        try {
          // 1. Cold SSR + reset + F5 reload
          await page.goto(`${base}/rigorous/cube/use-id-cube/dyn-l2`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await page.reload({ waitUntil: "networkidle" });
          await assertAllUniqueAndFocusable("SSR+F5");

          // 2. Soft <Link> navigation from hub -> dyn-l2
          await page.click("#link-uid-hub");
          await page.waitForSelector("#cube-uid-hub", { timeout: 10_000 });
          await page.click("#link-uid-route");
          await assertAllUniqueAndFocusable("soft-nav");

          // 3. Live refreshSlot on L1 outer slot (861) and Page slot (862), then revalidateLayout + revalidatePage + F5
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeUidL1SlotSeq: 861,
              cubeUidPageSlotSeq: 862,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-uid-l1-slot", true);
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-uid-page-slot", true);
          });
          await waitForText(page, "#uid-seq-l1-slot", "861");
          await waitForText(page, "#uid-seq-page-slot", "862");
          await assertAllUniqueAndFocusable("post-refreshSlot");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeUidL1ShellSeq: 863,
              cubeUidPageShellSeq: 864,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/use-id-cube");
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/use-id-cube/dyn-l2");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#uid-seq-l1-shell", "863");
          await waitForText(page, "#uid-seq-page-shell", "864");
          await assertAllUniqueAndFocusable("post-revalidate+F5");

          guards.assertClean("cube-76-use-id");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/use-id-cube");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/use-id-cube/dyn-l2");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-uid-l1-slot-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-uid-page-slot-tag");
            }
          });
          return "9/9 useId() regions globally unique & label->input focus verified across SSR, F5, soft-nav, refreshSlot & reval · 0 errors";
        } finally {
          await page.close();
        }
      })
    );

    // Check 74 (Phase 5 — Stage 5): error.tsx & Client ErrorBoundary Fault Isolation, reset(), and Soft-Nav Recovery Inside Asymmetric 3D PPR
    checks.push(
      await check("rigorous-cube-74-error-cube: error.tsx & ErrorBoundary fault isolation, reset(), soft-nav recovery & zero dist2 poisoning", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page, { allowErrorBoundary: true });
        try {
          await page.goto(`${base}/rigorous/cube/error-cube/healthy`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#cube-err-l1-shell-seq", "100");
          await waitForText(page, "#cube-err-l1-slot-seq", "100");
          await waitForText(page, "#cube-err-healthy-seq", "100");

          await page.click("#err-l1-btn");
          await waitForText(page, "#err-l1-count", "1");
          const l1Mount = await readText(page, "#err-l1-mount");

          // Poison L1 shell & slot + enable throw-page
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeErrL1ShellSeq: 999,
              cubeErrL1SlotSeq: 999,
              cubeErrThrowPage: true,
              cubeErrThrowPageSeq: 871,
            });
          });

          // 1. Soft-nav /healthy -> /throw-page: error.tsx catches while L1 shell, slot & probe survive!
          await page.click("#link-err-throw-page");
          await page.waitForSelector("#cube-err-boundary", { timeout: 12_000 });
          await waitForText(page, "#cube-err-l1-shell-seq", "100");
          await waitForText(page, "#cube-err-l1-slot-seq", "100");
          assert((await readText(page, "#err-l1-mount")) === l1Mount, "L1 mount must survive error.tsx catch");
          assert((await readText(page, "#err-l1-count")) === "1", "L1 counter must survive error.tsx catch");

          // Soft-nav recovery back to /healthy while cubeErrThrowPage is STILL true -> error boundary unmounts cleanly
          await page.click("#link-err-recover");
          await page.locator("#cube-err-boundary").waitFor({ state: "hidden", timeout: 12_000 });
          await page.locator("#cube-err-healthy-seq").waitFor({ state: "visible", timeout: 12_000 });
          await waitForText(page, "#cube-err-healthy-seq", "100");
          assert(!(await page.locator("#cube-err-boundary").isVisible()), "error boundary must clear after navigating to /healthy");
          assert((await readText(page, "#err-l1-mount")) === l1Mount, "L1 mount must survive soft-nav recovery");

          // Trigger /throw-page again, clear fault, and click #btn-err-reset -> in-place recovery without full reload
          await page.click("#link-err-throw-page");
          await page.waitForSelector("#cube-err-boundary", { timeout: 12_000 });
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeErrThrowPage: false });
          });
          await page.click("#btn-err-reset");
          await waitForText(page, "#cube-err-throw-page-seq", "871");
          await waitForText(page, "#cube-err-l1-shell-seq", "100");
          assert((await readText(page, "#err-l1-mount")) === l1Mount, "L1 mount must survive error.tsx reset()");

          // 2. Throwing inside a PPR dynamic hole (/throw-hole): cached shell stays frozen & uncorrupted
          await page.goto(`${base}/rigorous/cube/error-cube/throw-hole`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-err-throw-hole-shell-seq", "100");
          await waitForText(page, "#cube-err-throw-hole-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeErrThrowHoleShellSeq: 999,
              cubeErrThrowHole: true,
              cubeErrThrowHoleSeq: 872,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-err-throw-hole-shell-seq", "100");
          const holePageText = await readText(page, "#cube-err-throw-hole-page");
          assert(
            /PPR Error|Isolated Hole Error|CUBE_ERR_HOLE_BOOM/i.test(holePageText),
            `Throwing PPR hole not cleanly isolated inside #cube-err-throw-hole-page (got: ${holePageText})`
          );
          assert((await page.locator("#cube-err-throw-hole-ok").count()) === 0, "Healthy hole must not render while failing");

          // Clear fault & reload -> cached shell STILL 100 (never overwritten by hole error!) and hole recovers to 872
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeErrThrowHole: false });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-err-throw-hole-shell-seq", "100");
          await waitForText(page, "#cube-err-throw-hole-seq", "872");

          // 3. Throwing inside Dynamic L2 (/throw-l2/sub): L1 frozen & sub's cached page shell never corrupted
          await page.goto(`${base}/rigorous/cube/error-cube/throw-l2/sub`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-err-l2-sub-shell-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeErrL2SubShellSeq: 999,
              cubeErrThrowL2: true,
              cubeErrL2HostSeq: 873,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await page.waitForSelector("#cube-err-boundary", { timeout: 12_000 });
          await waitForText(page, "#cube-err-l1-shell-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeErrThrowL2: false });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-err-l2-host-seq", "873");
          await waitForText(page, "#cube-err-l2-sub-shell-seq", "100");
          await waitForText(page, "#cube-err-l1-shell-seq", "100");

          guards.assertClean("cube-77-error-cube");

          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return "throw-page caught + soft-nav & reset() recovery (L1 intact) · throw-hole shell=100 uncorrupted -> 872 · throw-l2 recovered (sub=100) · 0 hydration errors";
        } finally {
          await page.close();
        }
      })
    );

    // =========================================================================
    // PHASE 6 (Checks #75–#80): Exhaustive Revalidation Matrix
    // =========================================================================

    // Check 75 (Phase 6 — Stage 1): revalidatePath() Complete Matrix
    checks.push(
      await check("rigorous-cube-75-reval-path: revalidatePath() across (alpha)/(beta), [[...slug]] 0/2 segs, dynamic L2 ancestor, query/hash strip, relative path & monotonic updates", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          // 1. Warm sibling route groups (alpha)/promo & (beta)/settings at baseline 100
          await page.goto(`${base}/rigorous/cube/group-collision/promo`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-grp-outer-shell-seq", "100");
          await waitForText(page, "#cube-grp-alpha-shell-seq", "100");
          await waitForText(page, "#cube-grp-promo-shell-seq", "100");

          await page.goto(`${base}/rigorous/cube/group-collision/settings`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-grp-beta-shell-seq", "100");
          await waitForText(page, "#cube-grp-settings-shell-seq", "100");

          // Target (alpha)/promo while poisoning outer & (beta):
          // 1a. Standard path revalidation refreshes promo page (co-located layout only; shared parent (alpha) stays frozen until targeted)
          await page.goto(`${base}/rigorous/cube/group-collision/promo`, { waitUntil: "networkidle" });
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeGrpOuterShellSeq: 999,
              cubeGrpAlphaShellSeq: 801,
              cubeGrpPromoShellSeq: 802,
              cubeGrpBetaShellSeq: 999,
              cubeGrpSettingsShellSeq: 999,
            });
            await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/group-collision/promo");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-grp-promo-shell-seq", "802");
          await waitForText(page, "#cube-grp-outer-shell-seq", "100");

          // 1b. Explicit group layout segment "/rigorous/cube/group-collision/(alpha)" refreshes (alpha) layout only
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeGrpPromoShellSeq: 999 });
            await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/group-collision/(alpha)");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-grp-alpha-shell-seq", "801");
          await waitForText(page, "#cube-grp-promo-shell-seq", "802");
          await waitForText(page, "#cube-grp-outer-shell-seq", "100");

          await page.goto(`${base}/rigorous/cube/group-collision/settings`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-grp-beta-shell-seq", "100");
          await waitForText(page, "#cube-grp-settings-shell-seq", "100");

          // 2. Optional catch-all [[...slug]]: 0-segment vs 2-segment isolation
          await page.goto(`${base}/rigorous/cube/catchall-isg`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ca-l2-shell-seq", "100");
          await waitForText(page, "#cube-ca-page-shell-seq", "100");
          await page.goto(`${base}/rigorous/cube/catchall-isg/docs/v2`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ca-l2-shell-seq", "100");
          await waitForText(page, "#cube-ca-page-shell-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeCaOuterShellSeq: 999,
              cubeCaRootL2ShellSeq: 803,
              cubeCaRootPageShellSeq: 804,
              cubeCaV2L2ShellSeq: 999,
              cubeCaV2PageShellSeq: 999,
            });
            await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/catchall-isg");
          });
          await page.goto(`${base}/rigorous/cube/catchall-isg`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ca-l2-shell-seq", "803");
          await waitForText(page, "#cube-ca-page-shell-seq", "804");
          await waitForText(page, "#cube-ca-outer-shell-seq", "100");

          await page.goto(`${base}/rigorous/cube/catchall-isg/docs/v2`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ca-l2-shell-seq", "100");
          await waitForText(page, "#cube-ca-page-shell-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeCaV2L2ShellSeq: 805,
              cubeCaV2PageShellSeq: 806,
              cubeCaRootL2ShellSeq: 999,
              cubeCaRootPageShellSeq: 999,
            });
            await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/catchall-isg/docs/v2");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ca-l2-shell-seq", "805");
          await waitForText(page, "#cube-ca-page-shell-seq", "806");

          await page.goto(`${base}/rigorous/cube/catchall-isg`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ca-l2-shell-seq", "803");
          await waitForText(page, "#cube-ca-page-shell-seq", "804");

          // 3. Asymmetric chain L1(S) -> Dyn L2 -> L3(S) -> Page(PPR)
          await page.goto(`${base}/rigorous/cube/triple-asym/dyn-l2/l3`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ta-l1-shell-seq", "100");
          await waitForText(page, "#cube-ta-l3-shell-seq", "100");
          await waitForText(page, "#cube-ta-page-shell-seq", "100");
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTaL1ShellSeq: 999,
              cubeTaDynL2HostSeq: 807,
              cubeTaL3ShellSeq: 808,
              cubeTaPageShellSeq: 809,
              cubeTaPageHoleHostSeq: 810,
            });
            await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/triple-asym/dyn-l2/l3");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ta-l1-shell-seq", "100");
          await waitForText(page, "#cube-ta-dyn-l2-host-seq", "807");
          await waitForText(page, "#cube-ta-l3-shell-seq", "808");
          await waitForText(page, "#cube-ta-page-shell-seq", "809");
          await waitForText(page, "#cube-ta-page-hole-host-seq", "810");

          // 4. Query/hash/trailing-slash normalization + Relative path ("../settings") + back-to-back monotonic updates
          await page.goto(`${base}/rigorous/cube/group-collision/promo`, { waitUntil: "networkidle" });
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeGrpPromoShellSeq: 811 });
            await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/group-collision/promo/?foo=bar#hash");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-grp-promo-shell-seq", "811");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeGrpBetaShellSeq: 999,
              cubeGrpSettingsShellSeq: 812,
            });
            await window.__BENCH_RIGOROUS__.revalidatePath("../settings");
          });
          await page.goto(`${base}/rigorous/cube/group-collision/settings`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-grp-settings-shell-seq", "812");
          await waitForText(page, "#cube-grp-beta-shell-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeGrpSettingsShellSeq: 813 });
            await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/group-collision/settings");
            await window.__BENCH_RIGOROUS__.mutateState({ cubeGrpSettingsShellSeq: 814 });
            await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/group-collision/settings");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-grp-settings-shell-seq", "814");

          guards.assertClean("cube-79-reval-path");

          // Restore baseline caches cleanly
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/group-collision/(alpha)");
              await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/group-collision/promo");
              await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/group-collision/(beta)");
              await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/group-collision/settings");
              await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/catchall-isg");
              await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/catchall-isg/docs/v2");
              await window.__BENCH_RIGOROUS__.revalidatePath("/rigorous/cube/triple-asym/dyn-l2/l3");
            }
          });
          return "(alpha) promo+segment isolated · [[...slug]] 0-seg & 2-seg isolated · triple-asym L1=100 L3=808 Page=809 · ?foo=bar#hash, ../settings & monotonic 813->814 OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 76 (Phase 6 — Stage 2): revalidateTag() Complete Matrix
    checks.push(
      await check("rigorous-cube-76-reval-tag: 5-slot shared fan-out, raw slot ID vs tag, ancestor-first cascade & partial-failure slotBackups rollback", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page, { allowErrorBoundary: !fw.id.startsWith("dinou") });
        try {
          await page.goto(`${base}/rigorous/cube/reval-tag-matrix/dyn-l2/l3`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await page.reload({ waitUntil: "networkidle" });

          const baselineIds = [
            "#cube-tm-l1-shell-seq",
            "#cube-tm-l1-slot-seq",
            "#cube-tm-l2-host-seq",
            "#cube-tm-l2-slot-seq",
            "#cube-tm-l3-shell-seq",
            "#cube-tm-l3-slot-seq",
            "#cube-tm-page-shell-seq",
            "#cube-tm-page-slot-seq",
            "#cube-tm-hole-slot-seq",
            "#cube-tm-partial-a-seq",
            "#cube-tm-partial-b-seq",
          ];
          for (const id of baselineIds) {
            await waitForText(page, id, "100");
          }

          // 1. Shared 5-slot tag fan-out across all placements while ALL static shells stay poisoned at 100
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTmL1ShellSeq: 999,
              cubeTmL3ShellSeq: 999,
              cubeTmPageShellSeq: 999,
              cubeTmDynL2HostSeq: 810,
              cubeTmL1SlotSeq: 811,
              cubeTmDynL2SlotSeq: 812,
              cubeTmL3SlotSeq: 813,
              cubeTmPageSlotSeq: 814,
              cubeTmPageHoleSlotSeq: 815,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-tm-shared-all");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-tm-l1-slot-seq", "811");
          await waitForText(page, "#cube-tm-l2-slot-seq", "812");
          await waitForText(page, "#cube-tm-l3-slot-seq", "813");
          await waitForText(page, "#cube-tm-page-slot-seq", "814");
          await waitForText(page, "#cube-tm-hole-slot-seq", "815");
          await waitForText(page, "#cube-tm-l2-host-seq", "810");
          await waitForText(page, "#cube-tm-l1-shell-seq", "100");
          await waitForText(page, "#cube-tm-l3-shell-seq", "100");
          await waitForText(page, "#cube-tm-page-shell-seq", "100");

          // 2. Raw slot ID ("cube-tm-l1-slot") vs declared tag ("cube-tm-page-only")
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTmL1SlotSeq: 821,
              cubeTmPageSlotSeq: 822,
              cubeTmL3SlotSeq: 999,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-tm-l1-slot");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-tm-l1-slot-seq", "821");
          await waitForText(page, "#cube-tm-page-slot-seq", "814");
          await waitForText(page, "#cube-tm-l3-slot-seq", "813");
          await waitForText(page, "#cube-tm-l1-shell-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-tm-page-only");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-tm-page-slot-seq", "822");
          await waitForText(page, "#cube-tm-l3-slot-seq", "813");
          await waitForText(page, "#cube-tm-page-shell-seq", "100");

          // 3. Combined layout + page cascade tag ("cube-tm-cascade"): L1 -> L3 -> Page
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTmL1ShellSeq: 831,
              cubeTmL3ShellSeq: 832,
              cubeTmPageShellSeq: 833,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-tm-cascade");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-tm-l1-shell-seq", "831");
          await waitForText(page, "#cube-tm-l3-shell-seq", "832");
          await waitForText(page, "#cube-tm-page-shell-seq", "833");

          // 4. Partial-failure rollback: Slot A commits 841 while throwing Slot B restores last-known-good 100!
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTmPartialASeq: 841,
              cubeTmPartialBSeq: 842,
              cubeTmPartialBThrow: true,
            });
            try {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-tm-partial-fail");
            } catch {}
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-tm-partial-a-seq", "841");
          await waitForText(page, "#cube-tm-partial-b-seq", "100");

          // Clear fault and re-revalidate -> Slot B recovers cleanly to 842
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeTmPartialBThrow: false });
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-tm-partial-fail");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-tm-partial-b-seq", "842");

          guards.assertClean("cube-80-reval-tag");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-tm-shared-all");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-tm-cascade");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-tm-partial-fail");
            }
          });
          return "5-slot shared fan-out (hosts=100) · raw ID vs tag · cascade L1->L3->Page · partial-failure rollback (A=841, B kept 100 -> recovered 842) OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 77 (Phase 6 — Stage 3): revalidateLayout() & revalidatePage() Surgical Contracts, No-Op Guards & Causal _old Hydration Snapshots
    checks.push(
      await check("rigorous-cube-77-reval-layout-page: surgical L3 under dynamic L2, no-op guards, concurrent stampede & causal _old hydration snapshot", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        let pageA = null;
        let pageB = null;
        try {
          await page.goto(`${base}/rigorous/cube/triple-asym/dyn-l2/l3`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ta-l1-shell-seq", "100");
          await waitForText(page, "#cube-ta-l3-shell-seq", "100");
          await waitForText(page, "#cube-ta-page-shell-seq", "100");

          // 1. Surgical L3 layout under dynamic L2 (L1 & Page poisoned stay 100)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTaL1ShellSeq: 999,
              cubeTaL3ShellSeq: 851,
              cubeTaPageShellSeq: 999,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/triple-asym/dyn-l2/l3");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ta-l3-shell-seq", "851");
          await waitForText(page, "#cube-ta-l1-shell-seq", "100");
          await waitForText(page, "#cube-ta-page-shell-seq", "100");

          // Surgical Page only (L1=100, L3 stays 851 even when poisoned to 999)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTaL3ShellSeq: 999,
              cubeTaPageShellSeq: 852,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/triple-asym/dyn-l2/l3");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ta-page-shell-seq", "852");
          await waitForText(page, "#cube-ta-l3-shell-seq", "851");
          await waitForText(page, "#cube-ta-l1-shell-seq", "100");

          // 2. Safe no-op guards: Dynamic L2 & non-existent route must not crash or write phantom dist2 files
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/triple-asym/dyn-l2");
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/does-not-exist-81");
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/does-not-exist-81");
          });
          if (fw.id.startsWith("dinou")) {
            assert(
              !existsSync(path.join(cwd, ".dinou", "dist2", "rigorous", "cube", "does-not-exist-81")),
              "revalidateLayout/Page on non-existent path created phantom dist2 directory"
            );
            assert(
              !existsSync(path.join(cwd, ".dinou", "dist2", "rigorous", "cube", "triple-asym", "dyn-l2", "layout.rsc")),
              "revalidateLayout on Dynamic L2 wrote stale layout.rsc"
            );
          }

          // 3. Concurrent stampede: Promise.all([revalidateLayout x2, revalidatePage, revalidateTag])
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTaL3ShellSeq: 853,
              cubeTaPageShellSeq: 854,
              cubeTaL3SlotSeq: 855,
            });
            await Promise.all([
              window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/triple-asym/dyn-l2/l3"),
              window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/triple-asym/dyn-l2/l3"),
              window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/triple-asym/dyn-l2/l3"),
              window.__BENCH_RIGOROUS__.revalidateTag("cube-ta-l3-slot-tag"),
            ]);
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ta-l3-shell-seq", "853");
          await waitForText(page, "#cube-ta-page-shell-seq", "854");
          await waitForText(page, "#cube-ta-l3-slot-seq", "855");
          await waitForText(page, "#cube-ta-l1-shell-seq", "100");

          // 4. Live browser hydration + causal _old snapshot verification (V1=853/854 -> V2=860/861)
          pageA = await browser.newPage();
          const guardsA = attachStrictPageGuards(pageA);
          let causalOldVerified = "inline-ssr";

          await pageA.goto(`${base}/rigorous/cube/triple-asym/dyn-l2/l3`, { waitUntil: "networkidle" });
          await waitForText(pageA, "#cube-ta-l3-shell-seq", "853");
          await waitForText(pageA, "#cube-ta-page-shell-seq", "854");

          let v1LayoutBuildId = "";
          let v1PageBuildId = "";
          if (fw.id.startsWith("dinou")) {
            const l3MetaPath = path.join(cwd, ".dinou", "dist2", "rigorous", "cube", "triple-asym", "dyn-l2", "l3", "layout.metadata.json");
            const pageMetaPath = path.join(cwd, ".dinou", "dist2", "rigorous", "cube", "triple-asym", "dyn-l2", "l3", "metadata.json");
            const l3MetaV1 = JSON.parse(await readFile(l3MetaPath, "utf8"));
            const pageMetaV1 = JSON.parse(await readFile(pageMetaPath, "utf8"));
            v1LayoutBuildId = String(l3MetaV1.generatedAt || "");
            v1PageBuildId = String(pageMetaV1.generatedAt || "");
          }

          // Advance server to V2 (860/861) while Tab A stays on V1!
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTaL3ShellSeq: 860,
              cubeTaPageShellSeq: 861,
            });
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/triple-asym/dyn-l2/l3");
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/triple-asym/dyn-l2/l3");
          });
          await waitForText(pageA, "#cube-ta-l3-shell-seq", "853");
          await waitForText(pageA, "#cube-ta-page-shell-seq", "854");
          guardsA.assertClean("cube-81-causal-tab-a");

          if (fw.id.startsWith("dinou")) {
            // Verify causal _old snapshots serve exact V1 (853/854) for ?____build_id____=T1 while fresh serves V2 (860/861)!
            const oldPageRes = await timedFetch(
              `${base}/____rsc_page____/rigorous/cube/triple-asym/dyn-l2/l3?____build_id____=${v1PageBuildId}`
            );
            const freshPageRes = await timedFetch(
              `${base}/____rsc_page____/rigorous/cube/triple-asym/dyn-l2/l3`
            );
            const oldLayoutRes = await timedFetch(
              `${base}/____rsc_layout____/rigorous/cube/triple-asym/dyn-l2/l3?____build_id____=${v1LayoutBuildId}`
            );
            const freshLayoutRes = await timedFetch(
              `${base}/____rsc_layout____/rigorous/cube/triple-asym/dyn-l2/l3`
            );
            assert(
              oldPageRes.status === 200 && oldPageRes.body.includes("854") && !oldPageRes.body.includes("861"),
              `Causal _old page RSC (?____build_id____=${v1PageBuildId}) expected V1=854, got status=${oldPageRes.status}`
            );
            assert(
              freshPageRes.status === 200 && freshPageRes.body.includes("861"),
              `Fresh page RSC expected V2=861, got status=${freshPageRes.status}`
            );
            assert(
              oldLayoutRes.status === 200 && oldLayoutRes.body.includes("853") && !oldLayoutRes.body.includes("860"),
              `Causal _old layout RSC (?____build_id____=${v1LayoutBuildId}) expected V1=853, got status=${oldLayoutRes.status}`
            );
            assert(
              freshLayoutRes.status === 200 && freshLayoutRes.body.includes("860"),
              `Fresh layout RSC expected V2=860, got status=${freshLayoutRes.status}`
            );
            causalOldVerified = `_old page(854)&layout(853) vs fresh(861/860)`;
          }

          // Fresh Tab B must receive V2 (860/861) immediately!
          pageB = await browser.newPage();
          const guardsB = attachStrictPageGuards(pageB);
          await pageB.goto(`${base}/rigorous/cube/triple-asym/dyn-l2/l3`, { waitUntil: "networkidle" });
          await waitForText(pageB, "#cube-ta-l3-shell-seq", "860");
          await waitForText(pageB, "#cube-ta-page-shell-seq", "861");
          guardsB.assertClean("cube-81-causal-tab-b");

          guards.assertClean("cube-81-reval-layout-page");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/triple-asym/dyn-l2/l3");
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/triple-asym/dyn-l2/l3");
              await window.__BENCH_RIGOROUS__.revalidateTag("cube-ta-l3-slot-tag");
            }
          });
          return `surgical L3/Page OK · no-op guards OK · concurrent stampede OK · causal hydration (${causalOldVerified}, Tab A=853/854, Tab B=860/861, 0 #418)`;
        } finally {
          if (pageA) await pageA.close();
          if (pageB) await pageB.close();
          await page.close();
        }
      })
    );

    // Check 78 (Phase 6 — Stage 4): refreshSlot() Complete Matrix
    checks.push(
      await check("rigorous-cube-78-refresh-slot: { fresh: false|true }, <500ms rapid sequential, shared tag, nested Outer/Inner, refreshSlot('*') & cross-route propagation", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/cube/refresh-slot-matrix/page-a`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await delayMs(1150);
          await page.reload({ waitUntil: "networkidle" });

          const baseIds = [
            "#cube-rsm-l1-shell-seq",
            "#cube-rsm-l1-shared-seq",
            "#cube-rsm-ttl1-seq",
            "#cube-rsm-pagea-shell-seq",
            "#cube-rsm-cart-seq",
            "#cube-rsm-page-shared-seq",
            "#cube-rsm-outer-seq",
            "#cube-rsm-inner-seq",
            "#cube-rsm-nocache-seq",
          ];
          for (const id of baseIds) {
            await waitForText(page, id, "100");
          }

          // Warm Page B so its static shell is cached at 100
          await page.goto(`${base}/rigorous/cube/refresh-slot-matrix/page-b`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-rsm-pageb-shell-seq", "100");
          await waitForText(page, "#cube-rsm-cart-seq", "100");

          // Return to Page A and poison all 3 static host shells for the remainder of the check
          await page.goto(`${base}/rigorous/cube/refresh-slot-matrix/page-a`, { waitUntil: "networkidle" });
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeRsmL1ShellSeq: 999,
              cubeRsmPageAShellSeq: 999,
              cubeRsmPageBShellSeq: 999,
              cubeRsmSharedCartSeq: 821,
              cubeRsmTtl1Seq: 822,
            });
          });

          // 1. { fresh: false } returns cached 100 on valid cache, then updates after revalidateTag or 1s TTL expiry
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-rsm-shared-cart", false);
          });
          await delayMs(350);
          await waitForText(page, "#cube-rsm-cart-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.revalidateTag("rsm-cart-tag");
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-rsm-shared-cart", false);
          });
          await waitForText(page, "#cube-rsm-cart-seq", "821");

          await delayMs(1150);
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-rsm-ttl1", false);
          });
          await waitForText(page, "#cube-rsm-ttl1-seq", "822");

          // 2. Rapid <500ms sequential { fresh: true } (823 -> 824, zero stale recentFreshSlotRenders)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeRsmSharedCartSeq: 823 });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-rsm-shared-cart", true);
          });
          await waitForText(page, "#cube-rsm-cart-seq", "823");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeRsmSharedCartSeq: 824 });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-rsm-shared-cart", true);
          });
          await waitForText(page, "#cube-rsm-cart-seq", "824");

          // On Dinou, also verify rapid <500ms sequential HTTP ?fresh=true&t=<nonce> returns fresh values immediately
          // while identical URLs within 500ms are safely stampede-deduplicated (recentFreshSlotRenders)
          if (fw.id.startsWith("dinou")) {
            await page.evaluate(async () => {
              await window.__BENCH_RIGOROUS__.mutateState({ cubeRsmSharedCartSeq: 8241 });
            });
            const direct1 = await timedFetch(`${base}/____rsc_slot____/cube-rsm-shared-cart?fresh=true&t=8241`);
            assert(direct1.status === 200 && direct1.body.includes("8241"), `Direct ?fresh=true&t=8241 expected 8241, got ${direct1.status}`);
            await page.evaluate(async () => {
              await window.__BENCH_RIGOROUS__.mutateState({ cubeRsmSharedCartSeq: 8242 });
            });
            const direct2 = await timedFetch(`${base}/____rsc_slot____/cube-rsm-shared-cart?fresh=true&t=8242`);
            assert(
              direct2.status === 200 && direct2.body.includes("8242"),
              `Rapid <500ms direct ?fresh=true&t=8242 returned stale value instead of 8242`
            );
          }

          // 3. Shared multi-slot tag refreshSlot("rsm-shared", true) updates BOTH L1 and Page A slots simultaneously
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeRsmL1SharedTagSeq: 825,
              cubeRsmPageSharedTagSeq: 826,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("rsm-shared", true);
          });
          await waitForText(page, "#cube-rsm-l1-shared-seq", "825");
          await waitForText(page, "#cube-rsm-page-shared-seq", "826");
          await waitForText(page, "#cube-rsm-l1-shell-seq", "100");
          await waitForText(page, "#cube-rsm-pagea-shell-seq", "100");

          // 4. Nested Outer -> Inner isolation
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeRsmOuterSeq: 827,
              cubeRsmInnerSeq: 828,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-rsm-inner", true);
          });
          await waitForText(page, "#cube-rsm-inner-seq", "828");
          await waitForText(page, "#cube-rsm-outer-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeRsmInnerSeq: 999 });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-rsm-outer", true);
          });
          await waitForText(page, "#cube-rsm-outer-seq", "827");
          await waitForText(page, "#cube-rsm-inner-seq", "828");

          // 5. Wildcard refreshSlot("*", true) across L1 + Page + PPR hole while shells stay 100
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeRsmL1SharedTagSeq: 829,
              cubeRsmPageSharedTagSeq: 830,
              cubeRsmSharedCartSeq: 831,
              cubeRsmInnerSeq: 832,
              cubeRsmNoCacheSeq: 833,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("*", true);
          });
          await waitForText(page, "#cube-rsm-l1-shared-seq", "829");
          await waitForText(page, "#cube-rsm-page-shared-seq", "830");
          await waitForText(page, "#cube-rsm-cart-seq", "831");
          await waitForText(page, "#cube-rsm-inner-seq", "832");
          await waitForText(page, "#cube-rsm-nocache-seq", "833");
          await waitForText(page, "#cube-rsm-l1-shell-seq", "100");
          await waitForText(page, "#cube-rsm-pagea-shell-seq", "100");

          // 6. Cross-route shared slot propagation Page A -> Page B (soft-nav + F5) with Page B shell frozen at 100!
          await page.click("#link-rsm-b");
          await page.locator("#cube-rsm-page-b").waitFor({ state: "visible", timeout: 12_000 });
          await waitForText(page, "#cube-rsm-pageb-shell-seq", "100");
          await waitForText(page, "#cube-rsm-cart-seq", "831");

          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-rsm-pageb-shell-seq", "100");
          await waitForText(page, "#cube-rsm-l1-shell-seq", "100");
          await waitForText(page, "#cube-rsm-cart-seq", "831");

          guards.assertClean("cube-82-refresh-slot");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            if (window.__BENCH_RIGOROUS__.framework === "dinou") {
              await window.__BENCH_RIGOROUS__.revalidateTag("rsm-cart-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("rsm-shared");
              await window.__BENCH_RIGOROUS__.revalidateTag("rsm-outer-tag");
              await window.__BENCH_RIGOROUS__.revalidateTag("rsm-inner-tag");
            }
          });
          return "{fresh:false} hit+tag+TTL1 · rapid <500ms {fresh:true} · shared tag · nested Outer/Inner · refreshSlot('*') · cross-route Page B(shell=100, cart=831) OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 79 (Phase 6 — Stage 5): Clock-Based TTL (revalidate = N) Exhaustive Matrix
    checks.push(
      await check("rigorous-cube-79-ttl-matrix: simultaneous L1(1s)+L2(1s) cascade, all-3-axes 1s slots, per-param revalidate(params) & mid-ISR dynamic bailout", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page, { allowErrorBoundary: !fw.id.startsWith("dinou") });
        try {
          // 1. Multi-level simultaneous cascade: L1(1s) + L2(1s) expire together while L3(3600s) + Page(3600s) stay 100
          await page.goto(`${base}/rigorous/cube/ttl-matrix/cascade/l2/l3`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await delayMs(1200);
          await page.reload({ waitUntil: "networkidle" });
          await delayMs(350);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ttl-cas-l1-seq", "100");
          await waitForText(page, "#cube-ttl-cas-l2-seq", "100");
          await waitForText(page, "#cube-ttl-cas-l3-seq", "100");
          await waitForText(page, "#cube-ttl-cas-page-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTtlCasL1Seq: 831,
              cubeTtlCasL2Seq: 832,
              cubeTtlCasL3Seq: 999,
              cubeTtlCasPageSeq: 999,
            });
          });
          await delayMs(1250);
          await page.reload({ waitUntil: "networkidle" });
          await delayMs(500);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ttl-cas-l1-seq", "831");
          await waitForText(page, "#cube-ttl-cas-l2-seq", "832");
          await waitForText(page, "#cube-ttl-cas-l3-seq", "100");
          await waitForText(page, "#cube-ttl-cas-page-seq", "100");

          // 2. All-3-axes simultaneous 1s slots under asymmetric PPR (shells 3600s frozen at 100)
          await page.goto(`${base}/rigorous/cube/ttl-matrix/all-axes-slots/dyn-l2/l3`, { waitUntil: "networkidle" });
          await delayMs(1200);
          await page.reload({ waitUntil: "networkidle" });
          await delayMs(350);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ttl-all-l1-shell-seq", "100");
          await waitForText(page, "#cube-ttl-all-l1-slot-seq", "100");
          await waitForText(page, "#cube-ttl-all-l3-shell-seq", "100");
          await waitForText(page, "#cube-ttl-all-l3-slot-seq", "100");
          await waitForText(page, "#cube-ttl-all-page-shell-seq", "100");
          await waitForText(page, "#cube-ttl-all-page-slot-seq", "100");
          await waitForText(page, "#cube-ttl-all-hole-slot-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTtlAllL1ShellSeq: 999,
              cubeTtlAllL3ShellSeq: 999,
              cubeTtlAllPageShellSeq: 999,
              cubeTtlAllDynL2Seq: 840,
              cubeTtlAllL1SlotSeq: 841,
              cubeTtlAllL3SlotSeq: 842,
              cubeTtlAllPageShellSlotSeq: 843,
              cubeTtlAllPageHoleSlotSeq: 844,
            });
          });
          await delayMs(1250);
          await page.reload({ waitUntil: "networkidle" });
          await delayMs(500);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ttl-all-l1-slot-seq", "841");
          await waitForText(page, "#cube-ttl-all-l3-slot-seq", "842");
          await waitForText(page, "#cube-ttl-all-page-slot-seq", "843");
          await waitForText(page, "#cube-ttl-all-hole-slot-seq", "844");
          await waitForText(page, "#cube-ttl-all-dyn-l2-seq", "840");
          await waitForText(page, "#cube-ttl-all-l1-shell-seq", "100");
          await waitForText(page, "#cube-ttl-all-l3-shell-seq", "100");
          await waitForText(page, "#cube-ttl-all-page-shell-seq", "100");

          // 3. Per-param dynamic revalidate(params): fast (1s), slow (3600s), live (0s)
          await page.goto(`${base}/rigorous/cube/ttl-matrix/dynamic-fn/fast`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ttl-dyn-seq", "100");
          await page.goto(`${base}/rigorous/cube/ttl-matrix/dynamic-fn/slow`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ttl-dyn-seq", "100");
          await page.goto(`${base}/rigorous/cube/ttl-matrix/dynamic-fn/live`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ttl-dyn-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTtlDynFastSeq: 851,
              cubeTtlDynSlowSeq: 999,
              cubeTtlDynLiveSeq: 852,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ttl-dyn-seq", "852");
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeTtlDynLiveSeq: 853 });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ttl-dyn-seq", "853");

          await delayMs(1250);
          await page.goto(`${base}/rigorous/cube/ttl-matrix/dynamic-fn/fast`, { waitUntil: "networkidle" });
          await delayMs(450);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-ttl-dyn-seq", "851");

          await page.goto(`${base}/rigorous/cube/ttl-matrix/dynamic-fn/slow`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ttl-dyn-seq", "100");

          // 4. Mid-ISR dynamic bailout (revalidate = 1 -> conditionally reads x-ttl-probe header on regen)
          await page.goto(`${base}/rigorous/cube/ttl-matrix/mid-isr-bailout`, { waitUntil: "networkidle" });
          await waitForText(page, "#cube-ttl-bailout-seq", "100");
          await waitForText(page, "#cube-ttl-bailout-probe", "static");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTtlBailoutSeq: 860,
              cubeTtlTriggerBailout: true,
            });
          });
          await delayMs(1250);
          // Trigger background ISR regeneration
          await timedFetch(`${base}/rigorous/cube/ttl-matrix/mid-isr-bailout`, {
            headers: { "x-ttl-probe": "trigger" },
          });
          await delayMs(500);

          const probeA = await timedFetch(`${base}/rigorous/cube/ttl-matrix/mid-isr-bailout`, {
            headers: { "x-ttl-probe": "live-alpha" },
          });
          const probeB = await timedFetch(`${base}/rigorous/cube/ttl-matrix/mid-isr-bailout`, {
            headers: { "x-ttl-probe": "live-beta" },
          });
          assert(
            probeA.status === 200 && probeA.body.includes("live-alpha") && probeA.body.includes("860"),
            `Mid-ISR dynamic bailout failed for live-alpha (status=${probeA.status}, hasAlpha=${probeA.body.includes("live-alpha")}, hasStatic=${probeA.body.includes(">static<")})`
          );
          assert(
            probeB.status === 200 && probeB.body.includes("live-beta") && probeB.body.includes("860"),
            `Mid-ISR dynamic bailout failed for live-beta (status=${probeB.status}, hasBeta=${probeB.body.includes("live-beta")})`
          );

          guards.assertClean("cube-83-ttl-matrix");

          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return "L1(1s)+L2(1s) cascade (L3/Page=100) · all-4 1s slots (shells=100) · revalidate(params) fast/slow/live · mid-ISR bailout (live-alpha/live-beta) OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 80 (Phase 6 — Stage 6): Revalidation Trigger Surfaces x Distributed Multi-Pod / Edge Runtimes
    checks.push(
      await check("rigorous-cube-80-reval-surfaces: Server Function & API/Plugin Webhook revalidation (tag/layout/page/path)", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          // Surface A: Server Function ("use server")
          await page.goto(`${base}/rigorous/cube/reval-tag-matrix/dyn-l2/l3`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-tm-l1-shell-seq", "100");
          await waitForText(page, "#cube-tm-l1-slot-seq", "100");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeTmL1ShellSeq: 999,
              cubeTmL1SlotSeq: 871,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-tm-l1-only");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-tm-l1-slot-seq", "871");
          await waitForText(page, "#cube-tm-l1-shell-seq", "100");

          // Surface B: Out-of-band API / Plugin Webhook POST /api/cube-webhook (outside React render!)
          const postWebhook = async (payload) => {
            const res = await fetch(`${base}/api/cube-webhook`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(payload),
            });
            const json = await res.json().catch(() => ({}));
            assert(res.status === 200 && json.ok === true, `Webhook ${payload.op} failed (${res.status}): ${JSON.stringify(json)}`);
            return json;
          };

          await postWebhook({
            op: "tag",
            target: "cube-tm-page-only",
            mutate: { cubeTmPageSlotSeq: 872, cubeTmPageShellSeq: 999 },
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-tm-page-slot-seq", "872");
          await waitForText(page, "#cube-tm-page-shell-seq", "100");

          await postWebhook({
            op: "layout",
            target: "/rigorous/cube/reval-tag-matrix/dyn-l2/l3",
            mutate: { cubeTmL3ShellSeq: 873 },
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-tm-l3-shell-seq", "873");
          await waitForText(page, "#cube-tm-l1-shell-seq", "100");

          await postWebhook({
            op: "page",
            target: "/rigorous/cube/reval-tag-matrix/dyn-l2/l3",
            mutate: { cubeTmPageShellSeq: 874 },
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-tm-page-shell-seq", "874");

          await postWebhook({
            op: "path",
            target: "/rigorous/cube/reval-tag-matrix/dyn-l2/l3",
            mutate: { cubeTmL3ShellSeq: 875, cubeTmPageShellSeq: 876 },
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-tm-l3-shell-seq", "875");
          await waitForText(page, "#cube-tm-page-shell-seq", "876");
          await waitForText(page, "#cube-tm-l1-shell-seq", "100");

          guards.assertClean("cube-84-surfaces-ab");

          if (!fw.id.startsWith("dinou")) {
            await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
            return "Surface A (Server Action) + Surface B (Route Handler webhook tag/layout/page/path) OK";
          }

          // Surface C & Surface D (Dinou): Standalone out-of-band child Node worker + Distributed KV / Redis / Deno KV parity
          const dinouCoreDir = resolveDinouCoreDir(fw.dir);
          const ssrEngineUrl = pathToFileURL(path.join(cwd, ".dinou", "node", "ssr-engine.mjs")).href;
          const rscEngineUrl = pathToFileURL(path.join(cwd, ".dinou", "node", "rsc-engine.mjs")).href;
          const storageUrl = pathToFileURL(path.join(dinouCoreDir, "storage-adapter.js")).href;
          const reqCtxUrl = pathToFileURL(path.join(dinouCoreDir, "request-context.js")).href;

          const workerScript = `
            import fs from "node:fs";
            import path from "node:path";
            const ssrMod = await import(${JSON.stringify(ssrEngineUrl)});
            if (typeof ssrMod?.renderHtml === "function") {
              globalThis.__DINOU_RENDER_HTML_STREAM__ = ssrMod.renderHtml;
            }
            const rscMod = await import(${JSON.stringify(rscEngineUrl)});
            const { revalidateTag, revalidatePath } = rscMod;
            const {
              CloudflareKVStorage,
              DenoKVStorage,
              RedisStorage,
              FileSystemStorage,
              setStorageAdapter,
            } = await import(${JSON.stringify(storageUrl)});
            const { requestStorage } = await import(${JSON.stringify(reqCtxUrl)});

            // --- Surface C: Standalone worker outside React/ALS context ---
            const dist2 = path.resolve(process.cwd(), ".dinou/dist2");
            setStorageAdapter(new FileSystemStorage(dist2));
            const pageMetaPath = path.join(dist2, "rigorous/cube/reval-tag-matrix/dyn-l2/l3/metadata.json");
            const beforeMeta = JSON.parse(fs.readFileSync(pageMetaPath, "utf8"));
            const beforeGen = Number(beforeMeta.generatedAt || 0);
            // Relative path without ALS context must NOT throw TypeError
            await revalidatePath("./relative-without-als-noop");
            await revalidateTag("cube-tm-l3-only");
            await revalidatePath("/rigorous/cube/reval-tag-matrix/dyn-l2/l3");
            const afterMeta = JSON.parse(fs.readFileSync(pageMetaPath, "utf8"));
            if (Number(afterMeta.generatedAt || 0) <= beforeGen) {
              throw new Error("Standalone worker revalidatePath did not advance metadata.json generatedAt");
            }

            // --- Surface D.1: CloudflareKVStorage Isolate A -> Cold Isolate B + per-request IoContext + waitUntil ---
            const createMockCfKv = () => {
              const map = new Map();
              return {
                async get(k) { return map.has(k) ? map.get(k).value : null; },
                async getWithMetadata(k) {
                  const e = map.get(k);
                  return e ? { value: e.value, metadata: e.metadata } : { value: null, metadata: null };
                },
                async put(k, v, opts) { map.set(k, { value: v, metadata: opts?.metadata ?? null }); },
                async delete(k) { map.delete(k); },
                async list(opts = {}) {
                  const pfx = opts?.prefix || "";
                  const keys = [];
                  for (const [name, entry] of map.entries()) {
                    if (!pfx || name.startsWith(pfx)) keys.push({ name, metadata: entry.metadata });
                  }
                  return { keys, list_complete: true };
                },
              };
            };
            const cfSharedKv = createMockCfKv();
            const cfTenantBKv = createMockCfKv();
            const cfPodA = new CloudflareKVStorage(cfSharedKv, { hydrateFromDisk: true });
            const cfPodB = new CloudflareKVStorage(cfSharedKv, { hydrateFromDisk: true });
            const keyHtml = "rigorous/cube/reval-tag-matrix/dyn-l2/l3/index.html";
            const keySlot = "slots/cube-tm-l1-slot/slot.json";
            await cfPodA.set(keyHtml, "<html>v1</html>", { tags: ["cube-tm-page"], generatedAt: 1000 });
            await cfPodA.set(keySlot, JSON.stringify({ seq: 881 }), { slotId: "cube-tm-l1-slot", tags: ["cube-tm-shared-all"] });
            await cfPodA.markTagInvalidatedAsync("cube-tm-shared-all");
            await cfPodA.delete(keyHtml);
            // Cold Isolate B must see tombstone (blocking stale .dinou/dist2 resurrection) & tag invalidation!
            if (!(await cfPodB.isKeyDeleted(keyHtml))) throw new Error("CF Isolate B missed delete tombstone");
            if ((await cfPodB.getTagInvalidatedAtAsync("cube-tm-shared-all")) <= 0) throw new Error("CF Isolate B missed tag invalidation");
            // Simulate waitUntil SWR background write on Isolate A
            const waitUntilQueue = [];
            const mockCtx = { waitUntil(p) { waitUntilQueue.push(Promise.resolve(p)); } };
            mockCtx.waitUntil(cfPodA.set(keyHtml, "<html>v2-waituntil</html>", { tags: ["cube-tm-page"], generatedAt: 2000 }));
            await Promise.all(waitUntilQueue);
            if (await cfPodB.isKeyDeleted(keyHtml)) throw new Error("CF Isolate B tombstone not cleared after rewrite");
            const cfRead = await cfPodB.get(keyHtml);
            if (cfRead?.content !== "<html>v2-waituntil</html>") throw new Error("CF Isolate B read stale content");
            // Per-request env.DINOU_CACHE isolation (zero cross-request IoContext leak)
            await requestStorage.run({ env: { DINOU_CACHE: cfTenantBKv } }, async () => {
              await cfPodA.set("tenant-b-only.txt", "isolated-b");
            });
            if (await cfPodB.has("tenant-b-only.txt")) throw new Error("Cross-request CF IoContext leaked into default KV");

            // --- Surface D.2: RedisStorage Pod A -> Cold Pod B ---
            const redisBacking = new Map();
            const mockRedis = {
              async get(k) { return redisBacking.has(k) ? redisBacking.get(k) : null; },
              async set(k, v) { redisBacking.set(k, String(v)); return "OK"; },
              async del(k) { return redisBacking.delete(k) ? 1 : 0; },
              async exists(k) { return redisBacking.has(k) ? 1 : 0; },
              async keys(pat) {
                const pfx = pat.endsWith("*") ? pat.slice(0, -1) : pat;
                return Array.from(redisBacking.keys()).filter((k) => k.startsWith(pfx));
              },
            };
            const redisPodA = new RedisStorage(mockRedis, { hydrateFromDisk: true });
            const redisPodB = new RedisStorage(mockRedis, { hydrateFromDisk: true });
            await redisPodA.set(keyHtml, "<html>redis-v1</html>", { tags: ["cube-tm-page"] });
            await redisPodA.markTagInvalidatedAsync("cube-tm-shared-all");
            await redisPodA.delete(keyHtml);
            if (!(await redisPodB.isKeyDeleted(keyHtml))) throw new Error("Redis Pod B missed delete tombstone");
            if ((await redisPodB.getTagInvalidatedAtAsync("cube-tm-shared-all")) <= 0) throw new Error("Redis Pod B missed tag invalidation");
            await redisPodA.set(keyHtml, "<html>redis-v2</html>", { tags: ["cube-tm-page"] });
            if (await redisPodB.isKeyDeleted(keyHtml)) throw new Error("Redis Pod B tombstone not cleared after rewrite");
            if ((await redisPodB.get(keyHtml))?.content !== "<html>redis-v2</html>") throw new Error("Redis Pod B read stale content");

            // --- Surface D.3: DenoKVStorage Isolate A -> Cold Isolate B (including >20KB chunked payload) ---
            const denoBacking = new Map();
            const dkStr = (arr) => JSON.stringify(arr);
            const mockDenoKv = {
              async get(keyArr) {
                const k = dkStr(keyArr);
                return { key: keyArr, value: denoBacking.has(k) ? denoBacking.get(k) : null };
              },
              async set(keyArr, val) { denoBacking.set(dkStr(keyArr), val); return { ok: true }; },
              async delete(keyArr) { denoBacking.delete(dkStr(keyArr)); },
              async *list({ prefix }) {
                for (const [k, value] of denoBacking.entries()) {
                  const key = JSON.parse(k);
                  if (prefix.every((p, i) => key[i] === p)) yield { key, value };
                }
              },
            };
            const denoIsoA = new DenoKVStorage(mockDenoKv, { hydrateFromDisk: true });
            const denoIsoB = new DenoKVStorage(mockDenoKv, { hydrateFromDisk: true });
            const bigHtml = "<html>" + "X".repeat(24000) + "</html>";
            await denoIsoA.set(keyHtml, bigHtml, { tags: ["cube-tm-page"] });
            await denoIsoA.markTagInvalidatedAsync("cube-tm-shared-all");
            if ((await denoIsoB.get(keyHtml))?.content !== bigHtml) throw new Error("Deno KV Isolate B failed >20KB chunked reassembly");
            if ((await denoIsoB.getTagInvalidatedAtAsync("cube-tm-shared-all")) <= 0) throw new Error("Deno KV Isolate B missed tag invalidation");
            await denoIsoA.delete(keyHtml);
            if (!(await denoIsoB.isKeyDeleted(keyHtml))) throw new Error("Deno KV Isolate B missed delete tombstone");

            console.log("SURFACES_CD_OK");
          `;
          const tmpWorkerPath = path.join(os.tmpdir(), `dinou-reval-surfaces-84-${Date.now()}.mjs`);
          await writeFile(tmpWorkerPath, workerScript, "utf8");
          try {
            const run = await runCommand({
              cwd,
              cmd: process.execPath,
              args: [tmpWorkerPath],
              env: { ...process.env, NODE_ENV: "production" },
              timeoutMs: 60_000,
            });
            assert(
              run.code === 0 && run.stdout.includes("SURFACES_CD_OK"),
              `Surfaces C/D worker failed (code=${run.code}): ${run.stderr || run.stdout}`
            );
          } finally {
            await rm(tmpWorkerPath, { force: true }).catch(() => {});
          }

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-tm-shared-all");
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-tm-cascade");
          });
          return "Surface A (SF) + Surface B (onRequest webhook tag/layout/page/path) + Surface C (standalone worker) + Surface D (CF KV+waitUntil+IoContext, Redis, Deno KV >20KB) OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 81 (Phase 7 — Stage 1): Mid-ISR Non-200 Outcome Transitions (200 -> 404/410/302/ClientRedirect + Causal _old + Edge/Multi-Pod Tombstones)
    checks.push(
      await check("rigorous-cube-81-mid-isr-status: 200 static/PPR -> notFound(404), res.status(410), redirect/res.redirect/ClientRedirect, causal _old & Edge/Multi-Pod tombstones", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        const nfPath = "/rigorous/cube/mid-isr-status/to-not-found/promo-2026";
        const nfTtlPath = "/rigorous/cube/mid-isr-status/to-not-found-ttl/flash-sale";
        const gonePath = "/rigorous/cube/mid-isr-status/to-gone-410";
        const redirPath = "/rigorous/cube/mid-isr-status/to-redirect";
        const targetPath = "/rigorous/cube/mid-isr-status/target";

        const extractBuildId = (html) => {
          const m = /window\.__DINOU_BUILD_ID__\s*=\s*"([^"]+)"/.exec(html);
          return m ? m[1] : null;
        };

        try {
          // 0. Baseline warm + clean reset
          await page.goto(`${base}${targetPath}`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/mid-isr-status");
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-mis-l1-slot-tag");
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/mid-isr-status/to-not-found/promo-2026");
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/mid-isr-status/to-not-found-ttl/flash-sale");
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/mid-isr-status/to-gone-410");
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/mid-isr-status/to-redirect");
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/mid-isr-status/target");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-mis-l1-shell-seq", "100");
          await waitForText(page, "#cube-mis-l1-slot-seq", "100");
          await waitForText(page, "#cube-mis-target-seq", "100");

          // Mount interactive client probe on L1
          await page.click("#cube-mis-l1-probe-btn");
          await waitForText(page, "#cube-mis-l1-probe-count", "1");
          const l1Mount = await readText(page, "#cube-mis-l1-probe-mount");

          // Warm all 4 routes at 200 OK baseline
          const nfWarm = await timedFetch(`${base}${nfPath}`);
          assert(nfWarm.status === 200 && nfWarm.body.includes("cube-mis-nf-ok"), `to-not-found baseline expected 200, got ${nfWarm.status}`);
          const nfBuildIdT1 = extractBuildId(nfWarm.body);

          const nfTtlWarm = await timedFetch(`${base}${nfTtlPath}`);
          assert(nfTtlWarm.status === 200 && nfTtlWarm.body.includes("cube-mis-nf-ttl-ok"), `to-not-found-ttl baseline expected 200, got ${nfTtlWarm.status}`);

          const goneWarm = await timedFetch(`${base}${gonePath}`);
          assert(goneWarm.status === 200 && goneWarm.body.includes("cube-mis-410-ok"), `to-gone-410 baseline expected 200, got ${goneWarm.status}`);

          const redirWarm = await timedFetch(`${base}${redirPath}`);
          assert(redirWarm.status === 200 && redirWarm.body.includes("cube-mis-redir-ok"), `to-redirect baseline expected 200, got ${redirWarm.status}`);
          const redirBuildIdT1 = extractBuildId(redirWarm.body);

          // Poison L1 shell & slot so any unintended ancestor re-execution is caught
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMisL1ShellSeq: 999,
              cubeMisL1SlotSeq: 999,
            });
          });

          // 1. 200 Static/PPR -> notFound (404) via revalidatePage + causal _old + soft-nav + TTL=1s + recovery
          await page.evaluate(async (p) => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMisTriggerNotFound: true,
              cubeMisNotFoundSeq: 851,
              cubeMis404ViewSeq: 854,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage(p);
          }, nfPath);

          const nf404 = await timedFetch(`${base}${nfPath}`);
          assert(
            nf404.status === 404 && nf404.body.includes("cube-mis-404-view"),
            `Mid-ISR 200->404 direct SSR expected 404 + cube-mis-404-view, got status=${nf404.status}`
          );

          if (fw.id.startsWith("dinou")) {
            assert(Boolean(nfBuildIdT1), "Could not extract __DINOU_BUILD_ID__ T1 from to-not-found baseline HTML");
            // Causal _old hydration protection: in-flight Tab A hydrating T1 MUST still receive 200 V1 RSC!
            const causalOldNf = await timedFetch(`${base}/____rsc_page____${nfPath}?____build_id____=${encodeURIComponent(nfBuildIdT1)}`);
            assert(
              causalOldNf.status === 200 && causalOldNf.body.includes("cube-mis-nf-ok"),
              `Causal _old RSC for 200->404 expected 200 + cube-mis-nf-ok, got status=${causalOldNf.status}`
            );
            // Fresh RSC request without buildId must immediately return 404 not_found.tsx
            const freshRscNf = await timedFetch(`${base}/____rsc_page____${nfPath}`);
            assert(
              freshRscNf.status === 404 && freshRscNf.body.includes("cube-mis-404-view"),
              `Fresh RSC for 200->404 expected 404 + cube-mis-404-view, got status=${freshRscNf.status}`
            );
          }

          // Soft navigation to unpublished route renders route not-found cleanly while poisoned L1 stays frozen & mounted
          await page.click('[data-testid="nav-mis-notfound"]');
          await page.waitForSelector("#cube-mis-404-view", { timeout: 12_000 });
          await waitForText(page, "#cube-mis-l1-shell-seq", "100");
          await waitForText(page, "#cube-mis-l1-slot-seq", "100");
          assert((await readText(page, "#cube-mis-l1-probe-mount")) === l1Mount, "L1 client probe unmounted on soft-nav 404");
          assert((await readText(page, "#cube-mis-l1-probe-count")) === "1", "L1 client probe state lost on soft-nav 404");

          // Clock-based TTL=1s Mid-ISR 200 -> 404 (no explicit revalidatePage!)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMisTriggerNotFoundTtl: true,
              cubeMisNotFoundTtlSeq: 852,
            });
          });
          await delayMs(1250);
          let ttl404 = await timedFetch(`${base}${nfTtlPath}`);
          if (ttl404.status !== 404) {
            for (let i = 0; i < 15 && ttl404.status !== 404; i += 1) {
              await delayMs(200);
              ttl404 = await timedFetch(`${base}${nfTtlPath}`);
            }
          }
          assert(
            ttl404.status === 404 && ttl404.body.includes("cube-mis-404-view"),
            `TTL=1s Mid-ISR 200->404 expected 404 + cube-mis-404-view, got status=${ttl404.status}`
          );

          // Recovery 404 -> 200 V2
          await page.evaluate(async ({ p1, p2 }) => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMisTriggerNotFound: false,
              cubeMisNotFoundSeq: 855,
              cubeMisTriggerNotFoundTtl: false,
              cubeMisNotFoundTtlSeq: 856,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage(p1);
            await window.__BENCH_RIGOROUS__.revalidatePage(p2);
          }, { p1: nfPath, p2: nfTtlPath });

          const nfRecovered = await timedFetch(`${base}${nfPath}`);
          assert(
            nfRecovered.status === 200 &&
              nfRecovered.body.includes("cube-mis-nf-ok") &&
              nfRecovered.body.includes(">855<"),
            `Recovery 404->200 expected 200 + seq 855, got status=${nfRecovered.status}`
          );

          // 2. 200 Static/PPR -> res.status(410) Mid-ISR + Recovery
          await page.evaluate(async (p) => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMisTriggerGone410: true,
              cubeMisGone410Seq: 857,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage(p);
          }, gonePath);

          const gone1 = await timedFetch(`${base}${gonePath}`);
          assert(
            gone1.status === 410 && gone1.body.includes("cube-mis-410-body") && gone1.body.includes("857"),
            `Mid-ISR 200->410 expected HTTP 410 + cube-mis-410-body (857), got status=${gone1.status}`
          );
          // Second request MUST ALSO return HTTP 410 (never cached as 200 OK!)
          const gone2 = await timedFetch(`${base}${gonePath}`);
          assert(
            gone2.status === 410 && gone2.body.includes("cube-mis-410-body"),
            `Second GET on 410 route expected HTTP 410 (never cached as 200), got status=${gone2.status}`
          );

          // Recover 410 -> 200 V2
          await page.evaluate(async (p) => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMisTriggerGone410: false,
              cubeMisGone410Seq: 858,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage(p);
          }, gonePath);

          const goneRecovered = await timedFetch(`${base}${gonePath}`);
          assert(
            goneRecovered.status === 200 &&
              goneRecovered.body.includes("cube-mis-410-ok") &&
              goneRecovered.body.includes(">858<"),
            `Recovery 410->200 expected 200 + seq 858, got status=${goneRecovered.status}`
          );

          // 3. 200 Static/PPR -> Imperative redirect(), res.redirect(), causal _old, Soft-Nav & Declarative ClientRedirect
          // Navigate browser to recovered /to-not-found/promo-2026 (200 OK) so clicking MIS Redirect tests real soft-nav to /target
          await page.click('[data-testid="nav-mis-notfound"]');
          await waitForText(page, "#cube-mis-nf-seq", "855");
          await waitForText(page, "#cube-mis-l1-shell-seq", "100");
          assert((await readText(page, "#cube-mis-l1-probe-mount")) === l1Mount, "L1 mount drifted after navigating to recovered NF page");

          // 3a. Imperative redirect()
          await page.evaluate(async (p) => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMisRedirectMode: "redirect",
            });
            await window.__BENCH_RIGOROUS__.revalidatePage(p);
          }, redirPath);

          const redirHttp = await fetch(`${base}${redirPath}`, { redirect: "manual" });
          const redirLoc = redirHttp.headers.get("location") || "";
          assert(
            (redirHttp.status === 302 || redirHttp.status === 307 || redirHttp.status === 301) &&
              redirLoc.endsWith(targetPath),
            `Mid-ISR redirect() direct SSR expected 302/307 -> ${targetPath}, got status=${redirHttp.status} location="${redirLoc}"`
          );

          if (fw.id.startsWith("dinou")) {
            assert(Boolean(redirBuildIdT1), "Could not extract __DINOU_BUILD_ID__ T1 from to-redirect baseline HTML");
            const causalOldRedir = await timedFetch(`${base}/____rsc_page____${redirPath}?____build_id____=${encodeURIComponent(redirBuildIdT1)}`);
            assert(
              causalOldRedir.status === 200 && causalOldRedir.body.includes("cube-mis-redir-ok"),
              `Causal _old RSC for 200->302 expected 200 + cube-mis-redir-ok, got status=${causalOldRedir.status}`
            );
          }

          // Soft-nav <Link> triggers x-rsc-redirect and lands cleanly on /target
          await page.click('[data-testid="nav-mis-redirect"]');
          await page.waitForSelector("#cube-mis-target", { timeout: 12_000 });
          await page.waitForFunction((tp) => window.location.pathname === tp, targetPath, { timeout: 12_000 });
          await waitForText(page, "#cube-mis-l1-shell-seq", "100");
          assert((await readText(page, "#cube-mis-l1-probe-mount")) === l1Mount, "L1 unmounted on soft-nav redirect()");

          // 3b. Direct res.redirect()
          await page.evaluate(async (p) => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMisRedirectMode: "res-redirect",
            });
            await window.__BENCH_RIGOROUS__.revalidatePage(p);
          }, redirPath);

          const resRedirHttp = await fetch(`${base}${redirPath}`, { redirect: "manual" });
          const resRedirLoc = resRedirHttp.headers.get("location") || "";
          assert(
            (resRedirHttp.status === 302 || resRedirHttp.status === 307 || resRedirHttp.status === 301) &&
              resRedirLoc.endsWith(targetPath),
            `Mid-ISR res.redirect() direct SSR expected 302/307 -> ${targetPath}, got status=${resRedirHttp.status} location="${resRedirLoc}"`
          );

          // 3c. Recovery back to 200 V2
          await page.evaluate(async (p) => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMisRedirectMode: "none",
              cubeMisRedirectSeq: 859,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage(p);
          }, redirPath);

          const redirRecovered = await fetch(`${base}${redirPath}`, { redirect: "manual" });
          const redirRecBody = await redirRecovered.text();
          assert(
            redirRecovered.status === 200 &&
              redirRecBody.includes("cube-mis-redir-ok") &&
              redirRecBody.includes(">859<"),
            `Recovery 302->200 expected 200 + seq 859, got status=${redirRecovered.status}`
          );

          // 3d. Declarative <ClientRedirect> on both soft-nav & direct SSR
          await page.click('[data-testid="nav-mis-notfound"]');
          await waitForText(page, "#cube-mis-nf-seq", "855");
          await page.evaluate(async (p) => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMisRedirectMode: "client-redirect",
            });
            await window.__BENCH_RIGOROUS__.revalidatePage(p);
          }, redirPath);

          await page.click('[data-testid="nav-mis-redirect"]');
          await page.waitForSelector("#cube-mis-target", { timeout: 12_000 });
          await page.waitForFunction((tp) => window.location.pathname === tp, targetPath, { timeout: 12_000 });

          // Direct SSR navigation to ClientRedirect route also lands on /target
          await page.goto(`${base}${redirPath}`, { waitUntil: "networkidle" });
          await page.waitForSelector("#cube-mis-target", { timeout: 12_000 });
          await page.waitForFunction((tp) => window.location.pathname === tp, targetPath, { timeout: 12_000 });
          await waitForText(page, "#cube-mis-l1-shell-seq", "100");

          // 4. Edge Runtime (isEdgeRuntime=true) & Multi-Pod Cold .dinou/dist2 Tombstone Safety (Dinou)
          if (fw.id.startsWith("dinou")) {
            const dinouCoreDir = resolveDinouCoreDir(fw.dir);
            const storageUrl = pathToFileURL(path.join(dinouCoreDir, "storage-adapter.js")).href;
            const cacheRevalUrl = pathToFileURL(path.join(dinouCoreDir, "cache-revalidate.js")).href;
            const rscRendererUrl = pathToFileURL(path.join(dinouCoreDir, "rsc-renderer.js")).href;
            const ssrEngineUrl = pathToFileURL(path.join(cwd, ".dinou", "node", "ssr-engine.mjs")).href;
            const rscEngineUrl = pathToFileURL(path.join(cwd, ".dinou", "node", "rsc-engine.mjs")).href;

            const tombstoneScript = `
              import {
                CloudflareKVStorage,
                RedisStorage,
                DenoKVStorage,
                setStorageAdapter,
                readDist2Fallback,
              } from ${JSON.stringify(storageUrl)};
              import { revalidatePage } from ${JSON.stringify(cacheRevalUrl)};
              import { isEdgeRuntime } from ${JSON.stringify(rscRendererUrl)};

              await import(${JSON.stringify(ssrEngineUrl)});
              await import(${JSON.stringify(rscEngineUrl)});

              if (!isEdgeRuntime()) {
                throw new Error("Expected isEdgeRuntime() === true under DINOU_RUNTIME=edge");
              }

              const STATE_SYM = Symbol.for("bench.rigorous.state.v1");
              const setRigState = (patch) => {
                globalThis[STATE_SYM] = { ...(globalThis[STATE_SYM] || {}), ...patch };
              };

              const readWithDist2Fallback = async (adapter, key) => {
                const direct = await adapter.get(key);
                if (direct) return direct;
                return readDist2Fallback(adapter, key);
              };

              const verifyAdapter = async (label, makePod, routePath, patchFn, expectNotFound = false) => {
                const cleanRel = routePath.replace(/^\\/+/, "").replace(/\\/+$/, "");
                const htmlKey = cleanRel + "/index.html";
                const metaKey = cleanRel + "/metadata.json";
                const oldRscKey = cleanRel + "/page._old.rsc";
                const shellOldKey = cleanRel + "/shell.page._old.json";

                // Sanity: cold Pod B hydrates stale 200 HTML from .dinou/dist2 BEFORE transition
                const prePodB = makePod();
                const preHtml = await readWithDist2Fallback(prePodB, htmlKey);
                if (!preHtml || !preHtml.content) {
                  throw new Error(label + ": cold Pod B failed to hydrate baseline " + htmlKey + " from .dinou/dist2");
                }

                // Pod A transitions route mid-ISR to non-200
                const podA = makePod();
                setStorageAdapter(podA);
                setRigState(patchFn());
                await revalidatePage(routePath);

                // Brand-new Cold Pod B MUST NOT resurrect stale 200 .dinou/dist2/index.html!
                const postPodB = makePod();
                const postDeleted = typeof postPodB.isKeyDeleted === "function" ? await postPodB.isKeyDeleted(htmlKey) : false;
                const postHtml = await readWithDist2Fallback(postPodB, htmlKey);
                const postMetaItem = await postPodB.get(metaKey);
                const postMeta = postMetaItem?.content ? JSON.parse(postMetaItem.content) : postMetaItem?.metadata || null;

                if (!postMeta || !postMeta.dynamic) {
                  throw new Error(label + " (" + routePath + "): cold Pod B missing metadata.json dynamic:true tombstone: " + JSON.stringify(postMeta));
                }
                if (expectNotFound && !postMeta.notFound) {
                  throw new Error(label + " (" + routePath + "): cold Pod B missing metadata.json notFound:true tombstone: " + JSON.stringify(postMeta));
                }
                if (!postDeleted || postHtml !== null) {
                  throw new Error(label + " (" + routePath + "): cold Pod B resurrected stale 200 HTML from .dinou/dist2! isKeyDeleted=" + postDeleted + " postHtml=" + Boolean(postHtml));
                }
                // Causal _old snapshot must be preserved on shared storage for in-flight tabs!
                const oldRsc = await postPodB.get(oldRscKey);
                const oldShell = await postPodB.get(shellOldKey);
                if (!oldRsc?.content && !oldShell?.content) {
                  throw new Error(label + " (" + routePath + "): causal _old snapshot missing on shared storage after tombstone transition");
                }
              };

              // 4a. CloudflareKVStorage (hydrateFromDisk: true)
              const cfMap = new Map();
              const mockCfKv = {
                async get(k) { return cfMap.has(k) ? cfMap.get(k).value : null; },
                async getWithMetadata(k) {
                  const e = cfMap.get(k);
                  return e ? { value: e.value, metadata: e.metadata } : { value: null, metadata: null };
                },
                async put(k, v, opts) { cfMap.set(k, { value: v, metadata: opts?.metadata ?? null }); },
                async delete(k) { cfMap.delete(k); },
                async list(opts = {}) {
                  const pfx = opts?.prefix || "";
                  const keys = [];
                  for (const [name, entry] of cfMap.entries()) {
                    if (!pfx || name.startsWith(pfx)) keys.push({ name, metadata: entry.metadata });
                  }
                  return { keys, list_complete: true };
                },
              };
              await verifyAdapter(
                "CloudflareKV-404",
                () => new CloudflareKVStorage(mockCfKv, { hydrateFromDisk: true }),
                "/rigorous/cube/mid-isr-status/to-not-found/promo-2026",
                () => ({ cubeMisTriggerNotFound: true }),
                true
              );
              await verifyAdapter(
                "CloudflareKV-302",
                () => new CloudflareKVStorage(mockCfKv, { hydrateFromDisk: true }),
                "/rigorous/cube/mid-isr-status/to-redirect",
                () => ({ cubeMisRedirectMode: "res-redirect" }),
                false
              );

              // 4b. RedisStorage (hydrateFromDisk: true)
              const redisMap = new Map();
              const mockRedis = {
                async get(k) { return redisMap.has(k) ? redisMap.get(k) : null; },
                async set(k, v) { redisMap.set(k, String(v)); return "OK"; },
                async del(k) { return redisMap.delete(k) ? 1 : 0; },
                async exists(k) { return redisMap.has(k) ? 1 : 0; },
                async keys(pat) {
                  const pfx = pat.endsWith("*") ? pat.slice(0, -1) : pat;
                  return Array.from(redisMap.keys()).filter((k) => k.startsWith(pfx));
                },
              };
              await verifyAdapter(
                "Redis-410",
                () => new RedisStorage(mockRedis, { hydrateFromDisk: true }),
                "/rigorous/cube/mid-isr-status/to-gone-410",
                () => ({ cubeMisTriggerGone410: true }),
                false
              );

              // 4c. DenoKVStorage (hydrateFromDisk: true)
              const denoMap = new Map();
              const dk = (arr) => JSON.stringify(arr);
              const mockDenoKv = {
                async get(arr) {
                  const k = dk(arr);
                  return { key: arr, value: denoMap.has(k) ? denoMap.get(k) : null };
                },
                async set(arr, val) { denoMap.set(dk(arr), val); return { ok: true }; },
                async delete(arr) { denoMap.delete(dk(arr)); },
                async *list({ prefix }) {
                  for (const [k, value] of denoMap.entries()) {
                    const key = JSON.parse(k);
                    if (prefix.every((p, i) => key[i] === p)) yield { key, value };
                  }
                },
              };
              await verifyAdapter(
                "DenoKV-302",
                () => new DenoKVStorage(mockDenoKv, { hydrateFromDisk: true }),
                "/rigorous/cube/mid-isr-status/to-redirect",
                () => ({ cubeMisRedirectMode: "redirect" }),
                false
              );

              console.log("TOMBSTONES_EDGE_OK");
            `;
            const tmpTombstonePath = path.join(os.tmpdir(), `dinou-mid-isr-tombstones-85-${Date.now()}.mjs`);
            await writeFile(tmpTombstonePath, tombstoneScript, "utf8");
            try {
              const run = await runCommand({
                cwd,
                cmd: process.execPath,
                args: [tmpTombstonePath],
                env: { ...process.env, NODE_ENV: "production", DINOU_RUNTIME: "edge" },
                timeoutMs: 60_000,
              });
              assert(
                run.code === 0 && run.stdout.includes("TOMBSTONES_EDGE_OK"),
                `Edge/Multi-Pod tombstone test failed (code=${run.code}): ${run.stderr || run.stdout}`
              );
            } finally {
              await rm(tmpTombstonePath, { force: true }).catch(() => {});
            }
          }

          guards.assertClean("cube-85-mid-isr-status");

          // Restore clean state
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/mid-isr-status");
            await window.__BENCH_RIGOROUS__.revalidateTag("cube-mis-l1-slot-tag");
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/mid-isr-status/to-not-found/promo-2026");
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/mid-isr-status/to-not-found-ttl/flash-sale");
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/mid-isr-status/to-gone-410");
            await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/cube/mid-isr-status/to-redirect");
          });

          return "200->404 (revalidatePage+TTL=1s+recovery) + 200->410 (non-cached+recovery) + 200->302/res.redirect/ClientRedirect + causal _old + Edge/Multi-Pod tombstones (CF KV/Redis/Deno KV) OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 82 (Phase 7 — Stage 2): React 19 Document Metadata Hoisting & Scoped CSS Modules Under 3D PPR + Slots + Soft-Nav
    checks.push(
      await check("rigorous-cube-82-meta-css-ppr: React 19 <title>/<meta>/<link> hoisting & 5-layer CSS Module RGB parity across SSR, soft-nav Back/Forward, refreshSlot & revalidatePage", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        const routeAPath = "/rigorous/cube/meta-css-ppr/dyn-l2/route-a";
        const routeBPath = "/rigorous/cube/meta-css-ppr/dyn-l2/route-b";

        const inspectHeadAndStyles = async (expectedSelectors) => {
          return page.evaluate((sels) => {
            const titles = Array.from(document.querySelectorAll("title")).map((n) => (n.textContent ?? "").trim());
            const descs = Array.from(document.querySelectorAll('meta[name="description"]')).map((n) => n.getAttribute("content"));
            const canonicals = Array.from(document.querySelectorAll('link[rel="canonical"]')).map((n) => n.getAttribute("href"));
            const getMetas = (name) =>
              Array.from(document.querySelectorAll(`meta[name="${name}"]`)).map((n) => n.getAttribute("content"));
            const styles = {};
            for (const sel of sels) {
              const el = document.querySelector(sel);
              styles[sel] = el ? getComputedStyle(el).backgroundColor : null;
            }
            return {
              documentTitle: document.title,
              titles,
              descs,
              canonicals,
              l1Metas: getMetas("x-cube-l1"),
              l2Metas: getMetas("x-cube-l2-dyn"),
              slotMetas: getMetas("x-cube-slot"),
              holeMetas: getMetas("x-cube-hole"),
              pageSlotMetas: getMetas("x-cube-page-slot"),
              styles,
            };
          }, expectedSelectors);
        };

        try {
          // 0. Baseline reset & warm
          await page.goto(`${base}${routeAPath}`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async ({ a, b }) => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/meta-css-ppr");
            await window.__BENCH_RIGOROUS__.revalidateTag("mc-l1-slot");
            await window.__BENCH_RIGOROUS__.revalidateTag("mc-page-slot");
            await window.__BENCH_RIGOROUS__.revalidatePage(a);
            await window.__BENCH_RIGOROUS__.revalidatePage(b);
          }, { a: routeAPath, b: routeBPath });

          // 1. Direct SSR raw HTML head inspection (Route A)
          const ssrA = await timedFetch(`${base}${routeAPath}`);
          assert(ssrA.status === 200, `Route A direct SSR expected 200, got ${ssrA.status}`);
          assert(ssrA.body.includes("<title>Cube Route A v100</title>"), "Route A raw SSR HTML missing hoisted <title>Cube Route A v100</title>");
          assert(ssrA.body.includes('name="description"') && ssrA.body.includes('Desc A v100'), "Route A raw SSR HTML missing hoisted description meta");
          assert(ssrA.body.includes('rel="canonical"') && ssrA.body.includes("https://example.test/rigorous/cube/meta-css-ppr/route-a"), "Route A raw SSR HTML missing canonical link");
          assert(ssrA.body.includes('name="x-cube-l1"') && ssrA.body.includes("l1-meta-v100"), "Route A raw SSR HTML missing L1 meta");
          assert(ssrA.body.includes('name="x-cube-slot"') && ssrA.body.includes("slot-v100"), "Route A raw SSR HTML missing L1 slot meta");
          assert(ssrA.body.includes('name="x-cube-l2-dyn"') && ssrA.body.includes("dyn-v100"), "Route A raw SSR HTML missing Dynamic L2 meta");
          assert(ssrA.body.includes('name="x-cube-hole"') && ssrA.body.includes("hole-a-v100"), "Route A raw SSR HTML missing PPR hole meta");
          assert(ssrA.body.includes('name="x-cube-page-slot"') && ssrA.body.includes("page-slot-v100"), "Route A raw SSR HTML missing page slot meta");

          // 2. Hydrated Route A head integrity + all 5 layers CSS Module computed RGB parity
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-mc-l1-shell-seq", "100");
          await waitForText(page, "#cube-mc-l1-slot-seq", "100");
          await waitForText(page, "#cube-mc-l2-dyn-seq", "100");
          await waitForText(page, "#cube-mc-route-a-shell-seq", "100");
          await waitForText(page, "#cube-mc-route-a-hole-seq", "100");
          await waitForText(page, "#cube-mc-page-slot-seq", "100");

          const snapA1 = await inspectHeadAndStyles([
            "#cube-mc-l1-shell",
            "#cube-mc-l1-slot-box",
            "#cube-mc-l2-dyn",
            "#cube-mc-route-a-shell",
            "#cube-mc-route-a-hole",
            "#cube-mc-page-slot-box",
          ]);
          assert(snapA1.documentTitle === "Cube Route A v100", `Route A document.title expected "Cube Route A v100", got "${snapA1.documentTitle}"`);
          assert(snapA1.titles.length === 1, `Route A expected single <title> node, found ${snapA1.titles.length}: ${JSON.stringify(snapA1.titles)}`);
          assert(snapA1.descs.length === 1 && snapA1.descs[0] === "Desc A v100", `Route A meta[description] mismatch: ${JSON.stringify(snapA1.descs)}`);
          assert(snapA1.canonicals.length === 1 && snapA1.canonicals[0].endsWith("/route-a"), `Route A canonical mismatch: ${JSON.stringify(snapA1.canonicals)}`);
          assert(snapA1.l1Metas.includes("l1-meta-v100"), `Route A missing x-cube-l1=l1-meta-v100: ${JSON.stringify(snapA1.l1Metas)}`);
          assert(snapA1.l2Metas.includes("dyn-v100"), `Route A missing x-cube-l2-dyn=dyn-v100: ${JSON.stringify(snapA1.l2Metas)}`);
          assert(snapA1.slotMetas.includes("slot-v100"), `Route A missing x-cube-slot=slot-v100: ${JSON.stringify(snapA1.slotMetas)}`);
          assert(snapA1.holeMetas.includes("hole-a-v100"), `Route A missing x-cube-hole=hole-a-v100: ${JSON.stringify(snapA1.holeMetas)}`);
          assert(snapA1.pageSlotMetas.includes("page-slot-v100"), `Route A missing x-cube-page-slot=page-slot-v100: ${JSON.stringify(snapA1.pageSlotMetas)}`);

          assert(snapA1.styles["#cube-mc-l1-shell"] === "rgb(18, 34, 52)", `L1 shell CSS Module RGB mismatch: ${snapA1.styles["#cube-mc-l1-shell"]}`);
          assert(snapA1.styles["#cube-mc-l1-slot-box"] === "rgb(16, 68, 48)", `L1 slotEven CSS Module RGB mismatch: ${snapA1.styles["#cube-mc-l1-slot-box"]}`);
          assert(snapA1.styles["#cube-mc-l2-dyn"] === "rgb(42, 26, 58)", `Dyn L2 CSS Module RGB mismatch: ${snapA1.styles["#cube-mc-l2-dyn"]}`);
          assert(snapA1.styles["#cube-mc-route-a-shell"] === "rgb(24, 52, 74)", `Route A shell CSS Module RGB mismatch: ${snapA1.styles["#cube-mc-route-a-shell"]}`);
          assert(snapA1.styles["#cube-mc-route-a-hole"] === "rgb(32, 64, 44)", `Route A hole CSS Module RGB mismatch: ${snapA1.styles["#cube-mc-route-a-hole"]}`);
          assert(snapA1.styles["#cube-mc-page-slot-box"] === "rgb(22, 54, 86)", `Page slotEven CSS Module RGB mismatch: ${snapA1.styles["#cube-mc-page-slot-box"]}`);

          // Mount interactive L1 client probe + poison L1 shell
          await page.click("#cube-mc-l1-probe-btn");
          await waitForText(page, "#cube-mc-l1-probe-count", "1");
          const l1Mount = await readText(page, "#cube-mc-l1-probe-mount");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMcL1ShellSeq: 999,
              cubeMcDynL2Seq: 861,
              cubeMcRouteBHoleSeq: 862,
            });
          });

          // 3. Soft Navigation: Route A -> Route B -> Back -> Forward
          //    (Shared ancestor dyn-l2 stays mounted during sibling soft-nav; direct SSR of Route B verifies dyn-l2=861!)
          const ssrB = await timedFetch(`${base}${routeBPath}`);
          assert(
            ssrB.status === 200 &&
              ssrB.body.includes("<title>Cube Route B v100</title>") &&
              ssrB.body.includes("dyn-v861") &&
              ssrB.body.includes("hole-b-v862") &&
              ssrB.body.includes("l1-meta-v100") &&
              !ssrB.body.includes("l1-meta-v999"),
            "Direct SSR of Route B did not reflect dynamic L2 v861 + hole v862 while preserving frozen L1 v100"
          );

          await page.click('[data-testid="nav-mc-route-b"]');
          await waitForText(page, "#cube-mc-route-b-shell-seq", "100");
          await waitForText(page, "#cube-mc-route-b-hole-seq", "862");
          await waitForText(page, "#cube-mc-l1-shell-seq", "100");
          assert((await readText(page, "#cube-mc-l1-probe-mount")) === l1Mount, "L1 probe unmounted on Route A -> Route B");
          assert((await readText(page, "#cube-mc-l1-probe-count")) === "1", "L1 probe state lost on Route A -> Route B");

          const snapB = await inspectHeadAndStyles([
            "#cube-mc-l1-shell",
            "#cube-mc-l2-dyn",
            "#cube-mc-route-b-shell",
            "#cube-mc-route-b-hole",
          ]);
          assert(snapB.documentTitle === "Cube Route B v100", `Route B document.title expected "Cube Route B v100", got "${snapB.documentTitle}"`);
          assert(snapB.titles.length === 1, `Route B expected single <title> node after soft-nav, found ${snapB.titles.length}: ${JSON.stringify(snapB.titles)}`);
          assert(snapB.descs.length === 1 && snapB.descs[0] === "Desc B v100", `Route B description leaked or stale: ${JSON.stringify(snapB.descs)}`);
          assert(snapB.canonicals.length === 1 && snapB.canonicals[0].endsWith("/route-b"), `Route B canonical leaked or stale: ${JSON.stringify(snapB.canonicals)}`);
          assert(snapB.l1Metas.includes("l1-meta-v100") && !snapB.l1Metas.includes("l1-meta-v999"), `Route B L1 meta did not stay frozen at v100: ${JSON.stringify(snapB.l1Metas)}`);
          assert(snapB.holeMetas.includes("hole-b-v862") && !snapB.holeMetas.includes("hole-a-v100"), `Route B hole meta leaked Route A: ${JSON.stringify(snapB.holeMetas)}`);
          assert(snapB.pageSlotMetas.length === 0, `Route B leaked Route A's x-cube-page-slot meta: ${JSON.stringify(snapB.pageSlotMetas)}`);
          assert(snapB.styles["#cube-mc-route-b-shell"] === "rgb(74, 34, 24)", `Route B shell CSS Module RGB mismatch: ${snapB.styles["#cube-mc-route-b-shell"]}`);
          assert(snapB.styles["#cube-mc-route-b-hole"] === "rgb(68, 52, 20)", `Route B hole CSS Module RGB mismatch: ${snapB.styles["#cube-mc-route-b-hole"]}`);

          // Browser Back -> restores Route A head + CSS Modules cleanly
          await page.goBack({ waitUntil: "networkidle" });
          await page.waitForFunction(() => document.title === "Cube Route A v100", { timeout: 12_000 });
          await waitForText(page, "#cube-mc-route-a-shell-seq", "100");
          const snapBackA = await inspectHeadAndStyles(["#cube-mc-route-a-shell", "#cube-mc-route-a-hole"]);
          assert(snapBackA.titles.length === 1 && snapBackA.descs.length === 1 && snapBackA.descs[0] === "Desc A v100", `Back->Route A head mismatch: ${JSON.stringify(snapBackA)}`);
          assert(snapBackA.canonicals.length === 1 && snapBackA.canonicals[0].endsWith("/route-a"), `Back->Route A canonical mismatch: ${JSON.stringify(snapBackA.canonicals)}`);
          assert(snapBackA.styles["#cube-mc-route-a-shell"] === "rgb(24, 52, 74)", `Back->Route A shell RGB mismatch`);
          assert(snapBackA.styles["#cube-mc-route-a-hole"] === "rgb(32, 64, 44)", `Back->Route A hole RGB mismatch`);
          assert((await readText(page, "#cube-mc-l1-probe-mount")) === l1Mount, "L1 probe unmounted on Back");

          // Browser Forward -> restores Route B head + CSS Modules cleanly
          await page.goForward({ waitUntil: "networkidle" });
          await page.waitForFunction(() => document.title === "Cube Route B v100", { timeout: 12_000 });
          await waitForText(page, "#cube-mc-route-b-shell-seq", "100");
          const snapFwdB = await inspectHeadAndStyles(["#cube-mc-route-b-shell"]);
          assert(snapFwdB.titles.length === 1 && snapFwdB.descs[0] === "Desc B v100", `Forward->Route B head mismatch: ${JSON.stringify(snapFwdB)}`);
          assert(snapFwdB.styles["#cube-mc-route-b-shell"] === "rgb(74, 34, 24)", `Forward->Route B shell RGB mismatch`);

          // Return Back to Route A for live slot refresh & revalidatePage tests
          await page.goBack({ waitUntil: "networkidle" });
          await page.waitForFunction(() => document.title === "Cube Route A v100", { timeout: 12_000 });
          await waitForText(page, "#cube-mc-route-a-shell-seq", "100");

          // 4. Live refreshSlot & revalidateTag updating <meta> in <head> + toggling CSS Module RGB (even -> odd) + F5 persistence
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMcL1ShellSeq: 999,
              cubeMcRouteAShellSeq: 999,
              cubeMcL1SlotSeq: 863,
              cubeMcRouteAPageSlotSeq: 865,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-mc-l1-slot", true);
            await window.__BENCH_RIGOROUS__.revalidateTag("mc-page-slot");
            await window.__BENCH_RIGOROUS__.refreshSlot("cube-mc-page-slot", true);
          });

          await waitForText(page, "#cube-mc-l1-slot-seq", "863");
          await waitForText(page, "#cube-mc-page-slot-seq", "865");
          await waitForText(page, "#cube-mc-l1-shell-seq", "100");
          await waitForText(page, "#cube-mc-route-a-shell-seq", "100");

          const snapSlotLive = await inspectHeadAndStyles(["#cube-mc-l1-slot-box", "#cube-mc-page-slot-box"]);
          assert(snapSlotLive.slotMetas.includes("slot-v863"), `Live L1 slot refresh did not update x-cube-slot meta: ${JSON.stringify(snapSlotLive.slotMetas)}`);
          assert(snapSlotLive.pageSlotMetas.includes("page-slot-v865"), `Live page slot refresh did not update x-cube-page-slot meta: ${JSON.stringify(snapSlotLive.pageSlotMetas)}`);
          assert(snapSlotLive.l1Metas.includes("l1-meta-v100") && !snapSlotLive.l1Metas.includes("l1-meta-v999"), `Poisoned L1 meta mutated during slot refresh: ${JSON.stringify(snapSlotLive.l1Metas)}`);
          assert(snapSlotLive.styles["#cube-mc-l1-slot-box"] === "rgb(88, 36, 16)", `L1 slotOdd CSS Module RGB mismatch after live refresh: ${snapSlotLive.styles["#cube-mc-l1-slot-box"]}`);
          assert(snapSlotLive.styles["#cube-mc-page-slot-box"] === "rgb(92, 22, 62)", `Page slotOdd CSS Module RGB mismatch after live refresh: ${snapSlotLive.styles["#cube-mc-page-slot-box"]}`);

          // Hard F5 reload must persist updated slot metadata & odd CSS Module RGB while static shells stay frozen at 100
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-mc-l1-slot-seq", "863");
          await waitForText(page, "#cube-mc-page-slot-seq", "865");
          await waitForText(page, "#cube-mc-l1-shell-seq", "100");
          await waitForText(page, "#cube-mc-route-a-shell-seq", "100");
          const snapSlotF5 = await inspectHeadAndStyles(["#cube-mc-l1-slot-box", "#cube-mc-page-slot-box"]);
          assert(snapSlotF5.slotMetas.includes("slot-v863") && snapSlotF5.pageSlotMetas.includes("page-slot-v865"), `Slot metas did not persist after F5: ${JSON.stringify(snapSlotF5)}`);
          assert(snapSlotF5.styles["#cube-mc-l1-slot-box"] === "rgb(88, 36, 16)", `L1 slotOdd RGB lost after F5: ${snapSlotF5.styles["#cube-mc-l1-slot-box"]}`);
          assert(snapSlotF5.styles["#cube-mc-page-slot-box"] === "rgb(92, 22, 62)", `Page slotOdd RGB lost after F5: ${snapSlotF5.styles["#cube-mc-page-slot-box"]}`);

          // 5. Surgical revalidatePage(Route A) -> updates <title> & <meta description> to V2 while poisoned L1 stays V1
          await page.evaluate(async (a) => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMcL1ShellSeq: 999,
              cubeMcRouteAShellSeq: 866,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage(a);
          }, routeAPath);

          const ssrAV2 = await timedFetch(`${base}${routeAPath}`);
          assert(
            ssrAV2.status === 200 &&
              ssrAV2.body.includes("<title>Cube Route A v866</title>") &&
              ssrAV2.body.includes("Desc A v866") &&
              ssrAV2.body.includes("l1-meta-v100") &&
              !ssrAV2.body.includes("l1-meta-v999"),
            "Surgical revalidatePage(Route A) SSR did not update Route A metadata to v866 while preserving frozen L1 v100"
          );

          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-mc-route-a-shell-seq", "866");
          await waitForText(page, "#cube-mc-l1-shell-seq", "100");
          const snapAV2 = await inspectHeadAndStyles(["#cube-mc-route-a-shell", "#cube-mc-l1-shell"]);
          assert(snapAV2.documentTitle === "Cube Route A v866", `Route A v2 document.title expected "Cube Route A v866", got "${snapAV2.documentTitle}"`);
          assert(snapAV2.titles.length === 1 && snapAV2.descs.length === 1 && snapAV2.descs[0] === "Desc A v866", `Route A v2 head mismatch: ${JSON.stringify(snapAV2)}`);
          assert(snapAV2.l1Metas.includes("l1-meta-v100") && !snapAV2.l1Metas.includes("l1-meta-v999"), `Route A v2 mutated frozen L1 meta: ${JSON.stringify(snapAV2.l1Metas)}`);

          guards.assertClean("cube-86-meta-css-ppr");

          // Restore clean state
          await page.evaluate(async ({ a, b }) => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/meta-css-ppr");
            await window.__BENCH_RIGOROUS__.revalidateTag("mc-l1-slot");
            await window.__BENCH_RIGOROUS__.revalidateTag("mc-page-slot");
            await window.__BENCH_RIGOROUS__.revalidatePage(a);
            await window.__BENCH_RIGOROUS__.revalidatePage(b);
          }, { a: routeAPath, b: routeBPath });

          return "SSR head hoisting + 5-layer CSS Module RGB parity + soft-nav A<->B Back/Forward (0 dupes/leaks) + live refreshSlot/revalidateTag meta+class toggle (+F5) + surgical revalidatePage v2 OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 83 (Phase 8 — Stage 1): Client Router Cache Coherence Across revalidate*() Server Functions, <Link prefetch>, redirect() & PPR/Dynamic Re-Visits
    checks.push(
      await check("rigorous-cube-83-router-coherence: client pageCache/layoutCache coherence after SF revalidate*, <Link prefetch>, redirect() & PPR/dyn A->B->A re-visits", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        const pprAPath = "/rigorous/cube/router-coherence/ppr-a";
        const staticBPath = "/rigorous/cube/router-coherence/static-b";
        const dynCPath = "/rigorous/cube/router-coherence/dyn-c";
        const subLayoutPath = "/rigorous/cube/router-coherence/sub-layout";

        try {
          // 0. Baseline warm & clean reset
          await page.goto(`${base}${staticBPath}`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__ && window.__CUBE_RC_ACTIONS__));
          await page.evaluate(async ({ pA, sB, sub }) => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/router-coherence");
            await window.__BENCH_RIGOROUS__.revalidateLayout(sub);
            await window.__BENCH_RIGOROUS__.revalidatePage(pA);
            await window.__BENCH_RIGOROUS__.revalidatePage(sB);
            await window.__BENCH_RIGOROUS__.revalidatePage(sub);
          }, { pA: pprAPath, sB: staticBPath, sub: subLayoutPath });
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#cube-rc-l1-shell-seq", "100");
          await waitForText(page, "#cube-rc-static-b-seq", "100");

          // Mount interactive L1 client probe + poison L1 shell
          await page.click("#cube-rc-l1-probe-btn");
          await waitForText(page, "#cube-rc-l1-probe-count", "1");
          const l1Mount = await readText(page, "#cube-rc-l1-probe-mount");
          await page.evaluate(() => window.__BENCH_RIGOROUS__.mutateState({ cubeRcL1ShellSeq: 999 }));

          // 1. Server Function revalidatePage + normal <Link> (NO fresh prop)
          //    static-b=100 is already in client pageCache; go to ppr-a, mutate+revalidatePage(static-b)=871, click normal link back
          await page.click("#link-rc-ppr-a");
          await waitForText(page, "#cube-rc-ppr-a-shell-seq", "100");
          await waitForText(page, "#cube-rc-ppr-a-hole-seq", "100");

          await page.evaluate(async (sB) => {
            await window.__CUBE_RC_ACTIONS__.mutateAndRevalPage(sB, { cubeRcStaticBSeq: 871 });
          }, staticBPath);

          await page.click("#link-rc-static-b");
          await waitForText(page, "#cube-rc-static-b-seq", "871");
          await waitForText(page, "#cube-rc-l1-shell-seq", "100");
          assert((await readText(page, "#cube-rc-l1-probe-mount")) === l1Mount, "L1 unmounted on SF revalidatePage -> Link");
          assert((await readText(page, "#cube-rc-l1-probe-count")) === "1", "L1 state lost on SF revalidatePage -> Link");

          // 2. Hovered <Link prefetch> staleness after SF revalidateTag
          await page.click("#link-rc-ppr-a");
          await waitForText(page, "#cube-rc-ppr-a-shell-seq", "100");
          await page.hover("#link-rc-static-b");
          await delayMs(300);

          await page.evaluate(async () => {
            await window.__CUBE_RC_ACTIONS__.mutateAndRevalTag("rc-static-b", { cubeRcStaticBSeq: 872 });
          });

          await page.click("#link-rc-static-b");
          await waitForText(page, "#cube-rc-static-b-seq", "872");
          await waitForText(page, "#cube-rc-l1-shell-seq", "100");

          // 3. Server Function revalidatePage + redirect() to previously visited route
          await page.click("#link-rc-ppr-a");
          await waitForText(page, "#cube-rc-ppr-a-shell-seq", "100");

          await page.evaluate(async (sB) => {
            try {
              await window.__CUBE_RC_ACTIONS__.mutateRevalAndRedirect(sB, { cubeRcStaticBSeq: 873 });
            } catch {}
          }, staticBPath);

          await page.waitForFunction((p) => window.location.pathname === p, staticBPath, { timeout: 12_000 });
          await waitForText(page, "#cube-rc-static-b-seq", "873");
          await waitForText(page, "#cube-rc-l1-shell-seq", "100");
          assert((await readText(page, "#cube-rc-l1-probe-mount")) === l1Mount, "L1 unmounted on SF revalidatePage+redirect");

          // 4. Server Function revalidateLayout + layoutCache coherence
          await page.click("#link-rc-sub-layout");
          await waitForText(page, "#cube-rc-sub-l2-seq", "100");
          await waitForText(page, "#cube-rc-sub-page-seq", "100");

          await page.click("#link-rc-ppr-a");
          await waitForText(page, "#cube-rc-ppr-a-shell-seq", "100");

          await page.evaluate(async (sub) => {
            await window.__CUBE_RC_ACTIONS__.mutateAndRevalLayout(sub, {
              cubeRcL1ShellSeq: 999,
              cubeRcSubPageSeq: 999,
              cubeRcSubL2Seq: 874,
            });
          }, subLayoutPath);

          await page.click("#link-rc-sub-layout");
          await waitForText(page, "#cube-rc-sub-l2-seq", "874");
          await waitForText(page, "#cube-rc-sub-page-seq", "100");
          await waitForText(page, "#cube-rc-l1-shell-seq", "100");

          // 5. PPR Dynamic Hole & revalidate=0 Re-Visit Freshness (A -> B -> A via normal <Link>)
          await page.click("#link-rc-ppr-a");
          await waitForText(page, "#cube-rc-ppr-a-shell-seq", "100");
          await waitForText(page, "#cube-rc-ppr-a-hole-seq", "100");

          await page.click("#link-rc-static-b");
          await waitForText(page, "#cube-rc-static-b-seq", "873");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeRcPprAShellSeq: 999,
              cubeRcPprAHoleSeq: 875,
            });
          });

          await page.click("#link-rc-ppr-a");
          await waitForText(page, "#cube-rc-ppr-a-shell-seq", "100");
          await waitForText(page, "#cube-rc-ppr-a-hole-seq", "875");

          // Pure dynamic (revalidate=0) re-visit C -> B -> C
          await page.click("#link-rc-dyn-c");
          await waitForText(page, "#cube-rc-dyn-c-seq", "100");
          await page.click("#link-rc-static-b");
          await waitForText(page, "#cube-rc-static-b-seq", "873");
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeRcDynCSeq: 876 });
          });
          await page.click("#link-rc-dyn-c");
          await waitForText(page, "#cube-rc-dyn-c-seq", "876");

          // 6. Client ISR TTL expiration (X-Dinou-Revalidate): 1s ISR route expires in pageCache after 1s on forward <Link>
          if (fw.id.startsWith("dinou")) {
            const rscStaticB = await timedFetch(`${base}/____rsc_page____${staticBPath}`);
            assert(
              rscStaticB.headers.get("x-dinou-cache-mode") === "static" &&
                rscStaticB.headers.get("x-dinou-revalidate") === "3600",
              `static-b RSC expected X-Dinou-Cache-Mode=static & X-Dinou-Revalidate=3600, got mode=${rscStaticB.headers.get("x-dinou-cache-mode")} reval=${rscStaticB.headers.get("x-dinou-revalidate")}`
            );
            const rscDynC = await timedFetch(`${base}/____rsc_page____${dynCPath}`);
            assert(
              rscDynC.headers.get("x-dinou-cache-mode") === "dynamic",
              `dyn-c RSC expected X-Dinou-Cache-Mode=dynamic, got ${rscDynC.headers.get("x-dinou-cache-mode")}`
            );

            await page.goto(`${base}/rigorous/hs/ttl-page`, { waitUntil: "networkidle" });
            await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
            await page.evaluate(async () => {
              await window.__BENCH_RIGOROUS__.resetState();
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/hs/ttl-page");
            });
            await page.reload({ waitUntil: "networkidle" });
            await waitForText(page, "#hs-ttl-page-only-seq", "100");

            // Navigate away to /rigorous/hs, mutate hsTtlPageOnlySeq=879, wait >1s, click normal <Link> back (NO fresh!)
            await page.click('[data-testid="nav-index"]');
            await page.waitForSelector("#hs-index-page", { timeout: 12_000 });
            await page.evaluate(() => window.__BENCH_RIGOROUS__.mutateState({ hsTtlPageOnlySeq: 879 }));
            await delayMs(1250);
            await page.click('[data-testid="nav-ttl-page"]');
            await waitForText(page, "#hs-ttl-page-only-seq", "879");
            await page.evaluate(async () => {
              await window.__BENCH_RIGOROUS__.resetState();
              await window.__BENCH_RIGOROUS__.revalidatePage("/rigorous/hs/ttl-page");
            });
          }

          guards.assertClean("cube-87-router-coherence");

          // Restore clean state
          await page.goto(`${base}${staticBPath}`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async ({ pA, sB, sub }) => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/router-coherence");
            await window.__BENCH_RIGOROUS__.revalidateLayout(sub);
            await window.__BENCH_RIGOROUS__.revalidatePage(pA);
            await window.__BENCH_RIGOROUS__.revalidatePage(sB);
            await window.__BENCH_RIGOROUS__.revalidatePage(sub);
          }, { pA: pprAPath, sB: staticBPath, sub: subLayoutPath });

          return "SF revalidatePage+Link (871) + prefetched Link+revalidateTag (872) + SF redirect (873) + layoutCache revalidateLayout (874, subPage=100) + PPR hole re-visit (875, shell=100) + dyn re-visit (876) + client ISR 1s TTL (879) OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 84 (Phase 8 — Stage 2): Unicode, Spaces & Percent-Encoded Dynamic Parameters Across 3D Cube SSG/ISG, RSC, CacheSlot & revalidate*()
    checks.push(
      await check("rigorous-cube-84-encoded-params: Unicode/space/+ encoded dynamic params (café, hello world, 東京) across SSR/ISG, trailing slash, CacheSlot & revalidate*()", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        const cafeEnc = "/rigorous/cube/encoded-params/caf%C3%A9/cr%C3%A8me%20br%C3%BBl%C3%A9e";
        const cafeDec = "/rigorous/cube/encoded-params/café/crème brûlée";
        const helloEnc = "/rigorous/cube/encoded-params/hello%20world/c%2B%2B%20guide";
        const tokyoEnc = "/rigorous/cube/encoded-params/%E6%9D%B1%E4%BA%AC/ramen%20bowl";

        try {
          // 0. Baseline warm & clean reset
          await page.goto(`${base}${cafeEnc}`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__ && window.__CUBE_ENC_ACTIONS__));
          await page.evaluate(async ({ cDec, hEnc }) => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/encoded-params");
            await window.__BENCH_RIGOROUS__.revalidateTag("enc-cat-café");
            await window.__BENCH_RIGOROUS__.revalidateTag("enc-cat-hello world");
            await window.__BENCH_RIGOROUS__.revalidateTag("enc-slot-tag-crème brûlée");
            await window.__BENCH_RIGOROUS__.revalidatePage(cDec);
            await window.__BENCH_RIGOROUS__.revalidatePage(hEnc);
          }, { cDec: cafeDec, hEnc: helloEnc });

          // 1. Direct SSR & trailing-slash & on-demand ISG decoded param parity
          const ssrCafe = await timedFetch(`${base}${cafeEnc}`);
          assert(
            ssrCafe.status === 200 &&
              ssrCafe.body.includes(">café<") &&
              ssrCafe.body.includes(">crème brûlée<"),
            `Encoded SSR café/crème brûlée expected 200 + decoded params, got status=${ssrCafe.status}`
          );

          const ssrCafeSlash = await timedFetch(`${base}${cafeEnc}/`);
          assert(
            ssrCafeSlash.status === 200 &&
              ssrCafeSlash.body.includes(">café<") &&
              ssrCafeSlash.body.includes(">crème brûlée<"),
            `Trailing-slash encoded SSR café/crème brûlée/ expected 200 + decoded params, got status=${ssrCafeSlash.status}`
          );

          const ssrHello = await timedFetch(`${base}${helloEnc}`);
          assert(
            ssrHello.status === 200 &&
              ssrHello.body.includes(">hello world<") &&
              ssrHello.body.includes(">c++ guide<"),
            `Encoded SSR hello world/c++ guide expected 200 + decoded params, got status=${ssrHello.status}`
          );

          const ssrTokyo = await timedFetch(`${base}${tokyoEnc}`);
          assert(
            ssrTokyo.status === 200 &&
              ssrTokyo.body.includes(">東京<") &&
              ssrTokyo.body.includes(">ramen bowl<"),
            `On-demand ISG SSR 東京/ramen bowl expected 200 + decoded params, got status=${ssrTokyo.status}`
          );

          // 2. Browser hydration + soft-nav across encoded routes (0 #418)
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-enc-l1-shell-seq", "100");
          await waitForText(page, "#cube-enc-cat-param", "café");
          await waitForText(page, "#cube-enc-page-cat", "café");
          await waitForText(page, "#cube-enc-page-slug", "crème brûlée");
          await waitForText(page, "#cube-enc-hole-slug", "crème brûlée");
          await waitForText(page, "#cube-enc-slot-seq", "100");

          await page.click("#cube-enc-l1-probe-btn");
          await waitForText(page, "#cube-enc-l1-probe-count", "1");
          const l1Mount = await readText(page, "#cube-enc-l1-probe-mount");

          await page.click("#link-enc-hello");
          await waitForText(page, "#cube-enc-cat-param", "hello world");
          await waitForText(page, "#cube-enc-page-slug", "c++ guide");
          await waitForText(page, "#cube-enc-hole-slug", "c++ guide");

          await page.click("#link-enc-tokyo");
          await waitForText(page, "#cube-enc-cat-param", "東京");
          await waitForText(page, "#cube-enc-page-slug", "ramen bowl");
          await waitForText(page, "#cube-enc-hole-slug", "ramen bowl");

          await page.click("#link-enc-cafe");
          await waitForText(page, "#cube-enc-cat-param", "café");
          await waitForText(page, "#cube-enc-page-slug", "crème brûlée");
          assert((await readText(page, "#cube-enc-l1-probe-mount")) === l1Mount, "Enc L1 probe unmounted on soft-nav");

          // 3. Revalidation parity: encoded vs decoded vs trailing-slash vs relative "./" + layout tag + Unicode CacheSlot
          await page.evaluate(() =>
            window.__BENCH_RIGOROUS__.mutateState({
              cubeEncL1ShellSeq: 999,
              cubeEncCatHelloSeq: 999,
              cubeEncPageHelloSeq: 999,
            })
          );

          // 3a. Encoded path revalidatePage
          await page.evaluate(async (p) => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeEncPageCafeSeq: 881 });
            await window.__BENCH_RIGOROUS__.revalidatePage(p);
          }, cafeEnc);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-enc-page-seq", "881");
          await waitForText(page, "#cube-enc-l1-shell-seq", "100");

          // 3b. Decoded path revalidatePage
          await page.evaluate(async (p) => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeEncPageCafeSeq: 882 });
            await window.__BENCH_RIGOROUS__.revalidatePage(p);
          }, cafeDec);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-enc-page-seq", "882");

          // 3c. Trailing-slash path revalidatePage
          await page.evaluate(async (p) => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeEncPageCafeSeq: 883 });
            await window.__BENCH_RIGOROUS__.revalidatePage(p);
          }, `${cafeDec}/`);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-enc-page-seq", "883");

          // 3d. Relative "./" from Server Function on encoded pathname
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeEncPageCafeSeq: 884 });
            await window.__CUBE_ENC_ACTIONS__.revalidateRelPage();
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-enc-page-seq", "884");

          // 3e. Dynamic category layout tag ("enc-cat-café") while sibling hello world stays frozen
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeEncCatCafeSeq: 885 });
            await window.__BENCH_RIGOROUS__.revalidateTag("enc-cat-café");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-enc-cat-seq", "885");
          const ssrHelloFrozen = await timedFetch(`${base}${helloEnc}`);
          assert(
            ssrHelloFrozen.status === 200 &&
              !ssrHelloFrozen.body.includes(">999<"),
            "Sibling hello world was unexpectedly recomputed during café revalidation"
          );

          // 3f. Parameterized Unicode+space <DinouCacheSlot> refreshSlot + revalidateTag + F5 persistence
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeEncPageCafeSeq: 999,
              cubeEncSlotCafeSeq: 886,
            });
            await window.__BENCH_RIGOROUS__.refreshSlot("enc-slot-café-crème brûlée", true);
          });
          await waitForText(page, "#cube-enc-slot-seq", "886");
          await waitForText(page, "#cube-enc-page-seq", "884");
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-enc-slot-seq", "886");
          await waitForText(page, "#cube-enc-page-seq", "884");

          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeEncSlotCafeSeq: 887 });
            await window.__BENCH_RIGOROUS__.revalidateTag("enc-slot-tag-crème brûlée");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-enc-slot-seq", "887");
          await waitForText(page, "#cube-enc-page-seq", "884");

          // 4. Zero duplicate encoded shadow directories & traversal rejection (%2e%2e)
          const travRes = await timedFetch(`${base}/rigorous/cube/encoded-params/%2e%2e/secret`);
          assert(
            travRes.status === 400 || travRes.status === 404,
            `Path traversal %2e%2e expected 400/404, got ${travRes.status}`
          );

          if (fw.id.startsWith("dinou")) {
            const shadowDir = path.join(cwd, ".dinou", "dist2", "rigorous", "cube", "encoded-params", "caf%C3%A9");
            const canonicalDir = path.join(cwd, ".dinou", "dist2", "rigorous", "cube", "encoded-params", "café");
            assert(!existsSync(shadowDir), `Duplicate percent-encoded shadow cache dir written: ${shadowDir}`);
            assert(existsSync(canonicalDir), `Canonical decoded cache dir missing: ${canonicalDir}`);
          }

          guards.assertClean("cube-88-encoded-params");

          // Restore clean state
          await page.evaluate(async ({ cDec, hEnc }) => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/encoded-params");
            await window.__BENCH_RIGOROUS__.revalidateTag("enc-cat-café");
            await window.__BENCH_RIGOROUS__.revalidateTag("enc-cat-hello world");
            await window.__BENCH_RIGOROUS__.revalidateTag("enc-slot-tag-crème brûlée");
            await window.__BENCH_RIGOROUS__.revalidatePage(cDec);
            await window.__BENCH_RIGOROUS__.revalidatePage(hEnc);
          }, { cDec: cafeDec, hEnc: helloEnc });

          return "café/crème brûlée + trailing slash + hello world/c++ guide + ISG 東京/ramen bowl + encoded/decoded/slash/relative(./) reval + Unicode CacheSlot + 0 shadow dirs OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 85 (Phase 8 — Stage 3): HTTP HEAD Method Semantics & Custom HTTP Headers Preservation Across 3D Cube
    checks.push(
      await check("rigorous-cube-85-http-head-headers: RFC 9110 HEAD (empty body, exact status, 0 spurious PPR hole execs) & custom Cache-Control/Vary/X-* header preservation", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        const staticPath = "/rigorous/cube/http-head-headers/static-cached";
        const pprPath = "/rigorous/cube/http-head-headers/ppr-pure";
        const asymPath = "/rigorous/cube/http-head-headers/asym/dyn-l2";
        const dynPath = "/rigorous/cube/http-head-headers/dynamic-vary";
        const misNfPath = "/rigorous/cube/mid-isr-status/to-not-found/promo-2026";
        const mis410Path = "/rigorous/cube/mid-isr-status/to-gone-410";
        const misRedirPath = "/rigorous/cube/mid-isr-status/to-redirect";
        const misTargetPath = "/rigorous/cube/mid-isr-status/target";

        const headFetch = async (p, extraHeaders = {}) => {
          const res = await fetch(`${base}${p}`, {
            method: "HEAD",
            redirect: "manual",
            headers: extraHeaders,
            signal: AbortSignal.timeout(15_000),
          });
          const body = await res.text();
          return { status: res.status, headers: res.headers, body };
        };

        try {
          // 0. Baseline warm & reset
          await page.goto(`${base}${staticPath}`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async ({ sP, pP, aP }) => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidatePage(sP);
            await window.__BENCH_RIGOROUS__.revalidatePage(pP);
            await window.__BENCH_RIGOROUS__.revalidatePage(aP);
          }, { sP: staticPath, pP: pprPath, aP: asymPath });

          // Warm GETs for static, PPR, asym, dynamic
          const getStatic1 = await timedFetch(`${base}${staticPath}`);
          assert(getStatic1.status === 200 && getStatic1.body.includes(">100<"), `GET static-cached baseline failed: ${getStatic1.status}`);
          assert(getStatic1.headers.get("x-cube-plugin-hdr") === "cube-plugin-ok", `GET static-cached missing X-Cube-Plugin-Hdr`);
          assert(getStatic1.headers.get("x-cube-static-hdr") === "static-hdr-v1", `GET static-cached missing X-Cube-Static-Hdr`);
          assert((getStatic1.headers.get("cache-control") || "").includes("max-age=60"), `GET static-cached Cache-Control clobbered: "${getStatic1.headers.get("cache-control")}"`);

          const getPpr1 = await timedFetch(`${base}${pprPath}`);
          assert(getPpr1.status === 200 && getPpr1.body.includes("cube-hhh-ppr-hole"), `GET ppr-pure baseline failed: ${getPpr1.status}`);
          assert(getPpr1.headers.get("x-cube-plugin-hdr") === "cube-plugin-ok", `GET ppr-pure missing X-Cube-Plugin-Hdr`);
          assert(getPpr1.headers.get("x-cube-ppr-hdr") === "ppr-hdr-v1", `GET ppr-pure missing X-Cube-Ppr-Hdr`);
          assert((getPpr1.headers.get("cache-control") || "").includes("max-age=30"), `GET ppr-pure Cache-Control clobbered: "${getPpr1.headers.get("cache-control")}"`);

          const getDyn1 = await timedFetch(`${base}${dynPath}`);
          assert(getDyn1.status === 200 && getDyn1.body.includes("cube-hhh-dyn"), `GET dynamic-vary baseline failed: ${getDyn1.status}`);
          assert(getDyn1.headers.get("x-cube-dyn-hdr") === "dyn-hdr-v1", `GET dynamic-vary missing X-Cube-Dyn-Hdr`);
          assert((getDyn1.headers.get("vary") || "").toLowerCase().includes("accept-language"), `GET dynamic-vary missing Vary: Accept-Language, got "${getDyn1.headers.get("vary")}"`);
          if (fw.id.startsWith("dinou")) {
            assert(getDyn1.headers.get("x-cube-page-dyn") === "page-dyn-ok", `GET dynamic-vary missing page res.setHeader X-Cube-Page-Dyn`);
          }

          // Record PPR hole execution count BEFORE sending HEAD requests
          const preHeadExecs = (await page.evaluate(() => window.__BENCH_RIGOROUS__.getState())).cubeHhhPprHoleExecCount;

          // 1. RFC 9110 HEAD checks across Static, Pure PPR, Asymmetric 3D PPR, Dynamic
          const headStatic = await headFetch(staticPath);
          assert(headStatic.status === 200 && headStatic.body.length === 0, `HEAD static-cached expected 200 + empty body, got status=${headStatic.status} len=${headStatic.body.length}`);
          assert((headStatic.headers.get("content-type") || "").includes("text/html"), `HEAD static-cached Content-Type mismatch: ${headStatic.headers.get("content-type")}`);
          assert(headStatic.headers.get("x-cube-plugin-hdr") === "cube-plugin-ok", `HEAD static-cached missing X-Cube-Plugin-Hdr`);
          assert(headStatic.headers.get("x-cube-static-hdr") === "static-hdr-v1", `HEAD static-cached missing X-Cube-Static-Hdr`);
          assert((headStatic.headers.get("cache-control") || "").includes("max-age=60"), `HEAD static-cached Cache-Control mismatch: "${headStatic.headers.get("cache-control")}"`);

          const headPpr = await headFetch(pprPath);
          assert(headPpr.status === 200 && headPpr.body.length === 0, `HEAD ppr-pure expected 200 + empty body, got status=${headPpr.status} len=${headPpr.body.length}`);
          assert((headPpr.headers.get("content-type") || "").includes("text/html"), `HEAD ppr-pure Content-Type mismatch: ${headPpr.headers.get("content-type")}`);
          assert(headPpr.headers.get("x-cube-plugin-hdr") === "cube-plugin-ok", `HEAD ppr-pure missing X-Cube-Plugin-Hdr`);
          assert(headPpr.headers.get("x-cube-ppr-hdr") === "ppr-hdr-v1", `HEAD ppr-pure missing X-Cube-Ppr-Hdr`);
          assert((headPpr.headers.get("cache-control") || "").includes("max-age=30"), `HEAD ppr-pure Cache-Control clobbered: "${headPpr.headers.get("cache-control")}"`);

          const postHeadExecs = (await page.evaluate(() => window.__BENCH_RIGOROUS__.getState())).cubeHhhPprHoleExecCount;
          assert(
            postHeadExecs === preHeadExecs,
            `HEAD on warm Pure PPR route unnecessarily executed dynamic PPR hole (before=${preHeadExecs}, after=${postHeadExecs})`
          );

          const headAsym = await headFetch(asymPath);
          assert(headAsym.status === 200 && headAsym.body.length === 0, `HEAD asym/dyn-l2 expected 200 + empty body, got status=${headAsym.status} len=${headAsym.body.length}`);
          assert(headAsym.headers.get("x-cube-plugin-hdr") === "cube-plugin-ok", `HEAD asym/dyn-l2 missing X-Cube-Plugin-Hdr`);

          const headDyn = await headFetch(dynPath);
          assert(headDyn.status === 200 && headDyn.body.length === 0, `HEAD dynamic-vary expected 200 + empty body, got status=${headDyn.status} len=${headDyn.body.length}`);
          assert(headDyn.headers.get("x-cube-dyn-hdr") === "dyn-hdr-v1", `HEAD dynamic-vary missing X-Cube-Dyn-Hdr`);
          assert((headDyn.headers.get("vary") || "").toLowerCase().includes("accept-language"), `HEAD dynamic-vary missing Vary: Accept-Language`);

          // 2. Post-revalidatePage header & HEAD preservation
          await page.evaluate(async ({ sP, pP }) => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeHhhStaticSeq: 891,
              cubeHhhPprShellSeq: 892,
            });
            await window.__BENCH_RIGOROUS__.revalidatePage(sP);
            await window.__BENCH_RIGOROUS__.revalidatePage(pP);
          }, { sP: staticPath, pP: pprPath });

          const getStatic2 = await timedFetch(`${base}${staticPath}`);
          assert(
            getStatic2.status === 200 &&
              getStatic2.body.includes(">891<") &&
              getStatic2.headers.get("x-cube-static-hdr") === "static-hdr-v1" &&
              (getStatic2.headers.get("cache-control") || "").includes("max-age=60"),
            `Post-revalidatePage GET static-cached failed header/content check`
          );
          const headStatic2 = await headFetch(staticPath);
          assert(
            headStatic2.status === 200 &&
              headStatic2.body.length === 0 &&
              headStatic2.headers.get("x-cube-static-hdr") === "static-hdr-v1",
            `Post-revalidatePage HEAD static-cached failed`
          );

          const getPpr2 = await timedFetch(`${base}${pprPath}`);
          assert(
            getPpr2.status === 200 &&
              getPpr2.body.includes(">892<") &&
              getPpr2.headers.get("x-cube-ppr-hdr") === "ppr-hdr-v1" &&
              (getPpr2.headers.get("cache-control") || "").includes("max-age=30"),
            `Post-revalidatePage GET ppr-pure failed header/content check`
          );

          // 3. HEAD on Mid-ISR tombstoned 404, 410, and 302/307 redirect routes
          await page.evaluate(async ({ nf, g410, rd }) => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeMisTriggerNotFound: true,
              cubeMisTriggerGone410: true,
              cubeMisRedirectMode: "redirect",
            });
            await window.__BENCH_RIGOROUS__.revalidatePage(nf);
            await window.__BENCH_RIGOROUS__.revalidatePage(g410);
            await window.__BENCH_RIGOROUS__.revalidatePage(rd);
          }, { nf: misNfPath, g410: mis410Path, rd: misRedirPath });

          const head404 = await headFetch(misNfPath, { "x-cube-head-probe": "1" });
          assert(
            head404.status === 404 &&
              head404.body.length === 0 &&
              head404.headers.get("x-cube-plugin-hdr") === "cube-plugin-ok",
            `HEAD tombstoned 404 expected status=404 + empty body + plugin header, got status=${head404.status} len=${head404.body.length} hdr=${head404.headers.get("x-cube-plugin-hdr")}`
          );

          const head410 = await headFetch(mis410Path, { "x-cube-head-probe": "1" });
          assert(
            head410.status === 410 &&
              head410.body.length === 0 &&
              head410.headers.get("x-cube-plugin-hdr") === "cube-plugin-ok",
            `HEAD tombstoned 410 expected status=410 + empty body + plugin header, got status=${head410.status} len=${head410.body.length}`
          );

          const head302 = await headFetch(misRedirPath, { "x-cube-head-probe": "1" });
          const headLoc = head302.headers.get("location") || "";
          assert(
            (head302.status === 302 || head302.status === 307 || head302.status === 301) &&
              head302.body.length === 0 &&
              headLoc.endsWith(misTargetPath) &&
              head302.headers.get("x-cube-plugin-hdr") === "cube-plugin-ok",
            `HEAD tombstoned redirect expected 302/307 -> ${misTargetPath} + empty body + plugin header, got status=${head302.status} loc="${headLoc}" len=${head302.body.length}`
          );

          guards.assertClean("cube-89-http-head-headers");

          return "HEAD RFC 9110 (Static/Pure PPR/Asym/Dynamic/404/410/302 empty body + 0 spurious PPR hole execs) + custom Cache-Control/Vary/X-* preservation across cache hits & revalidation OK";
        } finally {
          try {
            await page.evaluate(async ({ sP, pP, nf, g410, rd }) => {
              if (!window.__BENCH_RIGOROUS__) return;
              await window.__BENCH_RIGOROUS__.resetState();
              await window.__BENCH_RIGOROUS__.revalidatePage(sP);
              await window.__BENCH_RIGOROUS__.revalidatePage(pP);
              await window.__BENCH_RIGOROUS__.revalidatePage(nf);
              await window.__BENCH_RIGOROUS__.revalidatePage(g410);
              await window.__BENCH_RIGOROUS__.revalidatePage(rd);
            }, { sP: staticPath, pP: pprPath, nf: misNfPath, g410: mis410Path, rd: misRedirPath });
          } catch {}
          await page.close();
        }
      })
    );

    // Check 86 (Phase 8 — Stage 4): Cross-Primitive CF Edge Races, Multi-Slot Tag Resolution, Slot Edge Placements & React.cache() Isolation
    checks.push(
      await check("rigorous-cube-86-edge-races-slots-cache: CF Workers concurrent reval races, multi-slot shared-tag TTL, revalidate=false/0.5/-1, not_found/error slots & React.cache() isolation", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        const multiPath = "/rigorous/cube/edge-races/multi-slots";
        const rcAsymPath = "/rigorous/cube/edge-races/react-cache";
        const rcPurePath = "/rigorous/cube/edge-races/react-cache-pure";
        const nfPath = "/rigorous/cube/edge-races/missing-leaf";
        const errPath = "/rigorous/cube/edge-races/trigger-err";

        const extractSpan = (html, id) => {
          const re = new RegExp(`id="${id}"[^>]*>([^<]+)<`);
          const m = re.exec(html);
          return m ? m[1].trim() : null;
        };

        try {
          // 0. Baseline warm & reset
          await page.goto(`${base}${multiPath}`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async (mp) => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/edge-races");
            await window.__BENCH_RIGOROUS__.revalidateTag("er-multi-shared");
            await window.__BENCH_RIGOROUS__.revalidateTag("er-perm-tag");
            await window.__BENCH_RIGOROUS__.revalidateTag("er-nf-slot-tag");
            await window.__BENCH_RIGOROUS__.revalidateTag("er-err-slot-tag");
            await window.__BENCH_RIGOROUS__.revalidatePage(mp);
          }, multiPath);
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-er-l1-shell-seq", "100");
          await waitForText(page, "#cube-er-page-shell-seq", "100");
          await waitForText(page, "#cube-er-slot-a-seq", "100");
          await waitForText(page, "#cube-er-slot-b-seq", "100");
          await waitForText(page, "#cube-er-perm-slot-seq", "100");
          await waitForText(page, "#cube-er-frac-slot-seq", "100");
          await waitForText(page, "#cube-er-neg-slot-seq", "100");

          // 1. Multi-slot shared tag (slot-a=3600s, slot-b=1s) + permanent (revalidate=false) + 0.5 / -1 non-caching
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeErL1ShellSeq: 999,
              cubeErPageShellSeq: 999,
              cubeErMultiSlotASeq: 999,
              cubeErPermSlotSeq: 999,
              cubeErMultiSlotBSeq: 901,
              cubeErFracSlotSeq: 902,
              cubeErNegSlotSeq: 903,
            });
          });
          await delayMs(1250);
          await page.reload({ waitUntil: "networkidle" });
          // SWR may settle on second load for 1s TTL slot-b
          if ((await readText(page, "#cube-er-slot-b-seq")) !== "901") {
            await delayMs(350);
            await page.reload({ waitUntil: "networkidle" });
          }
          await waitForText(page, "#cube-er-slot-b-seq", "901");
          await waitForText(page, "#cube-er-frac-slot-seq", "902");
          await waitForText(page, "#cube-er-neg-slot-seq", "903");
          // Untouched / permanent / 3600s siblings MUST remain frozen at 100
          await waitForText(page, "#cube-er-slot-a-seq", "100");
          await waitForText(page, "#cube-er-perm-slot-seq", "100");
          await waitForText(page, "#cube-er-page-shell-seq", "100");
          await waitForText(page, "#cube-er-l1-shell-seq", "100");

          // Shared-tag refresh MUST update BOTH slot-a AND slot-b simultaneously without touching perm-slot or page shell
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              cubeErMultiSlotASeq: 904,
              cubeErMultiSlotBSeq: 905,
              cubeErPermSlotSeq: 906,
              cubeErPageShellSeq: 999,
            });
            await window.__BENCH_RIGOROUS__.revalidateTag("er-multi-shared");
            await window.__BENCH_RIGOROUS__.refreshSlot("er-multi-shared", true);
          });
          await waitForText(page, "#cube-er-slot-a-seq", "904");
          await waitForText(page, "#cube-er-slot-b-seq", "905");
          await waitForText(page, "#cube-er-perm-slot-seq", "100");
          await waitForText(page, "#cube-er-page-shell-seq", "100");

          // On-demand revalidateTag on permanent revalidate={false} slot updates it cleanly
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.revalidateTag("er-perm-tag");
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#cube-er-perm-slot-seq", "906");
          await waitForText(page, "#cube-er-page-shell-seq", "100");

          // 2. <DinouCacheSlot> inside not_found.tsx AND error.tsx (without corrupting healthy sibling!)
          const nf1 = await timedFetch(`${base}${nfPath}`);
          assert(
            nf1.status === 404 && nf1.body.includes("cube-er-404-view") && extractSpan(nf1.body, "cube-er-nf-slot-seq") === "100",
            `not_found.tsx slot baseline expected 404 + slot seq 100, got status=${nf1.status} seq=${extractSpan(nf1.body, "cube-er-nf-slot-seq")}`
          );
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeErNfSlotSeq: 907 });
            await window.__BENCH_RIGOROUS__.revalidateTag("er-nf-slot-tag");
          });
          const nf2 = await timedFetch(`${base}${nfPath}`);
          assert(
            nf2.status === 404 && extractSpan(nf2.body, "cube-er-nf-slot-seq") === "907",
            `not_found.tsx slot after revalidateTag expected 907, got ${extractSpan(nf2.body, "cube-er-nf-slot-seq")}`
          );

          // error.tsx slot check
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ cubeErTriggerErr: true });
          });
          const errPage = await browser.newPage();
          try {
            await errPage.goto(`${base}${errPath}`, { waitUntil: "networkidle" });
            await errPage.waitForSelector("#cube-er-err-view", { timeout: 12_000 });
            const hasErrSlot = (await errPage.locator("#cube-er-err-slot-seq").count()) > 0;
            assert(hasErrSlot, "error.tsx cannot render a server-side CacheSlot (missing #cube-er-err-slot-seq)");
            await waitForText(errPage, "#cube-er-err-slot-seq", "100");
            await page.evaluate(async () => {
              await window.__BENCH_RIGOROUS__.mutateState({ cubeErErrSlotSeq: 908 });
              await window.__BENCH_RIGOROUS__.revalidateTag("er-err-slot-tag");
            });
            await errPage.reload({ waitUntil: "networkidle" });
            await waitForText(errPage, "#cube-er-err-slot-seq", "908");
          } finally {
            await errPage.close();
          }
          await page.evaluate(() => window.__BENCH_RIGOROUS__.mutateState({ cubeErTriggerErr: false }));

          // Healthy sibling must remain uncorrupted
          const healthyCheck = await timedFetch(`${base}${multiPath}`);
          assert(
            healthyCheck.status === 200 &&
              extractSpan(healthyCheck.body, "cube-er-page-shell-seq") === "100" &&
              extractSpan(healthyCheck.body, "cube-er-perm-slot-seq") === "906",
            "Healthy sibling /multi-slots was corrupted after not_found/error slot revalidations"
          );

          // 3. React.cache() per-request deduplication & concurrent multi-tenant isolation (Asymmetric + Pure PPR)
          await page.evaluate(() => window.__BENCH_RIGOROUS__.mutateState({ cubeErReactCacheCalls: 0 }));

          const [asymAlice, asymBob] = await Promise.all([
            timedFetch(`${base}${rcAsymPath}?tenant=alice`, { headers: { "x-er-tenant": "alice" } }),
            timedFetch(`${base}${rcAsymPath}?tenant=bob`, { headers: { "x-er-tenant": "bob" } }),
          ]);
          assert(asymAlice.status === 200 && asymBob.status === 200, `React.cache asymmetric requests failed: ${asymAlice.status}/${asymBob.status}`);
          const aL2T = extractSpan(asymAlice.body, "cube-er-rc-l2-tenant");
          const aH1T = extractSpan(asymAlice.body, "cube-er-rc-hole1-tenant");
          const aH2T = extractSpan(asymAlice.body, "cube-er-rc-hole2-tenant");
          const aL2C = extractSpan(asymAlice.body, "cube-er-rc-l2-call");
          const aH1C = extractSpan(asymAlice.body, "cube-er-rc-hole1-call");
          const aH2C = extractSpan(asymAlice.body, "cube-er-rc-hole2-call");

          const bL2T = extractSpan(asymBob.body, "cube-er-rc-l2-tenant");
          const bH1T = extractSpan(asymBob.body, "cube-er-rc-hole1-tenant");
          const bH2T = extractSpan(asymBob.body, "cube-er-rc-hole2-tenant");
          const bL2C = extractSpan(asymBob.body, "cube-er-rc-l2-call");
          const bH1C = extractSpan(asymBob.body, "cube-er-rc-hole1-call");
          const bH2C = extractSpan(asymBob.body, "cube-er-rc-hole2-call");

          assert(
            aL2T === "alice" && aH1T === "alice" && aH2T === "alice",
            `React.cache asymmetric Alice tenant leak: L2=${aL2T} H1=${aH1T} H2=${aH2T}`
          );
          assert(
            bL2T === "bob" && bH1T === "bob" && bH2T === "bob",
            `React.cache asymmetric Bob tenant leak: L2=${bL2T} H1=${bH1T} H2=${bH2T}`
          );
          assert(
            aL2C && aL2C === aH1C && aH1C === aH2C,
            `React.cache asymmetric Alice did not deduplicate across L2+Hole1+Hole2: L2=${aL2C} H1=${aH1C} H2=${aH2C}`
          );
          assert(
            bL2C && bL2C === bH1C && bH1C === bH2C,
            `React.cache asymmetric Bob did not deduplicate across L2+Hole1+Hole2: L2=${bL2C} H1=${bH1C} H2=${bH2C}`
          );
          assert(aL2C !== bL2C, `React.cache leaked callId across concurrent requests: alice=${aL2C} bob=${bL2C}`);

          const [pureAlice, pureBob] = await Promise.all([
            timedFetch(`${base}${rcPurePath}?tenant=alice`, { headers: { "x-er-tenant": "alice" } }),
            timedFetch(`${base}${rcPurePath}?tenant=bob`, { headers: { "x-er-tenant": "bob" } }),
          ]);
          assert(pureAlice.status === 200 && pureBob.status === 200, `React.cache pure PPR requests failed: ${pureAlice.status}/${pureBob.status}`);
          const paH1T = extractSpan(pureAlice.body, "cube-er-rc-pure-hole1-tenant");
          const paH2T = extractSpan(pureAlice.body, "cube-er-rc-pure-hole2-tenant");
          const paH1C = extractSpan(pureAlice.body, "cube-er-rc-pure-hole1-call");
          const paH2C = extractSpan(pureAlice.body, "cube-er-rc-pure-hole2-call");
          const pbH1T = extractSpan(pureBob.body, "cube-er-rc-pure-hole1-tenant");
          const pbH2T = extractSpan(pureBob.body, "cube-er-rc-pure-hole2-tenant");
          const pbH1C = extractSpan(pureBob.body, "cube-er-rc-pure-hole1-call");
          const pbH2C = extractSpan(pureBob.body, "cube-er-rc-pure-hole2-call");

          assert(paH1T === "alice" && paH2T === "alice" && pbH1T === "bob" && pbH2T === "bob", `React.cache pure PPR tenant leak: alice=(${paH1T},${paH2T}) bob=(${pbH1T},${pbH2T})`);
          assert(paH1C && paH1C === paH2C, `React.cache pure PPR Alice sibling holes did not deduplicate: H1=${paH1C} H2=${paH2C}`);
          assert(pbH1C && pbH1C === pbH2C, `React.cache pure PPR Bob sibling holes did not deduplicate: H1=${pbH1C} H2=${pbH2C}`);
          assert(paH1C !== pbH1C, `React.cache pure PPR leaked callId across concurrent requests: alice=${paH1C} bob=${pbH1C}`);

          // 4. Cloudflare Workers Cross-Primitive Concurrent Revalidation Race Burst (Dinou)
          if (fw.id.startsWith("dinou")) {
            const dinouCoreDir = resolveDinouCoreDir(fw.dir);
            const storageUrl = pathToFileURL(path.join(dinouCoreDir, "storage-adapter.js")).href;
            const cacheRevalUrl = pathToFileURL(path.join(dinouCoreDir, "cache-revalidate.js")).href;
            const ssrEngineUrl = pathToFileURL(path.join(cwd, ".dinou", "node", "ssr-engine.mjs")).href;
            const rscEngineUrl = pathToFileURL(path.join(cwd, ".dinou", "node", "rsc-engine.mjs")).href;

            const cfRaceScript = `
              Object.defineProperty(globalThis, "navigator", {
                value: { userAgent: "Cloudflare-Workers" },
                configurable: true,
              });
              import { CloudflareKVStorage, setStorageAdapter } from ${JSON.stringify(storageUrl)};
              import { revalidateLayout, revalidatePage, revalidateTag } from ${JSON.stringify(cacheRevalUrl)};

              await import(${JSON.stringify(ssrEngineUrl)});
              await import(${JSON.stringify(rscEngineUrl)});

              const cfMap = new Map();
              const mockCfKv = {
                async get(k) { return cfMap.has(k) ? cfMap.get(k).value : null; },
                async getWithMetadata(k) {
                  const e = cfMap.get(k);
                  return e ? { value: e.value, metadata: e.metadata } : { value: null, metadata: null };
                },
                async put(k, v, opts) { cfMap.set(k, { value: v, metadata: opts?.metadata ?? null }); },
                async delete(k) { cfMap.delete(k); },
                async list(opts = {}) {
                  const pfx = opts?.prefix || "";
                  const keys = [];
                  for (const [name, entry] of cfMap.entries()) {
                    if (!pfx || name.startsWith(pfx)) keys.push({ name, metadata: entry.metadata });
                  }
                  return { keys, list_complete: true };
                },
              };

              const kvStorage = new CloudflareKVStorage(mockCfKv, { hydrateFromDisk: true });
              setStorageAdapter(kvStorage);

              const STATE_SYM = Symbol.for("bench.rigorous.state.v1");
              const setRigState = (patch) => {
                globalThis[STATE_SYM] = { ...(globalThis[STATE_SYM] || {}), ...patch };
              };

              let prevPageGen = 0;
              for (let burst = 1; burst <= 3; burst += 1) {
                const vL1 = 910 + burst;
                const vPage = 920 + burst;
                const vSlotA = 930 + burst;
                const vSlotB = 940 + burst;
                setRigState({
                  cubeErL1ShellSeq: vL1,
                  cubeErPageShellSeq: vPage,
                  cubeErMultiSlotASeq: vSlotA,
                  cubeErMultiSlotBSeq: vSlotB,
                });

                await Promise.all([
                  revalidateLayout("/rigorous/cube/edge-races"),
                  revalidatePage("/rigorous/cube/edge-races/multi-slots"),
                  revalidateTag("er-multi-shared"),
                  revalidateTag("er-perm-tag"),
                ]);

                const lMetaItem = await kvStorage.get("rigorous/cube/edge-races/layout.metadata.json");
                const pMetaItem = await kvStorage.get("rigorous/cube/edge-races/multi-slots/metadata.json");
                const lMeta = lMetaItem?.content ? JSON.parse(lMetaItem.content) : lMetaItem?.metadata;
                const pMeta = pMetaItem?.content ? JSON.parse(pMetaItem.content) : pMetaItem?.metadata;
                if (!lMeta || !Number(lMeta.generatedAt)) {
                  throw new Error("Burst " + burst + ": missing/corrupt layout.metadata.json");
                }
                if (!pMeta || !Number(pMeta.generatedAt)) {
                  throw new Error("Burst " + burst + ": missing/corrupt page metadata.json");
                }
                if (Number(pMeta.generatedAt) < prevPageGen) {
                  throw new Error("Burst " + burst + ": non-monotonic page generatedAt " + pMeta.generatedAt + " < " + prevPageGen);
                }
                prevPageGen = Number(pMeta.generatedAt);
              }
              console.log("CF_RACES_OK");
            `;
            const tmpRacePath = path.join(os.tmpdir(), `dinou-cf-races-90-${Date.now()}.mjs`);
            await writeFile(tmpRacePath, cfRaceScript, "utf8");
            try {
              const run = await runCommand({
                cwd,
                cmd: process.execPath,
                args: [tmpRacePath],
                env: { ...process.env, NODE_ENV: "production", DINOU_RUNTIME: "edge" },
                timeoutMs: 60_000,
              });
              assert(
                run.code === 0 && run.stdout.includes("CF_RACES_OK"),
                `Cloudflare Workers concurrent race burst failed (code=${run.code}): ${run.stderr || run.stdout}`
              );
            } finally {
              await rm(tmpRacePath, { force: true }).catch(() => {});
            }
          }

          guards.assertClean("cube-90-edge-races-slots-cache");

          // Restore clean state
          await page.evaluate(async (mp) => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateLayout("/rigorous/cube/edge-races");
            await window.__BENCH_RIGOROUS__.revalidateTag("er-multi-shared");
            await window.__BENCH_RIGOROUS__.revalidateTag("er-perm-tag");
            await window.__BENCH_RIGOROUS__.revalidateTag("er-nf-slot-tag");
            await window.__BENCH_RIGOROUS__.revalidateTag("er-err-slot-tag");
            await window.__BENCH_RIGOROUS__.revalidatePage(mp);
          }, multiPath);

          return "Multi-slot shared-tag (3600s+1s unmasked) + revalidate=false/0.5/-1 + not_found/error CacheSlots + React.cache() dedup & multi-tenant isolation (Asym+Pure PPR) + CF Workers concurrent races OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 87 (Series Z Tanda Z-A — #Z2): HTTP Security & Hardening (CSRF, Body Caps, Production Error Redaction, Open Redirect, Path Traversal, Range 206/416)
    checks.push(
      await check("rigorous-z-87-http-security: CSRF Origin/XFH/Sec-Fetch-Site, 413 body cap, prod error redaction (SF/SSR/RSC/PPR/Slot), Open Redirect, traversal & Range 206/416", async () => {
        const rawHttpReq = (reqPath, { method = "GET", headers = {}, body = null } = {}) =>
          new Promise((resolve, reject) => {
            const parsedBase = new URL(base);
            const req = http.request(
              {
                hostname: parsedBase.hostname,
                port: Number(parsedBase.port),
                path: reqPath,
                method,
                headers,
              },
              (res) => {
                const chunks = [];
                res.on("data", (c) => chunks.push(c));
                res.on("end", () => {
                  resolve({
                    status: res.statusCode ?? 0,
                    headers: res.headers,
                    body: Buffer.concat(chunks).toString("utf8"),
                  });
                });
              }
            );
            req.on("error", reject);
            if (body !== null) req.write(body);
            req.end();
          });

        const assertNoSecretLeak = (label, text) => {
          const s = String(text ?? "");
          assert(!s.includes("SECRET_DB_PASSWORD_LEAK_Z91"), `${label}: leaked secret error message!`);
          assert(!s.includes("Dinou Dev Error"), `${label}: leaked 'Dinou Dev Error' title in production!`);
          assert(!/[A-Za-z]:\\Users\\/i.test(s), `${label}: leaked Windows filesystem path!`);
          assert(!/\n\s+at\s+\w+\s*\(/.test(s), `${label}: leaked JS stack trace in production!`);
        };

        const ctx = await browser.newContext();
        let evilNavHit = false;
        await ctx.route("**://evil.invalid/**", (route) => {
          evilNavHit = true;
          route.abort("blockedbyclient");
        });
        const page = await ctx.newPage();

        try {
          await page.goto(`${base}/rigorous/z/security`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
          });
          await page.reload({ waitUntil: "networkidle" });

          // A. Capture legitimate Server Action POST request and replay CSRF + 413 attacks
          let capturedActionReq = null;
          const onReq = (req) => {
            if (req.method() === "POST" && !capturedActionReq) {
              capturedActionReq = {
                url: req.url(),
                headers: req.headers(),
                postData: req.postData() ?? "",
              };
            }
          };
          page.on("request", onReq);
          await page.click("#btn-z91-ping");
          await waitForText(page, "#z91-ping-out", "ok:legit:1");
          page.off("request", onReq);

          assert(capturedActionReq && capturedActionReq.postData, "failed to capture real Server Action POST");

          const replayHeaders = (overrides = {}, dropKeys = []) => {
            const out = {};
            for (const [k, v] of Object.entries(capturedActionReq.headers)) {
              const lower = k.toLowerCase();
              if (
                lower === "content-length" ||
                lower === "host" ||
                lower === "connection" ||
                lower === "origin" ||
                lower === "referer" ||
                lower === "sec-fetch-site" ||
                dropKeys.includes(lower)
              ) {
                continue;
              }
              out[k] = v;
            }
            return { ...out, ...overrides };
          };

          const getPingCount = async () => {
            const st = await page.evaluate(() => window.__BENCH_RIGOROUS__.getState());
            return st.z91PingCount;
          };

          const labeledFetch = async (label, targetUrl, opts) => {
            try {
              return await fetch(targetUrl, opts);
            } catch (err) {
              const code = err?.cause?.code || err?.code || "";
              throw new Error(`[${label}] ${err?.message || err}${code ? ` (${code})` : ""}`);
            }
          };

          // Baseline legitimate replay with exact same-origin Origin succeeds (1 -> 2)
          const legitRes = await labeledFetch("baseline-replay", capturedActionReq.url, {
            method: "POST",
            headers: replayHeaders({ origin: base }),
            body: capturedActionReq.postData,
          });
          assert(legitRes.status === 200, `baseline same-origin Server Action replay failed: ${legitRes.status}`);
          assert((await getPingCount()) === 2, `baseline replay expected z91PingCount=2, got ${await getPingCount()}`);

          // CSRF 1: Substring-spoofed Origin (http://127.0.0.1:PORT.evil.invalid)
          const csrfSubRes = await labeledFetch("csrf-substring", capturedActionReq.url, {
            method: "POST",
            headers: replayHeaders({ origin: `${base}.evil.invalid` }),
            body: capturedActionReq.postData,
          });
          assert(csrfSubRes.status >= 400, `CSRF substring Origin must reject (>=400), got ${csrfSubRes.status}`);
          assert((await getPingCount()) === 2, `CSRF substring Origin MUST NOT execute action! count=${await getPingCount()}`);

          // CSRF 2: Spoofed X-Forwarded-Host + matching evil Origin
          const csrfXfhRes = await labeledFetch("csrf-xfh", capturedActionReq.url, {
            method: "POST",
            headers: replayHeaders({
              "x-forwarded-host": "evil.invalid",
              origin: "https://evil.invalid",
            }),
            body: capturedActionReq.postData,
          });
          const countAfterXfh = await getPingCount();
          assert(
            csrfXfhRes.status >= 400 && countAfterXfh === 2,
            `CSRF spoofed X-Forwarded-Host must reject (>=400) without executing action: status=${csrfXfhRes.status}, pingCount=${countAfterXfh} (expected 2)`
          );

          // CSRF 3: Sec-Fetch-Site: cross-site (with cross-origin Origin AND without Origin)
          const csrfCrossRes1 = await labeledFetch("csrf-cross-origin", capturedActionReq.url, {
            method: "POST",
            headers: replayHeaders({
              "sec-fetch-site": "cross-site",
              origin: "https://evil.invalid",
            }),
            body: capturedActionReq.postData,
          });
          assert(csrfCrossRes1.status >= 400, `CSRF cross-site with Origin must reject, got ${csrfCrossRes1.status}`);
          assert((await getPingCount()) === 2, `CSRF cross-site executed action!`);

          const csrfCrossRes2 = await labeledFetch("csrf-cross-no-origin", capturedActionReq.url, {
            method: "POST",
            headers: replayHeaders({ "sec-fetch-site": "cross-site" }),
            body: capturedActionReq.postData,
          });
          assert(csrfCrossRes2.status >= 400, `CSRF Sec-Fetch-Site: cross-site without Origin must reject, got ${csrfCrossRes2.status}`);
          assert((await getPingCount()) === 2, `CSRF Sec-Fetch-Site: cross-site without Origin executed action!`);

          // Dinou-specific missing security header check
          if (fw.id.startsWith("dinou")) {
            const missingHdrRes = await labeledFetch("dinou-missing-hdr", capturedActionReq.url, {
              method: "POST",
              headers: replayHeaders({ origin: base }, ["x-server-function-call"]),
              body: capturedActionReq.postData,
            });
            assert(missingHdrRes.status === 403, `Dinou missing x-server-function-call expected 403, got ${missingHdrRes.status}`);
            assert((await getPingCount()) === 2, `Missing security header executed action!`);
          }

          // Oversized Server Action body (> 1 MB default limit) -> 413 Payload Too Large (and must not execute)
          // Use node:http.request instead of undici fetch() so an early HTTP 413 + Connection: close
          // (closing the socket before draining >1 MB) surfaces the 413 status cleanly on Windows
          // instead of aborting with ECONNRESET during request-body write.
          const bigPayload = fw.id.startsWith("dinou")
            ? JSON.stringify({ id: JSON.parse(capturedActionReq.postData).id, args: ["X".repeat(1_250_000)] })
            : JSON.stringify(["X".repeat(1_250_000)]);
          const bigPayloadBuf = Buffer.from(bigPayload, "utf8");
          const bigRes = await new Promise((resolve, reject) => {
            const targetUrl = new URL(capturedActionReq.url);
            let settled = false;
            const reqHeaders = {
              ...replayHeaders({ origin: base }),
              "content-length": String(bigPayloadBuf.length),
              connection: "close",
            };
            const req = http.request(
              {
                hostname: targetUrl.hostname,
                port: targetUrl.port || 80,
                path: `${targetUrl.pathname}${targetUrl.search}`,
                method: "POST",
                headers: reqHeaders,
                timeout: 15_000,
              },
              (res) => {
                res.resume();
                if (!settled) {
                  settled = true;
                  resolve({ status: res.statusCode ?? 0 });
                }
              }
            );
            req.on("timeout", () => {
              req.destroy(new Error("[oversized-413] request timeout"));
            });
            req.on("error", (err) => {
              if (!settled) {
                settled = true;
                reject(new Error(`[oversized-413] ${err?.code || err?.message || err}`));
              }
            });
            req.end(bigPayloadBuf);
          });
          assert(
            bigRes.status === 413,
            `Oversized >1MB Server Action body expected 413 Payload Too Large, got ${bigRes.status}`
          );
          assert((await getPingCount()) === 2, `Oversized body executed action!`);

          // B. Production Error Sanitization across SF, SSR raw, SSR boundary, Soft-nav RSC, PPR hole, CacheSlot
          let sfErrHttpBody = "";
          const onSfRes = async (res) => {
            if (res.request().method() === "POST") {
              try {
                sfErrHttpBody = await res.text();
              } catch {}
            }
          };
          page.on("response", onSfRes);
          await page.click("#btn-z91-throw");
          await page.waitForFunction(() => {
            const el = document.querySelector("#z91-sf-err-out");
            return el && (el.textContent || "").startsWith("caught:");
          });
          page.off("response", onSfRes);
          const sfErrDom = await page.locator("#z91-sf-err-out").innerText();
          assertNoSecretLeak("sf-dom", sfErrDom);
          assertNoSecretLeak("sf-http", sfErrHttpBody);

          const rawSsrRes = await labeledFetch("err-ssr-raw", `${base}/rigorous/z/security/err-ssr-raw?boom=1`);
          const rawSsrBody = await rawSsrRes.text();
          assert(rawSsrRes.status === 500, `err-ssr-raw expected 500, got ${rawSsrRes.status}`);
          assertNoSecretLeak("ssr-raw", rawSsrBody);

          const bndSsrRes = await labeledFetch("err-ssr-boundary", `${base}/rigorous/z/security/err-ssr-boundary?boom=1`);
          const bndSsrBody = await bndSsrRes.text();
          assertNoSecretLeak("ssr-boundary-http", bndSsrBody);

          // Soft-nav into error.tsx boundary
          let softRscErrBodies = [];
          const onSoftRes = async (res) => {
            if (res.url().includes("err-ssr-boundary") || res.url().includes("____rsc_")) {
              try {
                softRscErrBodies.push(await res.text());
              } catch {}
            }
          };
          page.on("response", onSoftRes);
          await page.click("#link-z91-err-boundary");
          await page.waitForSelector("#z91-err-boundary-msg", { timeout: 10000 });
          page.off("response", onSoftRes);
          const softErrDom = await page.locator("#z91-err-boundary-msg").innerText();
          assertNoSecretLeak("ssr-boundary-softnav-dom", softErrDom);
          for (const b of softRscErrBodies) {
            assertNoSecretLeak("ssr-boundary-softnav-rsc", b);
          }

          // PPR dynamic hole error redaction (HTTP + Browser)
          const pprHoleRes = await labeledFetch("err-ppr-hole", `${base}/rigorous/z/security/err-ppr-hole?boom=1`);
          const pprHoleBody = await pprHoleRes.text();
          assert(pprHoleRes.status === 200, `err-ppr-hole expected 200 shell, got ${pprHoleRes.status}`);
          assert(pprHoleBody.includes("z91-ppr-shell-ok"), "err-ppr-hole missing static shell");
          assertNoSecretLeak("ppr-hole-http", pprHoleBody);

          await page.goto(`${base}/rigorous/z/security/err-ppr-hole?boom=1`, { waitUntil: "networkidle" });
          await waitForText(page, "#z91-ppr-shell-marker", "z91-ppr-shell-ok");
          assert((await page.locator("#z91-ppr-hole-ok").count()) === 0, "err-ppr-hole must not render healthy hole on boom=1");
          assertNoSecretLeak("ppr-hole-dom", await page.locator("#z91-ppr-shell").innerText());

          // CacheSlot error redaction (HTTP + Browser)
          const slotErrRes = await labeledFetch("err-slot", `${base}/rigorous/z/security/err-slot?boom=1`);
          assertNoSecretLeak("slot-http", await slotErrRes.text());
          await page.goto(`${base}/rigorous/z/security/err-slot?boom=1`, { waitUntil: "networkidle" });
          assert((await page.locator("#z91-slot-ok").count()) === 0, "err-slot must not render healthy slot on boom=1");
          assertNoSecretLeak("slot-dom", await page.locator("body").innerText());

          // C. Open Redirect & XSS-via-Redirect Prevention
          for (const [btnId, label] of [
            ["#btn-z91-redir-proto", "//evil.invalid"],
            ["#btn-z91-redir-backslash", "/\\evil.invalid"],
            ["#btn-z91-redir-js", "javascript:"],
          ]) {
            await page.goto(`${base}/rigorous/z/security`, { waitUntil: "networkidle" });
            await page.evaluate(() => {
              window.__Z91_XSS__ = false;
            });
            await page.click(btnId);
            await delayMs(450);
            assert(!evilNavHit, `Open Redirect (${label}) attempted external navigation to evil.invalid!`);
            assert(
              page.url().startsWith(base),
              `Open Redirect (${label}) escaped origin to ${page.url()}`
            );
            const xssRan = await page.evaluate(() => Boolean(window.__Z91_XSS__));
            assert(!xssRan, `XSS payload executed via ${label}!`);
          }

          if (fw.id.startsWith("dinou")) {
            for (const rawTo of [
              "//evil.invalid/pwn",
              "/\\evil.invalid/pwn",
              "javascript:window.__Z91_XSS__=1",
            ]) {
              await page.goto(
                `${base}/rigorous/z/security/client-redirect?to=${encodeURIComponent(rawTo)}`,
                { waitUntil: "networkidle" }
              );
              await delayMs(300);
              assert(!evilNavHit, `ClientRedirect(${rawTo}) attempted external navigation!`);
              assert(page.url().startsWith(base), `ClientRedirect(${rawTo}) escaped origin to ${page.url()}`);
              const xssRan = await page.evaluate(() => Boolean(window.__Z91_XSS__));
              assert(!xssRan, `ClientRedirect(${rawTo}) executed JS!`);
            }
          }

          // D. Path Traversal, Dotfile Confinement, /.well-known/security.txt & HTTP Range 206/416
          const traversalPaths = [
            "/../package.json",
            "/%2e%2e/package.json",
            "/%252e%252e/package.json",
            "/%5c..%5cpackage.json",
            "/global.css%00.txt",
            "/.env",
            "/.git/config",
            "/z-range-sample.txt/../../package.json",
          ];
          if (fw.id.startsWith("dinou")) {
            traversalPaths.push(
              "/____rsc_slot____/../../package.json",
              "/____rsc_page____/../../package.json"
            );
          }
          for (const tp of traversalPaths) {
            const tr = await rawHttpReq(tp);
            assert(
              tr.status === 400 || tr.status === 403 || tr.status === 404,
              `Traversal probe ${tp} expected 400/403/404, got ${tr.status}`
            );
            assert(
              !tr.body.includes("@dinou-benchmark") && !tr.body.includes('"dependencies"'),
              `Traversal probe ${tp} leaked package.json contents!`
            );
          }

          if (fw.id.startsWith("dinou")) {
            for (const badId of [
              "file:///etc/passwd#x",
              "file:///src/_private/secret.ts#leak",
              "../../package.json#default",
            ]) {
              const badSf = await labeledFetch(`forged-sf-${badId}`, `${base}/____server_function____`, {
                method: "POST",
                headers: {
                  "content-type": "application/json",
                  "x-server-function-call": "1",
                  origin: base,
                },
                body: JSON.stringify({ id: badId, args: [] }),
              });
              assert(
                badSf.status === 400 || badSf.status === 403 || badSf.status === 404,
                `Forged SF id ${badId} expected 400/403/404, got ${badSf.status}`
              );
            }
          }

          const wellKnownRes = await rawHttpReq("/.well-known/security.txt");
          assert(
            wellKnownRes.status === 200 && wellKnownRes.body.includes("security@dinou-benchmark.invalid"),
            `/.well-known/security.txt failed: status=${wellKnownRes.status}`
          );

          const rangeOk = await rawHttpReq("/z-range-sample.txt", {
            headers: { Range: "bytes=0-9" },
          });
          assert(rangeOk.status === 206, `Range bytes=0-9 expected 206, got ${rangeOk.status}`);
          assert(
            rangeOk.headers["content-range"] === "bytes 0-9/100",
            `Range bytes=0-9 content-range mismatch: ${rangeOk.headers["content-range"]}`
          );
          assert(rangeOk.body === "0123456789", `Range bytes=0-9 body mismatch: ${JSON.stringify(rangeOk.body)}`);

          const rangeBad = await rawHttpReq("/z-range-sample.txt", {
            headers: { Range: "bytes=99999-100000" },
          });
          assert(rangeBad.status === 416, `Unsatisfiable Range expected 416, got ${rangeBad.status}`);

          return "CSRF (substring/XFH/Sec-Fetch-Site) + 413 cap + 6-surface prod error redaction + Open Redirect/XSS guard + traversal + .well-known + Range 206/416 OK";
        } finally {
          await page.close();
          await ctx.close();
        }
      })
    );

    // Check 88 (Series Z Tanda Z-A — #Z3): Advanced React 19 Server Functions & Progressive Enhancement
    checks.push(
      await check("rigorous-z-88-server-functions-r19: no-JS <form action>, useOptimistic+useActionState+useFormStatus rollback, binary File/UTF-8 FormData, rich JS types & concurrent cookies", async () => {
        // Reset state via helper page first
        const resetPage = await browser.newPage();
        try {
          const resetRes = await resetPage.goto(`${base}/rigorous/z/server-actions`, { waitUntil: "networkidle" });
          assert(
            resetRes && resetRes.status() === 200,
            `GET /rigorous/z/server-actions returned status=${resetRes?.status()} body=${(await resetPage.content()).slice(0, 300)}`
          );
          await resetPage.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__), { timeout: 10000 });
          await resetPage.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
          });
        } finally {
          await resetPage.close();
        }

        // A. True No-JS Progressive Enhancement (javaScriptEnabled: false)
        const noJsCtx = await browser.newContext({ javaScriptEnabled: false });
        const noJsPage = await noJsCtx.newPage();
        try {
          const initialNoJsRes = await noJsPage.goto(`${base}/rigorous/z/server-actions`, { waitUntil: "load" });
          const initialNoJsHtml = await noJsPage.content();
          assert(
            initialNoJsRes && initialNoJsRes.status() === 200 && initialNoJsHtml.includes("z92-prog-count"),
            `no-JS GET /rigorous/z/server-actions failed: status=${initialNoJsRes?.status()} snippet=${initialNoJsHtml.slice(0, 260)}`
          );
          assert((await noJsPage.locator("#z92-prog-count").innerText()).trim() === "0", "no-JS initial count expected 0");

          // Capture hidden $ACTION_* inputs from the rendered SSR form for cross-origin CSRF test
          const hiddenActionInputs = await noJsPage.evaluate(() => {
            const form = document.querySelector("#z92-prog-form");
            if (!form) return [];
            return Array.from(form.querySelectorAll('input[type="hidden"]')).map((el) => [
              el.getAttribute("name") || "",
              el.getAttribute("value") || "",
            ]);
          });

          await noJsPage.fill("#z92-prog-input", "progressive-nojs-92");
          await Promise.all([
            noJsPage.waitForNavigation({ waitUntil: "load", timeout: 10000 }),
            noJsPage.click("#btn-z92-prog-submit"),
          ]);
          const postNoJsHtml = await noJsPage.content();
          assert(
            noJsPage.url().includes("prog=progressive-nojs-92"),
            `no-JS PRG redirect URL mismatch: url=${noJsPage.url()} snippet=${postNoJsHtml.slice(0, 260)}`
          );
          assert(
            postNoJsHtml.includes("z92-prog-count"),
            `no-JS post-redirect missing #z92-prog-count: url=${noJsPage.url()} snippet=${postNoJsHtml.slice(0, 260)}`
          );
          assert(
            (await noJsPage.locator("#z92-prog-count").innerText()).trim() === "1",
            `no-JS progressive count expected 1, got ${await noJsPage.locator("#z92-prog-count").innerText()}`
          );
          assert(
            (await noJsPage.locator("#z92-prog-last").innerText()).trim() === "progressive-nojs-92",
            `no-JS progressive last note mismatch`
          );

          // Cross-origin CSRF POST against progressive form endpoint MUST be rejected and NOT increment count
          if (hiddenActionInputs.length > 0) {
            const csrfFd = new FormData();
            for (const [k, v] of hiddenActionInputs) csrfFd.append(k, v);
            csrfFd.append("note", "csrf-evil-note");
            const csrfProgRes = await fetch(`${base}/rigorous/z/server-actions`, {
              method: "POST",
              headers: {
                origin: "https://evil.invalid",
                "sec-fetch-site": "cross-site",
              },
              body: csrfFd,
              redirect: "manual",
            });
            const csrfProgBody = await csrfProgRes.text();
            await noJsPage.goto(`${base}/rigorous/z/server-actions`, { waitUntil: "load" });
            const progCountAfterCsrf = (await noJsPage.locator("#z92-prog-count").innerText()).trim();
            assert(
              csrfProgRes.status >= 400 && progCountAfterCsrf === "1",
              `Progressive form cross-origin CSRF must reject (>=400) without executing action: status=${csrfProgRes.status}, count=${progCountAfterCsrf} (expected 1), bodySnippet=${csrfProgBody.slice(0, 120)}`
            );
          }
        } finally {
          await noJsPage.close();
          await noJsCtx.close();
        }

        // B-E. JS-enabled React 19 workflows (with strict zero-error guards)
        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await ctx.addCookies([{ name: "z92_session_b", value: "stale_before", url: base }]);
          await page.goto(`${base}/rigorous/z/server-actions`, { waitUntil: "networkidle" });
          await waitForText(page, "#z92-cookie-b", "stale_before");

          // B. useOptimistic + useActionState + useFormStatus (success commit + error rollback)
          await page.fill("#z92-opt-input", "buy-milk");
          await page.click("#btn-z92-opt-submit");
          await page.waitForFunction(() => {
            const p = document.querySelector("#z92-opt-pending")?.textContent || "";
            const list = document.querySelector("#z92-opt-list")?.textContent || "";
            return p.includes("pending:true") && list.includes("buy-milk (pending)");
          }, { timeout: 5000 });
          await waitForText(page, "#z92-opt-pending", "pending:false");
          const listAfterOk = await page.locator("#z92-opt-list").innerText();
          assert(
            listAfterOk.includes("buy-milk") && !listAfterOk.includes("(pending)"),
            `Optimistic commit failed: ${listAfterOk}`
          );
          assert((await page.locator("#z92-opt-error").innerText()).trim() === "none", "unexpected error on valid todo");

          // Trigger validation failure -> optimistic item appears then rolls back cleanly
          await page.fill("#z92-opt-input", "rollback-me");
          await page.check("#z92-opt-fail");
          await page.click("#btn-z92-opt-submit");
          await page.waitForFunction(() => {
            const list = document.querySelector("#z92-opt-list")?.textContent || "";
            return list.includes("rollback-me (pending)");
          }, { timeout: 5000 });
          await waitForText(page, "#z92-opt-pending", "pending:false");
          await waitForText(page, "#z92-opt-error", "VALIDATION_FAILED_Z92");
          const listAfterRollback = await page.locator("#z92-opt-list").innerText();
          assert(
            !listAfterRollback.includes("rollback-me") && listAfterRollback.includes("buy-milk"),
            `Optimistic rollback failed: ${listAfterRollback}`
          );

          // C. Binary File/Blob FormData upload (0x00..0xFF + UTF-8 filename + mixed prevState + non-mutated caller FormData)
          const expectedBytes256 = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
          const expectedExtra = Buffer.from([0xde, 0xad, 0xbe, 0xef, 0x00, 0xff]);
          const expectedSha1 = createHash("sha256").update(expectedBytes256).digest("hex");
          const expectedSha2 = createHash("sha256").update(expectedExtra).digest("hex");

          await page.click("#btn-z92-upload-bin");
          try {
            await page.waitForFunction(
              () => {
                const t = document.querySelector("#z92-bin-out")?.textContent || "";
                return t !== "idle" && t.length > 2;
              },
              { timeout: 10000 }
            );
          } catch (e) {
            throw new Error(`#btn-z92-upload-bin timed out (out=${await page.locator("#z92-bin-out").innerText()}): ${e.message}`);
          }
          const binRes = JSON.parse(await page.locator("#z92-bin-out").innerText());
          assert(binRes.ok === true, `Binary upload failed: ${JSON.stringify(binRes)}`);
          assert(binRes.fileName === "café-🚀.bin", `UTF-8 filename corrupted: ${binRes.fileName}`);
          assert(binRes.byteLen === 256 && binRes.sha256 === expectedSha1, `256-byte SHA-256 mismatch: ${JSON.stringify(binRes)}`);
          assert(binRes.extraLen === 6 && binRes.extraSha256 === expectedSha2, `Extra binary file SHA-256 mismatch`);
          assert(binRes.prevSummary === "prev-ctx-92", `Mixed prevState arg lost: ${binRes.prevSummary}`);
          assert(Array.isArray(binRes.leakedKeys) && binRes.leakedKeys.length === 0, `Internal keys leaked to server FormData: ${JSON.stringify(binRes.leakedKeys)}`);
          assert(
            JSON.stringify(binRes.callerKeysAfter) === JSON.stringify(["binFile", "extraFile"]),
            `Caller FormData was mutated: ${JSON.stringify(binRes.callerKeysAfter)}`
          );

          // D. Rich JS argument & return types (Date, Map, Set, BigInt, Uint8Array, undefined)
          await page.click("#btn-z92-rich-types");
          try {
            await page.waitForFunction(
              () => {
                const t = document.querySelector("#z92-rich-out")?.textContent || "";
                return t !== "idle" && t.length > 2;
              },
              { timeout: 10000 }
            );
          } catch (e) {
            throw new Error(`#btn-z92-rich-types timed out (out=${await page.locator("#z92-rich-out").innerText()}): ${e.message}`);
          }
          const richRaw = await page.locator("#z92-rich-out").innerText();
          assert(!richRaw.startsWith("error:"), `Rich types Server Action threw: ${richRaw}`);
          const richRes = JSON.parse(richRaw);
          for (const side of ["serverChecks", "clientChecks"]) {
            for (const [k, v] of Object.entries(richRes[side])) {
              assert(v === true, `Rich type check ${side}.${k} failed: ${richRaw}`);
            }
          }

          // E. Concurrent Server Functions mutating distinct cookies + immediate router.refresh()
          await page.click("#btn-z92-cookies");
          await waitForText(page, "#z92-cookie-a", "alpha_ok");
          await waitForText(page, "#z92-cookie-b", "(cleared)");
          await waitForText(page, "#z92-cookie-c", "gamma_ok");

          guards.assertClean("z-92-server-functions-r19");
          return "No-JS <form action> PRG + CSRF + useOptimistic rollback + UTF-8/binary FormData + Date/Map/Set/BigInt/Uint8Array/undefined + concurrent cookies OK";
        } finally {
          await page.close();
          await ctx.close();
        }
      })
    );

    // Check 89 (Series Z Tanda Z-A — #Z11): Multi-User Concurrency & AsyncLocalStorage Isolation Under Real Parallel Load
    checks.push(
      await check("rigorous-z-89-concurrency-isolation: 128 parallel multi-user requests across Dynamic SSR, Pure PPR staggered holes, CacheSlot+sibling, Server Functions & mid-storm revalidateTag", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/z/concurrency/user-profile?nonce=init`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateTag("z93-catalog");
          });

          // Capture exact legitimate Server Action POST template for z93EchoSessionAction("storm-arg")
          let capturedSf = null;
          const onSfReq = (req) => {
            if (req.method() === "POST" && !capturedSf) {
              capturedSf = {
                url: req.url(),
                headers: req.headers(),
                postData: req.postData() ?? "",
              };
            }
          };
          page.on("request", onSfReq);
          await page.click("#btn-z93-sf-capture");
          await page.waitForFunction(() => {
            const t = document.querySelector("#z93-sf-out")?.textContent || "";
            return t.includes("storm-arg");
          });
          page.off("request", onSfReq);
          assert(capturedSf && capturedSf.postData, "failed to capture z93EchoSessionAction POST template");

          // Warm shared Pure PPR shell & shared catalog slot baseline (CAT:100)
          const warmPpr = await fetch(`${base}/rigorous/z/concurrency/ppr-dashboard?nonce=warm_n0`, {
            headers: { cookie: "z93_session=warm_seed_u", "x-z93-tenant": "warm_seed_t" },
          });
          assert(warmPpr.status === 200, `warm ppr-dashboard failed: ${warmPpr.status}`);
          const warmSlot = await fetch(`${base}/rigorous/z/concurrency/slot-mix?nonce=warm_n0`, {
            headers: { cookie: "z93_session=warm_seed_u", "x-z93-tenant": "warm_seed_t" },
          });
          const warmSlotHtml = await warmSlot.text();
          assert(warmSlot.status === 200 && warmSlotHtml.includes("CAT:100"), `warm slot-mix expected CAT:100`);

          const baseSfHeaders = {};
          for (const [k, v] of Object.entries(capturedSf.headers)) {
            const lower = k.toLowerCase();
            if (["content-length", "host", "connection", "cookie", "origin", "referer"].includes(lower)) continue;
            baseSfHeaders[k] = v;
          }

          const tokenLeakRegex = /z93[utn]_b\d+_i\d+/g;

          // Launch 2 bursts of 64 truly concurrent multi-user requests = 128 total
          for (let burst = 1; burst <= 2; burst += 1) {
            const tasks = [];
            for (let i = 0; i < 64; i += 1) {
              const sid = `z93u_b${burst}_i${i}`;
              const ten = `z93t_b${burst}_i${i}`;
              const non = `z93n_b${burst}_i${i}`;
              const lane = i % 4;

              tasks.push(
                (async () => {
                  if (lane === 0) {
                    // Dynamic SSR
                    const res = await fetch(`${base}/rigorous/z/concurrency/user-profile?nonce=${non}`, {
                      headers: { cookie: `z93_session=${sid}`, "x-z93-tenant": ten },
                    });
                    const body = await res.text();
                    assert(res.status === 200, `[b${burst} i${i} up] status=${res.status}`);
                    assert(body.includes(`UP[${sid}|${ten}|${non}]`), `[b${burst} i${i} up] missing own marker`);
                    if (fw.id.startsWith("dinou")) {
                      const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie().join("; ") : (res.headers.get("set-cookie") || "");
                      assert(setCookies.includes(`z93_echo_session=${sid}`), `[b${burst} i${i} up] Set-Cookie mismatch: ${setCookies}`);
                      assert(res.headers.get("x-z93-echo-tenant") === ten, `[b${burst} i${i} up] x-z93-echo-tenant mismatch`);
                    }
                    const matches = body.match(tokenLeakRegex) ?? [];
                    for (const m of matches) {
                      assert(m === sid || m === ten || m === non, `[b${burst} i${i} up] CROSS-USER LEAK: found ${m}`);
                    }
                  } else if (lane === 1) {
                    // Pure PPR staggered holes
                    const res = await fetch(`${base}/rigorous/z/concurrency/ppr-dashboard?nonce=${non}`, {
                      headers: { cookie: `z93_session=${sid}`, "x-z93-tenant": ten },
                    });
                    const body = await res.text();
                    assert(res.status === 200, `[b${burst} i${i} ppr] status=${res.status}`);
                    assert(body.includes("z93-ppr-shell-pure:100"), `[b${burst} i${i} ppr] missing static shell`);
                    assert(body.includes(`H1[${sid}|${ten}]`), `[b${burst} i${i} ppr] missing H1 marker`);
                    assert(body.includes(`H2[${sid}|${ten}|${non}]`), `[b${burst} i${i} ppr] missing H2 marker`);
                    const matches = body.match(tokenLeakRegex) ?? [];
                    for (const m of matches) {
                      assert(m === sid || m === ten || m === non, `[b${burst} i${i} ppr] CROSS-USER LEAK: found ${m}`);
                    }
                  } else if (lane === 2) {
                    // Shared CacheSlot + dynamic sibling
                    const res = await fetch(`${base}/rigorous/z/concurrency/slot-mix?nonce=${non}`, {
                      headers: { cookie: `z93_session=${sid}`, "x-z93-tenant": ten },
                    });
                    const body = await res.text();
                    assert(res.status === 200, `[b${burst} i${i} slotmix] status=${res.status}`);
                    assert(body.includes("CAT:100") || body.includes("CAT:777"), `[b${burst} i${i} slotmix] missing catalog seq`);
                    assert(body.includes(`SM[${sid}|${ten}|${non}]`), `[b${burst} i${i} slotmix] missing SM marker`);
                    const matches = body.match(tokenLeakRegex) ?? [];
                    for (const m of matches) {
                      assert(m === sid || m === ten || m === non, `[b${burst} i${i} slotmix] CROSS-USER LEAK: found ${m}`);
                    }
                  } else {
                    // Concurrent Server Function with per-user Set-Cookie
                    const res = await fetch(capturedSf.url, {
                      method: "POST",
                      headers: {
                        ...baseSfHeaders,
                        origin: base,
                        cookie: `z93_session=${sid}`,
                        "x-z93-tenant": ten,
                        "x-z93-nonce": non,
                      },
                      body: capturedSf.postData,
                    });
                    const body = await res.text();
                    assert(res.status === 200, `[b${burst} i${i} sf] status=${res.status}`);
                    assert(
                      body.includes(sid) && body.includes(ten) && body.includes(non),
                      `[b${burst} i${i} sf] missing own tokens in SF response`
                    );
                    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie().join("; ") : (res.headers.get("set-cookie") || "");
                    assert(
                      setCookies.includes(`z93_sf_echo=${sid}`) || body.includes(`z93_sf_echo=${sid}`),
                      `[b${burst} i${i} sf] per-user Set-Cookie missing/mismatched: ${setCookies}`
                    );
                    const combined = `${body}\n${setCookies}`;
                    const matches = combined.match(tokenLeakRegex) ?? [];
                    for (const m of matches) {
                      assert(m === sid || m === ten || m === non, `[b${burst} i${i} sf] CROSS-USER LEAK: found ${m}`);
                    }
                  }
                })()
              );
            }

            // Mid-storm revalidateTag("z93-catalog") during Burst 1 while 64 requests are in flight
            if (burst === 1) {
              tasks.push(
                (async () => {
                  await delayMs(12);
                  await page.click("#btn-z93-reval-cat");
                  await page.waitForFunction(() => {
                    const t = document.querySelector("#z93-reval-out")?.textContent || "";
                    return t.includes("777");
                  });
                })()
              );
            }

            await Promise.all(tasks);
          }

          // Verify post-storm catalog reflects 777 cleanly
          const postSlot = await fetch(`${base}/rigorous/z/concurrency/slot-mix?nonce=post_ok`, {
            headers: { cookie: "z93_session=post_u", "x-z93-tenant": "post_t" },
          });
          const postSlotHtml = await postSlot.text();
          assert(postSlot.status === 200 && postSlotHtml.includes("CAT:777"), `post-storm slot-mix expected CAT:777`);

          // Verify Dinou cached PPR static shell file on disk contains ZERO private user tokens
          if (fw.id.startsWith("dinou")) {
            const shellPath = path.join(cwd, ".dinou", "dist2", "rigorous", "z", "concurrency", "ppr-dashboard", "shell.html");
            if (existsSync(shellPath)) {
              const shellContent = await readFile(shellPath, "utf8");
              assert(
                !tokenLeakRegex.test(shellContent) && !shellContent.includes("warm_seed_u"),
                `Cached PPR shell.html leaked private user token!`
              );
            }
          }

          // Cleanup state back to baseline 100
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateTag("z93-catalog");
          });

          guards.assertClean("z-93-concurrency-isolation");
          return "128 parallel multi-user requests (Dynamic SSR + Pure PPR 2-hole + CacheSlot + Server Functions + mid-storm revalidateTag): 0 cross-user leaks, 0 deadlocks, pure PPR shell OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 90 (Series Z Tanda Z-B — #Z6): Env & Secret Isolation in Production Bundles, SSR Pass B & Anti-Bot .env Shield
    checks.push(
      await check("rigorous-z-90-env-secret-isolation: zero private env canaries in client bundles/SSR/RSC/typegen (direct/destr/bracket/alias) & anti-bot .env shield", async () => {
        const PRIVATE_CANARIES = ["CANARY_PRIVATE_9F8E7D6C", "CANARY_SECRET_1A2B3C"];
        const PUBLIC_CANARY = "CANARY_PUBLIC_OK_94";

        const walkFiles = async (dir) => {
          const out = [];
          if (!existsSync(dir)) return out;
          const entries = await readdir(dir, { withFileTypes: true });
          for (const ent of entries) {
            const full = path.join(dir, ent.name);
            if (ent.isDirectory()) {
              out.push(...(await walkFiles(full)));
            } else if (/\.(?:m?js|cjs|css|map|json|d\.ts)$/i.test(ent.name)) {
              out.push(full);
            }
          }
          return out;
        };

        const rawHttpGet = (reqPath) =>
          new Promise((resolve, reject) => {
            const parsedBase = new URL(base);
            const req = http.request(
              {
                hostname: parsedBase.hostname,
                port: Number(parsedBase.port),
                path: reqPath,
                method: "GET",
              },
              (res) => {
                const chunks = [];
                res.on("data", (c) => chunks.push(c));
                res.on("end", () =>
                  resolve({
                    status: res.statusCode ?? 0,
                    body: Buffer.concat(chunks).toString("utf8"),
                  })
                );
              }
            );
            req.on("error", reject);
            req.end();
          });

        // 1. Scan all emitted client bundle assets (+ Dinou routes.d.ts) for private canary leaks
        const clientAssetsDir = fw.id.startsWith("dinou")
          ? path.join(cwd, ".dinou", "dist3")
          : path.join(cwd, ".next", "static");
        const assetFiles = await walkFiles(clientAssetsDir);
        assert(assetFiles.length > 0, `No emitted client assets found in ${clientAssetsDir}`);

        let foundPublicInBundle = false;
        for (const f of assetFiles) {
          const content = await readFile(f, "utf8");
          for (const secret of PRIVATE_CANARIES) {
            assert(!content.includes(secret), `SECRET LEAKED in client asset ${path.relative(cwd, f)}: ${secret}`);
          }
          if (content.includes(PUBLIC_CANARY)) {
            foundPublicInBundle = true;
          }
        }
        assert(foundPublicInBundle, `Expected public canary ${PUBLIC_CANARY} in emitted client bundle (${clientAssetsDir})`);

        if (fw.id.startsWith("dinou")) {
          const routesDts = path.join(cwd, ".dinou", "types", "routes.d.ts");
          if (existsSync(routesDts)) {
            const dtsContent = await readFile(routesDts, "utf8");
            for (const secret of PRIVATE_CANARIES) {
              assert(!dtsContent.includes(secret), `SECRET LEAKED in .dinou/types/routes.d.ts: ${secret}`);
            }
          }
        }

        // 2. Direct SSR HTML audit (Pass A reads server secrets safely; Pass B MUST NOT leak private canaries!)
        const ssrRes = await fetch(`${base}/rigorous/z/env-isolation`);
        const ssrHtml = await ssrRes.text();
        assert(ssrRes.status === 200, `GET /rigorous/z/env-isolation expected 200, got ${ssrRes.status}`);
        assert(ssrHtml.includes("server-secrets:ok"), "SSR Pass A failed to read private server secrets");
        assert(ssrHtml.includes(`pub:${PUBLIC_CANARY}`), "SSR Pass B missing public canary");
        for (const secret of PRIVATE_CANARIES) {
          assert(!ssrHtml.includes(secret), `SECRET LEAKED in SSR HTML (Pass B client SSR leaked Node process.env!): ${secret}`);
        }

        // 3. Browser hydration audit (strict zero-#418 guards; all 4 client secret patterns === "undefined")
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/z/env-isolation`, { waitUntil: "networkidle" });
          await waitForText(page, "#z94-server-secret-ok", "server-secrets:ok");
          await waitForText(page, "#z94-client-pub", `pub:${PUBLIC_CANARY}`);
          for (const sel of [
            "#z94-client-direct-sec",
            "#z94-client-destr-sec",
            "#z94-client-bracket-sec",
            "#z94-client-alias-sec",
          ]) {
            const val = (await page.locator(sel).innerText()).trim();
            assert(val === "undefined", `${sel} expected "undefined", got ${JSON.stringify(val)}`);
          }
          const bodyText = await page.locator("body").innerText();
          for (const secret of PRIVATE_CANARIES) {
            assert(!bodyText.includes(secret), `SECRET LEAKED in hydrated DOM: ${secret}`);
          }
          guards.assertClean("z-94-env-secret-isolation");
        } finally {
          await page.close();
        }

        // 4. Anti-Bot .env probe shield (raw TCP paths) + legitimate /docs/env route (0 false positives)
        const envProbes = [
          "/.env",
          "/%2eenv",
          "/%252eenv",
          "/.%65nv",
          "/api/.env.local",
          "/backup.env",
          "/sub%5c.env",
          "/.ENV.PRODUCTION",
        ];
        for (const probe of envProbes) {
          const r = await rawHttpGet(probe);
          assert(
            r.status === 400 || r.status === 403 || r.status === 404,
            `Anti-bot .env probe ${probe} expected 400/403/404, got ${r.status}`
          );
          for (const secret of PRIVATE_CANARIES) {
            assert(!r.body.includes(secret), `Anti-bot probe ${probe} leaked private secret!`);
          }
        }
        const legitDocs = await rawHttpGet("/rigorous/z/docs/env");
        assert(
          legitDocs.status === 200 && legitDocs.body.includes("z94-docs-env-ok"),
          `Legitimate /rigorous/z/docs/env route failed (false positive?): status=${legitDocs.status}`
        );

        return `Scanned ${assetFiles.length} client assets + SSR Pass A/B + hydration (0 #418, 0 secret leaks) + 8 .env probes + /docs/env OK`;
      })
    );

    // Check 91 (Series Z Tanda Z-B — #Z7): Advanced Client Router UX & Resilience
    checks.push(
      await check("rigorous-z-91-router-ux-resilience: slow-redirect race abort, scroll restoration Back/Forward, scroll={false}, async Suspense #hash & mid-SPA 503 recovery", async () => {
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          // 1. Rapid Navigation Cancellation (Last-Click-Wins: 1.2s slow-redirect MUST NOT hijack fast-target)
          await page.goto(`${base}/rigorous/z/router-ux/tall-a`, { waitUntil: "networkidle" });
          await page.waitForSelector("#z95-tall-a");

          await page.click("#link-z95-slow-redir");
          await delayMs(120);
          await page.click("#link-z95-fast-target");
          await page.waitForSelector("#z95-fast-target", { timeout: 10000 });
          assert(page.url().endsWith("/rigorous/z/router-ux/fast-target"), `Expected fast-target URL, got ${page.url()}`);

          // Wait past the 1.2s slow-redirect duration to prove it did NOT hijack the user
          await delayMs(1500);
          assert(
            page.url().endsWith("/rigorous/z/router-ux/fast-target"),
            `Slow redirect hijacked user away from fast-target to ${page.url()}!`
          );
          assert((await page.locator("#z95-redirect-target").count()) === 0, "Slow redirect DOM appeared!");
          assert(await page.locator("#z95-fast-target").isVisible(), "fast-target disappeared!");

          // 2. Scroll Restoration (Back/Forward) & { scroll: false } (Link + router.push)
          await page.click("#link-z95-back-talla");
          await page.waitForSelector("#z95-tall-a", { timeout: 10000 });
          await waitForText(page, "#z95-active-tab", "1");

          await page.evaluate(() => window.scrollTo(0, 1000));
          await delayMs(120);
          const yBeforeScrollFalse = await page.evaluate(() => window.scrollY);
          assert(yBeforeScrollFalse >= 900, `Failed to scroll tall-a to ~1000 (got ${yBeforeScrollFalse})`);

          await page.click("#link-z95-scroll-false");
          await waitForText(page, "#z95-active-tab", "2");
          await delayMs(150);
          const yAfterLinkScrollFalse = await page.evaluate(() => window.scrollY);
          assert(
            yAfterLinkScrollFalse >= 850,
            `<Link scroll={false}> jumped scrollY from ${yBeforeScrollFalse} to ${yAfterLinkScrollFalse}`
          );

          await page.click("#btn-z95-push-scroll-false");
          await waitForText(page, "#z95-active-tab", "3");
          await delayMs(150);
          const yAfterPushScrollFalse = await page.evaluate(() => window.scrollY);
          assert(
            yAfterPushScrollFalse >= 850,
            `router.push({ scroll: false }) jumped scrollY from ${yAfterLinkScrollFalse} to ${yAfterPushScrollFalse}`
          );

          // Forward navigation to tall-b resets scroll to top (0)
          await page.click("#link-z95-to-tall-b");
          await page.waitForSelector("#z95-tall-b", { timeout: 10000 });
          await page.waitForSelector("#z95-anchor-bottom", { timeout: 10000 });
          await delayMs(150);
          const yOnTallBTop = await page.evaluate(() => window.scrollY);
          assert(yOnTallBTop <= 80, `Forward nav to tall-b did not reset scroll to top (scrollY=${yOnTallBTop})`);

          // Scroll tall-b to 800, press Back (restores tall-a ~1000), press Forward (restores tall-b ~800)
          await page.evaluate(() => window.scrollTo(0, 800));
          await delayMs(120);
          await page.goBack();
          await page.waitForSelector("#z95-tall-a", { timeout: 10000 });
          await waitForText(page, "#z95-active-tab", "3");
          await delayMs(250);
          const yBackTallA = await page.evaluate(() => window.scrollY);
          assert(yBackTallA >= 750, `Back navigation failed to restore tall-a scrollY (~1000), got ${yBackTallA}`);

          await page.goForward();
          await page.waitForSelector("#z95-tall-b", { timeout: 10000 });
          await delayMs(250);
          const yFwdTallB = await page.evaluate(() => window.scrollY);
          assert(yFwdTallB >= 600, `Forward navigation failed to restore tall-b scrollY (~800), got ${yFwdTallB}`);

          // 3. Async <Suspense> #hash anchor scrolling & same-page #hash without RSC refetch
          await page.goto(`${base}/rigorous/z/router-ux/tall-a`, { waitUntil: "networkidle" });
          await page.waitForSelector("#z95-tall-a");
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.click("#link-z95-to-hash");
          await page.waitForSelector("#z95-anchor-bottom", { timeout: 10000 });
          await delayMs(350);
          const yAfterAsyncHash = await page.evaluate(() => window.scrollY);
          assert(
            yAfterAsyncHash >= 1200,
            `Async <Suspense> #hash failed to scroll down to #z95-anchor-bottom (scrollY=${yAfterAsyncHash})`
          );

          let samePageRscFetches = 0;
          const onSamePageReq = (req) => {
            const u = req.url();
            const hdrs = req.headers();
            if (u.includes("____rsc_") || u.includes("_rsc=") || hdrs["rsc"] === "1") {
              samePageRscFetches += 1;
            }
          };
          page.on("request", onSamePageReq);
          await page.click("#link-z95-samepage-hash");
          await delayMs(300);
          page.off("request", onSamePageReq);
          const yAfterSamePageHash = await page.evaluate(() => window.scrollY);
          assert(yAfterSamePageHash <= 250, `Same-page #z95-anchor-top failed to scroll to top (scrollY=${yAfterSamePageHash})`);
          assert(samePageRscFetches === 0, `Same-page #hash triggered ${samePageRscFetches} unexpected RSC fetches`);

          guards.assertClean("z-95-router-ux-main");
        } finally {
          await page.close();
        }

        // 4. Mid-SPA Network Failure (503) & Clean Recovery Without Full Browser Reload
        const recoveryPage = await browser.newPage();
        try {
          await recoveryPage.goto(`${base}/rigorous/z/router-ux/tall-a`, { waitUntil: "networkidle" });
          await recoveryPage.waitForSelector("#z95-tall-a");
          await recoveryPage.evaluate(() => {
            window.__Z95_SPA_ALIVE__ = "spa-session-95";
          });

          let interceptedCount = 0;
          await recoveryPage.route("**/*flaky*", (route) => {
            interceptedCount += 1;
            if (interceptedCount === 1) {
              route.fulfill({ status: 503, contentType: "text/plain", body: "Simulated 503 Outage" });
            } else {
              route.continue();
            }
          });

          await recoveryPage.click("#link-z95-flaky");
          await delayMs(600);
          assert(interceptedCount >= 1, "Failed to intercept /flaky soft-nav request");
          assert((await recoveryPage.locator("#z95-flaky-ok").count()) === 0, "flaky rendered despite 503");

          await recoveryPage.unroute("**/*flaky*");

          // Recover via SPA soft-nav (either clicking #link-z95-flaky directly if still mounted, or Back -> #link-z95-flaky)
          const stillHasLink = await recoveryPage.locator("#link-z95-flaky").isVisible().catch(() => false);
          if (!stillHasLink) {
            await recoveryPage.goBack();
            await recoveryPage.waitForSelector("#link-z95-flaky", { timeout: 10000 });
          }
          await recoveryPage.click("#link-z95-flaky");
          await recoveryPage.waitForSelector("#z95-flaky-ok", { timeout: 10000 });
          await waitForText(recoveryPage, "#z95-flaky-ok", "FLAKY_RECOVERED_OK");

          const spaAlive = await recoveryPage.evaluate(() => window.__Z95_SPA_ALIVE__);
          assert(
            spaAlive === "spa-session-95",
            `Mid-SPA 503 recovery triggered a full browser reload (window.__Z95_SPA_ALIVE__=${spaAlive})!`
          );
        } finally {
          await recoveryPage.close();
        }

        return "Slow-redirect race abort + scroll={false} (Link+push) + Back/Forward scroll restoration + async Suspense #hash + same-page #hash (0 RSC) + mid-SPA 503 recovery OK";
      })
    );

    // Check 92 (Series Z Tanda Z-B — #Z10): React Compiler Deep Interoperability (Active Memoization Proof, "use no memo", React 19 & CacheSlot)
    checks.push(
      await check("rigorous-z-92-react-compiler: active React Compiler memoization proof (renders===1), 'use no memo' opt-out, useOptimistic/useActionState/useSearchParams & live CacheSlot", async () => {
        // 1. Inspect emitted client bundle for React Compiler memo-cache runtime output
        const walkJs = async (dir) => {
          const out = [];
          if (!existsSync(dir)) return out;
          const entries = await readdir(dir, { withFileTypes: true });
          for (const ent of entries) {
            const full = path.join(dir, ent.name);
            if (ent.isDirectory()) out.push(...(await walkJs(full)));
            else if (/\.(?:m?js|cjs)$/i.test(ent.name)) out.push(full);
          }
          return out;
        };
        const clientDir = fw.id.startsWith("dinou")
          ? path.join(cwd, ".dinou", "dist3")
          : path.join(cwd, ".next", "static");
        const jsFiles = await walkJs(clientDir);
        let foundCompilerRuntime = false;
        for (const f of jsFiles) {
          const content = await readFile(f, "utf8");
          if (
            content.includes("react.memo_cache_sentinel") ||
            content.includes("compiler-runtime") ||
            content.includes("useMemoCache")
          ) {
            foundCompilerRuntime = true;
            break;
          }
        }
        assert(foundCompilerRuntime, `React Compiler runtime (react.memo_cache_sentinel / compiler-runtime) not found in ${clientDir}`);

        // 2. Live browser empirical memoization & React 19 interop verification
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/z/react-compiler`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateTag("z96-compiler-slot-tag");
          });
          await page.reload({ waitUntil: "networkidle" });

          await waitForText(page, "#z96-slot-seq", "100");
          await waitForText(page, "#z96-memo-renders", "1");
          await waitForText(page, "#z96-nomemo-renders", "1");

          // Increment memoized parent 3 times -> child MUST stay at renders === 1 (without React.memo!)
          for (let i = 1; i <= 3; i += 1) {
            await page.click("#btn-z96-parent-inc");
            await waitForText(page, "#z96-parent-count", String(i));
          }
          const memoRenders = (await page.locator("#z96-memo-renders").innerText()).trim();
          assert(
            memoRenders === "1",
            `React Compiler failed to memoize <CompilerMemoChild>: expected renders===1 after 3 parent updates, got ${memoRenders}`
          );

          // Increment "use no memo" parent 3 times -> child MUST re-render each time (renders === 4)
          for (let i = 1; i <= 3; i += 1) {
            await page.click("#btn-z96-nomemo-inc");
            await waitForText(page, "#z96-nomemo-count", String(i));
          }
          const noMemoRenders = (await page.locator("#z96-nomemo-renders").innerText()).trim();
          assert(
            noMemoRenders === "4",
            `"use no memo" opt-out failed: expected renders===4 after 3 parent updates, got ${noMemoRenders}`
          );

          // React 19 useOptimistic + useActionState under React Compiler
          await page.fill("#z96-action-input", "compiled-note");
          await page.click("#btn-z96-action-submit");
          await page.waitForFunction(() => {
            const t = document.querySelector("#z96-action-out")?.textContent || "";
            return t.includes("compiled-note(opt)");
          }, { timeout: 5000 });
          await waitForText(page, "#z96-action-out", "1:compiled-note");

          // useSearchParams() under React Compiler
          await page.click("#link-z96-query");
          await waitForText(page, "#z96-search-q", "compiled96");

          // useTransition + Server Action + live CacheSlot / refreshSlot() under React Compiler
          await page.click("#btn-z96-slot-refresh");
          await waitForText(page, "#z96-slot-seq", "961");

          // Clean up state
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.resetState();
            await window.__BENCH_RIGOROUS__.revalidateTag("z96-compiler-slot-tag");
          });

          guards.assertClean("z-96-react-compiler");
          return "Bundle compiler-runtime verified + CompilerMemoChild renders===1 (3 parent updates) + 'use no memo' renders===4 + useOptimistic/useActionState/useSearchParams/CacheSlot OK";
        } finally {
          await page.close();
        }
      })
    );

    // Check 93 (Series Z Tanda Z-C — #Z1 bounded): Server & Client Memory Bounds / LRU Soak
    checks.push(
      await check("rigorous-z-93-memory-lru-soak: 300-route+100-404 server soak + 75-route SPA soak verifying LRU bounds & clean evicted revisit", async () => {
        // 1. Bounded server soak: 300 unique parameterized [id] SSR requests + 100 unique 404 probes
        const BATCH = 15;
        for (let start = 1; start <= 300; start += BATCH) {
          const jobs = [];
          for (let i = start; i < start + BATCH && i <= 300; i += 1) {
            jobs.push(
              (async () => {
                const res = await fetch(`${base}/rigorous/z/soak/srv-${i}`);
                const body = await res.text();
                assert(res.status === 200, `soak srv-${i} status=${res.status}`);
                assert(
                  body.includes(`SOAK:srv-${i}`) && body.includes(`SLOT:srv-${i}`),
                  `soak srv-${i} missing expected markers`
                );
              })()
            );
          }
          await Promise.all(jobs);
        }
        for (let start = 1; start <= 100; start += 20) {
          const jobs = [];
          for (let i = start; i < start + 20 && i <= 100; i += 1) {
            jobs.push(
              (async () => {
                const res = await fetch(`${base}/rigorous/z/soak/nonexistent-scan-${i}/bad`);
                assert(res.status === 404, `soak 404 probe ${i} expected 404, got ${res.status}`);
              })()
            );
          }
          await Promise.all(jobs);
        }

        // Dinou server-side Map LRU verification (slotRegistry <= 1000, recentFreshSlotRenders <= 256, slotRenderGenerations <= 2000)
        if (fw.id.startsWith("dinou")) {
          const dinouCoreDir = resolveDinouCoreDir(fw.dir);
          const cacheSlotUrl = pathToFileURL(path.join(dinouCoreDir, "cache-slot.js")).href;
          const cacheSlotMod = await import(cacheSlotUrl);
          if (typeof cacheSlotMod.registerSlot === "function" && cacheSlotMod.slotRegistry instanceof Map) {
            for (let i = 0; i < 1250; i += 1) {
              cacheSlotMod.registerSlot(`z97-unit-slot-${i}`, () => null, `/rigorous/z/soak/u-${i}`, {
                revalidate: 3600,
              });
            }
            assert(
              cacheSlotMod.slotRegistry.size <= 1000,
              `Dinou server slotRegistry exceeded LRU bound (1000): size=${cacheSlotMod.slotRegistry.size}`
            );
          }
        }

        // 2. Browser SPA soak: 75 unique /rigorous/z/soak/[id] soft navigations in one tab
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/z/soak/1`, { waitUntil: "networkidle" });
          await waitForText(page, "#z97-soak-id", "SOAK:1");
          await waitForText(page, "#z97-soak-slot", "SLOT:1");

          for (let id = 2; id <= 75; id += 1) {
            await page.click("#link-z97-next");
            await waitForText(page, "#z97-soak-id", `SOAK:${id}`);
            if (id % 10 === 0) {
              await page.click("#btn-z97-refresh-slot");
              await delayMs(40);
            }
          }

          let clientCacheReport = "75 SPA routes OK";
          if (fw.id.startsWith("dinou")) {
            const sizes = await page.evaluate(() => ({
              pageCache: window.__DINOU_PAGE_CACHE__?.size ?? -1,
              layoutCache: window.__DINOU_LAYOUT_CACHE__?.size ?? -1,
              scrollCache: window.__DINOU_SCROLL_CACHE__?.size ?? -1,
              knownSlots: window.__DINOU_KNOWN_CLIENT_SLOTS__?.size ?? -1,
              slotOverrides: window.__DINOU_SLOT_OVERRIDE_CACHE__?.size ?? -1,
            }));
            assert(sizes.pageCache >= 0 && sizes.pageCache <= 50, `Dinou pageCache exceeded 50: ${JSON.stringify(sizes)}`);
            assert(sizes.layoutCache >= 0 && sizes.layoutCache <= 50, `Dinou layoutCache exceeded 50: ${JSON.stringify(sizes)}`);
            assert(sizes.scrollCache >= 0 && sizes.scrollCache <= 100, `Dinou scrollCache exceeded 100: ${JSON.stringify(sizes)}`);
            assert(sizes.knownSlots >= 0 && sizes.knownSlots <= 50, `Dinou knownClientSlots exceeded 50: ${JSON.stringify(sizes)}`);
            assert(sizes.slotOverrides >= 0 && sizes.slotOverrides <= 50, `Dinou slotOverrideCache exceeded 50: ${JSON.stringify(sizes)}`);
            clientCacheReport = `LRU sizes OK (page=${sizes.pageCache}<=50, layout=${sizes.layoutCache}<=50, scroll=${sizes.scrollCache}<=100, knownSlots=${sizes.knownSlots}<=50, overrides=${sizes.slotOverrides}<=50)`;
          }

          // Back twice (75 -> 74 -> 73) and soft-nav back to evicted route /soak/1 -> cleanly re-fetches
          await page.goBack();
          await waitForText(page, "#z97-soak-id", "SOAK:74");
          await page.goBack();
          await waitForText(page, "#z97-soak-id", "SOAK:73");
          await page.click("#link-z97-first");
          await waitForText(page, "#z97-soak-id", "SOAK:1");
          await waitForText(page, "#z97-soak-slot", "SLOT:1");

          guards.assertClean("z-97-memory-lru-soak");
          return `300 SSR + 100 404 server soak + 75-route SPA soak + Back + evicted revisit OK (${clientCacheReport})`;
        } finally {
          await page.close();
        }
      })
    );

    // Check 94 (Series Z Tanda Z-C — #Z9 partial): Production Graceful SIGTERM Draining & HTTP gzip/br Streaming Parity
    checks.push(
      await check("rigorous-z-94-ops-sigterm-compression: graceful SIGTERM drains 500ms in-flight PPR stream cleanly (200 OK, exit 0) & gzip/br streaming flushes shell before slow hole", async () => {
        // Part A: Graceful SIGTERM connection draining on an isolated production server instance
        const sigPort = fw.id.startsWith("dinou") ? 3198 : 3199;
        const sigBase = `http://127.0.0.1:${sigPort}`;
        const preloadPath = path.join(os.tmpdir(), `dinou-z99-ipc-${Date.now()}.cjs`);
        await writeFile(
          preloadPath,
          `if (typeof process.on === "function") {
            process.on("message", (msg) => {
              if (msg === "trigger-sigterm") {
                process.emit("SIGTERM", "SIGTERM");
              }
            });
          }\n`,
          "utf8"
        );

        let child = null;
        try {
          const nextBinPath = fw.id.startsWith("dinou")
            ? null
            : createRequire(path.join(cwd, "package.json")).resolve("next/dist/bin/next");
          const spawnArgs = fw.id.startsWith("dinou")
            ? ["-r", preloadPath, path.join(cwd, ".dinou", "node", "server.mjs")]
            : ["-r", preloadPath, nextBinPath, "start", "-p", String(sigPort)];

          child = spawn(process.execPath, spawnArgs, {
            cwd,
            env: {
              ...process.env,
              PORT: String(sigPort),
              NODE_ENV: "production",
              DINOU_SHUTDOWN_TIMEOUT_MS: "4000",
            },
            stdio: ["ignore", "pipe", "pipe", "ipc"],
          });

          const exitPromise = new Promise((resolve) => {
            child.once("exit", (code, signal) => resolve({ code, signal }));
          });

          // Wait for server ready
          let ready = false;
          for (let i = 0; i < 60; i += 1) {
            try {
              const r = await fetch(`${sigBase}/`);
              if (r.status === 200) {
                ready = true;
                break;
              }
            } catch {}
            await delayMs(200);
          }
          assert(ready, `Z99 isolated ${fw.id} server failed to boot on port ${sigPort}`);

          // Warm /rigorous/z/ops-stream once so PPR shell is cached
          const warm = await fetch(`${sigBase}/rigorous/z/ops-stream`);
          const warmTxt = await warm.text();
          assert(warm.status === 200 && warmTxt.includes("Z99_SLOW_HOLE_DONE"), "Z99 warm ops-stream failed");

          // Start in-flight 500ms PPR streaming request
          const inFlightPromise = fetch(`${sigBase}/rigorous/z/ops-stream?drain=1`, {
            headers: { connection: "close" },
          }).then(async (r) => ({ status: r.status, body: await r.text() }));

          // Wait 120ms (while 500ms dynamic hole is mid-flight), then deliver SIGTERM
          await delayMs(120);
          if (process.platform === "win32") {
            child.send("trigger-sigterm");
          } else {
            child.kill("SIGTERM");
          }

          // New connection arriving after SIGTERM must be rejected (503 or refused/reset)
          await delayMs(80);
          let postTermRejected = false;
          try {
            const afterRes = await fetch(`${sigBase}/`, { headers: { connection: "close" } });
            if (afterRes.status === 503 || afterRes.status >= 500) {
              postTermRejected = true;
            }
          } catch {
            postTermRejected = true;
          }

          // In-flight request MUST finish completely with 200 OK and full body (shell + slow hole!)
          const inFlightResult = await inFlightPromise;
          assert(
            inFlightResult.status === 200 &&
              inFlightResult.body.includes("Z99_PPR_SHELL_START") &&
              inFlightResult.body.includes("Z99_SLOW_HOLE_DONE"),
            `In-flight PPR stream dropped/truncated on SIGTERM: status=${inFlightResult.status} hasShell=${inFlightResult.body.includes("Z99_PPR_SHELL_START")} hasHole=${inFlightResult.body.includes("Z99_SLOW_HOLE_DONE")}`
          );
          assert(postTermRejected, "New connection arriving after SIGTERM was not rejected");

          // Process MUST exit cleanly within bounded time (< 5000ms) with code 0 or 143 (128+SIGTERM)
          const exitResult = await Promise.race([
            exitPromise,
            delayMs(5000).then(() => ({ timeout: true })),
          ]);
          assert(
            !exitResult.timeout &&
              (exitResult.code === 0 || exitResult.code === 143 || exitResult.signal === "SIGTERM"),
            `Server did not exit cleanly after SIGTERM drain: ${JSON.stringify(exitResult)}`
          );
        } finally {
          if (child && child.exitCode === null) {
            try {
              child.kill("SIGKILL");
            } catch {}
          }
          await rm(preloadPath, { force: true }).catch(() => {});
        }

        // Part B: HTTP gzip & brotli compression + streaming PPR TTFC vs TTLC non-buffering check
        const parsedBase = new URL(base);
        const proxyServer = http.createServer((clientReq, clientRes) => {
          const ae = String(clientReq.headers["accept-encoding"] || "").toLowerCase();
          const useBr = ae.includes("br");
          const useGzip = !useBr && ae.includes("gzip");

          const upReq = http.request(
            {
              hostname: parsedBase.hostname,
              port: Number(parsedBase.port),
              path: clientReq.url,
              method: clientReq.method,
              headers: {
                ...clientReq.headers,
                host: parsedBase.host,
                "accept-encoding": "identity",
              },
            },
            (upRes) => {
              const outHeaders = { ...upRes.headers };
              delete outHeaders["content-length"];
              const existingVary = String(outHeaders["vary"] || "");
              outHeaders["vary"] = existingVary
                ? existingVary.toLowerCase().includes("accept-encoding")
                  ? existingVary
                  : `${existingVary}, Accept-Encoding`
                : "Accept-Encoding";
              if (useBr) {
                outHeaders["content-encoding"] = "br";
                clientRes.writeHead(upRes.statusCode ?? 200, outHeaders);
                const br = zlib.createBrotliCompress({
                  params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 1 },
                });
                upRes.on("data", (chunk) => {
                  br.write(chunk);
                  br.flush(zlib.constants.BROTLI_OPERATION_FLUSH);
                });
                upRes.on("end", () => br.end());
                br.pipe(clientRes);
              } else if (useGzip) {
                outHeaders["content-encoding"] = "gzip";
                clientRes.writeHead(upRes.statusCode ?? 200, outHeaders);
                const gz = zlib.createGzip({ flush: zlib.constants.Z_SYNC_FLUSH });
                upRes.pipe(gz).pipe(clientRes);
              } else {
                clientRes.writeHead(upRes.statusCode ?? 200, outHeaders);
                upRes.pipe(clientRes);
              }
            }
          );
          upReq.on("error", (e) => {
            if (!clientRes.headersSent) clientRes.writeHead(502);
            clientRes.end(String(e));
          });
          upReq.end();
        });

        await new Promise((resolve) => proxyServer.listen(0, "127.0.0.1", resolve));
        const proxyPort = proxyServer.address().port;

        const measureCompressedStream = (encoding) =>
          new Promise((resolve, reject) => {
            const startedAt = Date.now();
            let ttfcShellMs = null;
            let ttlcHoleMs = null;
            let accText = "";
            let compressedBytes = 0;

            const req = http.request(
              {
                hostname: "127.0.0.1",
                port: proxyPort,
                path: `/rigorous/z/ops-stream?enc=${encoding}&t=${Date.now()}`,
                method: "GET",
                headers: { "accept-encoding": encoding },
              },
              (res) => {
                const ce = String(res.headers["content-encoding"] || "").toLowerCase();
                const vary = String(res.headers["vary"] || "").toLowerCase();
                const hasContentLength = Boolean(res.headers["content-length"]);
                const decoder =
                  encoding === "br" ? zlib.createBrotliDecompress() : zlib.createGunzip();

                res.on("data", (chunk) => {
                  compressedBytes += chunk.length;
                });
                decoder.on("data", (chunk) => {
                  accText += chunk.toString("utf8");
                  if (ttfcShellMs === null && accText.includes("Z99_PPR_SHELL_START")) {
                    ttfcShellMs = Date.now() - startedAt;
                  }
                  if (ttlcHoleMs === null && accText.includes("Z99_SLOW_HOLE_DONE")) {
                    ttlcHoleMs = Date.now() - startedAt;
                  }
                });
                decoder.on("end", () => {
                  resolve({
                    status: res.statusCode,
                    ce,
                    vary,
                    hasContentLength,
                    compressedBytes,
                    rawBytes: Buffer.byteLength(accText),
                    ttfcShellMs,
                    ttlcHoleMs,
                  });
                });
                decoder.on("error", reject);
                res.pipe(decoder);
              }
            );
            req.on("error", reject);
            req.end();
          });

        try {
          const gzStats = await measureCompressedStream("gzip");
          const brStats = await measureCompressedStream("br");

          for (const [label, st] of [
            ["gzip", gzStats],
            ["br", brStats],
          ]) {
            assert(st.status === 200, `${label} streaming expected 200, got ${st.status}`);
            assert(st.ce === label, `${label} Content-Encoding mismatch: ${st.ce}`);
            assert(st.vary.includes("accept-encoding"), `${label} missing Vary: Accept-Encoding (${st.vary})`);
            assert(!st.hasContentLength, `${label} streaming response must not emit mismatched Content-Length`);
            assert(st.compressedBytes < st.rawBytes, `${label} did not compress payload (${st.compressedBytes} >= ${st.rawBytes})`);
            assert(
              st.ttfcShellMs !== null && st.ttlcHoleMs !== null,
              `${label} missing shell or hole markers: ttfc=${st.ttfcShellMs}, ttlc=${st.ttlcHoleMs}`
            );
            assert(
              st.ttlcHoleMs - st.ttfcShellMs >= 250,
              `${label} buffered stream instead of flushing PPR shell early: ttfc=${st.ttfcShellMs}ms, ttlc=${st.ttlcHoleMs}ms`
            );
          }

          return `Graceful SIGTERM drained 500ms PPR stream (200 OK, exit 0) + gzip (ttfc=${gzStats.ttfcShellMs}ms < ttlc=${gzStats.ttlcHoleMs}ms) & br (ttfc=${brStats.ttfcShellMs}ms < ttlc=${brStats.ttlcHoleMs}ms) streaming OK`;
        } finally {
          await new Promise((resolve) => proxyServer.close(resolve));
        }
      })
    );

    // Check 95 (Series Z Tanda Z-C — #Z15 partial): HTTP ETag/304, OPTIONS Hygiene & React 19 <title> Recovery Across error.tsx
    checks.push(
      await check("rigorous-z-95-http-etag-options-errtitle: static ETag/If-None-Match -> 304 (0 bytes), OPTIONS hygiene & React 19 <title> recovery across error.tsx + Back", async () => {
        const rawReq = (reqPath, { method = "GET", headers = {} } = {}) =>
          new Promise((resolve, reject) => {
            const parsedBase = new URL(base);
            const req = http.request(
              {
                hostname: parsedBase.hostname,
                port: Number(parsedBase.port),
                path: reqPath,
                method,
                headers,
              },
              (res) => {
                const chunks = [];
                res.on("data", (c) => chunks.push(c));
                res.on("end", () =>
                  resolve({
                    status: res.statusCode ?? 0,
                    headers: res.headers,
                    rawBuf: Buffer.concat(chunks),
                  })
                );
              }
            );
            req.on("error", reject);
            req.end();
          });

        // 1. Static asset ETag / If-None-Match -> 304 Not Modified (0 bytes) vs mismatched -> 200 OK
        const r1 = await rawReq("/z-range-sample.txt");
        assert(r1.status === 200 && r1.rawBuf.length === 100, `GET /z-range-sample.txt expected 200 + 100 bytes, got ${r1.status}/${r1.rawBuf.length}`);
        const etag = r1.headers["etag"];
        assert(typeof etag === "string" && etag.length > 2, `Static asset /z-range-sample.txt missing ETag header`);

        const r304 = await rawReq("/z-range-sample.txt", {
          headers: { "If-None-Match": etag },
        });
        assert(r304.status === 304, `Conditional If-None-Match (${etag}) expected 304, got ${r304.status}`);
        assert(r304.rawBuf.length === 0, `304 Not Modified must have strictly 0 body bytes, got ${r304.rawBuf.length}`);

        const rMismatch = await rawReq("/z-range-sample.txt", {
          headers: { "If-None-Match": '"z100-mismatched-etag"' },
        });
        assert(
          rMismatch.status === 200 && rMismatch.rawBuf.length === 100,
          `Mismatched If-None-Match expected 200 + 100 bytes, got ${rMismatch.status}/${rMismatch.rawBuf.length}`
        );

        // 2. HTTP OPTIONS method hygiene (clean non-5xx response, zero server crash)
        const optAsset = await rawReq("/z-range-sample.txt", { method: "OPTIONS" });
        assert(optAsset.status > 0 && optAsset.status < 500, `OPTIONS /z-range-sample.txt returned ${optAsset.status}`);
        const optPage = await rawReq("/rigorous/z/err-title/a", { method: "OPTIONS" });
        assert(optPage.status > 0 && optPage.status < 500, `OPTIONS /rigorous/z/err-title/a returned ${optPage.status}`);

        // 3. React 19 <title> recovery across soft-nav -> error.tsx -> Back
        const page = await browser.newPage();
        try {
          await page.goto(`${base}/rigorous/z/err-title/a`, { waitUntil: "networkidle" });
          await page.waitForSelector("#z100-page-a", { timeout: 10000 });
          const titleA1 = await page.title();
          assert(titleA1 === "Z100 Title A", `Initial /err-title/a title expected "Z100 Title A", got "${titleA1}"`);

          await page.click("#link-z100-to-crash");
          await page.waitForSelector("#z100-crash-boundary", { timeout: 10000 });
          await delayMs(150);
          const titleCrash = await page.title();
          assert(
            titleCrash === "Z100 Crash Recovery",
            `error.tsx hoisted <title> expected "Z100 Crash Recovery", got "${titleCrash}"`
          );

          await page.goBack();
          await page.waitForSelector("#z100-page-a", { timeout: 10000 });
          await delayMs(150);
          const titleA2 = await page.title();
          assert(
            titleA2 === "Z100 Title A",
            `Back navigation from error.tsx failed to restore title "Z100 Title A", got "${titleA2}"`
          );
          const titleCount = await page.evaluate(() => document.querySelectorAll("title").length);
          assert(titleCount === 1, `Expected single <title> node after Back recovery, found ${titleCount}`);
        } finally {
          await page.close();
        }

        return `Static ETag (${etag}) -> 304 (0B) / mismatch -> 200 + OPTIONS (${optAsset.status}/${optPage.status}) + error.tsx <title> hoist & Back recovery OK`;
      })
    );

    // =========================================================================
    // Series Z Extension — Pre-Release Hardening (#96–#100)
    // =========================================================================

    // Check 96: React 19 use(promise) Server -> Client Unawaited Promise Streaming
    checks.push(
      await check("rigorous-z-96-use-promise: React 19 use(promise) Server->Client streaming across Dynamic SSR, PPR hole, soft-nav & rejected promise isolation", async () => {
        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          // Warm & reset baseline via hub
          await page.goto(`${base}/rigorous/z/use-promise/hub`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          // 1. Direct Dynamic SSR staggered streaming: fast (20ms) resolves BEFORE slow (450ms) + client interactivity preserved
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              z101PromiseSeq: 1011,
              z101DelayMs: 450,
              z101ShouldReject: false,
            });
          });
          await page.goto(`${base}/rigorous/z/use-promise/ssr`, { waitUntil: "commit" });
          await waitForText(page, "#z101-fast-value", "fast:1011");
          const slowFbVisible = await page.locator("#z101-slow-fb").isVisible();
          assert(
            slowFbVisible,
            "Expected slow use(promise) fallback (#z101-slow-fb) to still be streaming when fast promise resolved"
          );
          await page.click("#z101-client-btn");
          await waitForText(page, "#z101-client-count", "1");
          await waitForText(page, "#z101-slow-value", "slow:1011");
          assert((await readText(page, "#z101-client-count")) === "1", "Client state lost when slow use(promise) resolved");
          guards.assertClean("z101-ssr");

          // 2. Pure PPR dynamic hole -> Client use(promise) (static shell stays frozen at 100)
          await page.goto(`${base}/rigorous/z/use-promise/ppr`, { waitUntil: "networkidle" });
          await waitForText(page, "#z101-ppr-shell-seq", "shell:100");
          await ctx.addCookies([{ name: "z101_user", value: "orion", url: base }]);
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              z101PprShellSeq: 999,
              z101PromiseSeq: 1012,
            });
          });
          await page.reload({ waitUntil: "networkidle" });
          await waitForText(page, "#z101-ppr-shell-seq", "shell:100");
          await waitForText(page, "#z101-ppr-promise-val", "ppr:orion:1012");
          await page.click("#z101-ppr-client-btn");
          await waitForText(page, "#z101-ppr-client-count", "1");
          guards.assertClean("z101-ppr");

          // 3. Soft <Link> navigation from /hub -> /ssr preserving layout client state
          await page.goto(`${base}/rigorous/z/use-promise/hub`, { waitUntil: "networkidle" });
          await page.click("#z101-layout-btn");
          await waitForText(page, "#z101-layout-count", "1");
          const layoutMount = await readText(page, "#z101-layout-mount");
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              z101PromiseSeq: 1013,
              z101DelayMs: 120,
              z101ShouldReject: false,
            });
          });
          await page.click("#link-z101-ssr");
          await waitForText(page, "#z101-fast-value", "fast:1013");
          await waitForText(page, "#z101-slow-value", "slow:1013");
          assert((await readText(page, "#z101-layout-mount")) === layoutMount, "Layout remounted on soft-nav to use(promise) route");
          assert((await readText(page, "#z101-layout-count")) === "1", "Layout state lost on soft-nav");
          guards.assertClean("z101-soft-nav");

          // 4. Rejected Server Promise isolation + production error redaction + recovery
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              z101PromiseSeq: 1014,
              z101DelayMs: 60,
              z101ShouldReject: true,
            });
          });
          const rawRejectRes = await timedFetch(`${base}/rigorous/z/use-promise/ssr`);
          assert(
            !rawRejectRes.body.includes("Z101_SECRET_PROMISE_STACK_CANARY"),
            "Rejected Server Promise leaked raw secret error text into production SSR HTML"
          );

          const errPage = await ctx.newPage();
          const errGuards = attachStrictPageGuards(errPage, { allowErrorBoundary: true });
          try {
            await errPage.goto(`${base}/rigorous/z/use-promise/ssr`, { waitUntil: "networkidle" });
            await waitForText(errPage, "#z101-fast-value", "fast:1014");
            const slowContainerText = await readText(errPage, "#z101-slow-container");
            assert(
              /Isolated Hole Error|Error/i.test(slowContainerText),
              `Rejected Server Promise was not caught cleanly in ErrorBoundary (got: "${slowContainerText}")`
            );
            assert(
              !slowContainerText.includes("Z101_SECRET_PROMISE_STACK_CANARY"),
              "Rejected Server Promise leaked raw error message in browser ErrorBoundary"
            );
            errGuards.assertClean("z101-rejected");
          } finally {
            await errPage.close();
          }

          // Recovery with clean guards
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              z101PromiseSeq: 1015,
              z101DelayMs: 30,
              z101ShouldReject: false,
            });
          });
          await page.goto(`${base}/rigorous/z/use-promise/ssr`, { waitUntil: "networkidle" });
          await waitForText(page, "#z101-fast-value", "fast:1015");
          await waitForText(page, "#z101-slow-value", "slow:1015");
          guards.assertClean("z101-recovery");

          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return "staggered SSR use(promise) (fast<slow + live client clicks) + PPR hole (shell=100, orion:1012) + soft-nav (L1 intact) + rejected promise redacted & recovered OK";
        } finally {
          await ctx.close();
        }
      })
    );

    // Check 97: React.lazy() & Dynamic import() Code-Splitting Under SSR, PPR & Cold Soft-Nav
    checks.push(
      await check("rigorous-z-97-react-lazy: React.lazy() split chunks, SSR/PPR hydration, cold soft-nav lazy fetch & on-demand modal chunk", async () => {
        const HEAVY_CANARY = "Z102_HEAVY_LAZY_CHUNK_CANARY_8842";
        const MODAL_CANARY = "Z102_MODAL_LAZY_CHUNK_CANARY_9917";

        // 1. Verify true build-time code-splitting into distinct JS chunks on disk
        const chunksRoot = fw.id.startsWith("dinou")
          ? path.join(cwd, ".dinou", "dist3")
          : path.join(cwd, ".next", "static", "chunks");
        const heavyFiles = [];
        const modalFiles = [];
        const walkJs = async (dir) => {
          if (!existsSync(dir)) return;
          const entries = await readdir(dir, { withFileTypes: true });
          for (const e of entries) {
            const full = path.join(dir, e.name);
            if (e.isDirectory()) {
              await walkJs(full);
            } else if (e.name.endsWith(".js") || e.name.endsWith(".mjs")) {
              const code = await readFile(full, "utf8");
              if (code.includes(HEAVY_CANARY)) heavyFiles.push(e.name);
              if (code.includes(MODAL_CANARY)) modalFiles.push(e.name);
            }
          }
        };
        await walkJs(chunksRoot);
        assert(heavyFiles.length >= 1, `Heavy lazy canary missing from client chunks in ${chunksRoot}`);
        assert(modalFiles.length >= 1, `Modal lazy canary missing from client chunks in ${chunksRoot}`);
        const sharedChunk = heavyFiles.find((f) => modalFiles.includes(f));
        assert(
          !sharedChunk,
          `Expected heavy & modal React.lazy() modules to split into distinct chunks, but both appeared in ${sharedChunk}`
        );

        // 2. Direct SSR + hydration + zero failed JS requests
        const ssrCtx = await browser.newContext();
        const ssrPage = await ssrCtx.newPage();
        const ssrGuards = attachStrictPageGuards(ssrPage);
        const failedJsReqs = [];
        ssrPage.on("response", (res) => {
          if (res.url().endsWith(".js") && res.status() >= 400) {
            failedJsReqs.push(`${res.status()} ${res.url()}`);
          }
        });
        try {
          await ssrPage.goto(`${base}/rigorous/z/lazy-split/hub`, { waitUntil: "networkidle" });
          await ssrPage.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await ssrPage.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await ssrPage.goto(`${base}/rigorous/z/lazy-split/ssr`, { waitUntil: "networkidle" });
          await waitForText(ssrPage, "#z102-heavy-token", "ssr:100");
          await ssrPage.click("#z102-heavy-btn");
          await waitForText(ssrPage, "#z102-heavy-count", "1");
          assert(failedJsReqs.length === 0, `Failed JS asset requests on SSR lazy load: ${failedJsReqs.join(", ")}`);
          ssrGuards.assertClean("z102-ssr");

          // 3. Pure PPR + React.lazy() inside dynamic hole (static shell stays frozen at 100)
          await ssrPage.goto(`${base}/rigorous/z/lazy-split/ppr`, { waitUntil: "networkidle" });
          await waitForText(ssrPage, "#z102-ppr-shell-seq", "shell:100");
          await ssrCtx.addCookies([{ name: "z102_user", value: "lyra", url: base }]);
          await ssrPage.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              z102PprShellSeq: 999,
              z102Seq: 1021,
            });
          });
          await ssrPage.reload({ waitUntil: "networkidle" });
          await waitForText(ssrPage, "#z102-ppr-shell-seq", "shell:100");
          await waitForText(ssrPage, "#z102-heavy-token", "ppr:lyra:1021");
          await ssrPage.click("#z102-heavy-btn");
          await waitForText(ssrPage, "#z102-heavy-count", "1");
          ssrGuards.assertClean("z102-ppr");
        } finally {
          await ssrCtx.close();
        }

        // 4. Cold soft <Link> nav from /hub -> /ssr + on-demand lazy modal click
        const navCtx = await browser.newContext();
        const navPage = await navCtx.newPage();
        const navGuards = attachStrictPageGuards(navPage);
        let sawHeavyOnHub = false;
        let sawModalBeforeClick = false;
        let sawHeavyOnNav = false;
        let sawModalOnClick = false;
        let phase = "hub";
        navPage.on("response", async (res) => {
          const url = res.url();
          if (!url.endsWith(".js") && !url.endsWith(".mjs")) return;
          if (res.status() !== 200) return;
          try {
            const txt = await res.text();
            if (txt.includes(HEAVY_CANARY)) {
              if (phase === "hub") sawHeavyOnHub = true;
              else sawHeavyOnNav = true;
            }
            if (txt.includes(MODAL_CANARY)) {
              if (phase !== "modal") sawModalBeforeClick = true;
              else sawModalOnClick = true;
            }
          } catch {}
        });
        try {
          await navPage.goto(`${base}/rigorous/z/lazy-split/hub`, { waitUntil: "networkidle" });
          await navPage.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          assert(!sawHeavyOnHub, "Heavy React.lazy() chunk was eagerly downloaded on /hub!");
          assert(!sawModalBeforeClick, "Modal React.lazy() chunk was eagerly downloaded on /hub!");

          await navPage.click("#z102-layout-btn");
          await waitForText(navPage, "#z102-layout-count", "1");
          const layoutMount = await readText(navPage, "#z102-layout-mount");

          await navPage.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({ z102Seq: 1022 });
          });

          phase = "ssr-nav";
          await navPage.click("#link-z102-ssr");
          await waitForText(navPage, "#z102-heavy-token", "ssr:1022");
          await navPage.click("#z102-heavy-btn");
          await waitForText(navPage, "#z102-heavy-count", "1");
          assert(sawHeavyOnNav, "Heavy React.lazy() chunk was not fetched on demand during cold soft-nav");
          assert(!sawModalBeforeClick, "Modal React.lazy() chunk was fetched before clicking Open Lazy Modal");
          assert((await readText(navPage, "#z102-layout-mount")) === layoutMount, "Layout remounted on lazy soft-nav");
          assert((await readText(navPage, "#z102-layout-count")) === "1", "Layout state lost on lazy soft-nav");

          phase = "modal";
          await navPage.click("#z102-open-modal");
          await waitForText(navPage, "#z102-modal-label", "Modal Chunk Loaded");
          await navPage.click("#z102-modal-btn");
          await waitForText(navPage, "#z102-modal-count", "1");
          assert(sawModalOnClick, "Modal React.lazy() chunk was not fetched on demand upon clicking Open Lazy Modal");
          navGuards.assertClean("z102-soft-nav");

          await navPage.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return `distinct chunks (${heavyFiles[0]} / ${modalFiles[0]}) + SSR/PPR hydration (0 errors) + cold soft-nav & on-demand modal fetch OK`;
        } finally {
          await navCtx.close();
        }
      })
    );

    // Check 98: Middleware / Plugin Auth Gate (Direct SSR, Soft <Link>, <Link prefetch>, Set-Cookie & Server Action Replay)
    checks.push(
      await check("rigorous-z-98-mw-auth-gate: middleware auth gate across Direct SSR, soft <Link> (0 RSC leak + Set-Cookie), prefetch-before-login & SF replay block", async () => {
        const SECRET_CANARY = "Z103_PROTECTED_SECRET_CANARY_7741";

        // 1. Direct SSR & API auth gate (unauthenticated vs authenticated)
        const unauthSsr = await fetch(`${base}/rigorous/z/mw-gate/protected`, { redirect: "manual" });
        const unauthBody = await unauthSsr.text();
        const unauthLoc = unauthSsr.headers.get("location") || "";
        const unauthSetCookie =
          typeof unauthSsr.headers.getSetCookie === "function"
            ? unauthSsr.headers.getSetCookie().join("; ")
            : unauthSsr.headers.get("set-cookie") || "";
        assert(
          unauthSsr.status === 302 || unauthSsr.status === 307,
          `Unauthenticated Direct SSR expected 302/307, got ${unauthSsr.status}`
        );
        assert(
          unauthLoc.includes("/rigorous/z/mw-gate/login?from=protected"),
          `Direct SSR redirect Location mismatch: "${unauthLoc}"`
        );
        assert(
          unauthSetCookie.includes("z103_gate_reason=unauth"),
          `Direct SSR redirect missing Set-Cookie z103_gate_reason=unauth (got: "${unauthSetCookie}")`
        );
        assert(!unauthBody.includes(SECRET_CANARY), "Unauthenticated Direct SSR leaked protected secret in redirect body!");

        const unauthApi = await timedFetch(`${base}/rigorous/z/mw-gate/api-denied`);
        assert(
          unauthApi.status === 401 && unauthApi.body.includes("Z103_ACCESS_DENIED"),
          `Unauthenticated /api-denied expected 401 + Z103_ACCESS_DENIED, got ${unauthApi.status}`
        );

        const authSsr = await timedFetch(`${base}/rigorous/z/mw-gate/protected`, {
          headers: { cookie: "z103_auth=valid-session-103" },
        });
        assert(
          authSsr.status === 200 && authSsr.body.includes(SECRET_CANARY),
          `Authenticated Direct SSR expected 200 + secret, got ${authSsr.status}`
        );
        const authApi = await timedFetch(`${base}/rigorous/z/mw-gate/api-denied`, {
          headers: { cookie: "z103_auth=valid-session-103" },
        });
        assert(
          authApi.status === 200 && authApi.body.includes("Z103_API_SECRET_OK"),
          `Authenticated /api-denied expected 200 + Z103_API_SECRET_OK, got ${authApi.status}`
        );

        // 2. Soft <Link> navigation auth gate: zero RSC secret leak + lands on /login?from=protected + Set-Cookie applied
        const gateCtx = await browser.newContext();
        const gatePage = await gateCtx.newPage();
        const gateGuards = attachStrictPageGuards(gatePage);
        const leakedResponses = [];
        gatePage.on("response", async (res) => {
          try {
            const ct = (res.headers()["content-type"] || "").toLowerCase();
            if (ct.includes("javascript") || ct.includes("css") || ct.includes("image")) return;
            const txt = await res.text();
            if (txt.includes(SECRET_CANARY)) {
              leakedResponses.push(`${res.status()} ${res.url()}`);
            }
          } catch {}
        });
        try {
          await gatePage.goto(`${base}/rigorous/z/mw-gate/public`, { waitUntil: "networkidle" });
          await gatePage.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await gatePage.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          await Promise.all([
            gatePage.waitForURL(/\/rigorous\/z\/mw-gate\/login/, { timeout: 12_000 }),
            gatePage.click("#link-z103-protected"),
          ]);
          await waitForText(gatePage, "#z103-login-from", "protected");
          assert(
            leakedResponses.length === 0,
            `Unauthenticated soft <Link> leaked protected secret in responses: ${leakedResponses.join(", ")}`
          );
          const gateCookies = await gatePage.evaluate(() => document.cookie);
          assert(
            gateCookies.includes("z103_gate_reason=unauth"),
            `Soft <Link> middleware redirect did not apply Set-Cookie z103_gate_reason=unauth (got: "${gateCookies}")`
          );
          gateGuards.assertClean("z103-soft-gate");
        } finally {
          await gateCtx.close();
        }

        // 3. Prefetch-before-login poisoning guard + authenticated Server Action + unauthenticated replay block
        const prefCtx = await browser.newContext();
        const prefPage = await prefCtx.newPage();
        const prefGuards = attachStrictPageGuards(prefPage);
        let leakedDuringPrefetch = false;
        let allowSecretNow = false;
        prefPage.on("response", async (res) => {
          if (allowSecretNow) return;
          try {
            const ct = (res.headers()["content-type"] || "").toLowerCase();
            if (ct.includes("javascript") || ct.includes("css") || ct.includes("image")) return;
            const txt = await res.text();
            if (txt.includes(SECRET_CANARY)) leakedDuringPrefetch = true;
          } catch {}
        });
        try {
          await prefPage.goto(`${base}/rigorous/z/mw-gate/public`, { waitUntil: "networkidle" });
          // Trigger prefetch while unauthenticated
          await prefPage.hover("#link-z103-protected-prefetch");
          await delayMs(400);
          assert(!leakedDuringPrefetch, "Protected secret leaked during unauthenticated <Link prefetch>!");

          // Sign in via Server Action on /login
          await prefPage.click("#link-z103-login");
          await prefPage.waitForSelector("#z103-login-view", { timeout: 10_000 });
          await prefPage.click("#btn-z103-login");
          await waitForText(prefPage, "#z103-login-status", "signed-in");

          // Return to /public and click the previously prefetched link -> MUST enter /protected cleanly!
          allowSecretNow = true;
          await prefPage.click("#link-z103-back-public");
          await prefPage.waitForSelector("#z103-public-page", { timeout: 10_000 });
          await Promise.all([
            prefPage.waitForURL(/\/rigorous\/z\/mw-gate\/protected/, { timeout: 12_000 }),
            prefPage.click("#link-z103-protected-prefetch"),
          ]);
          await waitForText(prefPage, "#z103-protected-secret", SECRET_CANARY);

          // 4. Capture authenticated Server Action POST, confirm mutation 0->1, then replay without auth cookie
          let capturedAction = null;
          const onActionReq = (req) => {
            if (req.method() !== "POST") return;
            const u = req.url();
            const hdrs = req.headers();
            if (u.includes("/____server_function____") || hdrs["next-action"]) {
              capturedAction = {
                url: u,
                headers: { ...hdrs },
                body: req.postData() ?? "",
              };
            }
          };
          prefPage.on("request", onActionReq);
          await prefPage.click("#btn-z103-protected-mutate");
          await waitForText(prefPage, "#z103-protected-live-count", "1");
          prefPage.off("request", onActionReq);

          assert(capturedAction, "Failed to capture protected Server Action POST request");
          const stateAfterAuth = await prefPage.evaluate(() => window.__BENCH_RIGOROUS__.getState());
          assert(
            stateAfterAuth.z103ProtectedCount === 1,
            `Expected z103ProtectedCount === 1 after authenticated action, got ${stateAfterAuth.z103ProtectedCount}`
          );

          // Replay exact Server Action POST with Cookie stripped (unauthenticated replay!)
          const replayHeaders = {};
          for (const [k, v] of Object.entries(capturedAction.headers)) {
            const lk = k.toLowerCase();
            if (lk === "cookie" || lk === "content-length" || lk === "host" || lk === "connection") continue;
            replayHeaders[k] = v;
          }
          const replayRes = await fetch(capturedAction.url, {
            method: "POST",
            headers: replayHeaders,
            body: capturedAction.body,
            redirect: "manual",
          });
          await replayRes.text();
          assert(
            replayRes.status === 401 || replayRes.status === 403 || replayRes.status === 302 || replayRes.status === 307,
            `Unauthenticated Server Action replay must be blocked (401/403/302/307), got HTTP ${replayRes.status}`
          );
          const stateAfterReplay = await prefPage.evaluate(() => window.__BENCH_RIGOROUS__.getState());
          assert(
            stateAfterReplay.z103ProtectedCount === 1,
            `Unauthenticated Server Action replay mutated protected state! (count=${stateAfterReplay.z103ProtectedCount}, expected 1)`
          );

          prefGuards.assertClean("z103-prefetch-and-action");
          await prefPage.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return `Direct SSR 302+Set-Cookie & 401 + soft <Link> 0 RSC leaks + prefetch-before-login clean + unauth SF replay blocked (${replayRes.status}, count=1) OK`;
        } finally {
          await prefCtx.close();
        }
      })
    );

    // Check 99: Deployment Skew (Stale Action IDs), Malformed Flight/Multipart Fuzzing & Streaming SSE Abort Hygiene
    checks.push(
      await check("rigorous-z-99-skew-fuzz-sse: stale Server Action ID skew, malformed JSON/multipart fuzzing (4xx + keep-alive) & SSE TTFC + request.signal/cancel abort cleanup", async () => {
        const hasStackLeak = (body) =>
          /\bat\s+\S+\s*\(|node_modules[/\\]|\.mjs:\d+|\.tsx:\d+/i.test(body || "");

        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/z/skew-fuzz`, { waitUntil: "networkidle" });
          await page.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());

          // 1. Capture valid Server Action POST wire format & verify baseline 0 -> 1
          let capturedAction = null;
          const onActionReq = (req) => {
            if (req.method() !== "POST") return;
            const u = req.url();
            const hdrs = req.headers();
            if (u.includes("/____server_function____") || hdrs["next-action"]) {
              capturedAction = { url: u, headers: { ...hdrs }, body: req.postData() ?? "" };
            }
          };
          page.on("request", onActionReq);
          await page.click("#btn-z104-ping");
          await waitForText(page, "#z104-ping-count", "1");
          page.off("request", onActionReq);
          assert(capturedAction, "Failed to capture baseline Z104 Server Action POST");

          const baseActionHeaders = {};
          for (const [k, v] of Object.entries(capturedAction.headers)) {
            const lk = k.toLowerCase();
            if (lk === "content-length" || lk === "host" || lk === "connection" || lk === "content-type") continue;
            baseActionHeaders[k] = v;
          }

          // 2. Deployment Skew: stale / removed Server Action IDs must return controlled 4xx (not 200 or 500) with 0 stack leak
          const skewPayloads = fw.id.startsWith("dinou")
            ? [
                {
                  label: "removed-module",
                  headers: { ...baseActionHeaders, "content-type": "application/json" },
                  body: JSON.stringify({
                    id: "file:///src/rigorous/z/skew-fuzz/deleted-v1.ts#oldAction",
                    args: ["skew"],
                  }),
                },
                {
                  label: "removed-export",
                  headers: { ...baseActionHeaders, "content-type": "application/json" },
                  body: JSON.stringify({
                    id: "file:///src/rigorous/z/skew-fuzz/actions.ts#deletedV1Export",
                    args: ["skew"],
                  }),
                },
              ]
            : [
                {
                  label: "stale-next-action",
                  headers: {
                    ...baseActionHeaders,
                    "content-type": "text/plain;charset=UTF-8",
                    "next-action": "00deadbeef112233445566778899aabbccddeeff00",
                  },
                  body: '["skew"]',
                },
              ];

          const skewStatuses = [];
          for (const sp of skewPayloads) {
            const res = await fetch(capturedAction.url, {
              method: "POST",
              headers: sp.headers,
              body: sp.body,
              signal: AbortSignal.timeout(3000),
            });
            const text = await res.text();
            skewStatuses.push(`${sp.label}=${res.status}`);
            assert(
              res.status >= 400 && res.status < 500,
              `Deployment skew (${sp.label}) expected 4xx, got HTTP ${res.status} (body: ${text.slice(0, 180)})`
            );
            assert(!hasStackLeak(text), `Deployment skew (${sp.label}) leaked stack trace: ${text.slice(0, 200)}`);
          }

          const stateAfterSkew = await page.evaluate(() => window.__BENCH_RIGOROUS__.getState());
          assert(stateAfterSkew.z104PingCount === 1, `Skew probe mutated state (got ${stateAfterSkew.z104PingCount})`);
          await page.click("#btn-z104-ping");
          await waitForText(page, "#z104-ping-count", "2");

          // 3. Malformed Flight / JSON / Multipart fuzzing (5 hostile same-origin POSTs -> controlled 4xx, 0 stack leak, healthy keep-alive)
          const fuzzCases = [
            {
              label: "truncated-json",
              headers: { ...baseActionHeaders, "content-type": "application/json" },
              body: '{"id":"x","args":[{"broken":',
            },
            {
              label: "corrupt-multipart",
              headers: {
                ...baseActionHeaders,
                "content-type": "multipart/form-data; boundary=----Z104BrokenBoundary",
              },
              body: "--not-a-valid-boundary\r\n",
            },
            {
              label: "binary-octet",
              headers: { ...baseActionHeaders, "content-type": "application/octet-stream" },
              body: new Uint8Array([0xff, 0x00, 0xfe, 0x01, 0x80]),
            },
            {
              label: "deep-json",
              headers: { ...baseActionHeaders, "content-type": "application/json" },
              body: "[".repeat(200) + "]".repeat(200),
            },
            {
              label: "empty-body",
              headers: { ...baseActionHeaders, "content-type": "application/json" },
              body: "",
            },
          ];

          const fuzzStatuses = [];
          for (const fc of fuzzCases) {
            const res = await fetch(capturedAction.url, {
              method: "POST",
              headers: fc.headers,
              body: fc.body,
              signal: AbortSignal.timeout(3000),
            });
            const text = await res.text();
            fuzzStatuses.push(`${fc.label}=${res.status}`);
            assert(
              res.status >= 400 && res.status < 500,
              `Malformed fuzz (${fc.label}) expected 4xx, got HTTP ${res.status} (body: ${text.slice(0, 180)})`
            );
            assert(!hasStackLeak(text), `Malformed fuzz (${fc.label}) leaked stack trace: ${text.slice(0, 200)}`);
          }

          // Verify keep-alive pool & live Server Action remain healthy right after fuzz storm
          for (let i = 0; i < 2; i += 1) {
            const probe = await fetch(`${base}/rigorous/z/skew-fuzz`, { signal: AbortSignal.timeout(2000) });
            assert(probe.status === 200, `Follow-up keep-alive GET #${i + 1} failed (${probe.status})`);
            await probe.text();
          }
          await page.click("#btn-z104-ping");
          await waitForText(page, "#z104-ping-count", "3");

          // 4. Streaming API / SSE TTFC (no compression buffering) + Client Disconnect Cleanup (cancel() & request.signal)
          await page.evaluate(async () => {
            await window.__BENCH_RIGOROUS__.mutateState({
              z104SseTicksProduced: 0,
              z104SseCancelCalled: false,
              z104SseSignalAborted: false,
            });
          });

          const sseAc = new AbortController();
          const tStart = performance.now();
          let ttfcMs = -1;
          let sseBuf = "";
          try {
            const sseRes = await fetch(`${base}/api/z104-sse`, {
              headers: { "Accept-Encoding": "gzip, br" },
              signal: sseAc.signal,
            });
            assert(sseRes.status === 200, `SSE /api/z104-sse expected 200, got ${sseRes.status}`);
            const ct = (sseRes.headers.get("content-type") || "").toLowerCase();
            assert(ct.includes("text/event-stream"), `SSE expected text/event-stream, got "${ct}"`);

            const reader = sseRes.body.getReader();
            const decoder = new TextDecoder();
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              sseBuf += decoder.decode(value, { stream: true });
              if (ttfcMs < 0 && sseBuf.includes('"tick":1')) {
                ttfcMs = performance.now() - tStart;
              }
              if (sseBuf.includes('"tick":2')) {
                sseAc.abort();
                await reader.cancel().catch(() => {});
                break;
              }
            }
          } catch (err) {
            if (err?.name !== "AbortError") throw err;
          }

          assert(ttfcMs >= 0 && ttfcMs < 500, `SSE TTFC expected <500ms (no buffering), got ${Math.round(ttfcMs)}ms`);

          await delayMs(350);
          const sseState1 = await page.evaluate(() => window.__BENCH_RIGOROUS__.getState());
          assert(
            sseState1.z104SseSignalAborted === true,
            `SSE client disconnect did NOT trigger request.signal abort (signalAborted=${sseState1.z104SseSignalAborted}, cancelCalled=${sseState1.z104SseCancelCalled}, ticks=${sseState1.z104SseTicksProduced})`
          );
          assert(
            sseState1.z104SseCancelCalled === true,
            `SSE client disconnect did NOT trigger ReadableStream.cancel() (cancelCalled=${sseState1.z104SseCancelCalled}, signalAborted=${sseState1.z104SseSignalAborted}, ticks=${sseState1.z104SseTicksProduced})`
          );

          const ticksAfterAbort = sseState1.z104SseTicksProduced;
          await delayMs(350);
          const sseState2 = await page.evaluate(() => window.__BENCH_RIGOROUS__.getState());
          assert(
            sseState2.z104SseTicksProduced === ticksAfterAbort && ticksAfterAbort < 15,
            `SSE producer timer leaked after client disconnect (ticks went ${ticksAfterAbort} -> ${sseState2.z104SseTicksProduced})`
          );

          guards.assertClean("z104-skew-fuzz-sse");
          await page.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return `skew (${skewStatuses.join(", ")}) + 5x fuzz (${fuzzStatuses.join(", ")}) + SSE TTFC=${Math.round(ttfcMs)}ms & abort cleanup (signal=true, cancel=true, ticks=${ticksAfterAbort}) OK`;
        } finally {
          await ctx.close();
        }
      })
    );

    // Check 100: Strict Per-Request CSP (`script-src 'nonce-...' 'strict-dynamic'`, no `'unsafe-inline'`) Over Cached PPR & Streaming SSR
    checks.push(
      await check("rigorous-z-100-strict-csp-nonce: unique per-request CSP nonces across cached PPR & SSR, 100% <script> coverage, 0 browser violations & negative inline block", async () => {
        const extractScriptSrcNonce = (cspHeader) => {
          if (!cspHeader) return null;
          const directives = new Map();
          for (const part of cspHeader.split(";")) {
            const t = part.trim();
            if (!t) continue;
            const idx = t.search(/\s/);
            if (idx === -1) continue;
            directives.set(t.slice(0, idx).toLowerCase(), t.slice(idx + 1));
          }
          const scriptSrc = directives.get("script-src-elem") || directives.get("script-src") || directives.get("default-src") || "";
          assert(!/'unsafe-inline'/i.test(scriptSrc), `CSP script-src must NOT permit 'unsafe-inline': ${cspHeader}`);
          const m = scriptSrc.match(/'nonce-([^'\s]+)'/i);
          return m ? m[1] : null;
        };

        const extractHtmlScriptOpenTags = (html) => {
          const tags = [];
          let state = "TEXT";
          let i = 0;
          const len = html.length;
          while (i < len) {
            if (state === "TEXT") {
              const lt = html.indexOf("<", i);
              if (lt === -1) break;
              if (html.startsWith("<!--", lt)) {
                const end = html.indexOf("-->", lt + 4);
                i = end === -1 ? len : end + 3;
                continue;
              }
              if (/^<script(?=[\s/>])/i.test(html.slice(lt, lt + 8))) {
                let j = lt + 7;
                let quote = null;
                while (j < len) {
                  const ch = html[j];
                  if (quote) {
                    if (ch === quote) quote = null;
                  } else if (ch === '"' || ch === "'") {
                    quote = ch;
                  } else if (ch === ">") {
                    const openTag = html.slice(lt, j + 1);
                    tags.push(openTag);
                    const selfClosing = /\/\s*>$/.test(openTag);
                    i = j + 1;
                    state = selfClosing ? "TEXT" : "SCRIPT_BODY";
                    break;
                  }
                  j += 1;
                }
                if (j >= len) break;
                continue;
              }
              i = lt + 1;
            } else {
              const closeIdx = html.toLowerCase().indexOf("</script", i);
              if (closeIdx === -1) break;
              const nextCh = html[closeIdx + 8] || "";
              if (/^[\s/>]$/.test(nextCh)) {
                const gt = html.indexOf(">", closeIdx + 8);
                i = gt === -1 ? len : gt + 1;
                state = "TEXT";
              } else {
                i = closeIdx + 8;
              }
            }
          }
          return tags;
        };

        const assertAllScriptsHaveNonce = (label, html, expectedNonce) => {
          const tags = extractHtmlScriptOpenTags(html);
          assert(tags.length >= 2, `${label}: expected >=2 <script> tags in HTML, found ${tags.length}`);
          const missing = [];
          const mismatched = [];
          for (const tag of tags) {
            const m = tag.match(/\snonce\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
            const actual = m ? (m[1] ?? m[2] ?? m[3] ?? "") : null;
            if (!actual) missing.push(tag.slice(0, 120));
            else if (actual !== expectedNonce) mismatched.push(`${actual}!=${expectedNonce} (${tag.slice(0, 100)})`);
          }
          assert(
            missing.length === 0 && mismatched.length === 0,
            `${label}: expected 100% of ${tags.length} <script> tags to carry nonce="${expectedNonce}" (missing=${missing.length}: ${missing.slice(0, 2).join(" | ")}; mismatched=${mismatched.length}: ${mismatched.slice(0, 2).join(" | ")})`
          );
          return tags.length;
        };

        // 0. Reset state & warm PPR shell once, then poison shell seq (999) and bump hole seq (201)
        const setupCtx = await browser.newContext();
        const setupPage = await setupCtx.newPage();
        try {
          await setupPage.goto(`${base}/rigorous/z/skew-fuzz`, { waitUntil: "networkidle" });
          await setupPage.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await setupPage.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          const warmRes = await fetch(`${base}/rigorous/z/csp-nonce`);
          assert(warmRes.status === 200, `Warmup /rigorous/z/csp-nonce returned ${warmRes.status}`);
          await warmRes.text();
          await setupPage.evaluate(() =>
            window.__BENCH_RIGOROUS__.mutateState({ z105PprShellSeq: 999, z105HoleSeq: 201 })
          );
        } finally {
          await setupCtx.close();
        }

        // 1. Two consecutive HTTP requests to cached PPR route -> nonce1 !== nonce2 & 100% <script> coverage
        const pprRes1 = await fetch(`${base}/rigorous/z/csp-nonce`, {
          headers: { Cookie: "z105_user=alice" },
        });
        assert(pprRes1.status === 200, `PPR req1 expected 200, got ${pprRes1.status}`);
        const csp1 = pprRes1.headers.get("content-security-policy") || "";
        const nonce1 = extractScriptSrcNonce(csp1);
        assert(nonce1 && nonce1.length >= 8, `PPR req1 missing CSP script nonce (header: ${csp1})`);
        const html1 = await pprRes1.text();

        const pprRes2 = await fetch(`${base}/rigorous/z/csp-nonce`, {
          headers: { Cookie: "z105_user=alice" },
        });
        assert(pprRes2.status === 200, `PPR req2 expected 200, got ${pprRes2.status}`);
        const csp2 = pprRes2.headers.get("content-security-policy") || "";
        const nonce2 = extractScriptSrcNonce(csp2);
        assert(nonce2 && nonce2.length >= 8, `PPR req2 missing CSP script nonce (header: ${csp2})`);
        assert(nonce1 !== nonce2, `Cached PPR shell reused identical CSP nonce across two requests (${nonce1})`);
        const html2 = await pprRes2.text();

        assert(
          html1.includes('id="z105-shell-seq">100<') && html2.includes('id="z105-shell-seq">100<'),
          `Expected cached PPR static shell seq=100 (poisoned=999 must not leak)`
        );
        assert(
          html1.includes("alice:201") && html2.includes("alice:201"),
          `Expected streamed PPR dynamic hole to render alice:201 in both responses`
        );
        const pprScripts1 = assertAllScriptsHaveNonce("PPR req1", html1, nonce1);
        const pprScripts2 = assertAllScriptsHaveNonce("PPR req2", html2, nonce2);

        // 2. Two consecutive HTTP requests to Dynamic SSR streaming route -> unique nonces & 100% <script> coverage
        const ssrRes1 = await fetch(`${base}/rigorous/z/csp-nonce/ssr`);
        assert(ssrRes1.status === 200, `SSR req1 expected 200, got ${ssrRes1.status}`);
        const ssrNonce1 = extractScriptSrcNonce(ssrRes1.headers.get("content-security-policy") || "");
        assert(ssrNonce1 && ssrNonce1.length >= 8, "SSR req1 missing CSP script nonce");
        const ssrHtml1 = await ssrRes1.text();

        const ssrRes2 = await fetch(`${base}/rigorous/z/csp-nonce/ssr`);
        assert(ssrRes2.status === 200, `SSR req2 expected 200, got ${ssrRes2.status}`);
        const ssrNonce2 = extractScriptSrcNonce(ssrRes2.headers.get("content-security-policy") || "");
        assert(ssrNonce2 && ssrNonce2.length >= 8, "SSR req2 missing CSP script nonce");
        assert(ssrNonce1 !== ssrNonce2, `Dynamic SSR reused identical CSP nonce (${ssrNonce1})`);
        const ssrHtml2 = await ssrRes2.text();

        const ssrScripts1 = assertAllScriptsHaveNonce("SSR req1", ssrHtml1, ssrNonce1);
        const ssrScripts2 = assertAllScriptsHaveNonce("SSR req2", ssrHtml2, ssrNonce2);

        // 3. Real Chromium verification: 0 securitypolicyviolation, clean hydration, interactive buttons, Server Action & soft-nav
        const ctx = await browser.newContext();
        await ctx.addCookies([{ name: "z105_user", value: "bob", url: base }]);
        const page = await ctx.newPage();
        await page.addInitScript(() => {
          window.__Z105_CSP_VIOLATIONS__ = [];
          document.addEventListener("securitypolicyviolation", (e) => {
            window.__Z105_CSP_VIOLATIONS__.push({
              violatedDirective: e.violatedDirective,
              effectiveDirective: e.effectiveDirective,
              blockedURI: e.blockedURI,
              sample: (e.sample || "").slice(0, 80),
            });
          });
        });
        const guards = attachStrictPageGuards(page);
        try {
          await page.goto(`${base}/rigorous/z/csp-nonce`, { waitUntil: "networkidle" });
          await waitForText(page, "#z105-shell-seq", "100");
          await waitForText(page, "#z105-hole-value", "bob:201");
          await waitForText(page, "#z105-server-nonce-present", "yes");

          // Client hydration & interactivity under strict CSP
          await page.click("#btn-z105-client");
          await page.click("#btn-z105-client");
          await waitForText(page, "#z105-client-count", "2");

          // Server Action under strict CSP
          await page.click("#btn-z105-action");
          await waitForText(page, "#z105-action-count", "1");
          await waitForText(page, "#z105-action-tag", "csp-ok:1");

          // Soft-navigation to sibling page B and back
          await page.click("#link-z105-to-b");
          await waitForText(page, "#z105-page-b-marker", "Z105 CSP Sibling Page B");
          await page.click("#btn-z105-b-count");
          await waitForText(page, "#z105-b-count", "1");
          await page.click("#link-z105-back");
          await waitForText(page, "#z105-hole-value", "bob:201");

          const pprViolations = await page.evaluate(() => window.__Z105_CSP_VIOLATIONS__);
          assert(
            pprViolations.length === 0,
            `Expected 0 CSP violations on PPR + Action + soft-nav, got ${pprViolations.length}: ${JSON.stringify(pprViolations.slice(0, 3))}`
          );

          // Dynamic SSR route in Chromium
          await page.goto(`${base}/rigorous/z/csp-nonce/ssr`, { waitUntil: "networkidle" });
          await waitForText(page, "#z105-ssr-hole-seq", "201");
          await waitForText(page, "#z105-ssr-nonce-present", "yes");
          await page.click("#btn-z105-ssr-click");
          await waitForText(page, "#z105-ssr-clicks", "1");

          const ssrViolations = await page.evaluate(() => window.__Z105_CSP_VIOLATIONS__);
          assert(
            ssrViolations.length === 0,
            `Expected 0 CSP violations on Dynamic SSR, got ${ssrViolations.length}: ${JSON.stringify(ssrViolations.slice(0, 3))}`
          );

          guards.assertClean("z105-strict-csp-positive");
        } finally {
          await ctx.close();
        }

        // 4. Negative sanity check: un-nonced inline <script> injected at runtime MUST be blocked by browser CSP
        const negCtx = await browser.newContext();
        const negPage = await negCtx.newPage();
        await negPage.addInitScript(() => {
          window.__Z105_CSP_VIOLATIONS__ = [];
          document.addEventListener("securitypolicyviolation", (e) => {
            window.__Z105_CSP_VIOLATIONS__.push({
              violatedDirective: e.violatedDirective,
              effectiveDirective: e.effectiveDirective,
              blockedURI: e.blockedURI,
            });
          });
        });
        try {
          const negNavRes = await negPage.goto(`${base}/rigorous/z/csp-nonce`, { waitUntil: "networkidle" });
          const negNavCsp = negNavRes?.headers()?.["content-security-policy"] || "(missing)";
          await waitForText(negPage, "#z105-shell-seq", "100");
          const preViolations = await negPage.evaluate(() => window.__Z105_CSP_VIOLATIONS__.length);
          assert(preViolations === 0, `Negative test page had ${preViolations} CSP violations before injection`);

          await negPage.evaluate(() => {
            // Note: CDP `Runtime.evaluate` runs with DevTools allowUnsafeEvalBlockedByCSP=true
            // and W3C CSP3 `'strict-dynamic'` propagates trust to non-parser-inserted DOM scripts.
            // Test 3 real page-world XSS vectors that MUST be strictly blocked by Chromium:
            // 1. Parser-inserted un-nonced inline <script> (inherits parent CSP via srcdoc)
            const iframe = document.createElement("iframe");
            iframe.setAttribute("srcdoc", "<script>window.parent.__Z105_SRCDOC_PWN__ = true;</script>");
            document.body.appendChild(iframe);
            // 2. Inline event handler (`script-src-attr`, blockedURI="inline")
            const host = document.createElement("div");
            host.innerHTML = '<img src="/z105-trigger-404.png" onerror="window.__Z105_EVENT_PWN__ = true" />';
            document.body.appendChild(host);
            // 3. String-form setTimeout executed in page context (`script-src`, blockedURI="eval")
            setTimeout("window.__Z105_TIMER_EVAL_PWN__ = true;", 0);
          });
          await delayMs(200);

          const negResult = await negPage.evaluate(() => ({
            srcdocPwn: window.__Z105_SRCDOC_PWN__ === true,
            eventPwn: window.__Z105_EVENT_PWN__ === true,
            timerEvalPwn: window.__Z105_TIMER_EVAL_PWN__ === true,
            violations: window.__Z105_CSP_VIOLATIONS__,
          }));
          assert(
            !negResult.srcdocPwn && !negResult.eventPwn && !negResult.timerEvalPwn,
            `Strict CSP failed to block XSS vector (csp=${negNavCsp}; srcdoc=${negResult.srcdocPwn}, event=${negResult.eventPwn}, timerEval=${negResult.timerEvalPwn}, violations=${JSON.stringify(negResult.violations)})`
          );
          assert(
            negResult.violations.length >= 2 &&
              negResult.violations.some((v) => /script-src/i.test(`${v.violatedDirective} ${v.effectiveDirective}`)),
            `Expected >=2 script-src securitypolicyviolation events, got ${JSON.stringify(negResult.violations)}`
          );

          await negPage.waitForFunction(() => Boolean(window.__BENCH_RIGOROUS__));
          await negPage.evaluate(() => window.__BENCH_RIGOROUS__.resetState());
          return `PPR fresh nonces (${pprScripts1}/${pprScripts2} scripts 100%) + SSR fresh nonces (${ssrScripts1}/${ssrScripts2} scripts 100%) + Chromium 0 violations (hydration/clicks/action/soft-nav) + un-nonced inline blocked (${negResult.violations.length} violation) OK`;
        } finally {
          await negCtx.close();
        }
      })
    );

    // =========================================================================
    // Dinou-Core Exclusive Infrastructure Checks (#101–#105)
    // Only executed when --dinou-core=only or --dinou-core=all is passed
    // (or explicitly addressed via --checks=101-105). Never overwrites results/verify.json.
    // =========================================================================

    // Check 101 (Dinou-Core) — (Phase 3 — Stage 2): Distributed Storage (CloudflareKVStorage Per-Request Bindings & Multi-Pod RedisStorage)
    checks.push(
      await check("dinou-core-101-distributed-storage: built-in CloudflareKVStorage per-request IoContext isolation & multi-pod RedisStorage 3D consistency", async () => {
        if (!fw.id.startsWith("dinou")) {
          assert(
            false,
            "built-in distributed storage adapters (CloudflareKVStorage per-request bindings / multi-pod RedisStorage) not included in Next.js core — requires custom cacheHandlers / external adapters"
          );
        }

        const dinouCoreDir = resolveDinouCoreDir(fw.dir);
        const storageModUrl = pathToFileURL(path.join(dinouCoreDir, "storage-adapter.js")).href;
        const reqCtxModUrl = pathToFileURL(path.join(dinouCoreDir, "request-context.js")).href;
        const { CloudflareKVStorage, RedisStorage } = await import(storageModUrl);
        const { requestStorage } = await import(reqCtxModUrl);

        // 1. CloudflareKVStorage per-request binding isolation + >1024B metadata companion recovery + empty root "" key
        const kvBacking = new Map();
        let activeRequestId = 1;
        let req1TouchCountDuringReq2 = 0;
        const makeStrictKv = (ownerReqId) => ({
          async get(k) {
            if (activeRequestId !== ownerReqId) {
              req1TouchCountDuringReq2 += 1;
              throw new Error("Cannot perform I/O on behalf of a different request");
            }
            const entry = kvBacking.get(k);
            return entry ? entry.value : null;
          },
          async getWithMetadata(k) {
            if (activeRequestId !== ownerReqId) {
              req1TouchCountDuringReq2 += 1;
              throw new Error("Cannot perform I/O on behalf of a different request");
            }
            const entry = kvBacking.get(k);
            return entry ? { value: entry.value, metadata: entry.metadata } : { value: null, metadata: null };
          },
          async put(k, v, opts) {
            if (activeRequestId !== ownerReqId) {
              req1TouchCountDuringReq2 += 1;
              throw new Error("Cannot perform I/O on behalf of a different request");
            }
            if (opts?.metadata && Buffer.byteLength(JSON.stringify(opts.metadata)) > 1024) {
              throw new Error("KV metadata exceeds 1024 bytes limit");
            }
            kvBacking.set(k, { value: String(v), metadata: opts?.metadata ?? null });
          },
          async delete(k) {
            if (activeRequestId !== ownerReqId) {
              req1TouchCountDuringReq2 += 1;
              throw new Error("Cannot perform I/O on behalf of a different request");
            }
            kvBacking.delete(k);
          },
          async list({ prefix = "" } = {}) {
            if (activeRequestId !== ownerReqId) {
              req1TouchCountDuringReq2 += 1;
              throw new Error("Cannot perform I/O on behalf of a different request");
            }
            const keys = [...kvBacking.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name }));
            return { keys, list_complete: true };
          },
        });

        const req1Kv = makeStrictKv(1);
        const req2Kv = makeStrictKv(2);
        const cfStorage = new CloudflareKVStorage(req1Kv);

        // Request 1 populates root "", large-metadata layout (>1024B), and slot
        const largeMeta = { tags: ["cf-tag-1"], generatedAt: Date.now(), pad: "x".repeat(1200) };
        await requestStorage.run({ env: { DINOU_CACHE: req1Kv } }, async () => {
          await cfStorage.set("", "<html>root</html>", { tags: ["root-tag"] });
          await cfStorage.set("l1/shell.layout.own.json", '{"layout":1}', largeMeta);
          await cfStorage.set("slots/cf-slot/slot.json", '{"slot":1}', { tags: ["cf-slot-tag"] });
        });

        // Request 2 uses strictly req2Kv — touching req1Kv throws IoContext error!
        activeRequestId = 2;
        await requestStorage.run({ env: { DINOU_CACHE: req2Kv } }, async () => {
          const rootItem = await cfStorage.get("");
          assert(rootItem && rootItem.content === "<html>root</html>", "CF KV failed reading root '' key");
          const layoutItem = await cfStorage.get("l1/shell.layout.own.json");
          assert(layoutItem && layoutItem.content === '{"layout":1}', "CF KV failed reading layout fragment");
          assert(
            layoutItem.metadata && layoutItem.metadata.pad && layoutItem.metadata.pad.length === 1200,
            "CF KV lost >1024B companion metadata on recovery"
          );
          assert((await cfStorage.has("slots/cf-slot/slot.json")) === true, "CF KV has() returned false");
          await cfStorage.markTagInvalidatedAsync("cf-tag-1");
          assert((await cfStorage.getTagInvalidatedAtAsync("cf-tag-1")) > 0, "CF KV tag invalidation not persisted");
          await cfStorage.delete("slots/cf-slot/slot.json");
          assert((await cfStorage.isKeyDeleted("slots/cf-slot/slot.json")) === true, "CF KV distributed tombstone missing");
        });
        assert(req1TouchCountDuringReq2 === 0, `CloudflareKVStorage leaked ${req1TouchCountDuringReq2} call(s) to Request 1 KV binding`);

        // 2. Multi-pod RedisStorage 3D Cube consistency (independent podA & podB sharing Redis store)
        const redisMap = new Map();
        const sharedRedisClient = {
          async get(k) {
            return redisMap.has(k) ? redisMap.get(k) : null;
          },
          async set(k, v) {
            redisMap.set(k, String(v));
            return "OK";
          },
          async del(k) {
            return redisMap.delete(k) ? 1 : 0;
          },
          async exists(k) {
            return redisMap.has(k) ? 1 : 0;
          },
          async keys(pattern) {
            const prefix = pattern.endsWith("*") ? pattern.slice(0, -1) : pattern;
            return [...redisMap.keys()].filter((k) => k.startsWith(prefix));
          },
        };

        const podA = new RedisStorage(sharedRedisClient, "bench:cube63:");
        const podB = new RedisStorage(sharedRedisClient, "bench:cube63:");

        await podA.set("l1/shell.layout.own.json", '{"l1":1}', { tags: ["pod-l1"] });
        await podA.set("l1/l2/shell.layout.own.json", '{"l2":1}', { tags: ["pod-l2"] });
        await podA.set("l1/l2/shell.page.json", '{"page":1}', { tags: ["pod-page"] });
        await podA.set("slots/shared-slot/slot.json", '{"slot":1}', { tags: ["pod-shared-tag"] });

        assert((await podB.get("l1/shell.layout.own.json"))?.content === '{"l1":1}', "podB missed L1 fragment");
        assert((await podB.get("slots/shared-slot/slot.json"))?.content === '{"slot":1}', "podB missed shared slot");

        // Pod A deletes shared slot & invalidates shared tag -> Pod B observes remote tombstones & tag timestamp!
        await podA.delete("slots/shared-slot/slot.json");
        await podA.markTagInvalidatedAsync("pod-shared-tag");

        assert((await podB.isKeyDeleted("slots/shared-slot/slot.json")) === true, "podB missed remote slot.json tombstone");
        assert(
          (await podB.isKeyDeleted("slots/shared-slot/slot.metadata.json")) === true,
          "podB missed remote companion slot.metadata.json tombstone"
        );
        assert((await podB.get("slots/shared-slot/slot.json")) === null, "podB still read deleted slot");
        assert((await podB.getTagInvalidatedAtAsync("pod-shared-tag")) > 0, "podB missed remote tag invalidation timestamp");

        return "CloudflareKV per-request IoContext (0 leaks, >1024B metadata, root '') · Redis multi-pod tombstones & tag sync OK";
      }, { dinouCore: true })
    );

    // Check 102 (Dinou-Core) — (Phase 4 — Stage 2): Distributed DenoKVStorage Consistency (Cross-Isolate Tombstones, Tag Invalidations & >16KB Chunks)
    checks.push(
      await check("dinou-core-102-deno-kv-storage: built-in DenoKVStorage cross-isolate tombstones, tag sync & >16KB chunked payload lifecycle", async () => {
        if (!fw.id.startsWith("dinou")) {
          assert(
            false,
            "built-in distributed DenoKVStorage adapter not included in Next.js core — requires custom cacheHandlers / external adapters"
          );
        }

        const dinouCoreDir = resolveDinouCoreDir(fw.dir);
        const storageModUrl = pathToFileURL(path.join(dinouCoreDir, "storage-adapter.js")).href;
        const { DenoKVStorage } = await import(storageModUrl);

        // Faithful in-memory Deno KV mock supporting get, set, delete, atomic(), and async-iterable list({ prefix })
        const kvEntries = new Map();
        const keyToStr = (keyArr) => JSON.stringify(keyArr);
        const sharedDenoKv = {
          async get(keyArr) {
            const k = keyToStr(keyArr);
            return kvEntries.has(k) ? { key: keyArr, value: kvEntries.get(k) } : { key: keyArr, value: null };
          },
          async set(keyArr, value) {
            kvEntries.set(keyToStr(keyArr), value);
            return { ok: true };
          },
          async delete(keyArr) {
            kvEntries.delete(keyToStr(keyArr));
          },
          atomic() {
            const ops = [];
            const tx = {
              set(keyArr, value) {
                ops.push({ type: "set", keyArr, value });
                return tx;
              },
              delete(keyArr) {
                ops.push({ type: "delete", keyArr });
                return tx;
              },
              async commit() {
                for (const op of ops) {
                  if (op.type === "set") kvEntries.set(keyToStr(op.keyArr), op.value);
                  else kvEntries.delete(keyToStr(op.keyArr));
                }
                return { ok: true };
              },
            };
            return tx;
          },
          list({ prefix = [] } = {}) {
            const matches = [];
            for (const [kStr, value] of kvEntries.entries()) {
              const keyArr = JSON.parse(kStr);
              if (prefix.length <= keyArr.length && prefix.every((seg, i) => keyArr[i] === seg)) {
                matches.push({ key: keyArr, value });
              }
            }
            return {
              async *[Symbol.asyncIterator]() {
                for (const item of matches) yield item;
              },
            };
          },
        };

        const isolateA = new DenoKVStorage(sharedDenoKv);
        const isolateB = new DenoKVStorage(sharedDenoKv);

        // 1. Cross-isolate tombstones & distributed tag invalidations
        const slotKey = "slots/deno-kv-slot/slot.json";
        await isolateA.set(slotKey, '{"slot":"v1"}', { tags: ["deno-tag-1"], generatedAt: Date.now() });
        const initRead = await isolateB.get(slotKey);
        assert(initRead?.content === '{"slot":"v1"}', "Isolate B must read initial slot from shared Deno KV");

        await isolateA.markTagInvalidatedAsync("deno-tag-1");
        await isolateA.delete(slotKey);

        assert((await isolateB.isKeyDeleted(slotKey)) === true, "cold Isolate B must observe distributed tombstone");
        assert((await isolateB.getTagInvalidatedAtAsync("deno-tag-1")) > 0, "cold Isolate B must observe distributed tag invalidation");
        assert((await isolateB.get(slotKey)) === null, "deleted slot must not return stale data in Isolate B");

        const listedKeys = await isolateB.keys();
        assert(
          !listedKeys.some((k) => k.includes("tombstone") || k.includes("tag_inv")),
          `DenoKVStorage.keys() leaked internal bookkeeping keys: ${JSON.stringify(listedKeys)}`
        );

        // Fresh write clears tombstone on Isolate B
        await isolateA.set(slotKey, '{"slot":"v2"}', { tags: ["deno-tag-1"], generatedAt: Date.now() + 50 });
        assert((await isolateB.isKeyDeleted(slotKey)) === false, "fresh write must clear distributed tombstone");
        const freshRead = await isolateB.get(slotKey);
        assert(freshRead?.content === '{"slot":"v2"}', "Isolate B must see v2 after tombstone cleared");

        // 2. Chunked (>16KB KV_CHUNK_SIZE=16384) write, lossless read, smaller overwrite cleanup & delete
        const largeKey = "cube/l1/shell.layout.own.json";
        const largePayload = `{"shell":"${"X".repeat(22000)}"}`;
        await isolateA.set(largeKey, largePayload, { tags: ["deno-l1-tag"], generatedAt: Date.now() });

        const chunkKeysBefore = [...kvEntries.keys()].filter((k) => k.includes("dinou_cache_chunk") && k.includes(largeKey));
        assert(chunkKeysBefore.length >= 2, `expected >=2 KV chunks for >16KB payload (got ${chunkKeysBefore.length})`);

        const readLargeB = await isolateB.get(largeKey);
        assert(readLargeB?.content === largePayload, "Isolate B must reassemble >16KB chunked payload losslessly");
        assert(readLargeB?.metadata?.tags?.includes("deno-l1-tag"), "chunked payload metadata must survive round-trip");

        // Overwrite with <16KB payload -> orphan chunks must be cleaned up
        await isolateA.set(largeKey, '{"shell":"small-v2"}', { tags: ["deno-l1-tag"], generatedAt: Date.now() + 100 });
        const chunkKeysAfterShrink = [...kvEntries.keys()].filter((k) => k.includes("dinou_cache_chunk") && k.includes(largeKey));
        assert(chunkKeysAfterShrink.length === 0, `shrinking chunked payload left ${chunkKeysAfterShrink.length} orphan chunks`);
        assert((await isolateB.get(largeKey))?.content === '{"shell":"small-v2"}', "Isolate B must read shrunk payload cleanly");

        // Delete a chunked entry -> removes header + chunks + writes tombstone
        const delChunkKey = "cube/l1/chunk-del.html";
        await isolateA.set(delChunkKey, "H".repeat(22000), { tags: ["deno-del"] });
        await isolateA.delete(delChunkKey);
        const orphanDelChunks = [...kvEntries.keys()].filter((k) => k.includes("dinou_cache_chunk") && k.includes(delChunkKey));
        assert(orphanDelChunks.length === 0, `deleting chunked key left ${orphanDelChunks.length} orphan chunks`);
        assert((await isolateB.isKeyDeleted(delChunkKey)) === true, "deleting chunked key must leave distributed tombstone");

        // 3. Multi-isolate 3D cache consistency (L1 + L2 + Slot)
        await isolateA.set("cube/3d/l1/shell.layout.own.json", '{"l1":"v1"}', { tags: ["d3-l1"] });
        await isolateA.set("cube/3d/l1/l2/shell.layout.own.json", '{"l2":"v1"}', { tags: ["d3-l2"] });
        await isolateA.set("slots/d3-slot/slot.json", '{"slot":"v1"}', { tags: ["d3-slot"] });

        // Isolate A revalidates L1 + slot; leaves L2 frozen
        await isolateA.markTagInvalidatedAsync("d3-slot");
        await isolateA.set("cube/3d/l1/shell.layout.own.json", '{"l1":"v2"}', { tags: ["d3-l1"] });
        await isolateA.set("slots/d3-slot/slot.json", '{"slot":"v2"}', { tags: ["d3-slot"] });

        const coldIsolateC = new DenoKVStorage(sharedDenoKv);
        assert((await coldIsolateC.get("cube/3d/l1/shell.layout.own.json"))?.content === '{"l1":"v2"}', "cold Isolate C must read fresh L1 v2");
        assert((await coldIsolateC.get("slots/d3-slot/slot.json"))?.content === '{"slot":"v2"}', "cold Isolate C must read fresh slot v2");
        assert((await coldIsolateC.get("cube/3d/l1/l2/shell.layout.own.json"))?.content === '{"l2":"v1"}', "cold Isolate C must preserve frozen L2 v1");
        assert((await coldIsolateC.getTagInvalidatedAtAsync("d3-slot")) > 0, "cold Isolate C must observe d3-slot tag invalidation");

        return "DenoKV cross-isolate tombstones & tag sync OK · >16KB chunk write/shrink/delete cleanup OK · 3D multi-isolate consistent";
      }, { dinouCore: true })
    );

    // Check 103 (Dinou-Core) — (Phase 5 — Stage 2): Static Site Export (dinou export-static) Under Full 3D Cube Topologies
    checks.push(
      await check("dinou-core-103-static-export: dinou export-static with (group), [[...slug]], CacheSlot, zero-hole PPR, reset_layout & no_layout", async () => {
        if (!fw.id.startsWith("dinou")) {
          assert(
            false,
            "Next.js output:'export' is mutually exclusive with cacheComponents/PPR, Proxy, and Server Actions — cannot export static 3D Cube topologies alongside dynamic/PPR app routes"
          );
        }

        const outDir = path.join(cwd, "out");
        const exportScript = path.join(resolveDinouCoreDir(fw.dir), "export-static.js");
        let staticServer = null;
        const page = await browser.newPage();
        const guards = attachStrictPageGuards(page);
        try {
          // 1. Run export-static.js against existing .dinou/dist2 & .dinou/dist3
          const expRun = await runCommand({
            cwd,
            cmd: process.execPath,
            args: [exportScript],
            env: { ...process.env, NODE_ENV: "production", DINOU_BUILD_TOOL: "esbuild" },
            timeoutMs: 60_000,
          });
          assert(expRun.code === 0, `export-static.js failed (code=${expRun.code}): ${expRun.stderr || expRun.stdout}`);

          // 2. Artifact completeness & hygiene in out/
          const mustExist = [
            "rigorous/cube/static-export/a/index.html",
            "rigorous/cube/static-export/a/page.rsc",
            "rigorous/cube/static-export/(alpha)/layout.rsc",
            "rigorous/cube/static-export/b/index.html",
            "rigorous/cube/static-export/b/page.rsc",
            "rigorous/cube/static-export/(beta)/layout.rsc",
            "rigorous/cube/static-export/ca/index.html",
            "rigorous/cube/static-export/ca/page.rsc",
            "rigorous/cube/static-export/ca/[[...slug]]/layout.rsc",
            "rigorous/cube/static-export/ca/guide/index.html",
            "rigorous/cube/static-export/ca/guide/page.rsc",
            "rigorous/cube/static-export/ca/guide/layout.rsc",
            "rigorous/cube/static-export/ca/guide/intro/index.html",
            "rigorous/cube/static-export/ca/guide/intro/page.rsc",
            "rigorous/cube/static-export/ca/guide/intro/layout.rsc",
            "rigorous/cube/static-export/reset-branch/index.html",
            "rigorous/cube/static-export/reset-branch/layout.rsc",
            "rigorous/cube/static-export/no-layout-branch/index.html",
            "rigorous/cube/static-export/no-layout-branch/page.rsc",
          ];
          for (const rel of mustExist) {
            assert(existsSync(path.join(outDir, rel)), `Missing exported static file in out/: ${rel}`);
          }

          // Walk out/ to verify zero server-only internal files leaked
          const leaked = [];
          const walkOut = async (dir, rel = "") => {
            const entries = await readdir(dir, { withFileTypes: true });
            for (const e of entries) {
              const r = rel ? `${rel}/${e.name}` : e.name;
              if (e.isDirectory()) {
                if (e.name === "slots") {
                  leaked.push(r);
                  continue;
                }
                await walkOut(path.join(dir, e.name), r);
              } else if (
                e.name === "metadata.json" ||
                e.name === "layout.metadata.json" ||
                e.name === "slot.metadata.json" ||
                e.name === "shell.page.json" ||
                e.name === "shell.layout.json" ||
                e.name === "shell.layout.own.json" ||
                e.name === "shell.layout.own._old.json" ||
                e.name === "shell.layout._old.json" ||
                e.name === "slot.json"
              ) {
                leaked.push(r);
              }
            }
          };
          await walkOut(outDir);
          assert(leaked.length === 0, `Server-only internal artifacts leaked into out/: ${leaked.slice(0, 5).join(", ")}`);

          // 3. Boot a dumb zero-logic static file HTTP server over out/ (ephemeral port)
          const mimeTypes = {
            ".html": "text/html; charset=utf-8",
            ".js": "application/javascript; charset=utf-8",
            ".mjs": "application/javascript; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".rsc": "text/x-component; charset=utf-8",
            ".json": "application/json; charset=utf-8",
            ".svg": "image/svg+xml",
            ".png": "image/png",
          };
          const static404s = [];
          staticServer = http.createServer(async (req, res) => {
            try {
              const u = new URL(req.url || "/", "http://127.0.0.1");
              const decodedPath = decodeURIComponent(u.pathname).replace(/^\/+/, "");
              let target = path.join(outDir, decodedPath);
              if (!target.startsWith(outDir)) {
                res.statusCode = 403;
                res.end("Forbidden");
                return;
              }
              if (existsSync(target) && (await readdir(target).then(() => true).catch(() => false))) {
                target = path.join(target, "index.html");
              } else if (!existsSync(target) && existsSync(path.join(target, "index.html"))) {
                target = path.join(target, "index.html");
              }
              if (!existsSync(target)) {
                static404s.push(u.pathname);
                res.statusCode = 404;
                res.end("Not Found");
                return;
              }
              const ext = path.extname(target).toLowerCase();
              res.statusCode = 200;
              res.setHeader("Content-Type", mimeTypes[ext] || "application/octet-stream");
              res.end(await readFile(target));
            } catch (err) {
              res.statusCode = 500;
              res.end(String(err));
            }
          });
          await new Promise((resolve) => staticServer.listen(0, "127.0.0.1", resolve));
          const { port } = staticServer.address();
          const staticBase = `http://127.0.0.1:${port}`;

          // 4. Browser E2E soft-nav across (alpha)/a -> (beta)/b -> ca(0/1/2) -> reset -> no_layout -> (alpha)/a
          await page.goto(`${staticBase}/rigorous/cube/static-export/a`, { waitUntil: "networkidle" });
          const isStaticFlag = await page.evaluate(() => window.__DINOU_STATIC_EXPORT__ === true);
          assert(isStaticFlag, "window.__DINOU_STATIC_EXPORT__ must be true in exported HTML");
          await waitForText(page, "#cube-se-outer-shell-seq", "100");
          await waitForText(page, "#cube-se-outer-slot-seq", "100");
          await waitForText(page, "#cube-se-alpha-slot-seq", "100");
          await page.waitForSelector("#cube-se-page-a", { timeout: 10_000 });

          await page.click("#se-outer-btn");
          await waitForText(page, "#se-outer-count", "1");
          const outerMount = await readText(page, "#se-outer-mount");

          // Soft-nav to sibling route group (beta)/b — outer probe must survive!
          await page.click("#link-se-beta");
          await page.waitForSelector("#cube-se-page-b", { timeout: 10_000 });
          await waitForText(page, "#cube-se-beta-slot-seq", "100");
          assert((await readText(page, "#se-outer-mount")) === outerMount, "outer mount must persist (alpha)->(beta) on static export");
          assert((await readText(page, "#se-outer-count")) === "1", "outer state must persist (alpha)->(beta) on static export");

          // Soft-nav across [[...slug]] 0, 1, 2 segments
          await page.click("#link-se-ca0");
          await waitForText(page, "#cube-se-ca-slug", "root");
          await waitForText(page, "#cube-se-ca-page-slug", "root");
          assert((await readText(page, "#se-outer-mount")) === outerMount, "outer mount must persist to ca 0-seg");

          await page.click("#link-se-ca1");
          await waitForText(page, "#cube-se-ca-slug", "guide");
          await waitForText(page, "#cube-se-ca-page-slug", "guide");
          assert((await readText(page, "#se-outer-mount")) === outerMount, "outer mount must persist to ca 1-seg");

          await page.click("#link-se-ca2");
          await waitForText(page, "#cube-se-ca-slug", "guide/intro");
          await waitForText(page, "#cube-se-ca-page-slug", "guide/intro");
          assert((await readText(page, "#se-outer-mount")) === outerMount, "outer mount must persist to ca 2-seg");

          // Soft-nav to reset_layout -> no_layout -> back to (alpha)/a
          await page.click("#link-se-reset");
          await page.waitForSelector("#cube-se-reset-page", { timeout: 10_000 });
          await page.click("#link-se-reset-to-nolayout");
          await page.waitForSelector("#cube-se-nolayout-page", { timeout: 10_000 });
          await page.click("#link-se-nolayout-to-alpha");
          await page.waitForSelector("#cube-se-page-a", { timeout: 10_000 });
          await waitForText(page, "#cube-se-alpha-slot-seq", "100");

          assert(static404s.length === 0, `Static export soft-nav hit 404 on dumb server: ${static404s.join(", ")}`);
          guards.assertClean("cube-74-static-export");

          return "export-static 0 leaked internals · dumb static server 0 404s · (alpha)<->(beta)<->[[...slug]](0/1/2)<->reset<->no_layout · outer state preserved · 0 errors";
        } finally {
          await page.close();
          if (staticServer) {
            await new Promise((r) => staticServer.close(r));
          }
          await rm(outDir, { recursive: true, force: true });
        }
      }, { dinouCore: true })
    );

    // Check 104 (Dinou-Core) — (Phase 5 — Stage 6): Standalone Compiled Single-File Binaries (Node × Bun × Deno) Under Full 3D Cube Topologies
    checks.push(
      await check("dinou-core-104-compiled-binaries: standalone single-file executables (Node/Bun/Deno compile) serving embedded 3D Cube topologies", async () => {
        if (!fw.id.startsWith("dinou")) {
          assert(
            false,
            "single-file standalone binary compilation (Node/Bun/Deno compile with embedded 3D Cube assets) is not built into Next.js core"
          );
        }

        const isWin = process.platform === "win32";
        const ext = isWin ? ".exe" : "";
        const distDir = path.join(cwd, "dist");
        const dinouRoot = path.dirname(resolveDinouCoreDir(fw.dir));
        const tempWorkDir = await mkdtemp(path.join(os.tmpdir(), "dinou-bench-bin-"));
        const binSpecs = [
          {
            label: "node-compile",
            prepare: null, // .dinou/node/server.mjs already compiled by build!
            compileCmd: "bun",
            compileArgs: ["build", "--compile", ".dinou/node/server.mjs", "--outfile", `dist/bench-node${ext}`],
            binPath: path.join(distDir, `bench-node${ext}`),
            port: 3181,
          },
          {
            label: "bun-compile",
            prepare: { cmd: process.execPath, args: [path.join(dinouRoot, "bun", "build.js")] },
            compileCmd: "bun",
            compileArgs: ["build", "--compile", ".dinou/bun/server.js", "--outfile", `dist/bench-bun${ext}`],
            binPath: path.join(distDir, `bench-bun${ext}`),
            port: 3182,
          },
          {
            label: "deno-compile",
            prepare: { cmd: process.execPath, args: [path.join(dinouRoot, "deno", "build.js")] },
            compileCmd: "deno",
            compileArgs: [
              "compile",
              "--unstable-kv",
              "--no-check",
              "--no-config",
              "--allow-net",
              "--allow-read",
              "--allow-write",
              "--allow-env",
              "--allow-sys",
              "--output",
              `dist/bench-deno${ext}`,
              ".dinou/deno/main.js",
            ],
            binPath: path.join(distDir, `bench-deno${ext}`),
            port: 3183,
          },
        ];

        const verifiedLabels = [];
        try {
          for (const spec of binSpecs) {
            if (spec.prepare) {
              const prep = await runCommand({
                cwd,
                cmd: spec.prepare.cmd,
                args: spec.prepare.args,
                env: { ...process.env, NODE_ENV: "production", DINOU_BUILD_TOOL: "esbuild" },
                timeoutMs: 180_000,
              });
              assert(prep.code === 0, `[${spec.label}] build prep failed (code=${prep.code}): ${(prep.stderr || prep.stdout).slice(-1000)}`);
            }

            const comp = await runCommand({
              cwd,
              cmd: spec.compileCmd,
              args: spec.compileArgs,
              env: { ...process.env, NODE_ENV: "production" },
              timeoutMs: 180_000,
            });
            assert(comp.code === 0, `[${spec.label}] compile failed (code=${comp.code}): ${(comp.stderr || comp.stdout).slice(-1000)}`);
            assert(existsSync(spec.binPath), `[${spec.label}] expected binary missing at ${spec.binPath}`);

            // Boot standalone binary from an EMPTY temp directory so it MUST serve embedded .dinou/dist2 assets!
            const binCwd = await mkdtemp(path.join(tempWorkDir, `${spec.label}-`));
            const binServer = await startServer({
              cwd: binCwd,
              cmd: spec.binPath,
              args: [],
              port: spec.port,
              readyPath: "/",
              timeoutMs: 45_000,
            });
            try {
              const binBase = binServer.url;
              // 1. Asymmetric 3D Triple Synergy (SSR + layout RSC + page RSC)
              const asymHtml = await timedFetch(`${binBase}/rigorous/cube/triple-asym/dyn-l2/l3`);
              assert(asymHtml.status === 200 && asymHtml.body.includes("cube-ta-l1-shell-seq"), `[${spec.label}] triple-asym SSR failed (${asymHtml.status})`);
              const asymLay = await timedFetch(`${binBase}/____rsc_layout____/rigorous/cube/triple-asym/dyn-l2/l3`);
              assert(asymLay.status === 200 && asymLay.body.length > 50, `[${spec.label}] triple-asym layout RSC failed (${asymLay.status})`);
              const asymPage = await timedFetch(`${binBase}/____rsc_page____/rigorous/cube/triple-asym/dyn-l2/l3`);
              assert(asymPage.status === 200 && asymPage.body.length > 50, `[${spec.label}] triple-asym page RSC failed (${asymPage.status})`);

              // 2. Sibling Route Groups (alpha)/(beta)
              const grpA = await timedFetch(`${binBase}/rigorous/cube/group-collision/promo`);
              const grpB = await timedFetch(`${binBase}/rigorous/cube/group-collision/settings`);
              assert(grpA.status === 200 && grpA.body.includes('data-group="alpha"'), `[${spec.label}] group (alpha) failed (${grpA.status})`);
              assert(grpB.status === 200 && grpB.body.includes('data-group="beta"'), `[${spec.label}] group (beta) failed (${grpB.status})`);

              // 3. Optional Catch-All Cold On-Demand ISG (0 & 2 segments)
              const ca0 = await timedFetch(`${binBase}/rigorous/cube/catchall-isg`);
              const ca2 = await timedFetch(`${binBase}/rigorous/cube/catchall-isg/docs/v2`);
              assert(ca0.status === 200 && ca0.body.includes("root"), `[${spec.label}] catchall 0-seg failed (${ca0.status})`);
              assert(ca2.status === 200 && ca2.body.includes("docs/v2"), `[${spec.label}] catchall 2-seg failed (${ca2.status})`);

              // 4. Live <DinouCacheSlot> endpoint & embedded Server Function route
              const slotRes = await timedFetch(`${binBase}/____rsc_slot____/cube-ta-l1-slot?fresh=true`);
              assert(slotRes.status === 200 && slotRes.body.length > 20, `[${spec.label}] /____rsc_slot____ failed (${slotRes.status})`);
              const sfRes = await timedFetch(`${binBase}/rigorous/cube/sf-in-cube`);
              assert(sfRes.status === 200 && sfRes.body.includes("cube-sf-l1-shell-seq"), `[${spec.label}] sf-in-cube failed (${sfRes.status})`);

              verifiedLabels.push(spec.label);
            } finally {
              await binServer.stop();
            }
          }
          return `3/3 compiled standalone binaries (${verifiedLabels.join(" + ")}) booted from empty cwd & passed all embedded 3D Cube probes`;
        } finally {
          for (const spec of binSpecs) {
            await rm(spec.binPath, { force: true }).catch(() => {});
          }
          await rm(tempWorkDir, { recursive: true, force: true }).catch(() => {});
        }
      }, { dinouCore: true })
    );

    // Check 105 (Dinou-Core) — (Series Z Tanda Z-C — #Z8 Dinou-Core): Remote Storage Outage, Timeout & Fault-Tolerance Resilience
    checks.push(
      await check("dinou-core-105-storage-fault-tolerance: RedisStorage, CloudflareKVStorage & DenoKVStorage timeout guards, ECONNREFUSED live SSR fallback & flap recovery", async () => {
        if (!fw.id.startsWith("dinou")) {
          assert(
            false,
            "built-in distributed storage adapters with per-operation timeout guards (RedisStorage, CloudflareKVStorage, DenoKVStorage) are not included in Next.js core — requires custom cacheHandlers"
          );
        }

        const dinouCoreDir = resolveDinouCoreDir(fw.dir);
        const storageUrl = pathToFileURL(path.join(dinouCoreDir, "storage-adapter.js")).href;
        const serverBundleUrl = pathToFileURL(path.join(cwd, ".dinou", "node", "server.mjs")).href;

        const faultScript = `
          import {
            RedisStorage,
            CloudflareKVStorage,
            DenoKVStorage,
            setStorageAdapter,
          } from ${JSON.stringify(storageUrl)};

          let unhandled = [];
          process.on("unhandledRejection", (r) => unhandled.push(String(r)));
          process.on("uncaughtException", (e) => unhandled.push(String(e)));

          const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
          const stall = () => sleep(5000);
          const hardErr = () => Promise.reject(Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:6379"), { code: "ECONNREFUSED" }));

          // 1. Bounded latency under 5000ms stalled remote sockets (configured timeoutMs=120)
          const stalledAdapters = [
            ["RedisStorage", new RedisStorage({ get: stall, set: stall, del: stall, exists: stall, keys: stall }, { prefix: "z98:", timeoutMs: 120, hydrateFromDisk: false })],
            ["CloudflareKVStorage", new CloudflareKVStorage({ get: stall, getWithMetadata: stall, put: stall, delete: stall, list: stall }, { timeoutMs: 120, hydrateFromDisk: false })],
            ["DenoKVStorage", new DenoKVStorage({ get: stall, set: stall, delete: stall, list: () => ({ [Symbol.asyncIterator]: () => ({ next: stall }) }), atomic: () => ({ set() { return this; }, delete() { return this; }, commit: stall }) }, { timeoutMs: 120, hydrateFromDisk: false })],
          ];

          for (const [name, adapter] of stalledAdapters) {
            const t0 = Date.now();
            const v = await adapter.get("rigorous/z/soak/stalled/index.html").catch(() => null);
            const h = await adapter.has("rigorous/z/soak/stalled/index.html").catch(() => false);
            await adapter.set("rigorous/z/soak/stalled/index.html", "<html>hi</html>").catch(() => {});
            const elapsed = Date.now() - t0;
            if (elapsed > 1500) {
              throw new Error(name + " stalled beyond bounded timeout: elapsed=" + elapsed + "ms");
            }
            if (v !== null && v !== undefined) {
              throw new Error(name + " stalled get returned unexpected value: " + JSON.stringify(v));
            }
            if (h !== false) {
              throw new Error(name + " stalled has returned true");
            }
          }

          // 2. Intermittent flap (hard ECONNREFUSED -> healthy recovery) without poisoning _deletedKeys / tags
          const makeFlappyRedis = () => {
            const store = new Map();
            let fail = true;
            const client = {
              async get(k) { if (fail) return hardErr(); return store.has(k) ? store.get(k) : null; },
              async set(k, v) { if (fail) return hardErr(); store.set(k, String(v)); return "OK"; },
              async del(k) { if (fail) return hardErr(); return store.delete(k) ? 1 : 0; },
              async exists(k) { if (fail) return hardErr(); return store.has(k) ? 1 : 0; },
              async keys(pat) {
                if (fail) return hardErr();
                const pfx = pat.endsWith("*") ? pat.slice(0, -1) : pat;
                return Array.from(store.keys()).filter((k) => k.startsWith(pfx));
              },
            };
            return { adapter: new RedisStorage(client, { prefix: "z98flap:", timeoutMs: 200, hydrateFromDisk: false }), setFail: (b) => { fail = b; } };
          };

          const makeFlappyCf = () => {
            const store = new Map();
            let fail = true;
            const kv = {
              async get(k) { if (fail) return hardErr(); return store.has(k) ? store.get(k).value : null; },
              async getWithMetadata(k) { if (fail) return hardErr(); const e = store.get(k); return e ? { value: e.value, metadata: e.metadata } : { value: null, metadata: null }; },
              async put(k, v, o) { if (fail) return hardErr(); store.set(k, { value: v, metadata: o?.metadata ?? null }); },
              async delete(k) { if (fail) return hardErr(); store.delete(k); },
              async list(o = {}) {
                if (fail) return hardErr();
                const pfx = o?.prefix || "";
                return { keys: Array.from(store.entries()).filter(([k]) => !pfx || k.startsWith(pfx)).map(([name, e]) => ({ name, metadata: e.metadata })), list_complete: true };
              },
            };
            return { adapter: new CloudflareKVStorage(kv, { timeoutMs: 200, hydrateFromDisk: false }), setFail: (b) => { fail = b; } };
          };

          for (const [name, factory] of [["RedisFlap", makeFlappyRedis], ["CloudflareFlap", makeFlappyCf]]) {
            const { adapter, setFail } = factory();
            // Faulty phase
            await adapter.set("z98/page/index.html", "bad").catch(() => {});
            await adapter.delete("z98/page/index.html").catch(() => {});
            await adapter.get("z98/page/index.html").catch(() => null);
            // Recovery phase
            setFail(false);
            await adapter.set("z98/page/index.html", "<html>recovered-ok</html>");
            const got = await adapter.get("z98/page/index.html");
            if (!got || !String(got.content ?? got).includes("recovered-ok")) {
              throw new Error(name + " failed clean recovery after outage: got=" + JSON.stringify(got));
            }
            await adapter.delete("z98/page/index.html");
            const afterDel = await adapter.get("z98/page/index.html");
            if (afterDel !== null && afterDel !== undefined) {
              throw new Error(name + " delete failed after recovery: got=" + JSON.stringify(afterDel));
            }
          }

          // 3. Live Dinou SSR + /____rsc_page____ degradation to 200 OK while active storage throws ECONNREFUSED
          const serverMod = await import(${JSON.stringify(serverBundleUrl)});
          const brokenRedis = new RedisStorage(
            { get: hardErr, set: hardErr, del: hardErr, exists: hardErr, keys: hardErr },
            { prefix: "z98live:", timeoutMs: 150, hydrateFromDisk: false }
          );
          setStorageAdapter(brokenRedis);

          const liveSsrRes = await serverMod.fetch(new Request("http://127.0.0.1:3198/rigorous/z/soak/outage-1"));
          const liveSsrBody = await liveSsrRes.text();
          if (liveSsrRes.status !== 200 || !liveSsrBody.includes("SOAK:outage-1")) {
            throw new Error("Live SSR under ECONNREFUSED failed: status=" + liveSsrRes.status);
          }
          const livePprRes = await serverMod.fetch(new Request("http://127.0.0.1:3198/rigorous/z/ops-stream"));
          const livePprBody = await livePprRes.text();
          if (livePprRes.status !== 200 || !livePprBody.includes("Z99_SLOW_HOLE_DONE")) {
            throw new Error("Live PPR under ECONNREFUSED failed: status=" + livePprRes.status);
          }

          await sleep(80);
          if (unhandled.length > 0) {
            throw new Error("Unhandled rejections/exceptions under storage outage: " + unhandled.join(" | "));
          }
          console.log("Z98_STORAGE_FAULT_OK");
        `;

        const tmpScriptPath = path.join(os.tmpdir(), `dinou-z98-fault-${Date.now()}.mjs`);
        await writeFile(tmpScriptPath, faultScript, "utf8");
        try {
          const res = await runCommand({
            cwd,
            cmd: process.execPath,
            args: [tmpScriptPath],
            env: { NODE_ENV: "production" },
            timeoutMs: 30_000,
          });
          assert(
            res.code === 0 && res.stdout.includes("Z98_STORAGE_FAULT_OK"),
            `Storage fault-tolerance check failed (code=${res.code}): ${res.stderr || res.stdout}`
          );
        } finally {
          await rm(tmpScriptPath, { force: true }).catch(() => {});
        }

        return "RedisStorage + CloudflareKVStorage + DenoKVStorage 120ms timeout guards + intermittent flap recovery + live SSR/PPR 200 OK degradation under ECONNREFUSED (0 unhandledRejection) OK";
      }, { dinouCore: true })
    );
    } finally {
      await browser.close();
    }

    await server.stop();

    lastPprFirst = pprFirst;
    lastPprTotal = pprTotal;
    const executedChecks = checks.filter((c) => !c.skipped);
    if (isFilteredRun && executedChecks.length === 0) {
      throw new Error(
        `No checks matched filter (${filterSummary}) — available checks: 1..${currentCheckIndex}`
      );
    }
    allRunChecks.push(executedChecks);

    const runPassed = executedChecks.filter((c) => c.ok).length;
    if (totalRuns > 1) {
      console.log(`Run ${runIdx}/${totalRuns}: ${runPassed}/${executedChecks.length} checks OK`);
      for (const c of executedChecks) {
        if (!c.ok) {
          console.log(`  ✗ [Run ${runIdx}] #${c.index} ${c.name} — ${c.detail}`);
        }
      }
    }
  }
  } finally {
    await restoreCleanSnapshot(fw, cwd);
    await removeCleanSnapshot(fw, cwd);
  }

  const checkCount = allRunChecks[0]?.length ?? 0;
  const aggregatedChecks = [];
  const checkIndices = [];
  for (let idx = 0; idx < checkCount; idx += 1) {
    const samples = allRunChecks.map((run) => run[idx]);
    const name = samples[0].name;
    const passedRuns = samples.filter((s) => s.ok).length;
    const failedRuns = totalRuns - passedRuns;
    const ok = passedRuns === totalRuns;
    const flaky = passedRuns > 0 && passedRuns < totalRuns;
    const avgMs = Math.round(samples.reduce((acc, s) => acc + s.ms, 0) / totalRuns);
    const firstFail = samples.find((s) => !s.ok);
    const lastSample = samples[samples.length - 1];
    let detail = firstFail ? firstFail.detail : lastSample.detail;
    if (totalRuns > 1) {
      const statusTag = ok
        ? `${passedRuns}/${totalRuns} PASS`
        : flaky
          ? `${passedRuns}/${totalRuns} FLAKY (${failedRuns} Fail of ${totalRuns} execs)`
          : `${passedRuns}/${totalRuns} PASS (${failedRuns}/${totalRuns} FAIL)`;
      detail = `[${statusTag}] ${detail}`;
    }
    checkIndices.push(samples[0].index);
    aggregatedChecks.push({
      name,
      ok,
      flaky,
      passedRuns,
      failedRuns,
      totalRuns,
      ms: avgMs,
      detail,
    });
  }

  const passed = aggregatedChecks.filter((c) => c.ok).length;
  const flakyCount = aggregatedChecks.filter((c) => c.flaky).length;
  console.log(
    `\n${passed}/${aggregatedChecks.length} checks OK${
      isFilteredRun ? ` (filtered: ${filterSummary} of ${currentCheckIndex})` : ""
    }${
      totalRuns > 1 ? ` across ${totalRuns} runs (flaky=${flakyCount})` : ""
    }`
  );
  for (let i = 0; i < aggregatedChecks.length; i += 1) {
    const c = aggregatedChecks[i];
    const sym = c.ok ? "✓" : c.flaky ? "⚠" : "✗";
    console.log(`  ${sym} #${checkIndices[i]} ${c.name}${c.detail ? ` — ${c.detail}` : ""}`);
  }

  results.push({
    framework: fw.id,
    version: fw.version,
    at: new Date().toISOString(),
    runs: totalRuns,
    passed,
    flaky: flakyCount,
    total: aggregatedChecks.length,
    checks: aggregatedChecks,
    ppr: { shellMs: round(lastPprFirst, 2), totalMs: round(lastPprTotal, 2) },
  });

  if (!isFilteredRun) {
    // Persist incrementally after each framework finishes its runs.
    const validFrameworkIds = new Set(allFrameworks.map((f) => f.id));
    const previousVerify = (await readJson(path.join(ROOT, "results", "verify.json"), [])) ?? [];
    const mergedVerify = [
      ...previousVerify.filter(
        (p) => validFrameworkIds.has(p.framework) && !results.some((r) => r.framework === p.framework)
      ),
      ...results,
    ];
    await writeJson(
      path.join(ROOT, "results", "verify.json"),
      mergedVerify.sort((a, b) => a.framework.localeCompare(b.framework))
    );
  }
}

const allPassed = results.every((r) => r.passed === r.total);
console.log(
  `\n${allPassed ? "VERIFY OK" : "VERIFY FAILED"} — ${
    isFilteredRun
      ? `non-default run (${filterSummary}), results/verify.json left untouched`
      : "results in results/verify.json"
  }`
);
if (!allPassed) process.exitCode = 1;
