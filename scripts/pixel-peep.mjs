#!/usr/bin/env node
/**
 * Deterministic State -> Render Pixel-Peep Pipeline for Architectural Gym Atlas.
 *
 * Drives `/lab/render-probe` in headless Chromium (Playwright when installed,
 * or `agent-browser` CLI automatically) across a fixed 12-shot manifest:
 *   - 8 Macro plates (GF/B1/L1 Print, Blueprint + overlays, Greyscale, All Floors, 3D Cutaway)
 *   - 4 Native 2.4x-3.4x pixel-peep loupes (Rack+Heat, Pool+Sauna, Exterior Tree/Car, 3D Actors)
 *
 * Outputs lossless PNGs, a stitched 4x3 contact sheet, pure-Node visual metrics
 * (`metrics.json`), Markdown critic scorecard (`summary.md`), HTML review board
 * (`report.html`), and optional before/after amplified pixel diff heatmaps.
 *
 * Usage:
 *   pnpm run pixel-peep -- --out temp/peep-baseline
 *   pnpm run pixel-peep -- --out temp/peep-exp1 --compare temp/peep-baseline --label "35deg-shadows"
 *   pnpm run pixel-peep -- --out temp/peep-check --verify-determinism --url http://127.0.0.1:3043
 */

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  analyzeImage,
  compareImages,
  composeContactSheet,
  decodePng,
  encodePng,
} from './lib/png-metrics.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const STANDARD_SHOTS = [
  {
    id: '01-plan-gf-print',
    group: 'macro',
    title: 'GF Strength Hall · Architectural Print',
    query: 'preset=preset-foundry-london&view=plan&floor=gf&theme=print&heatmap=tonnage&station=foundry-rack-1&t=0',
  },
  {
    id: '02-plan-b1-pool',
    group: 'macro',
    title: 'B1 Lap Pool, Cedar Sauna & Changing',
    query: 'preset=preset-foundry-london&view=plan&floor=b1&theme=print&heatmap=tonnage&station=foundry-pool-1&t=0',
  },
  {
    id: '03-plan-l1-mezz',
    group: 'macro',
    title: 'L1 Cardio Mezzanine & Atrium Void',
    query: 'preset=preset-foundry-london&view=plan&floor=l1&theme=print&heatmap=tonnage&station=foundry-tread-1&t=0',
  },
  {
    id: '04-plan-gf-blueprint',
    group: 'macro',
    title: 'GF Dark Blueprint + Desire Paths & Muscle Map',
    query: 'preset=preset-foundry-london&view=plan&floor=gf&theme=blueprint&heatmap=tonnage&overlays=desire,muscle,superset&t=0',
  },
  {
    id: '05-plan-gf-greyscale',
    group: 'macro',
    title: 'GF Value & Contrast Greyscale Check',
    query: 'preset=preset-foundry-london&view=plan&floor=gf&theme=print&heatmap=tonnage&overlays=greyscale&t=0',
  },
  {
    id: '06-plan-all-floors',
    group: 'macro',
    title: '3-Floor Stacked Architectural Sheet',
    query: 'preset=preset-foundry-london&view=plan&floor=all&theme=print&heatmap=tonnage&t=0',
  },
  {
    id: '07-cutaway-club',
    group: 'macro',
    title: '3D Cutaway · Club Sim (Baseline)',
    query: 'preset=preset-foundry-london&view=cutaway&floor=gf&direction=club&heatmap=tonnage&station=foundry-rack-1&t=0',
  },
  {
    id: '08-cutaway-inkprint',
    group: 'macro',
    title: '3D Cutaway · Ink Print',
    query: 'preset=preset-foundry-london&view=cutaway&floor=gf&direction=print&heatmap=tonnage&station=foundry-rack-1&t=0',
  },
  {
    id: '09-peep-rack-heat',
    group: 'loupe',
    title: 'Loupe 3.4× · Oak Rack #1, Plates & Heat Bloom',
    query: 'preset=preset-foundry-london&view=plan&floor=gf&theme=print&heatmap=tonnage&focus=rack-1&zoom=3.4&station=foundry-rack-1&t=0',
  },
  {
    id: '10-peep-pool-sauna',
    group: 'loupe',
    title: 'Loupe 3.0× · Pool Edge, Sauna Slats & Showers',
    query: 'preset=preset-foundry-london&view=plan&floor=b1&theme=print&heatmap=tonnage&focus=sauna&zoom=3.0&t=0',
  },
  {
    id: '11-peep-exterior-site',
    group: 'loupe',
    title: 'Loupe 3.2× · Exterior Tree Canopy, Car & Curb',
    query: 'preset=preset-foundry-london&view=plan&floor=gf&theme=print&heatmap=off&focus=exterior-tree&zoom=3.2&t=0',
  },
  {
    id: '12-peep-cutaway-detail',
    group: 'loupe',
    title: 'Loupe 2.4× · 3D Cutaway Actors, Racks & Trees',
    query: 'preset=preset-foundry-london&view=cutaway&floor=gf&direction=club&heatmap=tonnage&focus=rack-1&zoom=2.4&t=0',
  },
];

