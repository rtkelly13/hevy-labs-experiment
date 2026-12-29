import {
  getRecommendedColours,
  type RecommendedThemeColours,
  type ThemeLevel,
} from '@rtkelly-labs/design-system';
import type { HevyExerciseTemplate, HevyWorkout } from '@/lib/hevy/types';
import { STATION_BY_KIND } from './catalog';
import { getFloorKindAt, METERS_PER_TILE } from './pathfinding';
import {
  getDefaultLevel,
  getLevelById,
  type FloorKind,
  type GymLevel,
  type GymSpec,
} from './schema';
import {
  computeWorkoutSpatialMetrics,
  type WorkoutSpatialMetrics,
} from './spatialMetrics';

export type PrintCardOrientation = 'landscape' | 'portrait';

export interface PrintCardRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PrintCardLayoutOptions {
  orientation?: PrintCardOrientation;
  scale?: number;
  baseWidth?: number;
  baseHeight?: number;
  kpiCount?: number;
  ledgerRows?: number;
}

export interface PrintCardLayout {
  orientation: PrintCardOrientation;
  scale: number;
  logicalWidth: number;
  logicalHeight: number;
  pixelWidth: number;
  pixelHeight: number;
  margin: number;
  gap: number;
  header: PrintCardRect;
  planFrame: PrintCardRect;
  kpiStrip: PrintCardRect;
  kpiCells: PrintCardRect[];
  ledger: PrintCardRect;
  ledgerRowHeight: number;
  maxVisibleLedgerRows: number;
  footer: PrintCardRect;
}

export interface PrintCardPalette {
  paper: string;
  panel: string;
  sunken: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  inkInverse: string;
  ruleStrong: string;
  ruleDefault: string;
  ruleSubtle: string;
  accentPrimary: string;
  accentSecondary: string;
  accentTertiary: string;
  intentInfo: string;
  intentSuccess: string;
  intentWarning: string;
  intentDanger: string;
}

export interface RenderPrintCardInput {
  gym: GymSpec;
  levelId?: string;
  workout?: HevyWorkout;
  templates?: readonly HevyExerciseTemplate[];
  spatialMetrics?: WorkoutSpatialMetrics;
  themeMode?: ThemeLevel;
  orientation?: PrintCardOrientation;
  scale?: number;
  palette?: Partial<PrintCardPalette>;
  canvas?: HTMLCanvasElement;
  snapshotCanvas?: CanvasImageSource;
  subtitle?: string;
}

export interface RenderPrintCardResult {
  canvas: HTMLCanvasElement;
  layout: PrintCardLayout;
  palette: PrintCardPalette;
}

export function resolvePrintCardPalette(
  themeMode: ThemeLevel = 'sketch',
  override?: Partial<PrintCardPalette>,
): PrintCardPalette {
  const tokens: RecommendedThemeColours = getRecommendedColours(themeMode);
  return {
    paper: tokens.surface.base,
    panel: tokens.surface.raised,
    sunken: tokens.surface.sunken,
    ink: tokens.content.primary,
    inkSecondary: tokens.content.secondary,
    inkMuted: tokens.content.muted,
    inkInverse: tokens.content.inverse,
    ruleStrong: tokens.edge.strong,
    ruleDefault: tokens.edge.default,
    ruleSubtle: tokens.edge.subtle,
    accentPrimary: tokens.accent.primary,
    accentSecondary: tokens.accent.secondary,
    accentTertiary: tokens.accent.tertiary,
    intentInfo: tokens.intent.info,
    intentSuccess: tokens.intent.success,
    intentWarning: tokens.intent.warning,
    intentDanger: tokens.intent.danger,
    ...override,
  };
}

