/**
 * Pure-Node PNG decoder/encoder + deterministic visual quality & pixel-diff analyzer.
 * Zero external or native dependencies so it runs identically on macOS and Linux (dev-linux).
 */

import { createHash } from 'node:crypto';
import { deflateSync, inflateSync } from 'node:zlib';

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function decodePng(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Invalid PNG signature');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];

  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buf.length) break;

    if (type === 'IHDR') {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
      const interlace = buf[dataStart + 12];
      if (bitDepth !== 8) {
        throw new Error(`Unsupported PNG bit depth ${bitDepth}; expected 8`);
      }
      if (colorType !== 6 && colorType !== 2 && colorType !== 0) {
        throw new Error(`Unsupported PNG colorType ${colorType}; expected RGB (2), RGBA (6), or Gray (0)`);
      }
      if (interlace !== 0) {
        throw new Error('Interlaced PNGs are not supported');
      }
    } else if (type === 'IDAT') {
      idatChunks.push(buf.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (!width || !height || idatChunks.length === 0) {
    throw new Error('Incomplete PNG stream');
  }

  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 1;
  const raw = inflateSync(Buffer.concat(idatChunks));
  const stride = width * channels;
  const unfilt = new Uint8Array(height * stride);

  for (let y = 0; y < height; y += 1) {
    const rowIn = y * (stride + 1);
    const filter = raw[rowIn];
    const rowOut = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const v = raw[rowIn + 1 + x];
      const left = x >= channels ? unfilt[rowOut + x - channels] : 0;
      const up = y > 0 ? unfilt[rowOut - stride + x] : 0;
      const upLeft = y > 0 && x >= channels ? unfilt[rowOut - stride + x - channels] : 0;
      let val = v;
      if (filter === 1) val = (v + left) & 0xff;
      else if (filter === 2) val = (v + up) & 0xff;
      else if (filter === 3) val = (v + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) val = (v + paethPredictor(left, up, upLeft)) & 0xff;
      unfilt[rowOut + x] = val;
    }
  }

  if (channels === 4) {
    return { width, height, rgba: unfilt };
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    if (channels === 3) {
      rgba[i * 4] = unfilt[i * 3];
      rgba[i * 4 + 1] = unfilt[i * 3 + 1];
      rgba[i * 4 + 2] = unfilt[i * 3 + 2];
      rgba[i * 4 + 3] = 255;
    } else {
      const g = unfilt[i];
      rgba[i * 4] = g;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = g;
      rgba[i * 4 + 3] = 255;
    }
  }
  return { width, height, rgba };
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crcBuf]);
}

export function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter None
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const idat = deflateSync(raw, { level: 6 });

  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function hashRgba(rgba) {
  return createHash('sha256').update(rgba).digest('hex');
}

export function cropRgba(img, x, y, w, h) {
  const x0 = Math.max(0, Math.min(img.width - 1, Math.round(x)));
  const y0 = Math.max(0, Math.min(img.height - 1, Math.round(y)));
  const cw = Math.max(1, Math.min(img.width - x0, Math.round(w)));
  const ch = Math.max(1, Math.min(img.height - y0, Math.round(h)));
  const out = new Uint8Array(cw * ch * 4);
  for (let row = 0; row < ch; row += 1) {
    const srcStart = ((y0 + row) * img.width + x0) * 4;
    out.set(img.rgba.subarray(srcStart, srcStart + cw * 4), row * cw * 4);
  }
  return { width: cw, height: ch, rgba: out };
}