function parseArgs(argv) {
  const opts = {
    outDir: path.join(ROOT, 'temp', 'pixel-peep'),
    compareDir: null,
    url: null,
    label: 'experiment',
    width: 1200,
    height: 760,
    dpr: 1,
    only: null,
    verifyDeterminism: false,
    driver: 'auto',
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--') continue;
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--out' && argv[i + 1]) opts.outDir = path.resolve(argv[++i]);
    else if (a === '--compare' && argv[i + 1]) opts.compareDir = path.resolve(argv[++i]);
    else if (a === '--url' && argv[i + 1]) opts.url = argv[++i].replace(/\/$/, '');
    else if (a === '--label' && argv[i + 1]) opts.label = argv[++i];
    else if (a === '--width' && argv[i + 1]) opts.width = Number(argv[++i]);
    else if (a === '--height' && argv[i + 1]) opts.height = Number(argv[++i]);
    else if (a === '--dpr' && argv[i + 1]) opts.dpr = Number(argv[++i]);
    else if (a === '--only' && argv[i + 1]) opts.only = new Set(argv[++i].split(',').map((s) => s.trim()));
    else if (a === '--driver' && argv[i + 1]) opts.driver = argv[++i];
    else if (a === '--verify-determinism') opts.verifyDeterminism = true;
    else throw new Error(`Unknown or incomplete argument: ${a}`);
  }
  return opts;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 3049;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHealth(baseUrl, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // Wait for boot
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/api/health`);
}

function startLocalServer(port) {
  const hasBuild = existsSync(path.join(ROOT, '.next', 'BUILD_ID'));
  const cmd = hasBuild ? ['next', 'start', '-p', String(port)] : ['next', 'dev', '-p', String(port)];
  const child = spawn('pnpm', ['exec', ...cmd], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, NODE_ENV: hasBuild ? 'production' : 'development' },
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });
  return {
    child,
    mode: hasBuild ? 'next start' : 'next dev',
    stop: () => {
      if (!child.killed) child.kill('SIGTERM');
    },
    getStderr: () => stderr,
  };
}

async function tryLoadPlaywright() {
  const candidates = ['playwright', 'playwright-core'];
  if (process.env.PLAYWRIGHT_MODULE_PATH) {
    candidates.unshift(pathToFileURL(process.env.PLAYWRIGHT_MODULE_PATH).href);
  }

  // Auto-discover mise/global playwright installs (e.g. dev-linux ~/.local/share/mise/installs/playwright)
  const whichPw = spawnSync('mise', ['which', 'playwright'], { encoding: 'utf8' });
  if (whichPw.status === 0 && whichPw.stdout.trim()) {
    const binDir = path.dirname(whichPw.stdout.trim());
    for (const rel of ['../playwright/index.mjs', '../playwright/index.js', '../playwright-core/index.mjs']) {
      const resolved = path.resolve(binDir, rel);
      if (existsSync(resolved)) {
        candidates.push(pathToFileURL(resolved).href);
      }
    }
  }

  for (const mod of candidates) {
    try {
      const loaded = await import(mod);
      if (loaded.chromium) return loaded;
      if (loaded.default?.chromium) return loaded.default;
    } catch {
      // Not installed at this location
    }
  }
  return null;
}

function hasAgentBrowser() {
  const res = spawnSync('agent-browser', ['--version'], { stdio: 'ignore' });
  return res.status === 0;
}

function runAgentBrowser(args, session) {
  const res = spawnSync('agent-browser', args, {
    encoding: 'utf8',
    env: { ...process.env, AGENT_BROWSER_SESSION: session },
  });
  if (res.status !== 0) {
    throw new Error(`agent-browser ${args[0]} failed: ${res.stderr || res.stdout}`);
  }
  return res.stdout.trim();
}

async function captureWithPlaywright(playwright, baseUrl, shots, shotsDir, opts) {
  const browser = await playwright.chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: opts.width, height: opts.height },
    deviceScaleFactor: opts.dpr,
  });

  const results = [];
  try {
    const firstQuery = `${shots[0].query}&width=${opts.width}&height=${opts.height}&dpr=${opts.dpr}`;
    await page.goto(`${baseUrl}/lab/render-probe?${firstQuery}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__PIXEL_PEEP__?.ready), null, { timeout: 15000 });

    for (const shot of shots) {
      const fullQuery = `${shot.query}&width=${opts.width}&height=${opts.height}&dpr=${opts.dpr}`;
      const meta = await page.evaluate((qs) => window.__PIXEL_PEEP__.renderQuery(qs), fullQuery);
      const dataUrl = await page.evaluate(() => window.__PIXEL_PEEP__.toPngDataUrl());
      const pngBuf = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
      const pngPath = path.join(shotsDir, `${shot.id}.png`);
      writeFileSync(pngPath, pngBuf);
      results.push({ ...shot, pngPath, pngBuf, stateHash: meta.stateHash });
    }
  } finally {
    await browser.close();
  }
  return results;
}

