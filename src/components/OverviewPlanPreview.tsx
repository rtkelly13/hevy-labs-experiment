'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Button, useToast } from '@rtkelly-labs/design-system';
import { ArrowRight, Compass, Database, Flame, Layers, MapPin, Zap } from 'lucide-react';
import { STATION_BY_KIND } from '@/lib/gym/catalog';
import {
  getStationIntensity,
  type GymHevyProjection,
  type StationHeatStats,
} from '@/lib/gym/mapper';
import { PRESET_GYMS } from '@/lib/gym/presets';
import {
  getDefaultLevel,
  type FloorKind,
  type GymDoor,
  type GymLevel,
  type GymLevelConnector,
  type GymRoom,
  type GymSpec,
  type GymStation,
  type GymWallSegment,
  type RoomKind,
  type StationKind,
} from '@/lib/gym/schema';

export interface OverviewPlanPreviewProps {
  gym?: GymSpec;
  projection?: GymHevyProjection | null;
  isLiveTelemetry: boolean;
}

export interface OverviewQuickConnectProps {
  oauthReady: boolean;
}

const CELL = 44;
const PAD_X = 28;
const PAD_Y = 24;
const COL_LABELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const CAD_STATION_SYMBOL: Record<StationKind, string> = {
  power_rack: 'RACK',
  bench_press: 'BNCH',
  incline_bench: 'INC',
  deadlift_platform: 'DL',
  smith_machine: 'SMITH',
  cable_tower: 'CBL',
  cable_crossover: 'CBL',
  lat_pulldown: 'LAT',
  preacher_curl: 'CURL',
  dumbbell_rack: 'DB',
  kettlebell_zone: 'KB',
  pullup_rig: 'RIG',
  leg_press: 'LEG',
  rowing_machine: 'ROW',
  bike_erg: 'BIKE',
  ski_erg: 'SKI',
  treadmill: 'TRD',
  ab_mat: 'MAT',
  lap_pool: 'POOL',
  sauna_bench: 'SAUNA',
  shower_stall: 'SHWR',
  changing_bench: 'CHNG',
  turnstile_gate: 'GATE',
  espresso_bar: 'CAFE',
  smoothie_bar: 'BAR',
  locker_bank: 'LOCK',
  arcade_speaker: 'SPK',
  front_desk: 'DESK',
  water_cooler: 'H2O',
  potted_plant: 'PLNT',
  mirror_wall: 'MIR',
};

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

function getFloorTileStyle(kind: FloorKind): { fill: string; fillOpacity: number } | null {
  switch (kind) {
    case 'pool_water':
      return { fill: 'var(--ds-intent-info)', fillOpacity: 0.16 };
    case 'turf':
      return { fill: 'var(--ds-intent-success)', fillOpacity: 0.12 };
    case 'sauna_wood':
      return { fill: 'var(--ds-intent-warning)', fillOpacity: 0.14 };
    case 'wet_tile':
      return { fill: 'var(--ds-intent-info)', fillOpacity: 0.06 };
    case 'wood':
      return { fill: 'var(--ds-surface-raised)', fillOpacity: 0.75 };
    case 'mat':
      return { fill: 'var(--ds-accent-primary)', fillOpacity: 0.1 };
    case 'tile':
      return { fill: 'var(--ds-surface-raised)', fillOpacity: 0.35 };
    case 'void':
      return { fill: 'url(#overview-atrium-hatch)', fillOpacity: 1 };
    default:
      return null;
  }
}

function getRoomLabelColor(kind: RoomKind): string {
  switch (kind) {
    case 'pool':
      return 'var(--ds-intent-info)';
    case 'turf':
      return 'var(--ds-intent-success)';
    case 'sauna':
      return 'var(--ds-intent-warning)';
    case 'strength':
      return 'var(--ds-text-primary)';
    case 'cardio':
      return 'var(--ds-accent-primary)';
    default:
      return 'var(--ds-text-muted)';
  }
}

function getHeatColor(intensity: number): string {
  if (intensity >= 0.65) return 'var(--ds-accent-tertiary)';
  if (intensity >= 0.3) return 'var(--ds-accent-primary)';
  return 'var(--ds-intent-success)';
}