export function computePrintCardLayout(
  options: PrintCardLayoutOptions = {},
): PrintCardLayout {
  const orientation: PrintCardOrientation = options.orientation ?? 'landscape';
  const scale = Math.max(1, Math.min(4, Math.round(options.scale ?? 2)));
  const logicalWidth =
    options.baseWidth ?? (orientation === 'landscape' ? 1200 : 900);
  const logicalHeight =
    options.baseHeight ?? (orientation === 'landscape' ? 800 : 1200);
  const kpiCount = Math.max(1, Math.min(6, Math.round(options.kpiCount ?? 4)));
  const desiredLedgerRows = Math.max(1, Math.round(options.ledgerRows ?? 8));

  const margin = 32;
  const gap = 16;
  const innerWidth = logicalWidth - margin * 2;
  const headerHeight = 84;
  const footerHeight = 40;
  const kpiHeight = 76;

  const header: PrintCardRect = {
    x: margin,
    y: margin,
    width: innerWidth,
    height: headerHeight,
  };

  const footer: PrintCardRect = {
    x: margin,
    y: logicalHeight - margin - footerHeight,
    width: innerWidth,
    height: footerHeight,
  };

  const bodyTop = header.y + header.height + gap;
  const bodyBottom = footer.y - gap;
  const bodyHeight = Math.max(200, bodyBottom - bodyTop);

  let planFrame: PrintCardRect;
  let kpiStrip: PrintCardRect;
  let ledger: PrintCardRect;

  if (orientation === 'landscape') {
    const leftWidth = Math.round(innerWidth * 0.62);
    const rightWidth = innerWidth - leftWidth - gap;
    const planHeight = Math.max(160, bodyHeight - kpiHeight - gap);

    planFrame = {
      x: margin,
      y: bodyTop,
      width: leftWidth,
      height: planHeight,
    };

    kpiStrip = {
      x: margin,
      y: planFrame.y + planFrame.height + gap,
      width: leftWidth,
      height: kpiHeight,
    };

    ledger = {
      x: margin + leftWidth + gap,
      y: bodyTop,
      width: rightWidth,
      height: bodyHeight,
    };
  } else {
    const planHeight = Math.round((bodyHeight - kpiHeight - gap * 2) * 0.56);
    const ledgerHeight = Math.max(120, bodyHeight - planHeight - kpiHeight - gap * 2);

    planFrame = {
      x: margin,
      y: bodyTop,
      width: innerWidth,
      height: planHeight,
    };

    kpiStrip = {
      x: margin,
      y: planFrame.y + planFrame.height + gap,
      width: innerWidth,
      height: kpiHeight,
    };

    ledger = {
      x: margin,
      y: kpiStrip.y + kpiStrip.height + gap,
      width: innerWidth,
      height: ledgerHeight,
    };
  }

  const cellGap = 10;
  const cellWidth = (kpiStrip.width - cellGap * (kpiCount - 1)) / kpiCount;
  const kpiCells: PrintCardRect[] = Array.from({ length: kpiCount }, (_, i) => ({
    x: kpiStrip.x + i * (cellWidth + cellGap),
    y: kpiStrip.y,
    width: cellWidth,
    height: kpiStrip.height,
  }));

  const ledgerHeaderSpace = 44;
  const usableLedgerHeight = Math.max(40, ledger.height - ledgerHeaderSpace - 12);
  const ledgerRowHeight = Math.max(
    24,
    Math.min(44, Math.floor(usableLedgerHeight / desiredLedgerRows)),
  );
  const maxVisibleLedgerRows = Math.max(1, Math.floor(usableLedgerHeight / ledgerRowHeight));

  return {
    orientation,
    scale,
    logicalWidth,
    logicalHeight,
    pixelWidth: logicalWidth * scale,
    pixelHeight: logicalHeight * scale,
    margin,
    gap,
    header,
    planFrame,
    kpiStrip,
    kpiCells,
    ledger,
    ledgerRowHeight,
    maxVisibleLedgerRows,
    footer,
  };
}

function floorFillForDrafting(kind: FloorKind, palette: PrintCardPalette): string {
  switch (kind) {
    case 'pool_water':
      return palette.intentInfo;
    case 'turf':
      return palette.intentSuccess;
    case 'wood':
    case 'sauna_wood':
      return palette.intentWarning;
    case 'mat':
      return palette.accentSecondary;
    case 'void':
      return palette.paper;
    case 'rubber':
    case 'concrete':
    case 'pool_deck':
    case 'wet_tile':
    case 'tile':
      return palette.sunken;
  }
}