async function captureWithAgentBrowser(baseUrl, shots, shotsDir, opts) {
  const session = `pixel-peep-${process.pid}`;
  const results = [];
  try {
    runAgentBrowser(['close'], session);
  } catch {
    // No existing session
  }

  try {
    const firstQuery = `${shots[0].query}&width=${opts.width}&height=${opts.height}&dpr=${opts.dpr}`;
    const firstUrl = `${baseUrl}/lab/render-probe?${firstQuery}`;
    runAgentBrowser(['open', firstUrl], session);
    runAgentBrowser(['set', 'viewport', String(opts.width), String(opts.height), String(opts.dpr)], session);
    runAgentBrowser(['open', firstUrl], session);
    runAgentBrowser(['wait', '500'], session);

    for (const shot of shots) {
      const fullQuery = `${shot.query}&width=${opts.width}&height=${opts.height}&dpr=${opts.dpr}`;
      const evalOut = runAgentBrowser(
        ['eval', `JSON.stringify(window.__PIXEL_PEEP__.renderQuery(${JSON.stringify(fullQuery)}))`],
        session,
      );
      const cleanJson = evalOut.replace(/^"|"$/g, '').replace(/\\"/g, '"');
      const meta = JSON.parse(cleanJson);
      const pngPath = path.join(shotsDir, `${shot.id}.png`);
      runAgentBrowser(['screenshot', pngPath], session);
      const pngBuf = readFileSync(pngPath);
      results.push({ ...shot, pngPath, pngBuf, stateHash: meta.stateHash });
    }
  } finally {
    try {
      runAgentBrowser(['close'], session);
    } catch {
      // Ignore close error
    }
  }
  return results;
}

function deriveCriticFlags(shot, metrics) {
  const flags = [];
  if (shot.id.includes('greyscale') && metrics.luminance.dynamicRange < 95) {
    flags.push('GREYSCALE_LOW_RANGE');
  }
  if (!shot.id.includes('greyscale') && metrics.saturation.oversaturatedPct > 9) {
    flags.push('HIGH_SATURATION_TOY_RISK');
  }
  if (shot.group === 'loupe' && metrics.edgeCrispness.crispEdgePct < 4.5) {
    flags.push('LOW_EDGE_CRISPNESS');
  }
  if (shot.group === 'loupe' && metrics.flatRegionPct > 72) {
    flags.push('HIGH_FLAT_VOID');
  }
  if (shot.id.includes('plan-gf-print') && metrics.shadowPresence.midDarkNeutralPct < 8) {
    flags.push('LOW_SHADOW_PRESENCE');
  }
  return flags;
}

function buildMarkdownSummary(report) {
  const lines = [
    `# Pixel-Peep Visual Critique — ${report.label}`,
    '',
    `- **Captured:** \`${report.capturedAt}\``,
    `- **Driver:** \`${report.driver}\` · **Canvas:** \`${report.width}×${report.height} @${report.dpr}x\``,
    `- **Determinism verified:** ${report.determinismCheck ? (report.determinismCheck.passed ? 'PASS (byte-identical hashes)' : 'FAIL') : 'not requested (pass `--verify-determinism`)'}`,
    `- **Contact sheet:** \`contact-sheet.png\``,
    '',
    '| Shot | StateHash | Frame SHA-256 (12) | DynRange | CrispEdge% | Oversat% | Shadow% | Flat% | Flags | Diff vs Baseline |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |',
  ];

  for (const s of report.shots) {
    const m = s.metrics;
    const diffStr = s.diff
      ? s.diff.identical
        ? '0% (identical)'
        : `${s.diff.changedPixelPct}% · MAE ${s.diff.mae}`
      : '—';
    const flagStr = s.flags.length ? s.flags.join(', ') : 'OK';
    lines.push(
      `| \`${s.id}\` | \`${s.stateHash}\` | \`${m.sha256.slice(0, 12)}\` | ${m.luminance.dynamicRange} | ${m.edgeCrispness.crispEdgePct}% | ${m.saturation.oversaturatedPct}% | ${m.shadowPresence.midDarkNeutralPct}% | ${m.flatRegionPct}% | ${flagStr} | ${diffStr} |`,
    );
  }
  lines.push('');
  return lines.join('\n');
}

function buildHtmlReport(report) {
  const cards = report.shots
    .map((s) => {
      const m = s.metrics;
      const flags = s.flags.length
        ? s.flags.map((f) => `<span class="flag warn">${f}</span>`).join('')
        : '<span class="flag ok">CLEAN</span>';
      const diffHtml = s.diff
        ? `<div class="diff-block"><div class="sub">Diff vs Baseline: ${s.diff.changedPixelPct}% changed · MAE ${s.diff.mae} · PSNR ${s.diff.psnr}dB</div>${s.diffFile ? `<img src="${s.diffFile}" alt="${s.id} diff" />` : ''}</div>`
        : '';
      return `<article class="card">
        <header>
          <div><strong>${s.id}</strong><span class="title">${s.title}</span></div>
          <div class="flags">${flags}</div>
        </header>
        <img src="shots/${s.id}.png" alt="${s.title}" />
        <div class="metrics">
          <span>state:${s.stateHash}</span>
          <span>sha:${m.sha256.slice(0, 10)}</span>
          <span>range:${m.luminance.dynamicRange}</span>
          <span>edges:${m.edgeCrispness.crispEdgePct}%</span>
          <span>oversat:${m.saturation.oversaturatedPct}%</span>
          <span>shadow:${m.shadowPresence.midDarkNeutralPct}%</span>
          <span>flat:${m.flatRegionPct}%</span>
        </div>
        ${diffHtml}
      </article>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Pixel-Peep Report — ${report.label}</title>
<style>
  body { margin: 0; padding: 24px; background: #10141b; color: #eef2f7; font-family: -apple-system, BlinkMacSystemFont, "Inter", sans-serif; }
  h1 { font-size: 20px; margin: 0 0 6px; }
  .meta { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: #94a3b8; margin-bottom: 18px; }
  .sheet { width: 100%; border: 1px solid #2b3544; margin-bottom: 24px; display: block; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(460px, 1fr)); gap: 16px; }
  .card { background: #161c26; border: 1px solid #2b3544; padding: 12px; }
  .card header { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 8px; }
  .title { display: block; font-size: 12px; color: #94a3b8; margin-top: 2px; }
  .card img { width: 100%; height: auto; display: block; border: 1px solid #242e3c; }
  .metrics { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; font-family: ui-monospace, Menlo, monospace; font-size: 11px; color: #cbd5e1; }
  .flag { font-family: ui-monospace, Menlo, monospace; font-size: 10px; padding: 2px 6px; border: 1px solid; margin-left: 4px; }
  .flag.ok { color: #34d399; border-color: #34d399; }
  .flag.warn { color: #fb923c; border-color: #fb923c; }
  .diff-block { margin-top: 10px; padding-top: 8px; border-top: 1px solid #2b3544; }
  .sub { font-family: ui-monospace, Menlo, monospace; font-size: 11px; color: #fbbf24; margin-bottom: 6px; }
</style>
</head>
<body>
  <h1>Pixel-Peep State → Render Report · ${report.label}</h1>
  <div class="meta">Driver: ${report.driver} · Canvas: ${report.width}×${report.height} @${report.dpr}x · Shots: ${report.shots.length}</div>
  <img class="sheet" src="contact-sheet.png" alt="4x3 Contact Sheet" />
  <section class="grid">${cards}</section>
</body>
</html>`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(`Usage: node scripts/pixel-peep.mjs [--out DIR] [--compare BASELINE_DIR] [--label NAME] [--url URL] [--width N] [--height N] [--dpr 1|2] [--only id1,id2] [--verify-determinism]`);
    process.exit(0);
  }

  const shots = opts.only ? STANDARD_SHOTS.filter((s) => opts.only.has(s.id)) : STANDARD_SHOTS;
  if (shots.length === 0) throw new Error('No matching shots in --only filter');

  const shotsDir = path.join(opts.outDir, 'shots');
  const diffsDir = path.join(opts.outDir, 'diffs');
  mkdirSync(shotsDir, { recursive: true });
  if (opts.compareDir) mkdirSync(diffsDir, { recursive: true });

  const playwright = opts.driver === 'agent-browser' ? null : await tryLoadPlaywright();
  const driver = playwright ? 'playwright' : hasAgentBrowser() ? 'agent-browser' : null;
  if (!driver) {
    throw new Error('Neither Playwright nor agent-browser CLI found. Install playwright or agent-browser on PATH.');
  }

  let server = null;
  let baseUrl = opts.url;
  if (!baseUrl) {
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    server = startLocalServer(port);
    console.log(`[pixel-peep] Starting ${server.mode} on ${baseUrl}...`);
    await waitForHealth(baseUrl);
  }

  try {
    console.log(`[pixel-peep] Capturing ${shots.length} deterministic shots via ${driver}...`);
    const captured =
      driver === 'playwright'
        ? await captureWithPlaywright(playwright, baseUrl, shots, shotsDir, opts)
        : await captureWithAgentBrowser(baseUrl, shots, shotsDir, opts);

    let determinismCheck = null;
    if (opts.verifyDeterminism) {
      console.log(`[pixel-peep] Running determinism verification pass on first 2 shots...`);
      const verifyDir = path.join(opts.outDir, '_verify');
      mkdirSync(verifyDir, { recursive: true });
      const checkShots = shots.slice(0, Math.min(2, shots.length));
      const second =
        driver === 'playwright'
          ? await captureWithPlaywright(playwright, baseUrl, checkShots, verifyDir, opts)
          : await captureWithAgentBrowser(baseUrl, checkShots, verifyDir, opts);
      const mismatches = [];
      for (let i = 0; i < second.length; i += 1) {
        const aHash = analyzeImage(decodePng(captured[i].pngBuf)).sha256;
        const bHash = analyzeImage(decodePng(second[i].pngBuf)).sha256;
        if (aHash !== bHash || captured[i].stateHash !== second[i].stateHash) {
          mismatches.push({ id: checkShots[i].id, aHash, bHash });
        }
      }
      determinismCheck = { passed: mismatches.length === 0, checked: checkShots.length, mismatches };
    }

    const decodedTiles = [];
    const shotReports = [];

    for (const item of captured) {
      const img = decodePng(item.pngBuf);
      decodedTiles.push(img);
      const metrics = analyzeImage(img);
      const flags = deriveCriticFlags(item, metrics);

      let diff = null;
      let diffFile = null;
      if (opts.compareDir) {
        const baselinePng = path.join(opts.compareDir, 'shots', `${item.id}.png`);
        if (existsSync(baselinePng)) {
          const baseImg = decodePng(readFileSync(baselinePng));
          const cmp = compareImages(baseImg, img);
          diff = {
            identical: cmp.identical,
            mae: cmp.mae,
            rmse: cmp.rmse,
            psnr: cmp.psnr,
            changedPixelPct: cmp.changedPixelPct,
            maxDelta: cmp.maxDelta,
          };
          if (!cmp.identical) {
            diffFile = `diffs/${item.id}-diff.png`;
            writeFileSync(
              path.join(opts.outDir, diffFile),
              encodePng(cmp.diffImg.width, cmp.diffImg.height, cmp.diffImg.rgba),
            );
          }
        }
      }

      shotReports.push({
        id: item.id,
        group: item.group,
        title: item.title,
        query: item.query,
        stateHash: item.stateHash,
        metrics,
        flags,
        diff,
        diffFile,
      });
    }

    const sheet = composeContactSheet(decodedTiles, {
      cols: Math.min(4, decodedTiles.length),
      tileW: 480,
      tileH: Math.round(480 * (opts.height / opts.width)),
      gap: 12,
      pad: 16,
    });
    writeFileSync(path.join(opts.outDir, 'contact-sheet.png'), encodePng(sheet.width, sheet.height, sheet.rgba));

    const report = {
      label: opts.label,
      capturedAt: new Date().toISOString(),
      driver,
      width: opts.width,
      height: opts.height,
      dpr: opts.dpr,
      determinismCheck,
      shots: shotReports,
    };

    writeFileSync(path.join(opts.outDir, 'metrics.json'), JSON.stringify(report, null, 2));
    writeFileSync(path.join(opts.outDir, 'summary.md'), buildMarkdownSummary(report));
    writeFileSync(path.join(opts.outDir, 'report.html'), buildHtmlReport(report));

    console.log(`[pixel-peep] Done! Output written to ${opts.outDir}`);
    console.log(`  - Contact sheet: ${path.join(opts.outDir, 'contact-sheet.png')}`);
    console.log(`  - Scorecard:     ${path.join(opts.outDir, 'summary.md')}`);
    console.log(`  - Review board:  ${path.join(opts.outDir, 'report.html')}`);
    if (determinismCheck && !determinismCheck.passed) {
      console.error('[pixel-peep] DETERMINISM FAILED:', JSON.stringify(determinismCheck.mismatches));
      process.exitCode = 2;
    }
  } finally {
    if (server) server.stop();
  }
}

main().catch((err) => {
  console.error('[pixel-peep] Fatal error:', err.message);
  process.exit(1);
});
