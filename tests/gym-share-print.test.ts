import { describe, expect, it } from 'vitest';
import {
  computePrintCardLayout,
  renderArchitecturalPrintCard,
  resolvePrintCardPalette,
  type PrintCardRect,
} from '@/lib/gym/printExport';
import { PRESET_GYMS } from '@/lib/gym/presets';
import {
  buildGymShareUrl,
  decodeGymSpecFromToken,
  decodeGymSpecSync,
  encodeGymSpecSync,
  encodeGymSpecToToken,
  extractGymTokenFromSearchParams,
  MAX_DECOMPRESSED_BYTES,
} from '@/lib/gym/shareCodec';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';

function rectsOverlap(a: PrintCardRect, b: PrintCardRect): boolean {
  return !(
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  );
}

describe('Gym share codec (deflate-raw + plain fallback) & architectural print card geometry', () => {
  const foundry = PRESET_GYMS[0];

  it('round-trips every preset GymSpec through deflate-raw compressed g1z. tokens', async () => {
    for (const gym of PRESET_GYMS) {
      const token = await encodeGymSpecToToken(gym);
      expect(token.startsWith('g1z.')).toBe(true);
      // URL-safe characters only
      expect(/^[A-Za-z0-9_.-]+$/.test(token)).toBe(true);

      const plainToken = encodeGymSpecSync(gym);
      expect(plainToken.startsWith('g1u.')).toBe(true);
      // Deflate-raw compression should shrink multi-floor specs dramatically
      expect(token.length).toBeLessThan(plainToken.length);

      const decoded = await decodeGymSpecFromToken(token);
      expect(decoded.ok).toBe(true);
      if (decoded.ok) {
        expect(decoded.encoding).toBe('deflate-raw');
        expect(decoded.gym).toEqual(gym);
      }

      const decodedSync = decodeGymSpecSync(plainToken);
      expect(decodedSync.ok).toBe(true);
      if (decodedSync.ok) {
        expect(decodedSync.encoding).toBe('plain');
        expect(decodedSync.gym).toEqual(gym);
      }
    }
  });

  it('builds and extracts share URLs cleanly across URLSearchParams, query strings, and record objects', async () => {
    const token = await encodeGymSpecToToken(foundry);
    const shareUrl = buildGymShareUrl({
      baseUrl: 'https://hevy.rtkelly.dev/gym?tab=atlas',
      token,
    });

    expect(shareUrl).toContain('tab=atlas');
    expect(shareUrl).toContain(`gym=${token}`);

    expect(extractGymTokenFromSearchParams(shareUrl)).toBe(token);
    expect(extractGymTokenFromSearchParams(new URL(shareUrl).searchParams)).toBe(token);
    expect(extractGymTokenFromSearchParams({ gym: token })).toBe(token);
    expect(extractGymTokenFromSearchParams({ gym: [token, 'ignored'] })).toBe(token);
    expect(extractGymTokenFromSearchParams({ other: 'abc' })).toBeNull();
  });

  it('rejects decompression bombs exceeding the 256 KiB safety cap and malformed tokens', async () => {
    // Construct a highly compressible 300 KiB payload compressed with deflate-raw (small compressed size!)
    const bombBytes = new TextEncoder().encode('A'.repeat(MAX_DECOMPRESSED_BYTES + 40_000));
    const stream = new CompressionStream('deflate-raw');
    const writer = stream.writable.getWriter();
    const writePromise = writer.write(bombBytes).then(() => writer.close());
    const reader = stream.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    await writePromise;
    const compressed = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      compressed.set(c, offset);
      offset += c.byteLength;
    }
    let binary = '';
    for (let i = 0; i < compressed.length; i++) {
      binary += String.fromCharCode(compressed[i]);
    }
    const b64url = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    const bombToken = `g1z.${b64url}`;

    expect(bombToken.length).toBeLessThan(2000); // tiny wire payload, huge decompressed size
    const bombResult = await decodeGymSpecFromToken(bombToken);
    expect(bombResult.ok).toBe(false);
    if (!bombResult.ok) {
      expect(bombResult.error.toLowerCase()).toContain('safety limit');
    }

    // Invalid prefixes, corrupt base64url, sync on g1z.
    expect((await decodeGymSpecFromToken('')).ok).toBe(false);
    expect((await decodeGymSpecFromToken('bad.payload')).ok).toBe(false);
    expect((await decodeGymSpecFromToken('g1z.!!!invalid!!!')).ok).toBe(false);
    expect(decodeGymSpecSync(bombToken).ok).toBe(false);
  });

  it('computes non-overlapping 2x landscape and portrait print card layouts inside bounds', () => {
    for (const orientation of ['landscape', 'portrait'] as const) {
      const layout = computePrintCardLayout({ orientation, scale: 2, kpiCount: 4, ledgerRows: 8 });

      expect(layout.scale).toBe(2);
      expect(layout.pixelWidth).toBe(layout.logicalWidth * 2);
      expect(layout.pixelHeight).toBe(layout.logicalHeight * 2);
      expect(layout.kpiCells).toHaveLength(4);
      expect(layout.maxVisibleLedgerRows).toBeGreaterThanOrEqual(4);

      const blocks = [layout.header, layout.planFrame, layout.kpiStrip, layout.ledger, layout.footer];

      for (const rect of blocks) {
        expect(rect.width).toBeGreaterThan(0);
        expect(rect.height).toBeGreaterThan(0);
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width).toBeLessThanOrEqual(layout.logicalWidth);
        expect(rect.y + rect.height).toBeLessThanOrEqual(layout.logicalHeight);
      }

      // Zero overlap between any two major drafting regions
      for (let i = 0; i < blocks.length; i++) {
        for (let j = i + 1; j < blocks.length; j++) {
          expect(rectsOverlap(blocks[i], blocks[j])).toBe(false);
        }
      }
    }
  });

  it('resolves print card palettes cleanly from @rtkelly-labs/design-system for sketch and midnight themes', () => {
    const sketchPalette = resolvePrintCardPalette('sketch');
    const midnightPalette = resolvePrintCardPalette('midnight');

    expect(sketchPalette.paper).toBeTruthy();
    expect(sketchPalette.ink).toBeTruthy();
    expect(midnightPalette.paper).toBeTruthy();
    expect(sketchPalette.paper).not.toBe(midnightPalette.paper);

    const overridden = resolvePrintCardPalette('sketch', { accentPrimary: midnightPalette.accentPrimary });
    expect(overridden.accentPrimary).toBe(midnightPalette.accentPrimary);
  });

  it('renders an architectural print card onto a 2x Canvas 2D surface with workout ledger', () => {
    const snapshot = buildDemoSnapshot();
    const upperWorkout = snapshot.workouts.find((w) => w.title === 'Upper Strength A')!;
    const drawnTexts: string[] = [];

    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'top',
      save() {},
      restore() {},
      scale() {},
      fillRect() {},
      strokeRect() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
      setLineDash() {},
      drawImage() {},
      fillText(text: string) {
        drawnTexts.push(text);
      },
    };

    const mockCanvas = {
      width: 0,
      height: 0,
      getContext() {
        return mockCtx;
      },
    } as unknown as HTMLCanvasElement;

    const result = renderArchitecturalPrintCard({
      gym: foundry,
      workout: upperWorkout,
      templates: snapshot.exerciseTemplates,
      themeMode: 'sketch',
      orientation: 'landscape',
      scale: 2,
      canvas: mockCanvas,
    });

    expect(mockCanvas.width).toBe(result.layout.pixelWidth);
    expect(mockCanvas.height).toBe(result.layout.pixelHeight);
    expect(drawnTexts.some((t) => t.includes('FOUNDRY ATHLETIC CLUB'))).toBe(true);
    expect(drawnTexts.some((t) => t.includes('SESSION ROUTE & TONNAGE LEDGER'))).toBe(true);
    expect(drawnTexts.some((t) => t.includes('Bench Press'))).toBe(true);
  });
});