function drawDraftingPlan(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  frame: PrintCardRect,
  palette: PrintCardPalette,
  spatialMetrics?: WorkoutSpatialMetrics,
): void {
  const pad = 22;
  const availW = frame.width - pad * 2;
  const availH = frame.height - pad * 2;
  const tileSize = Math.floor(
    Math.min(availW / level.grid.width, availH / level.grid.height),
  );
  const planW = tileSize * level.grid.width;
  const planH = tileSize * level.grid.height;
  const ox = frame.x + Math.floor((frame.width - planW) / 2);
  const oy = frame.y + Math.floor((frame.height - planH) / 2);

  // Draw tiles
  for (let y = 0; y < level.grid.height; y++) {
    for (let x = 0; x < level.grid.width; x++) {
      const kind = getFloorKindAt(level, x, y);
      ctx.save();
      ctx.fillStyle = floorFillForDrafting(kind, palette);
      ctx.globalAlpha = kind === 'rubber' || kind === 'tile' || kind === 'concrete' ? 0.55 : 0.24;
      ctx.fillRect(ox + x * tileSize, oy + y * tileSize, tileSize, tileSize);
      ctx.restore();

      ctx.strokeStyle = palette.ruleSubtle;
      ctx.lineWidth = 0.75;
      ctx.strokeRect(ox + x * tileSize, oy + y * tileSize, tileSize, tileSize);
    }
  }

  // Draw exterior plan border
  ctx.strokeStyle = palette.ruleStrong;
  ctx.lineWidth = 2;
  ctx.strokeRect(ox, oy, planW, planH);

  // Draw architectural walls
  for (const wall of level.walls ?? []) {
    ctx.strokeStyle = wall.kind === 'glass' ? palette.intentInfo : palette.ruleStrong;
    ctx.lineWidth = wall.kind === 'glass' ? 2 : 3;
    ctx.beginPath();
    ctx.moveTo(ox + wall.x1 * tileSize, oy + wall.y1 * tileSize);
    ctx.lineTo(ox + wall.x2 * tileSize, oy + wall.y2 * tileSize);
    ctx.stroke();
  }

  // Draw connectors (stairs / elevator)
  for (const conn of level.connectors ?? []) {
    const cx = ox + conn.x * tileSize + 3;
    const cy = oy + conn.y * tileSize + 3;
    const cw = tileSize - 6;
    ctx.fillStyle = palette.accentSecondary;
    ctx.fillRect(cx, cy, cw, cw);
    ctx.fillStyle = palette.inkInverse;
    ctx.font = '700 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(conn.kind === 'elevator' ? 'EL' : 'ST', cx + cw / 2, cy + cw / 2);
  }

  // Draw stations
  const activeStationIds = new Set(
    (spatialMetrics?.steps ?? [])
      .filter((s) => s.levelId === level.id)
      .map((s) => s.stationId),
  );

  for (const station of level.stations) {
    const def = STATION_BY_KIND[station.kind];
    const sx = ox + station.x * tileSize + 3;
    const sy = oy + station.y * tileSize + 3;
    const sw = tileSize - 6;
    const isActive = activeStationIds.has(station.id);

    ctx.fillStyle = isActive
      ? palette.accentPrimary
      : def.isEquipment
        ? palette.panel
        : palette.sunken;
    ctx.fillRect(sx, sy, sw, sw);

    ctx.strokeStyle = isActive ? palette.ruleStrong : palette.ruleDefault;
    ctx.lineWidth = isActive ? 2 : 1;
    ctx.strokeRect(sx, sy, sw, sw);

    ctx.fillStyle = isActive ? palette.inkInverse : palette.ink;
    ctx.font = '700 8px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.shortLabel.slice(0, 5), sx + sw / 2, sy + sw / 2);
  }

  // Draw workout route sequence polyline for steps on this level
  const levelSteps = (spatialMetrics?.steps ?? []).filter((s) => s.levelId === level.id);
  const stationById = new Map(level.stations.map((s) => [s.id, s]));
  if (levelSteps.length > 1) {
    ctx.save();
    ctx.strokeStyle = palette.accentPrimary;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    levelSteps.forEach((step, idx) => {
      const st = stationById.get(step.stationId);
      if (!st) return;
      const px = ox + (st.x + 0.5) * tileSize;
      const py = oy + (st.y + 0.5) * tileSize;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
  }
}

export function renderArchitecturalPrintCard(
  input: RenderPrintCardInput,
): RenderPrintCardResult {
  const {
    gym,
    workout,
    templates = [],
    themeMode = 'sketch',
    orientation = 'landscape',
    scale = 2,
    snapshotCanvas,
  } = input;

  const palette = resolvePrintCardPalette(themeMode, input.palette);
  const metrics =
    input.spatialMetrics ??
    (workout ? computeWorkoutSpatialMetrics({ gym, workout, templates }) : undefined);

  const ledgerCount = Math.max(4, Math.min(10, metrics?.steps.length ?? 6));
  const layout = computePrintCardLayout({
    orientation,
    scale,
    kpiCount: 4,
    ledgerRows: ledgerCount,
  });

  const canvas = input.canvas ?? document.createElement('canvas');
  canvas.width = layout.pixelWidth;
  canvas.height = layout.pixelHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D rendering context for architectural print card.');
  }

  ctx.save();
  ctx.scale(layout.scale, layout.scale);

  // Sheet background + outer border
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, layout.logicalWidth, layout.logicalHeight);
  ctx.strokeStyle = palette.ruleStrong;
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 12, layout.logicalWidth - 24, layout.logicalHeight - 24);

  const level = input.levelId ? getLevelById(gym, input.levelId) : getDefaultLevel(gym);
  const levelIdx = Math.max(0, gym.levels.findIndex((l) => l.id === level.id));

  // Header block
  ctx.fillStyle = palette.panel;
  ctx.fillRect(layout.header.x, layout.header.y, layout.header.width, layout.header.height);
  ctx.strokeStyle = palette.ruleStrong;
  ctx.lineWidth = 2;
  ctx.strokeRect(layout.header.x, layout.header.y, layout.header.width, layout.header.height);

  ctx.fillStyle = palette.ink;
  ctx.font = '800 24px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(gym.name.toUpperCase(), layout.header.x + 18, layout.header.y + 14);

  ctx.fillStyle = palette.inkSecondary;
  ctx.font = '600 13px monospace';
  const subtitle =
    input.subtitle ??
    `${level.code} · ${level.name}${workout ? ` — ${workout.title}` : ''}`;
  ctx.fillText(subtitle, layout.header.x + 18, layout.header.y + 48);

  ctx.fillStyle = palette.inkMuted;
  ctx.font = '700 12px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(
    `SHEET 0${levelIdx + 1} / 0${gym.levels.length}`,
    layout.header.x + layout.header.width - 18,
    layout.header.y + 18,
  );
  const locText = gym.location
    ? `${gym.location.city}, ${gym.location.country}`
    : `${level.grid.width}×${level.grid.height} GRID`;
  ctx.fillText(locText, layout.header.x + layout.header.width - 18, layout.header.y + 48);

  // Plan frame
  ctx.fillStyle = palette.panel;
  ctx.fillRect(
    layout.planFrame.x,
    layout.planFrame.y,
    layout.planFrame.width,
    layout.planFrame.height,
  );
  ctx.strokeStyle = palette.ruleStrong;
  ctx.lineWidth = 2;
  ctx.strokeRect(
    layout.planFrame.x,
    layout.planFrame.y,
    layout.planFrame.width,
    layout.planFrame.height,
  );

  if (snapshotCanvas) {
    ctx.drawImage(
      snapshotCanvas,
      layout.planFrame.x + 6,
      layout.planFrame.y + 6,
      layout.planFrame.width - 12,
      layout.planFrame.height - 12,
    );
  } else {
    drawDraftingPlan(ctx, level, layout.planFrame, palette, metrics);
  }

  // KPI strip
  const totalTonnage = metrics
    ? metrics.steps.reduce((sum, s) => sum + s.tonnageKg, 0)
    : 0;
  const kpis: Array<{ label: string; value: string }> = metrics
    ? [
        { label: 'ROUTE DISTANCE', value: `${metrics.totalMeters} m` },
        { label: 'FLOORS CLIMBED', value: `${metrics.floorsClimbed}↑ / ${metrics.floorsDescended}↓` },
        { label: 'TONNAGE', value: `${totalTonnage.toLocaleString()} kg` },
        {
          label: 'SUPERSET AUDIT',
          value: metrics.supersetAudit.hasRisk
            ? `${metrics.supersetAudit.crossFloorRiskCount} RISK`
            : 'CLEAN',
        },
      ]
    : [
        { label: 'LEVELS', value: `${gym.levels.length}` },
        { label: 'STATIONS', value: `${level.stations.length}` },
        { label: 'FOOTPRINT', value: `${level.grid.width}×${level.grid.height}` },
        { label: 'SCALE', value: `${METERS_PER_TILE} m/tile` },
      ];

  layout.kpiCells.forEach((cell, idx) => {
    const kpi = kpis[idx];
    if (!kpi) return;
    ctx.fillStyle = palette.panel;
    ctx.fillRect(cell.x, cell.y, cell.width, cell.height);
    ctx.strokeStyle = palette.ruleStrong;
    ctx.lineWidth = 2;
    ctx.strokeRect(cell.x, cell.y, cell.width, cell.height);

    ctx.fillStyle = palette.inkMuted;
    ctx.font = '700 10px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(kpi.label, cell.x + 12, cell.y + 12);

    ctx.fillStyle = palette.ink;
    ctx.font = '800 20px monospace';
    ctx.fillText(kpi.value, cell.x + 12, cell.y + 34);
  });

  // Ledger block
  ctx.fillStyle = palette.panel;
  ctx.fillRect(layout.ledger.x, layout.ledger.y, layout.ledger.width, layout.ledger.height);
  ctx.strokeStyle = palette.ruleStrong;
  ctx.lineWidth = 2;
  ctx.strokeRect(layout.ledger.x, layout.ledger.y, layout.ledger.width, layout.ledger.height);

  ctx.fillStyle = palette.ink;
  ctx.font = '800 13px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    metrics ? 'SESSION ROUTE & TONNAGE LEDGER' : 'STATION DIRECTORY',
    layout.ledger.x + 14,
    layout.ledger.y + 14,
  );

  ctx.strokeStyle = palette.ruleDefault;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(layout.ledger.x + 12, layout.ledger.y + 38);
  ctx.lineTo(layout.ledger.x + layout.ledger.width - 12, layout.ledger.y + 38);
  ctx.stroke();

  const rowStartY = layout.ledger.y + 44;
  if (metrics) {
    const visibleSteps = metrics.steps.slice(0, layout.maxVisibleLedgerRows);
    visibleSteps.forEach((step, idx) => {
      const ry = rowStartY + idx * layout.ledgerRowHeight;
      ctx.fillStyle = palette.ink;
      ctx.font = '700 11px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        `${String(idx + 1).padStart(2, '0')} [${step.levelCode}] ${step.exerciseTitle.slice(0, 26)}`,
        layout.ledger.x + 14,
        ry + 4,
      );

      ctx.fillStyle = palette.inkMuted;
      ctx.font = '500 10px monospace';
      ctx.fillText(
        `${step.stationLabel} · ${step.workingSets}s · ${step.tonnageKg}kg`,
        layout.ledger.x + 14,
        ry + 18,
      );

      ctx.fillStyle = step.crossFloorFromPrevious ? palette.intentWarning : palette.accentPrimary;
      ctx.font = '700 11px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(
        `+${step.metersFromPrevious}m`,
        layout.ledger.x + layout.ledger.width - 14,
        ry + 8,
      );
    });
  } else {
    const equipmentStations = level.stations
      .filter((s) => STATION_BY_KIND[s.kind].isEquipment)
      .slice(0, layout.maxVisibleLedgerRows);
    equipmentStations.forEach((station, idx) => {
      const ry = rowStartY + idx * layout.ledgerRowHeight;
      const def = STATION_BY_KIND[station.kind];
      ctx.fillStyle = palette.ink;
      ctx.font = '700 11px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        `${String(idx + 1).padStart(2, '0')} ${station.label ?? def.name}`,
        layout.ledger.x + 14,
        ry + 6,
      );
      ctx.fillStyle = palette.inkMuted;
      ctx.textAlign = 'right';
      ctx.fillText(
        `(${station.x},${station.y})`,
        layout.ledger.x + layout.ledger.width - 14,
        ry + 6,
      );
    });
  }

  // Footer strip
  ctx.fillStyle = palette.sunken;
  ctx.fillRect(layout.footer.x, layout.footer.y, layout.footer.width, layout.footer.height);
  ctx.strokeStyle = palette.ruleDefault;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(layout.footer.x, layout.footer.y, layout.footer.width, layout.footer.height);

  ctx.fillStyle = palette.inkSecondary;
  ctx.font = '600 11px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `SCALE 1 TILE = ${METERS_PER_TILE}m · GYMSPEC ${gym.schemaVersion.toUpperCase()} · ${layout.scale}X ARCHITECTURAL PRINT`,
    layout.footer.x + 14,
    layout.footer.y + layout.footer.height / 2,
  );

  ctx.textAlign = 'right';
  ctx.fillText(
    'HEVY LABS STUDIO',
    layout.footer.x + layout.footer.width - 14,
    layout.footer.y + layout.footer.height / 2,
  );

  ctx.restore();

  return { canvas, layout, palette };
}

export async function exportPrintCardBlob(
  canvas: HTMLCanvasElement,
  type = 'image/png',
  quality?: number,
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Canvas failed to export print card image blob.'));
          return;
        }
        resolve(blob);
      },
      type,
      quality,
    );
  });
}

export async function downloadPrintCardPng(
  input: RenderPrintCardInput & { filename?: string },
): Promise<{ filename: string; blob: Blob }> {
  const { canvas } = renderArchitecturalPrintCard(input);
  const blob = await exportPrintCardBlob(canvas, 'image/png');
  const slug = input.gym.id.replace(/[^a-z0-9-]+/gi, '-').toLowerCase();
  const filename = input.filename?.trim() || `${slug}-print-card.png`;

  if (typeof document !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const objectUrl = URL.createObjectURL(blob);
    try {
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.click();
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  return { filename, blob };
}
