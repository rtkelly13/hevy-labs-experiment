#!/usr/bin/env node
/**
 * Deterministic headless Chromium renderer for video/launch-reel.html.
 *
 * Drives `window.seek(t)` frame-by-frame to capture lossless PNG frames and a
 * 4×3 architectural contact sheet via `window.captureContactSheet()`, then
 * optionally encodes an H.264 MP4 when `ffmpeg` is available on PATH.
 *
 * Usage:
 *   node scripts/render-video.mjs
 *   node scripts/render-video.mjs --variant telemetry --fps 60 --width 1280 --height 720
 *   node scripts/render-video.mjs --variant editorial --width 1080 --height 1080 --contact-sheet-only
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const VALID_VARIANTS = new Set(['monograph', 'telemetry', 'editorial']);

function parseArgs(argv) {
  const opts = {
    variant: 'monograph',
    fps: 60,
    width: 1280,
    height: 720,
    duration: null,
    outDir: null,
    contactSheetOnly: false,
    framesOnly: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--contact-sheet-only') {
      opts.contactSheetOnly = true;
    } else if (arg === '--frames-only') {
      opts.framesOnly = true;
    } else if (arg === '--variant' && argv[i + 1]) {
      opts.variant = argv[i + 1];
      i += 1;
    } else if (arg === '--fps' && argv[i + 1]) {
      opts.fps = Number(argv[i + 1]);
      i += 1;
    } else if (arg === '--width' && argv[i + 1]) {
      opts.width = Number(argv[i + 1]);
      i += 1;
    } else if (arg === '--height' && argv[i + 1]) {
      opts.height = Number(argv[i + 1]);
      i += 1;
    } else if (arg === '--duration' && argv[i + 1]) {
      opts.duration = Number(argv[i + 1]);
      i += 1;
    } else if (arg === '--out' && argv[i + 1]) {
      opts.outDir = argv[i + 1];
      i += 1;
    } else {
      throw new Error(`Unknown or incomplete argument: ${arg}`);
    }
  }

  if (!VALID_VARIANTS.has(opts.variant)) {
    throw new Error(
      `Invalid --variant "${opts.variant}". Choose one of: ${Array.from(VALID_VARIANTS).join(', ')}`,
    );
  }
  if (!Number.isFinite(opts.fps) || opts.fps <= 0 || opts.fps > 120) {
    throw new Error(`Invalid --fps "${opts.fps}". Must be between 1 and 120.`);
  }
  if (!Number.isFinite(opts.width) || opts.width < 320 || !Number.isFinite(opts.height) || opts.height < 320) {
    throw new Error(`Invalid dimensions ${opts.width}x${opts.height}. Minimum is 320x320.`);
  }
  if (opts.duration !== null && (!Number.isFinite(opts.duration) || opts.duration <= 0)) {
    throw new Error(`Invalid --duration "${opts.duration}". Must be a positive number of seconds.`);
  }

  return opts;
}

function printHelp() {
  console.log(`
Architectural Gym Atlas — Deterministic Launch Reel Renderer

Usage:
  node scripts/render-video.mjs [options]

Options:
  --variant <name>       Design treatment: monograph | telemetry | editorial (default: monograph)
  --fps <number>         Frames per second (default: 60)
  --width <px>           Viewport width in pixels (default: 1280; use 1080 for 1:1 social)
  --height <px>          Viewport height in pixels (default: 720; use 1080 for 1:1 social)
  --duration <seconds>   Override reel duration (default: window.REEL_DURATION = 24)
  --out <dir>            Output directory (default: temp/video/<variant>)
  --contact-sheet-only   Render only the 4×3 contact sheet PNG and exit
  --frames-only          Render PNG frames & contact sheet without invoking ffmpeg
  -h, --help             Show this help message
`);
}

async function loadPlaywright() {
  for (const pkg of ['playwright', 'playwright-core']) {
    try {
      return await import(pkg);
    } catch {
      // Continue trying next candidate
    }
  }
  throw new Error(
    [
      'Playwright is not installed in this environment.',
      'Install it without modifying package.json via one of:',
      '  npm install -g playwright && playwright install chromium',
      '  pnpm dlx playwright install chromium',
      'Or run with a local NODE_PATH pointing to an existing Playwright install.',
    ].join('\n'),
  );
}

function hasFfmpeg() {
  const probe = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  return probe.status === 0;
}

function writeDataUrlPng(filePath, dataUrl) {
  const prefix = 'data:image/png;base64,';
  if (!dataUrl.startsWith(prefix)) {
    throw new Error(`Expected PNG data URL for ${filePath}`);
  }
  const buffer = Buffer.from(dataUrl.slice(prefix.length), 'base64');
  writeFileSync(filePath, buffer);
}

function buildFfmpegCommands({ framesPattern, mp4Path, sheetFfmpegPath, fps, totalFrames }) {
  const mp4Cmd = [
    'ffmpeg',
    '-y',
    '-framerate',
    String(fps),
    '-i',
    framesPattern,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '16',
    '-preset',
    'slow',
    '-movflags',
    '+faststart',
    mp4Path,
  ];

  const step = Math.max(1, Math.floor(totalFrames / 12));
  const sheetCmd = [
    'ffmpeg',
    '-y',
    '-i',
    framesPattern,
    '-vf',
    `select='not(mod(n\\,${step}))',scale=480:-1,tile=4x3`,
    '-frames:v',
    '1',
    sheetFfmpegPath,
  ];

  return { mp4Cmd, sheetCmd };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(scriptDir, '..');
  const htmlPath = path.join(repoRoot, 'video', 'launch-reel.html');
  const outDir = path.resolve(repoRoot, opts.outDir ?? path.join('temp', 'video', opts.variant));
  const framesDir = path.join(outDir, 'frames');

  mkdirSync(outDir, { recursive: true });
  if (!opts.contactSheetOnly) {
    mkdirSync(framesDir, { recursive: true });
  }

  const playwright = await loadPlaywright();
  const browser = await playwright.chromium.launch({ headless: true });

  try {
    const context = await browser.newContext({
      viewport: { width: opts.width, height: opts.height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    const url = new URL(pathToFileURL(htmlPath).href);
    url.searchParams.set('render', '1');
    url.searchParams.set('variant', opts.variant);
    url.searchParams.set('width', String(opts.width));
    url.searchParams.set('height', String(opts.height));

    await page.goto(url.href, { waitUntil: 'load' });
    await page.waitForFunction(
      () => typeof window.seek === 'function' && typeof window.captureContactSheet === 'function',
    );

    const reelDuration =
      opts.duration ?? (await page.evaluate(() => Number(window.REEL_DURATION) || 24));
    const totalFrames = Math.max(1, Math.round(reelDuration * opts.fps));

    // 1. Always capture deterministic 4×3 contact sheet directly via canvas hook
    const contactSheetPath = path.join(outDir, `contact-sheet-${opts.variant}.png`);
    const sheetDataUrl = await page.evaluate((variant) => {
      const sheet = window.captureContactSheet({ variant });
      return sheet.toDataURL('image/png');
    }, opts.variant);
    writeDataUrlPng(contactSheetPath, sheetDataUrl);
    console.log(`Contact sheet saved: ${contactSheetPath}`);

    if (opts.contactSheetOnly) {
      return;
    }

    // 2. Drive window.seek(t) deterministically for every frame
    console.log(
      `Rendering ${totalFrames} frames (${reelDuration}s @ ${opts.fps}fps, ${opts.width}x${opts.height}, variant=${opts.variant})...`,
    );

    const startedAt = Date.now();
    for (let frame = 0; frame < totalFrames; frame += 1) {
      const t = frame / opts.fps;
      await page.evaluate((sec) => {
        window.seek(sec);
      }, t);

      const frameName = `frame_${String(frame).padStart(4, '0')}.png`;
      const framePath = path.join(framesDir, frameName);
      await page.screenshot({ path: framePath, type: 'png' });

      if (frame === 0 || (frame + 1) % opts.fps === 0 || frame === totalFrames - 1) {
        const pct = (((frame + 1) / totalFrames) * 100).toFixed(0).padStart(3, ' ');
        console.log(`  [${pct}%] frame ${frame + 1}/${totalFrames} (t=${t.toFixed(2)}s)`);
      }
    }

    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`Captured ${totalFrames} PNG frames into ${framesDir} in ${elapsedSec}s.`);

    // 3. Encode MP4 if ffmpeg is present, otherwise print clean install & stitch commands
    const framesPattern = path.join(framesDir, 'frame_%04d.png');
    const mp4Path = path.join(outDir, `launch-reel-${opts.variant}.mp4`);
    const sheetFfmpegPath = path.join(outDir, `contact-sheet-ffmpeg-${opts.variant}.png`);
    const { mp4Cmd, sheetCmd } = buildFfmpegCommands({
      framesPattern,
      mp4Path,
      sheetFfmpegPath,
      fps: opts.fps,
      totalFrames,
    });

    if (opts.framesOnly) {
      console.log('\nSkipped ffmpeg (--frames-only). Run when ready:');
      console.log(`  ${mp4Cmd.join(' ')}`);
      return;
    }

    if (!hasFfmpeg()) {
      console.log('\nffmpeg was not found on PATH — PNG frames and 4×3 contact sheet are ready.');
      console.log('Install ffmpeg on macOS with:');
      console.log('  brew install ffmpeg\n');
      console.log('Then stitch the lossless PNG sequence into an H.264 MP4:');
      console.log(`  ${mp4Cmd.join(' ')}\n`);
      console.log('Optional ffmpeg 4×3 contact sheet from PNG frames:');
      console.log(`  ${sheetCmd.join(' ')}`);
      return;
    }

    console.log(`\nEncoding H.264 MP4 -> ${mp4Path}`);
    const encode = spawnSync(mp4Cmd[0], mp4Cmd.slice(1), { stdio: 'inherit' });
    if (encode.status !== 0) {
      throw new Error(`ffmpeg exited with status ${encode.status ?? 'unknown'}`);
    }
    console.log(`MP4 ready: ${mp4Path}`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(`\n[render-video] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