function renderWall(wall: GymWallSegment, idx: number) {
  const x1 = PAD_X + wall.x1 * CELL;
  const y1 = PAD_Y + wall.y1 * CELL;
  const x2 = PAD_X + wall.x2 * CELL;
  const y2 = PAD_Y + wall.y2 * CELL;

  if (wall.kind === 'glass') {
    return (
      <g key={wall.id ?? `wall-${idx}`}>
        <line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="var(--ds-intent-info)"
          strokeWidth={2.5}
          strokeDasharray="6 3"
          strokeOpacity={0.85}
        />
      </g>
    );
  }

  return (
    <line
      key={wall.id ?? `wall-${idx}`}
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={wall.kind === 'wet' ? 'var(--ds-border-default)' : 'var(--ds-border-strong)'}
      strokeWidth={wall.kind === 'solid' ? 3 : 2.5}
      strokeLinecap="square"
    />
  );
}

function renderDoor(door: GymDoor, idx: number) {
  const x = PAD_X + door.x * CELL;
  const y = PAD_Y + door.y * CELL;
  const isHorizontal = door.orientation === 'h';
  const dir = door.swingDir ?? 1;

  const gapRect = isHorizontal ? (
    <rect
      x={x + 4}
      y={y - 3}
      width={CELL - 8}
      height={6}
      fill="var(--ds-surface-sunken)"
    />
  ) : (
    <rect
      x={x - 3}
      y={y + 4}
      width={6}
      height={CELL - 8}
      fill="var(--ds-surface-sunken)"
    />
  );

  if (door.kind === 'open') {
    return <g key={door.id ?? `door-${idx}`}>{gapRect}</g>;
  }

  if (door.kind === 'turnstile') {
    return (
      <g key={door.id ?? `door-${idx}`}>
        {gapRect}
        {isHorizontal ? (
          <g stroke="var(--ds-accent-secondary)" strokeWidth={2}>
            <line x1={x + 12} y1={y - 5} x2={x + 12} y2={y + 5} />
            <line x1={x + CELL - 12} y1={y - 5} x2={x + CELL - 12} y2={y + 5} />
            <line x1={x + 12} y1={y} x2={x + CELL - 12} y2={y} strokeDasharray="3 3" />
          </g>
        ) : (
          <g stroke="var(--ds-accent-secondary)" strokeWidth={2}>
            <line x1={x - 5} y1={y + 12} x2={x + 5} y2={y + 12} />
            <line x1={x - 5} y1={y + CELL - 12} x2={x + 5} y2={y + CELL - 12} />
            <line x1={x} y1={y + 12} x2={x} y2={y + CELL - 12} strokeDasharray="3 3" />
          </g>
        )}
      </g>
    );
  }

  if (door.kind === 'double') {
    const leaf = (CELL - 12) / 2;
    return (
      <g key={door.id ?? `door-${idx}`}>
        {gapRect}
        {isHorizontal ? (
          <g stroke="var(--ds-border-default)" strokeWidth={1.5} fill="none">
            <line x1={x + 6} y1={y} x2={x + 6} y2={y + leaf} />
            <line x1={x + CELL - 6} y1={y} x2={x + CELL - 6} y2={y + leaf} />
            <path d={`M ${x + 6} ${y + leaf} Q ${x + CELL / 2} ${y + leaf} ${x + CELL / 2} ${y}`} strokeOpacity={0.5} />
            <path d={`M ${x + CELL - 6} ${y + leaf} Q ${x + CELL / 2} ${y + leaf} ${x + CELL / 2} ${y}`} strokeOpacity={0.5} />
          </g>
        ) : (
          <g stroke="var(--ds-border-default)" strokeWidth={1.5} fill="none">
            <line x1={x} y1={y + 6} x2={x + leaf} y2={y + 6} />
            <line x1={x} y1={y + CELL - 6} x2={x + leaf} y2={y + CELL - 6} />
            <path d={`M ${x + leaf} ${y + 6} Q ${x + leaf} ${y + CELL / 2} ${x} ${y + CELL / 2}`} strokeOpacity={0.5} />
            <path d={`M ${x + leaf} ${y + CELL - 6} Q ${x + leaf} ${y + CELL / 2} ${x} ${y + CELL / 2}`} strokeOpacity={0.5} />
          </g>
        )}
      </g>
    );
  }

  // Single swing door
  const leaf = CELL - 12;
  return (
    <g key={door.id ?? `door-${idx}`}>
      {gapRect}
      {isHorizontal ? (
        <g stroke="var(--ds-border-default)" strokeWidth={1.5} fill="none">
          <line x1={x + 6} y1={y} x2={x + 6} y2={y + leaf * dir} />
          <path
            d={`M ${x + 6} ${y + leaf * dir} A ${leaf} ${leaf} 0 0 ${dir > 0 ? 0 : 1} ${x + 6 + leaf} ${y}`}
            strokeOpacity={0.55}
          />
        </g>
      ) : (
        <g stroke="var(--ds-border-default)" strokeWidth={1.5} fill="none">
          <line x1={x} y1={y + 6} x2={x + leaf * dir} y2={y + 6} />
          <path
            d={`M ${x + leaf * dir} ${y + 6} A ${leaf} ${leaf} 0 0 ${dir > 0 ? 1 : 0} ${x} ${y + 6 + leaf}`}
            strokeOpacity={0.55}
          />
        </g>
      )}
    </g>
  );
}