export function resizeBilinear(img, targetW, targetH) {
  const outW = Math.max(1, Math.round(targetW));
  const outH = Math.max(1, Math.round(targetH));
  const out = new Uint8Array(outW * outH * 4);
  const scaleX = img.width / outW;
  const scaleY = img.height / outH;

  for (let y = 0; y < outH; y += 1) {
    const sy = Math.min(img.height - 1, (y + 0.5) * scaleY - 0.5);
    const y0 = Math.max(0, Math.floor(sy));
    const y1 = Math.min(img.height - 1, y0 + 1);
    const fy = Math.max(0, sy - y0);
    for (let x = 0; x < outW; x += 1) {
      const sx = Math.min(img.width - 1, (x + 0.5) * scaleX - 0.5);
      const x0 = Math.max(0, Math.floor(sx));
      const x1 = Math.min(img.width - 1, x0 + 1);
      const fx = Math.max(0, sx - x0);

      const i00 = (y0 * img.width + x0) * 4;
      const i10 = (y0 * img.width + x1) * 4;
      const i01 = (y1 * img.width + x0) * 4;
      const i11 = (y1 * img.width + x1) * 4;
      const dst = (y * outW + x) * 4;

      for (let c = 0; c < 4; c += 1) {
        const top = img.rgba[i00 + c] * (1 - fx) + img.rgba[i10 + c] * fx;
        const bot = img.rgba[i01 + c] * (1 - fx) + img.rgba[i11 + c] * fx;
        out[dst + c] = Math.round(top * (1 - fy) + bot * fy);
      }
    }
  }
  return { width: outW, height: outH, rgba: out };
}

export function analyzeImage(img) {
  const { width, height, rgba } = img;
  const total = width * height;
  const lum = new Float32Array(total);
  const hist256 = new Uint32Array(256);
  const hist10 = new Array(10).fill(0);

  let lumSum = 0;
  let satSum = 0;
  let oversaturated = 0;
  let midDarkNeutral = 0;

  for (let i = 0; i < total; i += 1) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lum[i] = y;
    lumSum += y;

    const yBin = Math.max(0, Math.min(255, Math.round(y)));
    hist256[yBin] += 1;
    const h10 = Math.min(9, Math.floor((yBin / 256) * 10));
    hist10[h10] += 1;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
    satSum += sat;
    if (sat > 0.65 && maxC > 60) {
      oversaturated += 1;
    }
    if (y >= 40 && y <= 145 && sat < 0.22) {
      midDarkNeutral += 1;
    }
  }

  const percentile = (p) => {
    const target = total * p;
    let acc = 0;
    for (let i = 0; i < 256; i += 1) {
      acc += hist256[i];
      if (acc >= target) return i;
    }
    return 255;
  };

  let gradSum = 0;
  let crispEdges = 0;
  let flatPixels = 0;
  let innerCount = 0;

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = y * width + x;
      const gx =
        -lum[idx - width - 1] +
        lum[idx - width + 1] -
        2 * lum[idx - 1] +
        2 * lum[idx + 1] -
        lum[idx + width - 1] +
        lum[idx + width + 1];
      const gy =
        -lum[idx - width - 1] -
        2 * lum[idx - width] -
        lum[idx - width + 1] +
        lum[idx + width - 1] +
        2 * lum[idx + width] +
        lum[idx + width + 1];
      const mag = Math.hypot(gx, gy) / 4;
      gradSum += mag;
      if (mag >= 28) crispEdges += 1;
      if (mag < 2.2) flatPixels += 1;
      innerCount += 1;
    }
  }

  const p5 = percentile(0.05);
  const p50 = percentile(0.5);
  const p95 = percentile(0.95);
  const round2 = (n) => Math.round(n * 100) / 100;

  return {
    sha256: hashRgba(rgba),
    width,
    height,
    luminance: {
      mean: round2(lumSum / Math.max(1, total)),
      p5,
      p50,
      p95,
      dynamicRange: p95 - p5,
      histogram10: hist10.map((c) => round2((c / Math.max(1, total)) * 100)),
    },
    edgeCrispness: {
      meanGradient: round2(gradSum / Math.max(1, innerCount)),
      crispEdgePct: round2((crispEdges / Math.max(1, innerCount)) * 100),
    },
    saturation: {
      mean: round2((satSum / Math.max(1, total)) * 100),
      oversaturatedPct: round2((oversaturated / Math.max(1, total)) * 100),
    },
    shadowPresence: {
      midDarkNeutralPct: round2((midDarkNeutral / Math.max(1, total)) * 100),
    },
    flatRegionPct: round2((flatPixels / Math.max(1, innerCount)) * 100),
  };
}

