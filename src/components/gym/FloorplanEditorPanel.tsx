'use client';

import { useMemo, useRef, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  InlineAction,
  Input,
  Switch,
  TextArea,
  useCopyToClipboard,
  useToast,
} from '@rtkelly-labs/design-system';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BrickWall,
  Check,
  Copy,
  Crosshair,
  DoorOpen,
  Image as ImageIcon,
  Layers,
  MousePointer,
  Paintbrush,
  Plus,
  Redo2,
  RotateCw,
  Ruler,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  Wrench,
} from 'lucide-react';
import {
  FLOOR_CATALOG,
  STATION_CATALOG,
  STATION_VARIANT_CATALOG,
  type StationCategory,
} from '@/lib/gym/catalog';
import {
  addGymLevel,
  removeGymLevel,
  removeLastWallFromLevel,
} from '@/lib/gym/editorHistory';
import {
  buildGymTopologyPrompt,
  parseTopologyProposal,
  solveGymLayoutFromWorkouts,
} from '@/lib/gym/layoutSolver';
import {
  getDefaultLevel,
  getLevelById,
  type DoorKind,
  type DoorOrientation,
  type FloorKind,
  type GymSpec,
  type LevelConnectorKind,
  type StationKind,
  type StationRotation,
  type StationVariant,
  type WallSegmentKind,
} from '@/lib/gym/schema';
import type { HevyExerciseTemplate, HevyWorkout } from '@/lib/hevy/types';
import type { TracingUnderlayConfig } from './topdown/renderer';

export type ArchitecturalTool =
  | { kind: 'inspect' }
  | {
      kind: 'station';
      stationKind: StationKind;
      rotation: StationRotation;
      variant: StationVariant;
    }
  | { kind: 'floor'; floorKind: FloorKind }
  | { kind: 'wall'; wallKind: WallSegmentKind }
  | {
      kind: 'door';
      doorKind: Exclude<DoorKind, 'open'>;
      orientation: DoorOrientation;
    }
  | { kind: 'connector'; connectorKind: LevelConnectorKind };

export interface FloorplanEditorPanelProps {
  gym: GymSpec;
  activeLevelId: string;
  onSelectLevel: (levelId: string) => void;
  onApplyGym: (nextGym: GymSpec) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  tool: ArchitecturalTool;
  onToolChange: (tool: ArchitecturalTool) => void;
  workouts: readonly HevyWorkout[];
  templates: readonly HevyExerciseTemplate[];
  underlay: TracingUnderlayConfig | null;
  onUnderlayChange: (next: TracingUnderlayConfig | null) => void;
  calibrationMode?: boolean;
  onCalibrationModeChange?: (active: boolean) => void;
  calibrationReferenceMeters?: number;
  onCalibrationReferenceMetersChange?: (meters: number) => void;
  className?: string;
}

const FLOOR_PRESETS: ReadonlyArray<{
  code: 'B1' | 'L1' | 'L2';
  name: string;
  elevation: number;
  defaultFloor: FloorKind;
}> = [
  { code: 'B1', name: 'Pool & Wellness', elevation: -1, defaultFloor: 'pool_deck' },
  { code: 'L1', name: 'Cardio Mezzanine', elevation: 1, defaultFloor: 'rubber' },
  { code: 'L2', name: 'Rooftop Studio', elevation: 2, defaultFloor: 'wood' },
];

const ROTATION_LABELS: Record<StationRotation, string> = {
  0: 'S',
  1: 'E',
  2: 'N',
  3: 'W',
};

const STATION_CATEGORIES: ReadonlyArray<{ id: 'all' | StationCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'strength', label: 'Strength' },
  { id: 'functional', label: 'Functional' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'wet', label: 'Wet / Pool' },
  { id: 'decor', label: 'Decor' },
];

const WALL_KINDS: ReadonlyArray<{ kind: WallSegmentKind; label: string }> = [
  { kind: 'solid', label: 'Solid' },
  { kind: 'glass', label: 'Glass' },
  { kind: 'wet', label: 'Wet Tile' },
];

