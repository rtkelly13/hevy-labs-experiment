export interface RgbaImage {
  width: number;
  height: number;
  rgba: Uint8Array;
}

export interface ImageAnalysisMetrics {
  sha256: string;
  width: number;
  height: number;
  luminance: {
    mean: number;
    p5: number;
    p50: number;
    p95: number;
    dynamicRange: number;
    histogram10: number[];
  };
  edgeCrispness: {
    meanGradient: number;
    crispEdgePct: number;
  };
  saturation: {
    mean: number;
    oversaturatedPct: number;
  };
  shadowPresence: {
    midDarkNeutralPct: number;
  };
  flatRegionPct: number;
}

export interface ImageDiffResult {
  identical: boolean;
  resizedForComparison: boolean;
  mae: number;
  rmse: number;
  psnr: number;
  changedPixelPct: number;
  maxDelta: number;
  diffImg: RgbaImage;
}

export function decodePng(buffer: Buffer | Uint8Array): RgbaImage;
export function encodePng(width: number, height: number, rgba: Uint8Array): Buffer;
export function hashRgba(rgba: Uint8Array): string;
export function cropRgba(img: RgbaImage, x: number, y: number, w: number, h: number): RgbaImage;
export function resizeBilinear(img: RgbaImage, targetW: number, targetH: number): RgbaImage;
export function analyzeImage(img: RgbaImage): ImageAnalysisMetrics;
export function compareImages(baseline: RgbaImage, candidate: RgbaImage): ImageDiffResult;
export function composeContactSheet(
  tiles: readonly RgbaImage[],
  options?: { cols?: number; tileW?: number; tileH?: number; gap?: number; pad?: number },
): RgbaImage;