function renderConnector(
  connector: GymLevelConnector,
  levels: readonly GymLevel[],
  onJumpLevel: (levelId: string) => void,
) {
  const x = PAD_X + connector.x * CELL + 4;
  const y = PAD_Y + connector.y * CELL + 4;
  const w = (connector.width ?? 1) * CELL - 8;
  const h = (connector.height ?? 1) * CELL - 8;
  const targetId = connector.connectsLevels[0];
  const targetCodes = connector.connectsLevels
    .map((id) => levels.find((lvl) => lvl.id === id)?.code ?? id.toUpperCase())
    .join('/');

  const handleActivate = () => {
    if (targetId) {
      onJumpLevel(targetId);
    }
  };

  return (
    <g
      key={connector.id}
      role="button"
      tabIndex={0}
      aria-label={`${connector.label ?? connector.kind} to ${targetCodes}`}
      onClick={handleActivate}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleActivate();
        }
      }}
      className="cursor-pointer"
    >
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill="var(--ds-surface-raised)"
        stroke="var(--ds-accent-secondary)"
        strokeWidth={1.5}
      />
      {connector.kind === 'stairs' ? (
        <g stroke="var(--ds-accent-secondary)" strokeWidth={1.2} strokeOpacity={0.8}>
          <line x1={x + 4} y1={y + 6} x2={x + w - 4} y2={y + 6} />
          <line x1={x + 4} y1={y + 11} x2={x + w - 4} y2={y + 11} />
          <line x1={x + 4} y1={y + 16} x2={x + w - 4} y2={y + 16} />
          <line x1={x + 4} y1={y + 21} x2={x + w - 4} y2={y + 21} />
        </g>
      ) : (
        <g stroke="var(--ds-accent-secondary)" strokeWidth={1.1} strokeOpacity={0.7}>
          <line x1={x + 3} y1={y + 3} x2={x + w - 3} y2={y + h - 10} />
          <line x1={x + w - 3} y1={y + 3} x2={x + 3} y2={y + h - 10} />
        </g>
      )}
      <text
        x={x + w / 2}
        y={y + h - 3}
        textAnchor="middle"
        fill="var(--ds-accent-secondary)"
        fontSize={7.5}
        fontWeight={700}
        fontFamily="var(--ds-font-mono)"
      >
        {connector.kind === 'stairs' ? 'STAIR' : 'LIFT'}
      </text>
    </g>
  );
}

function getLevelHeatCount(level: GymLevel, projection: GymHevyProjection | null | undefined): number {
  if (!projection) return 0;
  let active = 0;
  for (const station of level.stations) {
    if ((projection.byStationId[station.id]?.visits ?? 0) > 0) {
      active += 1;
    }
  }
  return active;
}