const DOOR_KINDS: ReadonlyArray<{ kind: Exclude<DoorKind, 'open'>; label: string }> = [
  { kind: 'swing', label: 'Swing' },
  { kind: 'double', label: 'Double' },
  { kind: 'turnstile', label: 'Turnstile' },
];

const CONNECTOR_KINDS: ReadonlyArray<{ kind: LevelConnectorKind; label: string }> = [
  { kind: 'stairs', label: 'Stairs' },
  { kind: 'elevator', label: 'Elevator' },
];

export function FloorplanEditorPanel({
  gym,
  activeLevelId,
  onSelectLevel,
  onApplyGym,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  tool,
  onToolChange,
  workouts,
  templates,
  underlay,
  onUnderlayChange,
  calibrationMode: controlledCalibrationMode,
  onCalibrationModeChange,
  calibrationReferenceMeters: controlledRefMeters,
  onCalibrationReferenceMetersChange,
  className,
}: FloorplanEditorPanelProps) {
  const { show } = useToast();
  const { copied, copy } = useCopyToClipboard(2000);

  const [stationCategory, setStationCategory] = useState<'all' | StationCategory>('all');
  const [autoBuildFloors, setAutoBuildFloors] = useState<1 | 2 | 3>(2);
  const [proposalText, setProposalText] = useState<string>('');
  const [proposalErrors, setProposalErrors] = useState<string[]>([]);
  const [proposalWarnings, setProposalWarnings] = useState<string[]>([]);
  const [underlayFilename, setUnderlayFilename] = useState<string | null>(null);
  const [internalCalibrationMode, setInternalCalibrationMode] = useState<boolean>(false);
  const [internalRefMeters, setInternalRefMeters] = useState<number>(25);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeLevel = useMemo(
    () => getLevelById(gym, activeLevelId),
    [activeLevelId, gym],
  );

  const calibrationMode = controlledCalibrationMode ?? internalCalibrationMode;
  const calibrationMeters =
    controlledRefMeters ?? underlay?.calibrationMeters ?? internalRefMeters;

  const setCalibrationMode = (next: boolean) => {
    if (controlledCalibrationMode === undefined) {
      setInternalCalibrationMode(next);
    }
    onCalibrationModeChange?.(next);
  };

  const setCalibrationMeters = (next: number) => {
    const safe = Number.isFinite(next) && next > 0 ? next : 10;
    if (controlledRefMeters === undefined) {
      setInternalRefMeters(safe);
    }
    onCalibrationReferenceMetersChange?.(safe);
    if (underlay) {
      onUnderlayChange({ ...underlay, calibrationMeters: safe });
    }
  };

  const filteredStations = useMemo(
    () =>
      stationCategory === 'all'
        ? STATION_CATALOG
        : STATION_CATALOG.filter((item) => item.category === stationCategory),
    [stationCategory],
  );

  const existingCodes = useMemo(
    () => new Set(gym.levels.map((lvl) => lvl.code.toUpperCase())),
    [gym.levels],
  );

  const handleAddFloorPreset = (preset: (typeof FLOOR_PRESETS)[number]) => {
    const beforeIds = new Set(gym.levels.map((l) => l.id));
    const nextGym = addGymLevel(gym, {
      code: preset.code,
      name: preset.name,
      elevation: preset.elevation,
      width: activeLevel.grid.width,
      height: activeLevel.grid.height,
      defaultFloor: preset.defaultFloor,
    });
    const addedLevel = nextGym.levels.find((l) => !beforeIds.has(l.id));
    onApplyGym(nextGym);
    if (addedLevel) {
      onSelectLevel(addedLevel.id);
    }
    show({
      title: `Added floor ${preset.code}`,
      description: 'Linked with a reciprocal stair connector to the nearest level.',
      intent: 'success',
    });
  };

  const handleDeleteActiveFloor = () => {
    if (gym.levels.length <= 1) return;
    const removedCode = activeLevel.code;
    const nextGym = removeGymLevel(gym, activeLevel.id);
    onApplyGym(nextGym);
    onSelectLevel(getDefaultLevel(nextGym).id);
    show({
      title: `Removed floor ${removedCode}`,
      description: 'Cleaned dangling stair and elevator links across remaining levels.',
      intent: 'info',
    });
  };

  const handleUndoLastWall = () => {
    const nextGym = removeLastWallFromLevel(gym, activeLevel.id);
    if (nextGym === gym) return;
    onApplyGym(nextGym);
    show({
      title: 'Removed last wall segment',
      description: `Updated ${activeLevel.code}.`,
      intent: 'info',
    });
  };

  const handleAutoBuildFromHevy = () => {
    const solved = solveGymLayoutFromWorkouts({
      workouts,
      templates,
      options: { floors: autoBuildFloors },
    });
    onApplyGym(solved);
    onSelectLevel(getDefaultLevel(solved).id);
    const totalStations = solved.levels.reduce((sum, lvl) => sum + lvl.stations.length, 0);
    show({
      title: `Auto-built ${solved.levels.length}F gym from Hevy`,
      description: `Placed ${totalStations} stations from ${workouts.length} workouts.`,
      intent: 'success',
    });
  };

  const handleParseTopology = () => {
    const result = parseTopologyProposal(proposalText);
    if (!result.ok) {
      setProposalErrors(result.errors);
      setProposalWarnings([]);
      show({
        title: 'Could not parse gym topology',
        description: result.errors[0],
        intent: 'danger',
      });
      return;
    }
    setProposalErrors([]);
    setProposalWarnings(result.warnings);
    onApplyGym(result.gym);
    onSelectLevel(getDefaultLevel(result.gym).id);
    show({
      title: `Loaded ${result.gym.name}`,
      description: `Parsed via ${result.source === 'json' ? 'GymSpec 0.1-beta JSON' : 'walkthrough shorthand'} (${result.gym.levels.length} floor${result.gym.levels.length === 1 ? '' : 's'}).`,
      intent: 'success',
    });
  };

  const handleCopyVlmPrompt = async () => {
    const bundle = buildGymTopologyPrompt({
      gymName: gym.name,
      floorsHint: autoBuildFloors,
      walkthroughNotes: proposalText.trim() || undefined,
      includeExampleJson: true,
    });
    const combined = `${bundle.systemPrompt}\n\n${bundle.userPrompt}`;
    const ok = await copy(combined);
    show({
      title: ok ? 'Copied VLM walkthrough prompt' : 'Clipboard copy blocked',
      description: ok
        ? 'Paste into your vision model with gym photos or a floorplan sketch.'
        : 'Allow clipboard permissions in your browser to copy the prompt.',
      intent: ok ? 'success' : 'warning',
    });
  };

  const handleUnderlayFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      setUnderlayFilename(file.name);
      onUnderlayChange({
        image: img,
        opacity: underlay?.opacity ?? 0.45,
        scale: underlay?.scale ?? 1,
        offsetX: underlay?.offsetX ?? 0,
        offsetY: underlay?.offsetY ?? 0,
        rotationDeg: underlay?.rotationDeg ?? 0,
        calibrationPoints: [],
        calibrationMeters,
      });
      show({
        title: 'Loaded local tracing underlay',
        description: `${file.name} stays 100% in browser memory.`,
        intent: 'success',
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      show({
        title: 'Could not read image file',
        description: 'Choose a PNG, JPEG, or WebP floorplan screenshot.',
        intent: 'danger',
      });
    };
    img.src = objectUrl;
  };

  const handleClearUnderlay = () => {
    setUnderlayFilename(null);
    setCalibrationMode(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    onUnderlayChange(null);
    show({ title: 'Cleared tracing underlay', intent: 'info' });
  };

  const patchUnderlay = (patch: Partial<TracingUnderlayConfig>) => {
    if (!underlay) return;
    onUnderlayChange({ ...underlay, ...patch });
  };

  const calibrationPointsCount = underlay?.calibrationPoints?.length ?? 0;

  return (
    <div className={`flex flex-col gap-4 ${className ?? ''}`}>
      {/* 1. Multi-Floor Manager & Undo/Redo */}
      <Card
        variant="panel"
        accent="primary"
        badge="MULTI-FLOOR"
        title="Levels & History"
        description="Manage stacked floor slabs with automatic stair connectors and 40-step undo history."
      >
        <div className="mt-4 flex flex-col gap-3 font-mono text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-edge-default bg-surface-raised p-2">
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!canUndo}
                onClick={onUndo}
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Undo</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!canRedo}
                onClick={onRedo}
              >
                <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Redo</span>
              </Button>
            </div>
            <span className="text-content-muted">Ctrl+Z / Ctrl+Shift+Z</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-bold uppercase text-content-muted">
              Active Floors ({gym.levels.length})
            </span>
            <div className="flex flex-col gap-1">
              {gym.levels.map((level) => {
                const isActive = level.id === activeLevel.id;
                return (
                  <button
                    key={level.id}
                    type="button"
                    onClick={() => onSelectLevel(level.id)}
                    className={`flex items-center justify-between border-2 px-2.5 py-1.5 text-left ${
                      isActive
                        ? 'border-edge-strong bg-accent-primary font-bold text-content-inverse'
                        : 'border-edge-default bg-surface-raised text-content-primary hover:border-edge-strong'
                    }`}
                  >
                    <span>
                      {level.code} · {level.name}
                    </span>
                    <span>
                      el {level.elevation >= 0 ? `+${level.elevation}` : level.elevation} ·{' '}
                      {level.stations.length} stn
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-edge-subtle pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {FLOOR_PRESETS.map((preset) => (
                <Button
                  key={preset.code}
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={existingCodes.has(preset.code)}
                  onClick={() => handleAddFloorPreset(preset)}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add {preset.code}</span>
                </Button>
              ))}
            </div>

            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={gym.levels.length <= 1}
              onClick={handleDeleteActiveFloor}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete {activeLevel.code}</span>
            </Button>
          </div>
        </div>
      </Card>

      {/* 2. Architectural Tool Picker */}
      <Card
        variant="panel"
        accent="secondary"
        badge="CAD TOOLS"
        title="Architectural Tool Picker"
        description="Place stations, paint all 11 floor materials, or draft walls, doors, and vertical shafts."
      >
        <div className="mt-4 flex flex-col gap-3 font-mono text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={tool.kind === 'inspect' ? 'primary' : 'secondary'}
              onClick={() => onToolChange({ kind: 'inspect' })}
            >
              <MousePointer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Inspect / Select</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tool.kind === 'station' ? 'primary' : 'secondary'}
              onClick={() =>
                onToolChange(
                  tool.kind === 'station'
                    ? tool
                    : {
                        kind: 'station',
                        stationKind: 'power_rack',
                        rotation: 0,
                        variant: 'standard',
                      },
                )
              }
            >
              <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Place Station</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tool.kind === 'floor' ? 'primary' : 'secondary'}
              onClick={() =>
                onToolChange(
                  tool.kind === 'floor'
                    ? tool
                    : { kind: 'floor', floorKind: 'rubber' },
                )
              }
            >
              <Paintbrush className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Paint Floor</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tool.kind === 'wall' ? 'primary' : 'secondary'}
              onClick={() =>
                onToolChange(
                  tool.kind === 'wall' ? tool : { kind: 'wall', wallKind: 'solid' },
                )
              }
            >
              <BrickWall className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Wall</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tool.kind === 'door' ? 'primary' : 'secondary'}
              onClick={() =>
                onToolChange(
                  tool.kind === 'door'
                    ? tool
                    : { kind: 'door', doorKind: 'swing', orientation: 'h' },
                )
              }
            >
              <DoorOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Door</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tool.kind === 'connector' ? 'primary' : 'secondary'}
              onClick={() =>
                onToolChange(
                  tool.kind === 'connector'
                    ? tool
                    : { kind: 'connector', connectorKind: 'stairs' },
                )
              }
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Connector</span>
            </Button>
          </div>

          {tool.kind === 'station' && (
            <div className="flex flex-col gap-2.5 border-t border-edge-subtle pt-3">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap gap-1">
                  {STATION_CATEGORIES.map((cat) => (
                    <Button
                      key={cat.id}
                      type="button"
                      size="sm"
                      variant={stationCategory === cat.id ? 'primary' : 'secondary'}
                      onClick={() => setStationCategory(cat.id)}
                    >
                      {cat.label}
                    </Button>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    onToolChange({
                      ...tool,
                      rotation: ((tool.rotation + 1) % 4) as StationRotation,
                    })
                  }
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Facing {ROTATION_LABELS[tool.rotation]}</span>
                </Button>
              </div>

              <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto border border-edge-default bg-surface-sunken p-1.5">
                {filteredStations.map((item) => {
                  const active = tool.stationKind === item.kind;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() =>
                        onToolChange({ ...tool, stationKind: item.kind })
                      }
                      className={`border px-2 py-1 text-left ${
                        active
                          ? 'border-edge-strong bg-accent-primary font-bold text-content-inverse'
                          : 'border-edge-subtle bg-surface-raised text-content-primary hover:border-edge-strong'
                      }`}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-1">
                {STATION_VARIANT_CATALOG.map((swatch) => (
                  <button
                    key={swatch.id}
                    type="button"
                    onClick={() => onToolChange({ ...tool, variant: swatch.id })}
                    className={`border px-2 py-0.5 ${
                      tool.variant === swatch.id
                        ? 'border-edge-strong bg-accent-secondary font-bold text-content-inverse'
                        : 'border-edge-subtle bg-surface-raised text-content-primary hover:border-edge-strong'
                    }`}
                  >
                    {swatch.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tool.kind === 'floor' && (
            <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase text-content-muted">
                  Floor Materials ({FLOOR_CATALOG.length})
                </span>
                <Badge accent="quiet">{tool.floorKind}</Badge>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {FLOOR_CATALOG.map((material) => {
                  const active = tool.floorKind === material.kind;
                  return (
                    <button
                      key={material.kind}
                      type="button"
                      onClick={() =>
                        onToolChange({ kind: 'floor', floorKind: material.kind })
                      }
                      className={`flex items-center justify-between border px-2 py-1.5 text-left ${
                        active
                          ? 'border-edge-strong bg-accent-primary font-bold text-content-inverse'
                          : 'border-edge-default bg-surface-raised text-content-primary hover:border-edge-strong'
                      }`}
                    >
                      <span>{material.name}</span>
                      {!material.walkable && <span>[BLOCK]</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tool.kind === 'wall' && (
            <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase text-content-muted">Wall Type</span>
                <InlineAction
                  tone="quiet"
                  disabled={!activeLevel.walls || activeLevel.walls.length === 0}
                  onClick={handleUndoLastWall}
                >
                  remove last wall ({activeLevel.walls?.length ?? 0})
                </InlineAction>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {WALL_KINDS.map((item) => (
                  <Button
                    key={item.kind}
                    type="button"
                    size="sm"
                    variant={tool.wallKind === item.kind ? 'primary' : 'secondary'}
                    onClick={() => onToolChange({ kind: 'wall', wallKind: item.kind })}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {tool.kind === 'door' && (
            <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
              <div className="grid grid-cols-3 gap-1.5">
                {DOOR_KINDS.map((item) => (
                  <Button
                    key={item.kind}
                    type="button"
                    size="sm"
                    variant={tool.doorKind === item.kind ? 'primary' : 'secondary'}
                    onClick={() =>
                      onToolChange({
                        kind: 'door',
                        doorKind: item.kind,
                        orientation: tool.orientation,
                      })
                    }
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-content-muted">ORIENTATION:</span>
                <Button
                  type="button"
                  size="sm"
                  variant={tool.orientation === 'h' ? 'primary' : 'secondary'}
                  onClick={() =>
                    onToolChange({ ...tool, orientation: 'h' })
                  }
                >
                  Horizontal (H)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={tool.orientation === 'v' ? 'primary' : 'secondary'}
                  onClick={() =>
                    onToolChange({ ...tool, orientation: 'v' })
                  }
                >
                  Vertical (V)
                </Button>
              </div>
            </div>
          )}

          {tool.kind === 'connector' && (
            <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
              <div className="grid grid-cols-2 gap-1.5">
                {CONNECTOR_KINDS.map((item) => (
                  <Button
                    key={item.kind}
                    type="button"
                    size="sm"
                    variant={tool.connectorKind === item.kind ? 'primary' : 'secondary'}
                    onClick={() =>
                      onToolChange({
                        kind: 'connector',
                        connectorKind: item.kind,
                      })
                    }
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
              {gym.levels.length < 2 && (
                <div className="border border-edge-subtle bg-surface-sunken px-2.5 py-2 text-content-muted">
                  Add a second floor above before placing vertical stair or elevator connectors.
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* 3. Auto-Build & Walkthrough Topology Importer */}
      <Card
        variant="panel"
        accent="info"
        badge="LAYOUT SOLVER"
        title="Auto-Build & Walkthrough Importer"
        description="Generate a multi-floor club from your Hevy history or paste a walkthrough / VLM JSON proposal."
      >
        <div className="mt-4 flex flex-col gap-3 font-mono text-xs">
          <div className="flex flex-col gap-2 border border-edge-default bg-surface-raised p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold uppercase text-content-muted">Target Floors</span>
              <div className="flex items-center gap-1">
                {([1, 2, 3] as const).map((floors) => (
                  <Button
                    key={floors}
                    type="button"
                    size="sm"
                    variant={autoBuildFloors === floors ? 'primary' : 'secondary'}
                    onClick={() => setAutoBuildFloors(floors)}
                  >
                    {floors}F
                  </Button>
                ))}
              </div>
            </div>
            <Button
              type="button"
              variant="primary"
              onClick={handleAutoBuildFromHevy}
            >
              <Wand2 className="h-4 w-4" aria-hidden="true" />
              <span>Auto-Build My Gym From Hevy</span>
            </Button>
          </div>

          <TextArea
            label="Walkthrough Description or GymSpec 0.1-beta JSON"
            rows={4}
            value={proposalText}
            onChange={(e) => setProposalText(e.target.value)}
            placeholder="3 floors: basement 25m pool and sauna, ground 3 power racks + turf, upper 4 treadmills"
            helperText="Accepts plain-English facility notes or raw JSON from a vision model."
          />

          {proposalErrors.length > 0 && (
            <ul className="border-2 border-intent-danger bg-surface-sunken p-2.5 text-intent-danger">
              {proposalErrors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          )}

          {proposalWarnings.length > 0 && (
            <ul className="border border-edge-default bg-surface-sunken p-2.5 text-content-muted">
              {proposalWarnings.map((warn, idx) => (
                <li key={idx}>{warn}</li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={!proposalText.trim()}
              onClick={handleParseTopology}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Import Topology</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void handleCopyVlmPrompt()}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copied ? 'Prompt Copied' : 'Copy VLM Walkthrough Prompt'}</span>
            </Button>
          </div>
        </div>
      </Card>

      {/* 4. Tracing Underlay & 2-Point Scale Calibrator */}
      <Card
        variant="panel"
        accent="quiet"
        badge="LOCAL ONLY"
        title="Tracing Underlay & Scale Calibrator"
        description="Trace any floorplan, fire-escape sign, or satellite image locally in browser memory."
      >
        <div className="mt-4 flex flex-col gap-3 font-mono text-xs">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUnderlayFileSelect}
            className="sr-only"
            id="gym-underlay-file-input"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{underlay?.image ? 'Replace Floorplan Image' : 'Load Floorplan Image'}</span>
            </Button>
            {underlay?.image && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleClearUnderlay}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Underlay</span>
              </Button>
            )}
          </div>

          {underlayFilename && underlay?.image && (
            <div className="flex items-center justify-between border border-edge-subtle bg-surface-sunken px-2.5 py-1.5">
              <span className="truncate text-content-primary">{underlayFilename}</span>
              <Badge accent="info">MEMORY ONLY</Badge>
            </div>
          )}

          {underlay?.image && (
            <div className="flex flex-col gap-3 border-t border-edge-subtle pt-3">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="underlay-opacity" className="text-content-muted">
                    OPACITY
                  </label>
                  <span className="font-bold text-content-primary">
                    {Math.round(underlay.opacity * 100)}%
                  </span>
                </div>
                <input
                  id="underlay-opacity"
                  type="range"
                  min={0}
                  max={0.9}
                  step={0.05}
                  value={underlay.opacity}
                  onChange={(e) =>
                    patchUnderlay({ opacity: Number.parseFloat(e.target.value) })
                  }
                  className="w-full accent-accent-primary"
                />
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="underlay-scale" className="text-content-muted">
                    SCALE
                  </label>
                  <span className="font-bold text-content-primary">
                    {underlay.scale.toFixed(2)}×
                  </span>
                </div>
                <input
                  id="underlay-scale"
                  type="range"
                  min={0.5}
                  max={2.5}
                  step={0.05}
                  value={underlay.scale}
                  onChange={(e) =>
                    patchUnderlay({ scale: Number.parseFloat(e.target.value) })
                  }
                  className="w-full accent-accent-primary"
                />
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="underlay-rotation" className="text-content-muted">
                    ROTATION
                  </label>
                  <span className="font-bold text-content-primary">
                    {Math.round(underlay.rotationDeg)}°
                  </span>
                </div>
                <input
                  id="underlay-rotation"
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={underlay.rotationDeg}
                  onChange={(e) =>
                    patchUnderlay({ rotationDeg: Number.parseFloat(e.target.value) })
                  }
                  className="w-full accent-accent-primary"
                />
                <div className="flex gap-1">
                  {([-90, 0, 90] as const).map((deg) => (
                    <Button
                      key={deg}
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => patchUnderlay({ rotationDeg: deg })}
                    >
                      {deg}°
                    </Button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 border-t border-edge-subtle pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-content-muted">NUDGE OFFSET (TILES)</span>
                  <span className="font-bold text-content-primary">
                    X {underlay.offsetX.toFixed(2)} · Y {underlay.offsetY.toFixed(2)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    aria-label="Nudge underlay left"
                    onClick={() =>
                      patchUnderlay({ offsetX: Math.round((underlay.offsetX - 0.25) * 100) / 100 })
                    }
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    aria-label="Nudge underlay right"
                    onClick={() =>
                      patchUnderlay({ offsetX: Math.round((underlay.offsetX + 0.25) * 100) / 100 })
                    }
                  >
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    aria-label="Nudge underlay up"
                    onClick={() =>
                      patchUnderlay({ offsetY: Math.round((underlay.offsetY - 0.25) * 100) / 100 })
                    }
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    aria-label="Nudge underlay down"
                    onClick={() =>
                      patchUnderlay({ offsetY: Math.round((underlay.offsetY + 0.25) * 100) / 100 })
                    }
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => patchUnderlay({ offsetX: 0, offsetY: 0 })}
                  >
                    <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Center</span>
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold uppercase text-content-muted">
                    <Ruler className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
                    <span>2-Point Scale Calibrator</span>
                  </div>
                  <Badge accent={calibrationMode ? 'primary' : 'quiet'}>
                    {calibrationPointsCount}/2 PTS
                  </Badge>
                </div>

                <Switch
                  label="2-Point Scale Calibrate"
                  helperText="Click two known reference landmarks on the underlay to compute exact tile scale."
                  checked={calibrationMode}
                  onCheckedChange={setCalibrationMode}
                />

                <Input
                  label="Reference Length (meters)"
                  type="number"
                  min={1}
                  max={200}
                  step={0.5}
                  value={String(calibrationMeters)}
                  onChange={(e) =>
                    setCalibrationMeters(Number.parseFloat(e.target.value))
                  }
                  helperText="e.g. 25m lap pool lane or 10m gym wall"
                />

                {calibrationPointsCount > 0 && (
                  <InlineAction
                    tone="quiet"
                    onClick={() => patchUnderlay({ calibrationPoints: [] })}
                  >
                    reset calibration points
                  </InlineAction>
                )}
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