export function compareImages(baseline, candidate) {
  const sameSize = baseline.width === candidate.width && baseline.height === candidate.height;
  const cand = sameSize ? candidate : resizeBilinear(candidate, baseline.width, baseline.height);
  const { width, height } = baseline;
  const total = width * height;
  const diffRgba = new Uint8Array(total * 4);

  let absSum = 0;
  let sqSum = 0;
  let changed = 0;
  let maxDelta = 0;

  for (let i = 0; i < total; i += 1) {
    const o = i * 4;
    const dr = Math.abs(baseline.rgba[o] - cand.rgba[o]);
    const dg = Math.abs(baseline.rgba[o + 1] - cand.rgba[o + 1]);
    const db = Math.abs(baseline.rgba[o + 2] - cand.rgba[o + 2]);
    const delta = (dr + dg + db) / 3;

    absSum += delta;
    sqSum += (dr * dr + dg * dg + db * db) / 3;
    if (delta > maxDelta) maxDelta = delta;
    if (delta > 2) changed += 1;

    // Visual diff heatmap: unchanged -> muted dim greyscale, changed -> hot crimson/amber 4x amplified
    if (delta <= 1.5) {
      const baseLum = Math.round(
        (0.2126 * cand.rgba[o] + 0.7152 * cand.rgba[o + 1] + 0.0722 * cand.rgba[o + 2]) * 0.32,
      );
      diffRgba[o] = baseLum;
      diffRgba[o + 1] = baseLum;
      diffRgba[o + 2] = baseLum + 8;
      diffRgba[o + 3] = 255;
    } else {
      const amp = Math.min(1, (delta * 4.5) / 255);
      diffRgba[o] = Math.round(200 + 55 * amp);
      diffRgba[o + 1] = Math.round(45 + 175 * (1 - amp));
      diffRgba[o + 2] = Math.round(30 * (1 - amp));
      diffRgba[o + 3] = 255;
    }
  }

  const mae = absSum / Math.max(1, total);
  const mse = sqSum / Math.max(1, total);
  const rmse = Math.sqrt(mse);
  const psnr = mse === 0 ? 99.99 : 20 * Math.log10(255 / rmse);
  const round2 = (n) => Math.round(n * 100) / 100;

  return {
    identical: maxDelta === 0 && sameSize,
    resizedForComparison: !sameSize,
    mae: round2(mae),
    rmse: round2(rmse),
    psnr: round2(psnr),
    changedPixelPct: round2((changed / Math.max(1, total)) * 100),
    maxDelta: round2(maxDelta),
    diffImg: { width, height, rgba: diffRgba },
  };
}

export function composeContactSheet(tiles, options = {}) {
  const cols = options.cols ?? 4;
  const tileW = options.tileW ?? 480;
  const tileH = options.tileH ?? 308;
  const gap = options.gap ?? 12;
  const pad = options.pad ?? 16;
  const rows = Math.max(1, Math.ceil(tiles.length / cols));
  const width = pad * 2 + cols * tileW + (cols - 1) * gap;
  const height = pad * 2 + rows * tileH + (rows - 1) * gap;
  const rgba = new Uint8Array(width * height * 4);

  // Dark drafting-desk matte background (#11151C)
  for (let i = 0; i < width * height; i += 1) {
    rgba[i * 4] = 17;
    rgba[i * 4 + 1] = 21;
    rgba[i * 4 + 2] = 28;
    rgba[i * 4 + 3] = 255;
  }

  for (let idx = 0; idx < tiles.length; idx += 1) {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const dx = pad + col * (tileW + gap);
    const dy = pad + row * (tileH + gap);
    const scaled = resizeBilinear(tiles[idx], tileW, tileH);

    for (let y = 0; y < tileH; y += 1) {
      const dstStart = ((dy + y) * width + dx) * 4;
      const srcStart = y * tileW * 4;
      rgba.set(scaled.rgba.subarray(srcStart, srcStart + tileW * 4), dstStart);
    }

    // 1px subtle border around each tile
    for (let x = 0; x < tileW; x += 1) {
      for (const by of [dy, dy + tileH - 1]) {
        const o = (by * width + dx + x) * 4;
        rgba[o] = 68;
        rgba[o + 1] = 78;
        rgba[o + 2] = 94;
      }
    }
    for (let y = 0; y < tileH; y += 1) {
      for (const bx of [dx, dx + tileW - 1]) {
        const o = ((dy + y) * width + bx) * 4;
        rgba[o] = 68;
        rgba[o + 1] = 78;
        rgba[o + 2] = 94;
      }
    }
  }

  return { width, height, rgba };
}