export function OverviewQuickConnect({ oauthReady }: OverviewQuickConnectProps) {
  const router = useRouter();
  const { show } = useToast();
  const [launchingDemo, setLaunchingDemo] = useState(false);

  const handleLaunchDemo = async () => {
    setLaunchingDemo(true);
    try {
      const response = await fetch('/api/auth/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true }),
      });
      if (!response.ok) {
        throw new Error(`Status ${response.status}`);
      }
      show({
        title: 'Judge Demo active',
        description: 'Loaded 8-week training dataset onto the floorplan.',
        intent: 'info',
      });
      router.refresh();
    } catch {
      show({
        title: 'Could not launch Demo Mode',
        intent: 'danger',
      });
    } finally {
      setLaunchingDemo(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Button
        type="button"
        variant="primary"
        bracketed
        pending={launchingDemo}
        onClick={handleLaunchDemo}
      >
        Launch Judge Demo
      </Button>
      <Button href={oauthReady ? '/api/auth/login' : '/lab/settings'} variant="secondary">
        Connect Hevy OAuth
      </Button>
    </div>
  );
}

export function OverviewPlanPreview({
  gym = PRESET_GYMS[0],
  projection = null,
  isLiveTelemetry,
}: OverviewPlanPreviewProps) {
  const defaultLevel = getDefaultLevel(gym);
  const [activeLevelId, setActiveLevelId] = useState<string>(defaultLevel.id);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);

  const activeLevel = useMemo(
    () => gym.levels.find((lvl) => lvl.id === activeLevelId) ?? defaultLevel,
    [gym.levels, activeLevelId, defaultLevel],
  );

  const gridW = activeLevel.grid.width;
  const gridH = activeLevel.grid.height;
  const svgW = PAD_X * 2 + gridW * CELL;
  const svgH = PAD_Y * 2 + gridH * CELL;

  const poolBounds = useMemo(() => {
    const poolTiles = activeLevel.floors.filter((t) => t.kind === 'pool_water');
    if (poolTiles.length === 0) return null;
    const minX = Math.min(...poolTiles.map((t) => t.x));
    const maxX = Math.max(...poolTiles.map((t) => t.x));
    const minY = Math.min(...poolTiles.map((t) => t.y));
    const maxY = Math.max(...poolTiles.map((t) => t.y));
    return {
      x: PAD_X + minX * CELL,
      y: PAD_Y + minY * CELL,
      w: (maxX - minX + 1) * CELL,
      h: (maxY - minY + 1) * CELL,
    };
  }, [activeLevel.floors]);

  const voidBounds = useMemo(() => {
    const voidTiles = activeLevel.floors.filter((t) => t.kind === 'void');
    if (voidTiles.length === 0) return null;
    const minX = Math.min(...voidTiles.map((t) => t.x));
    const maxX = Math.max(...voidTiles.map((t) => t.x));
    const minY = Math.min(...voidTiles.map((t) => t.y));
    const maxY = Math.max(...voidTiles.map((t) => t.y));
    return {
      x: PAD_X + minX * CELL,
      y: PAD_Y + minY * CELL,
      w: (maxX - minX + 1) * CELL,
      h: (maxY - minY + 1) * CELL,
    };
  }, [activeLevel.floors]);

  const levelHotStations = useMemo(() => {
    if (!projection) return [];
    return activeLevel.stations
      .map((station) => ({
        station,
        stats: projection.byStationId[station.id],
      }))
      .filter((entry): entry is { station: GymStation; stats: StationHeatStats } =>
        Boolean(entry.stats && entry.stats.visits > 0),
      )
      .sort((a, b) => b.stats.tonnageKg - a.stats.tonnageKg || b.stats.visits - a.stats.visits);
  }, [activeLevel.stations, projection]);

  const selectedStation = useMemo(() => {
    if (selectedStationId) {
      const exact = activeLevel.stations.find((s) => s.id === selectedStationId);
      if (exact) return exact;
    }
    return levelHotStations[0]?.station ?? activeLevel.stations.find((s) => STATION_BY_KIND[s.kind].isEquipment) ?? null;
  }, [activeLevel.stations, levelHotStations, selectedStationId]);

  const selectedStats = selectedStation && projection ? projection.byStationId[selectedStation.id] : undefined;

  const handleSelectFloor = (levelId: string) => {
    setActiveLevelId(levelId);
    setSelectedStationId(null);
  };

  return (
    <section
      aria-label="Interactive Architectural Gym Plan"
      className="border-2 border-edge-strong bg-surface-raised shadow-hard-md"
    >
      {/* Blueprint Title Strip & Floor Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-edge-strong bg-surface-base px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-accent-primary" aria-hidden="true" />
            <h2 className="font-display text-base font-bold uppercase tracking-wider text-content-primary">
              {gym.name}
            </h2>
          </div>
          <span className="flex items-center gap-1 font-mono text-xs text-content-muted">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            {gym.location ? `${gym.location.city} · ${gym.levels.length} Floors` : `${gym.levels.length} Floors`}
          </span>
          {isLiveTelemetry && projection && projection.matchedExercisesCount > 0 ? (
            <Badge accent="primary">
              <Flame className="mr-1 inline h-3 w-3" aria-hidden="true" />
              {projection.matchedExercisesCount} MAPPED SETS ACTIVE
            </Badge>
          ) : (
            <Badge accent="quiet">ARCHITECTURAL PLAN</Badge>
          )}
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Select gym floor">
          {gym.levels.map((level) => {
            const active = level.id === activeLevel.id;
            const hotCount = getLevelHeatCount(level, projection);
            return (
              <button
                key={level.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectFloor(level.id)}
                className={
                  active
                    ? 'flex items-center gap-1.5 border-2 border-edge-strong bg-accent-primary px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider text-content-inverse'
                    : 'flex items-center gap-1.5 border-2 border-edge-subtle bg-surface-raised px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider text-content-secondary hover:border-edge-strong hover:text-content-primary'
                }
              >
                <span>{level.code}</span>
                {isLiveTelemetry && hotCount > 0 && (
                  <span
                    className={
                      active
                        ? 'font-mono text-[10px] opacity-90 tabular-nums'
                        : 'font-mono text-[10px] text-accent-primary tabular-nums'
                    }
                  >
                    ·{hotCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Architectural CAD SVG + Club Brief & Direct CTAs */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="border-b-2 border-edge-strong bg-surface-sunken p-3 sm:p-4 lg:col-span-8 lg:border-b-0 lg:border-r-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
            <span className="font-bold uppercase tracking-wider text-content-primary">
              [{activeLevel.code}] {activeLevel.name}
            </span>
            <span className="text-content-muted tabular-nums">
              {gridW}m × {gridH}m · {activeLevel.stations.length} stations
            </span>
          </div>

          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            aria-label={`${gym.name} floor ${activeLevel.code} architectural plan`}
            className="block h-auto w-full border border-edge-subtle bg-surface-sunken"
          >
            <title>{`${gym.name} · ${activeLevel.code} ${activeLevel.name}`}</title>
            <defs>
              <pattern
                id="overview-atrium-hatch"
                width={10}
                height={10}
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1={0}
                  y1={0}
                  x2={0}
                  y2={10}
                  stroke="var(--ds-border-subtle)"
                  strokeWidth={1.5}
                />
              </pattern>
            </defs>

            {/* Architectural Axis Coordinates */}
            {Array.from({ length: gridW }).map((_, col) => (
              <text
                key={`col-${col}`}
                x={PAD_X + (col + 0.5) * CELL}
                y={PAD_Y - 8}
                textAnchor="middle"
                fill="var(--ds-text-muted)"
                fontSize={8.5}
                fontFamily="var(--ds-font-mono)"
              >
                {COL_LABELS[col]}
              </text>
            ))}
            {Array.from({ length: gridH }).map((_, row) => (
              <text
                key={`row-${row}`}
                x={PAD_X - 10}
                y={PAD_Y + (row + 0.5) * CELL + 3}
                textAnchor="end"
                fill="var(--ds-text-muted)"
                fontSize={8.5}
                fontFamily="var(--ds-font-mono)"
              >
                {String(row + 1).padStart(2, '0')}
              </text>
            ))}

            {/* Base Floor Slab */}
            <rect
              x={PAD_X}
              y={PAD_Y}
              width={gridW * CELL}
              height={gridH * CELL}
              fill="var(--ds-surface-base)"
            />

            {/* Zone Surface Tiles */}
            {activeLevel.floors.map((tile) => {
              const style = getFloorTileStyle(tile.kind);
              if (!style) return null;
              return (
                <rect
                  key={`tile-${tile.x}-${tile.y}`}
                  x={PAD_X + tile.x * CELL}
                  y={PAD_Y + tile.y * CELL}
                  width={CELL}
                  height={CELL}
                  fill={style.fill}
                  fillOpacity={style.fillOpacity}
                />
              );
            })}

            {/* Pool Lane Lines (B1 25m Lap Pool) */}
            {poolBounds && (
              <g stroke="var(--ds-intent-info)" strokeOpacity={0.55}>
                <rect
                  x={poolBounds.x + 2}
                  y={poolBounds.y + 2}
                  width={poolBounds.w - 4}
                  height={poolBounds.h - 4}
                  fill="none"
                  strokeWidth={1.5}
                />
                {[1, 2, 3].map((lane) => {
                  const ly = poolBounds.y + (poolBounds.h / 4) * lane;
                  return (
                    <line
                      key={`lane-${lane}`}
                      x1={poolBounds.x + 10}
                      y1={ly}
                      x2={poolBounds.x + poolBounds.w - 10}
                      y2={ly}
                      strokeWidth={1}
                      strokeDasharray="6 4"
                    />
                  );
                })}
              </g>
            )}

            {/* Open Atrium Callout (L1) */}
            {voidBounds && (
              <g>
                <rect
                  x={voidBounds.x}
                  y={voidBounds.y}
                  width={voidBounds.w}
                  height={voidBounds.h}
                  fill="none"
                  stroke="var(--ds-border-default)"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
                <text
                  x={voidBounds.x + voidBounds.w / 2}
                  y={voidBounds.y + voidBounds.h / 2}
                  textAnchor="middle"
                  fill="var(--ds-text-muted)"
                  fontSize={9.5}
                  fontWeight={700}
                  letterSpacing={1.4}
                  fontFamily="var(--ds-font-mono)"
                >
                  OPEN ATRIUM
                </text>
              </g>
            )}

            {/* Structural Hairline Grid */}
            {Array.from({ length: gridW + 1 }).map((_, col) => (
              <line
                key={`gx-${col}`}
                x1={PAD_X + col * CELL}
                y1={PAD_Y}
                x2={PAD_X + col * CELL}
                y2={PAD_Y + gridH * CELL}
                stroke="var(--ds-border-subtle)"
                strokeWidth={0.75}
                strokeOpacity={0.45}
              />
            ))}
            {Array.from({ length: gridH + 1 }).map((_, row) => (
              <line
                key={`gy-${row}`}
                x1={PAD_X}
                y1={PAD_Y + row * CELL}
                x2={PAD_X + gridW * CELL}
                y2={PAD_Y + row * CELL}
                stroke="var(--ds-border-subtle)"
                strokeWidth={0.75}
                strokeOpacity={0.45}
              />
            ))}

            {/* Room Zones & Architectural Labels */}
            {(activeLevel.rooms ?? []).map((room: GymRoom) => (
              <g key={room.id}>
                <rect
                  x={PAD_X + room.x * CELL}
                  y={PAD_Y + room.y * CELL}
                  width={room.width * CELL}
                  height={room.height * CELL}
                  fill="none"
                  stroke="var(--ds-border-subtle)"
                  strokeWidth={1}
                  strokeOpacity={0.7}
                />
                <text
                  x={PAD_X + room.x * CELL + 6}
                  y={PAD_Y + room.y * CELL + 13}
                  fill={getRoomLabelColor(room.kind)}
                  fontSize={8.5}
                  fontWeight={700}
                  letterSpacing={0.8}
                  fontFamily="var(--ds-font-mono)"
                >
                  {room.name.toUpperCase()}
                </text>
              </g>
            ))}

            {/* Outer Building Envelope */}
            <rect
              x={PAD_X}
              y={PAD_Y}
              width={gridW * CELL}
              height={gridH * CELL}
              fill="none"
              stroke="var(--ds-border-strong)"
              strokeWidth={3}
            />

            {/* Interior Architectural Walls */}
            {(activeLevel.walls ?? []).map((wall, idx) => renderWall(wall, idx))}

            {/* Doors & Gates */}
            {(activeLevel.doors ?? []).map((door, idx) => renderDoor(door, idx))}

            {/* Vertical Circulation Connectors (Stairs & Lift) */}
            {(activeLevel.connectors ?? []).map((connector) =>
              renderConnector(connector, gym.levels, handleSelectFloor),
            )}

            {/* Stations + Live Hevy Telemetry Heat Dots */}
            {activeLevel.stations.map((station) => {
              const def = STATION_BY_KIND[station.kind];
              const stats = projection?.byStationId[station.id];
              const intensity =
                isLiveTelemetry && projection && stats
                  ? Math.max(
                      getStationIntensity(stats, projection, 'tonnage'),
                      getStationIntensity(stats, projection, 'visits') * 0.7,
                    )
                  : 0;
              const isActiveHeat = intensity > 0;
              const isSelected = selectedStation?.id === station.id;
              const heatColor = getHeatColor(intensity);

              const cx = PAD_X + (station.x + 0.5) * CELL;
              const cy = PAD_Y + (station.y + 0.5) * CELL;
              const cadSymbol = CAD_STATION_SYMBOL[station.kind];
              const boxSize = def.isEquipment ? 24 : 21;
              const half = boxSize / 2;
              const label = station.label ?? def.name;

              return (
                <g
                  key={station.id}
                  role="button"
                  tabIndex={0}
                  aria-label={
                    stats && stats.visits > 0
                      ? `${label}, ${stats.visits} visits, ${stats.workingSets} working sets`
                      : label
                  }
                  onClick={() => setSelectedStationId(station.id)}
                  onMouseEnter={() => setSelectedStationId(station.id)}
                  onFocus={() => setSelectedStationId(station.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedStationId(station.id);
                    }
                  }}
                  className="cursor-pointer"
                >
                  {/* Heat tile glow when Hevy telemetry maps to this station */}
                  {isActiveHeat && (
                    <rect
                      x={PAD_X + station.x * CELL + 2}
                      y={PAD_Y + station.y * CELL + 2}
                      width={CELL - 4}
                      height={CELL - 4}
                      fill={heatColor}
                      fillOpacity={0.14 + intensity * 0.2}
                      stroke={heatColor}
                      strokeWidth={isSelected ? 2 : 1}
                      strokeOpacity={0.85}
                    />
                  )}

                  {/* Station architectural footprint */}
                  <rect
                    x={cx - half}
                    y={cy - half}
                    width={boxSize}
                    height={boxSize}
                    fill={
                      isSelected
                        ? 'var(--ds-accent-primary)'
                        : def.isEquipment
                          ? 'var(--ds-surface-raised)'
                          : 'var(--ds-surface-base)'
                    }
                    stroke={
                      isSelected
                        ? 'var(--ds-border-strong)'
                        : isActiveHeat
                          ? heatColor
                          : def.isEquipment
                            ? 'var(--ds-border-default)'
                            : 'var(--ds-border-subtle)'
                    }
                    strokeWidth={isSelected || isActiveHeat ? 2 : 1.25}
                  />

                  {/* Short architectural code inside equipment station */}
                  <text
                    x={cx}
                    y={cy + 3}
                    textAnchor="middle"
                    fill={
                      isSelected
                        ? 'var(--ds-text-inverse)'
                        : isActiveHeat
                          ? heatColor
                          : def.isEquipment
                            ? 'var(--ds-text-primary)'
                            : 'var(--ds-text-muted)'
                    }
                    fontSize={cadSymbol.length >= 5 ? 6 : def.isEquipment ? 7 : 6.4}
                    fontWeight={700}
                    fontFamily="var(--ds-font-mono)"
                  >
                    {cadSymbol}
                  </text>

                  {/* Hevy telemetry dot */}
                  {isActiveHeat && (
                    <circle
                      cx={cx + half - 2}
                      cy={cy - half + 2}
                      r={4}
                      fill={heatColor}
                      stroke="var(--ds-surface-sunken)"
                      strokeWidth={1.5}
                    />
                  )}
                </g>
              );
            })}
          </svg>

          {/* Compact CAD Inspector Strip */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border border-edge-subtle bg-surface-base px-3 py-2 font-mono text-xs">
            {selectedStation ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold uppercase text-accent-primary">
                    {selectedStation.label ?? STATION_BY_KIND[selectedStation.kind].name}
                  </span>
                  <span className="text-content-muted">
                    {COL_LABELS[selectedStation.x]}
                    {String(selectedStation.y + 1).padStart(2, '0')} · {activeLevel.code}
                  </span>
                </div>
                {selectedStats && selectedStats.visits > 0 ? (
                  <div className="flex flex-wrap items-center gap-3 text-content-secondary tabular-nums">
                    <span>{selectedStats.visits} visits</span>
                    <span>{selectedStats.workingSets} sets</span>
                    <span>{formatNumber(selectedStats.tonnageKg)} kg</span>
                  </div>
                ) : (
                  <span className="text-content-muted">
                    {isLiveTelemetry ? 'No mapped sets on this station' : 'Connect Hevy for live heat'}
                  </span>
                )}
              </>
            ) : (
              <span className="text-content-muted">Select a station to inspect floor telemetry</span>
            )}
          </div>
        </div>

        {/* Right Rail: Zones, Heat Summary, Primary & Secondary CTAs */}
        <div className="flex flex-col justify-between gap-5 p-4 sm:p-5 lg:col-span-4">
          <div className="flex flex-col gap-4">
            <div>
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-content-muted">
                <Layers className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
                <span>Floor {activeLevel.code} Zones</span>
              </div>
              <ul className="mt-2.5 flex flex-col gap-1.5">
                {(activeLevel.rooms ?? []).map((room) => (
                  <li
                    key={room.id}
                    className="flex items-center justify-between border border-edge-subtle bg-surface-base px-2.5 py-1.5 font-mono text-xs"
                  >
                    <span className="font-medium text-content-primary">{room.name}</span>
                    <span className="text-content-muted tabular-nums">
                      {room.width}×{room.height}m
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {isLiveTelemetry && levelHotStations.length > 0 ? (
              <div>
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-content-muted">
                  <Zap className="h-3.5 w-3.5 text-accent-tertiary" aria-hidden="true" />
                  <span>Top Active Stations ({activeLevel.code})</span>
                </div>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {levelHotStations.slice(0, 3).map(({ station, stats }) => {
                    const label = station.label ?? STATION_BY_KIND[station.kind].name;
                    return (
                      <li key={station.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedStationId(station.id)}
                          className="flex w-full items-center justify-between border border-edge-subtle bg-surface-base px-2.5 py-1.5 text-left font-mono text-xs hover:border-edge-strong"
                        >
                          <span className="truncate font-medium text-content-primary">{label}</span>
                          <span className="ml-2 shrink-0 text-accent-primary tabular-nums">
                            {stats.workingSets} sets · {formatNumber(stats.tonnageKg)} kg
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <div className="border border-edge-subtle bg-surface-base p-3 font-mono text-xs text-content-secondary">
                Switch between <span className="font-bold text-content-primary">B1</span>,{' '}
                <span className="font-bold text-content-primary">GF</span>, and{' '}
                <span className="font-bold text-content-primary">L1</span> or click stairs and
                lifts to inspect rooms, equipment stations, and live workout heat.
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2.5 border-t border-edge-subtle pt-4">
            <Button href="/lab/gym-world" variant="primary" bracketed className="w-full justify-between">
              <span>Open Architectural Gym Atlas</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button href="/lab/explorer" variant="secondary" className="w-full justify-between">
              <span className="flex items-center gap-2">
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                Inspect Data Explorer
              </span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
