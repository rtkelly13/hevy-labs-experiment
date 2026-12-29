'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Button, Card, Switch, useToast } from '@rtkelly-labs/design-system';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Compass,
  Download,
  Dumbbell,
  Layers,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Waves,
} from 'lucide-react';
import { renderTopDownGym, type TopDownTheme } from '@/components/gym/topdown/renderer';
import {
  getMachineArchetypesByGroup,
  MACHINE_ARCHETYPE_BY_ID,
  MACHINE_ARCHETYPES,
  MACHINE_CATALOG_GROUPS,
  type MachineCatalogGroup,
} from '@/lib/gym/machineCatalog';
import { projectWorkoutsOntoGym } from '@/lib/gym/mapper';
import {
  compileQuestionnaireToGymSpec,
  scoreQuestionnaireHevyCoverage,
  UK_REGIONAL_GYM_TEMPLATES,
  type GymQuestionnaireDraft,
  type QuestionnaireFloorPlan,
  type QuestionnaireLayoutShape,
} from '@/lib/gym/questionnaireBuilder';
import { getAllStations, serializeGymSpec, type SurroundingStyle } from '@/lib/gym/schema';
import { saveCustomGym } from '@/lib/gym/storage';
import type { LabSnapshot } from '@/lib/hevy/types';

interface GymQuestionnaireWizardProps {
  initialSnapshot: LabSnapshot;
}

const STEPS = [
  { id: 1, label: 'Location & Starter', icon: MapPin },
  { id: 2, label: 'Building & Floors', icon: Building2 },
  { id: 3, label: 'Zones & Wet Spa', icon: Waves },
  { id: 4, label: 'Equipment (68)', icon: Dumbbell },
  { id: 5, label: 'Review & Open', icon: Check },
] as const;

const FLOOR_PLAN_OPTIONS: ReadonlyArray<{
  id: QuestionnaireFloorPlan;
  title: string;
  desc: string;
}> = [
  {
    id: 'two_floor_pool_atrium',
    title: '2F Pool Atrium Overlook',
    desc: 'Village Gym Liverpool signature: GF 23m pool/spa/studios below an elevated L1 gym floor looking down over the water.',
  },
  {
    id: 'two_floor_basement_strength',
    title: '2F Subterranean Iron Vault',
    desc: 'City-centre heritage unit: GF reception & conditioning above a B1 heavy barbell & machine basement.',
  },
  {
    id: 'single',
    title: '1F Single Open Floor',
    desc: 'Retail-park 24/7 warehouse or compact hotel room — everything on one level.',
  },
  {
    id: 'three_floor_stacked',
    title: '3F Stacked Flagship Club',
    desc: 'B1 pool & thermal suite, GF strength hall & reception, L1 cardio mezzanine.',
  },
];

const SHAPE_OPTIONS: ReadonlyArray<{ id: QuestionnaireLayoutShape; title: string; dims: string }> = [
  { id: 'wide_club', title: 'Wide Health Club', dims: '14×10 tiles (~28m × 20m)' },
  { id: 'warehouse_box', title: 'Retail Warehouse Span', dims: '16×11 tiles (~32m × 22m)' },
  { id: 'narrow_city', title: 'Deep City Unit', dims: '11×13 tiles (~22m × 26m)' },
  { id: 'compact_room', title: 'Compact Hotel / Studio', dims: '9×7 tiles (~18m × 14m)' },
];

const SURROUNDING_OPTIONS: ReadonlyArray<{ id: SurroundingStyle; label: string }> = [
  { id: 'retail_carpark', label: 'Hotel / Retail Car Park' },
  { id: 'city_street', label: 'City Centre Street' },
  { id: 'suburban_garden', label: 'Suburban Courtyard' },
  { id: 'industrial_yard', label: 'Industrial Yard' },
];

function quietBtnClass(active: boolean): string {
  return [
    'inline-flex cursor-pointer items-center justify-center gap-1.5 border px-2.5 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors',
    active
      ? 'border-edge-strong bg-accent-primary font-semibold text-content-inverse'
      : 'border-edge-default bg-surface-base text-content-secondary hover:border-edge-strong hover:text-content-primary',
  ].join(' ');
}

export function GymQuestionnaireWizard({ initialSnapshot }: GymQuestionnaireWizardProps) {
  const router = useRouter();
  const { show } = useToast();

  const [step, setStep] = useState<number>(1);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(UK_REGIONAL_GYM_TEMPLATES[0].id);
  const [draft, setDraft] = useState<GymQuestionnaireDraft>(() => ({
    ...UK_REGIONAL_GYM_TEMPLATES[0].draft,
    selectedMachines: [...UK_REGIONAL_GYM_TEMPLATES[0].draft.selectedMachines],
  }));

  const [machineGroup, setMachineGroup] = useState<MachineCatalogGroup>('lower_machines');
  const [machineSearch, setMachineSearch] = useState<string>('');
  const [previewTheme, setPreviewTheme] = useState<TopDownTheme>('print');
  const [previewLevelId, setPreviewLevelId] = useState<string>('l1');
  const [osmBusy, setOsmBusy] = useState<boolean>(false);
  const [osmNote, setOsmNote] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const compiledGym = useMemo(() => compileQuestionnaireToGymSpec(draft), [draft]);

  const activeLevelId = useMemo(() => {
    if (compiledGym.levels.some((l) => l.id === previewLevelId)) return previewLevelId;
    return compiledGym.levels.find((l) => l.elevation === 0)?.id ?? compiledGym.levels[0].id;
  }, [compiledGym.levels, previewLevelId]);

  const projection = useMemo(
    () =>
      projectWorkoutsOntoGym({
        gym: compiledGym,
        workouts: initialSnapshot.workouts,
        templates: initialSnapshot.exerciseTemplates,
      }),
    [compiledGym, initialSnapshot.exerciseTemplates, initialSnapshot.workouts],
  );

  const coverage = useMemo(
    () => scoreQuestionnaireHevyCoverage(compiledGym, initialSnapshot, draft.selectedMachines),
    [compiledGym, draft.selectedMachines, initialSnapshot],
  );

  const totalStations = useMemo(() => getAllStations(compiledGym).length, [compiledGym]);

  // Live deterministic Top-Down Architectural Plan preview
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = 640;
    const height = 430;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderTopDownGym(ctx, width, height, {
      gym: compiledGym,
      levelId: activeLevelId,
      theme: previewTheme,
      projection,
      heatmapMetric: 'tonnage',
      showHeatmap: true,
      reducedMotion: true,
      timeSec: 0,
    });
    ctx.restore();
  }, [activeLevelId, compiledGym, previewTheme, projection]);

  const applyTemplate = (templateId: string) => {
    const tpl = UK_REGIONAL_GYM_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setSelectedTemplateId(tpl.id);
    setDraft({
      ...tpl.draft,
      selectedMachines: [...tpl.draft.selectedMachines],
    });
    setPreviewLevelId(tpl.draft.floorPlan === 'two_floor_pool_atrium' ? 'l1' : 'gf');
    setOsmNote(null);
  };

  const toggleMachine = (id: string) => {
    setDraft((prev) => {
      const exists = prev.selectedMachines.includes(id);
      return {
        ...prev,
        selectedMachines: exists
          ? prev.selectedMachines.filter((m) => m !== id)
          : [...prev.selectedMachines, id],
      };
    });
  };

  const handleOsmLookup = async () => {
    setOsmBusy(true);
    setOsmNote(null);
    try {
      const res = await fetch(
        `/api/gym/osm-lookup?lat=${encodeURIComponent(draft.lat)}&lng=${encodeURIComponent(draft.lng)}`,
      );
      const body = (await res.json()) as {
        ok?: boolean;
        building?: { widthMeters?: number; depthMeters?: number; name?: string | null };
        source?: string;
        error?: string;
      };
      if (body.ok && body.building) {
        const w = Math.round(body.building.widthMeters ?? 28);
        const d = Math.round(body.building.depthMeters ?? 20);
        const nextShape: QuestionnaireLayoutShape =
          w >= 30 ? 'warehouse_box' : d > w + 2 ? 'narrow_city' : w <= 19 ? 'compact_room' : 'wide_club';
        setDraft((prev) => ({ ...prev, layoutShape: nextShape }));
        setOsmNote(
          `OSM ODbL matched ${w}m × ${d}m footprint (${body.source ?? 'public-osm'}) -> snapped shape to ${nextShape.replace('_', ' ')}.`,
        );
      } else {
        setOsmNote(body.error ?? 'No public OSM building footprint within 60m; keeping selected archetype.');
      }
    } catch {
      setOsmNote('Public OSM lookup offline; keeping deterministic archetype footprint.');
    } finally {
      setOsmBusy(false);
    }
  };

  const handleSaveAndOpen = () => {
    saveCustomGym(compiledGym);
    show({
      title: 'Gym saved to your Atlas',
      description: `${compiledGym.name} (${compiledGym.levels.length}F · ${totalStations} stations) saved locally.`,
      intent: 'success',
    });
    router.push(`/lab/gym-world?gym=${encodeURIComponent(compiledGym.id)}`);
  };

  const handleDownloadJson = () => {
    const json = serializeGymSpec(compiledGym);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${compiledGym.id}.gym.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const visibleMachines = useMemo(() => {
    const q = machineSearch.trim().toLowerCase();
    if (q) {
      return MACHINE_ARCHETYPES.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.shortCode.toLowerCase().includes(q) ||
          m.keywords.some((k) => k.toLowerCase().includes(q)),
      );
    }
    return getMachineArchetypesByGroup(machineGroup);
  }, [machineGroup, machineSearch]);

  return (
    <div className="flex flex-col gap-4 pt-2">
      {/* On-the-rails step progress bar */}
      <nav
        aria-label="Gym modeling steps"
        className="grid grid-cols-2 gap-1.5 border border-edge-strong bg-surface-raised p-2 sm:grid-cols-5"
      >
        {STEPS.map((s) => {
          const Icon = s.icon;
          const active = step === s.id;
          const done = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={[
                'flex cursor-pointer items-center gap-2 border px-2.5 py-2 text-left font-mono text-xs transition-colors',
                active
                  ? 'border-edge-strong bg-accent-primary font-semibold text-content-inverse'
                  : done
                    ? 'border-edge-strong bg-surface-base text-content-primary'
                    : 'border-edge-subtle bg-surface-base text-content-muted hover:border-edge-strong hover:text-content-primary',
              ].join(' ')}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {s.id}. {s.label}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* Left: Guided Questionnaire Steps */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          {step === 1 && (
            <Card>
              <div className="flex flex-col gap-4 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold uppercase tracking-wide text-content-primary">
                      1. Pick a UK Regional Starter or Your Own Gym
                    </h2>
                    <p className="font-mono text-xs text-content-muted">
                      Start from Village Gym Liverpool or 4 distinct city-centre / retail layouts outside Liverpool.
                    </p>
                  </div>
                  <Badge accent="info">PUBLIC DATA ONLY</Badge>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {UK_REGIONAL_GYM_TEMPLATES.map((tpl) => {
                    const active = selectedTemplateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyTemplate(tpl.id)}
                        className={[
                          'flex cursor-pointer flex-col gap-1 border p-3 text-left transition-colors',
                          active
                            ? 'border-edge-strong bg-surface-raised'
                            : 'border-edge-default bg-surface-base hover:border-edge-strong',
                        ].join(' ')}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-content-primary">
                            {tpl.name}
                          </span>
                          <Badge accent={active ? 'primary' : 'quiet'}>{tpl.archetypeTag}</Badge>
                        </div>
                        <span className="font-mono text-xs text-accent-primary">{tpl.regionLabel}</span>
                        <p className="text-xs text-content-secondary">{tpl.summary}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-3 border-t border-edge-subtle pt-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 font-mono text-xs text-content-secondary">
                    GYM NAME
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                      className="border border-edge-default bg-surface-base px-2.5 py-1.5 text-sm text-content-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1 font-mono text-xs text-content-secondary">
                    CITY / AREA
                    <input
                      type="text"
                      value={draft.city}
                      onChange={(e) => setDraft((p) => ({ ...p, city: e.target.value }))}
                      className="border border-edge-default bg-surface-base px-2.5 py-1.5 text-sm text-content-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1 font-mono text-xs text-content-secondary">
                    LATITUDE (PUBLIC OSM)
                    <input
                      type="number"
                      step="0.0001"
                      value={draft.lat}
                      onChange={(e) => setDraft((p) => ({ ...p, lat: Number(e.target.value) || 0 }))}
                      className="border border-edge-default bg-surface-base px-2.5 py-1.5 text-sm text-content-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1 font-mono text-xs text-content-secondary">
                    LONGITUDE (PUBLIC OSM)
                    <input
                      type="number"
                      step="0.0001"
                      value={draft.lng}
                      onChange={(e) => setDraft((p) => ({ ...p, lng: Number(e.target.value) || 0 }))}
                      className="border border-edge-default bg-surface-base px-2.5 py-1.5 text-sm text-content-primary"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border border-edge-subtle bg-surface-raised p-2.5">
                  <span className="font-mono text-xs text-content-secondary">
                    {osmNote ?? 'Optional: snap footprint shape from public OpenStreetMap ODbL building geometry.'}
                  </span>
                  <button
                    type="button"
                    onClick={handleOsmLookup}
                    disabled={osmBusy}
                    className={quietBtnClass(false)}
                  >
                    <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                    {osmBusy ? 'Checking OSM...' : 'Snap OSM Footprint'}
                  </button>
                </div>
              </div>
            </Card>
          )}

          {step === 2 && (
            <Card>
              <div className="flex flex-col gap-4 p-4">
                <div>
                  <h2 className="font-display text-base font-bold uppercase tracking-wide text-content-primary">
                    2. Building Structure, Floors &amp; Exterior Context
                  </h2>
                  <p className="font-mono text-xs text-content-muted">
                    Choose how levels stack—e.g. Village Gym Liverpool&apos;s elevated gym overlooking the pool, or a city-centre basement vault.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {FLOOR_PLAN_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, floorPlan: opt.id }))}
                      className={[
                        'flex cursor-pointer flex-col gap-1 border p-3 text-left transition-colors',
                        draft.floorPlan === opt.id
                          ? 'border-edge-strong bg-surface-raised'
                          : 'border-edge-default bg-surface-base hover:border-edge-strong',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-bold text-content-primary">{opt.title}</span>
                        {draft.floorPlan === opt.id && <Badge accent="primary">SELECTED</Badge>}
                      </div>
                      <p className="text-xs text-content-secondary">{opt.desc}</p>
                    </button>
                  ))}
                </div>

                <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
                  <span className="font-mono text-xs uppercase text-content-muted">FOOTPRINT PROPORTION</span>
                  <div className="grid grid-cols-2 gap-2">
                    {SHAPE_OPTIONS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, layoutShape: s.id }))}
                        className={[
                          'flex cursor-pointer flex-col gap-0.5 border p-2.5 text-left',
                          draft.layoutShape === s.id
                            ? 'border-edge-strong bg-surface-raised'
                            : 'border-edge-default bg-surface-base hover:border-edge-strong',
                        ].join(' ')}
                      >
                        <span className="font-mono text-xs font-semibold text-content-primary">{s.title}</span>
                        <span className="font-mono text-xs text-content-muted">{s.dims}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
                  <span className="font-mono text-xs uppercase text-content-muted">EXTERIOR SURROUNDINGS</span>
                  <div className="flex flex-wrap gap-1.5">
                    {SURROUNDING_OPTIONS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, surroundings: s.id }))}
                        className={quietBtnClass(draft.surroundings === s.id)}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          )}

          {step === 3 && (
            <Card>
              <div className="flex flex-col gap-4 p-4">
                <div>
                  <h2 className="font-display text-base font-bold uppercase tracking-wide text-content-primary">
                    3. Zones, Aquatics &amp; Club Amenities
                  </h2>
                  <p className="font-mono text-xs text-content-muted">
                    Toggle the spaces your club actually has—wet rooms, studios, and turf automatically re-partition the plan.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(
                    [
                      ['hasPool', '20m–25m Heated Lap Pool', 'Dedicated aquatics lane bay'],
                      ['hasWhirlpool', 'Whirlpool / Spa Pool', 'Hydrotherapy tub beside pool'],
                      ['hasSauna', 'Cedar Dry Sauna', 'Timber bench thermal room'],
                      ['hasSteamRoom', 'Aroma Steam Room', 'Tiled wet thermal booth'],
                      ['hasColdPlunge', 'Cold Plunge Contrast Tub', 'Post-sauna 6°C plunge'],
                      ['hasSpinStudio', 'Indoor Cycling / Spin Studio', 'Dedicated spin bike room'],
                      ['hasGroupStudio', 'Main Group Fitness Studio', 'Sprung-floor class studio'],
                      ['hasTurfZone', 'Functional Sprint Turf', 'Sled track, rig & kettlebells'],
                      ['hasCafeReception', 'Club Café & Reception Bar', 'Coffee/fuel counter at entry'],
                    ] as const
                  ).map(([key, label, hint]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-3 border border-edge-default bg-surface-base p-3"
                    >
                      <div className="flex flex-col">
                        <span className="font-mono text-xs font-semibold text-content-primary">{label}</span>
                        <span className="text-xs text-content-muted">{hint}</span>
                      </div>
                      <Switch
                        checked={draft[key]}
                        onCheckedChange={(checked) => setDraft((p) => ({ ...p, [key]: checked }))}
                        aria-label={label}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          )}

          {step === 4 && (
            <Card>
              <div className="flex flex-col gap-4 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold uppercase tracking-wide text-content-primary">
                      4. Equipment Capacity &amp; 68-Machine Catalog
                    </h2>
                    <p className="font-mono text-xs text-content-muted">
                      Brand-neutral taxonomy derived from open schemas (`free-exercise-db` Unlicense + `movekit` CC BY 4.0).
                    </p>
                  </div>
                  <Badge accent={coverage.coveragePct >= 80 ? 'success' : 'warning'}>
                    HEVY COVERAGE: {coverage.coveragePct}%
                  </Badge>
                </div>

                {/* Live Hevy Coverage Suggestions */}
                {coverage.suggestedMachineIds.length > 0 && (
                  <div className="flex flex-col gap-2 border border-edge-strong bg-surface-raised p-3">
                    <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-content-primary">
                      <Sparkles className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
                      <span>MISSING FROM YOUR HEVY WORKOUTS — 1-CLICK ADD:</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {coverage.suggestedMachineIds.map((id) => {
                        const arch = MACHINE_ARCHETYPE_BY_ID[id];
                        if (!arch) return null;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => toggleMachine(id)}
                            className={quietBtnClass(false)}
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            {arch.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Core Station Quantity Steppers */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      ['rackCount', 'Power Racks', 0, 8],
                      ['benchCount', 'Benches', 0, 8],
                      ['cableCount', 'Cable Bays', 0, 4],
                      ['cardioCount', 'Cardio Units', 0, 10],
                    ] as const
                  ).map(([key, label, min, max]) => (
                    <div key={key} className="flex flex-col gap-1.5 border border-edge-default bg-surface-base p-2.5">
                      <span className="font-mono text-xs text-content-muted">{label}</span>
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setDraft((p) => ({ ...p, [key]: Math.max(min, p[key] - 1) }))}
                          className={quietBtnClass(false)}
                          aria-label={`Decrease ${label}`}
                        >
                          -
                        </button>
                        <span className="font-mono text-sm font-bold text-content-primary">{draft[key]}</span>
                        <button
                          type="button"
                          onClick={() => setDraft((p) => ({ ...p, [key]: Math.min(max, p[key] + 1) }))}
                          className={quietBtnClass(false)}
                          aria-label={`Increase ${label}`}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Search + Group tabs */}
                <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
                  <div className="flex items-center gap-2 border border-edge-default bg-surface-base px-2.5 py-1.5">
                    <Search className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
                    <input
                      type="text"
                      value={machineSearch}
                      onChange={(e) => setMachineSearch(e.target.value)}
                      placeholder="Filter 68 machines (e.g. pendulum squat, pec deck, stair climber)..."
                      className="w-full bg-surface-base font-mono text-xs text-content-primary outline-none"
                    />
                  </div>

                  {!machineSearch.trim() && (
                    <div className="flex flex-wrap gap-1">
                      {MACHINE_CATALOG_GROUPS.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setMachineGroup(g.id)}
                          className={quietBtnClass(machineGroup === g.id)}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid max-h-64 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                    {visibleMachines.map((m) => {
                      const active = draft.selectedMachines.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleMachine(m.id)}
                          className={[
                            'flex cursor-pointer items-center justify-between gap-2 border px-2.5 py-2 text-left transition-colors',
                            active
                              ? 'border-edge-strong bg-surface-raised text-content-primary'
                              : 'border-edge-subtle bg-surface-base text-content-secondary hover:border-edge-strong',
                          ].join(' ')}
                        >
                          <div className="flex flex-col">
                            <span className="font-mono text-xs font-semibold text-content-primary">{m.name}</span>
                            <span className="font-mono text-xs text-content-muted">
                              {m.shortCode} · {m.loadMechanism.replace('_', ' ')}
                            </span>
                          </div>
                          <Badge accent={active ? 'primary' : 'quiet'}>{active ? 'ON' : '+'}</Badge>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </Card>
          )}

          {step === 5 && (
            <Card>
              <div className="flex flex-col gap-4 p-4">
                <div>
                  <h2 className="font-display text-base font-bold uppercase tracking-wide text-content-primary">
                    5. Review &amp; Launch Into Architectural Gym Atlas
                  </h2>
                  <p className="font-mono text-xs text-content-muted">
                    Save locally to your browser Atlas, export `.gym.json`, or open directly in the full multi-floor studio for fine CAD tweaks and cross-gym routine porting.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="border border-edge-default bg-surface-base p-3">
                    <span className="font-mono text-xs text-content-muted">FLOORS</span>
                    <div className="font-display text-xl font-bold text-content-primary">
                      {compiledGym.levels.length}F
                    </div>
                  </div>
                  <div className="border border-edge-default bg-surface-base p-3">
                    <span className="font-mono text-xs text-content-muted">STATIONS</span>
                    <div className="font-display text-xl font-bold text-content-primary">{totalStations}</div>
                  </div>
                  <div className="border border-edge-default bg-surface-base p-3">
                    <span className="font-mono text-xs text-content-muted">ARCHETYPES</span>
                    <div className="font-display text-xl font-bold text-content-primary">
                      {draft.selectedMachines.length}
                    </div>
                  </div>
                  <div className="border border-edge-default bg-surface-base p-3">
                    <span className="font-mono text-xs text-content-muted">HEVY MATCH</span>
                    <div className="font-display text-xl font-bold text-content-primary">
                      {coverage.coveragePct}%
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {compiledGym.amenities?.map((a) => (
                    <Badge key={a} accent="info">
                      {a}
                    </Badge>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-edge-subtle pt-3">
                  <Button variant="primary" onClick={handleSaveAndOpen}>
                    Save &amp; Open in Gym Atlas
                  </Button>
                  <button type="button" onClick={handleDownloadJson} className={quietBtnClass(false)}>
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export .gym.json
                  </button>
                </div>
              </div>
            </Card>
          )}

          {/* Bottom step navigation */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1}
              className={quietBtnClass(false)}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </button>
            <span className="font-mono text-xs text-content-muted">
              Step {step} of {STEPS.length} · {draft.selectedMachines.length} machines selected
            </span>
            {step < STEPS.length ? (
              <Button variant="primary" onClick={() => setStep((s) => Math.min(STEPS.length, s + 1))}>
                Next Step
                <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            ) : (
              <Button variant="primary" onClick={handleSaveAndOpen}>
                Save &amp; Open in Atlas
              </Button>
            )}
          </div>
        </div>

        {/* Right: Sticky Live Architectural Plan Preview */}
        <div className="flex flex-col gap-3 lg:sticky lg:top-4 lg:col-span-5">
          <Card>
            <div className="flex flex-col gap-3 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Layers className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                  <span className="font-display text-sm font-bold text-content-primary">{compiledGym.name}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPreviewTheme('print')}
                    className={quietBtnClass(previewTheme === 'print')}
                  >
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTheme('blueprint')}
                    className={quietBtnClass(previewTheme === 'blueprint')}
                  >
                    Blueprint
                  </button>
                </div>
              </div>

              {/* Floor selector */}
              <div className="flex flex-wrap gap-1">
                {compiledGym.levels.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setPreviewLevelId(lvl.id)}
                    className={quietBtnClass(activeLevelId === lvl.id)}
                  >
                    {lvl.code} · {lvl.name} ({lvl.stations.length})
                  </button>
                ))}
              </div>

              <div className="border border-edge-strong bg-surface-base">
                <canvas ref={canvasRef} className="block h-auto w-full" />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-content-muted">
                <span>
                  {compiledGym.location?.city}, {compiledGym.location?.country}
                </span>
                <span>
                  Hevy routine match: {coverage.matchedExercises}/{coverage.totalExercises} ({coverage.coveragePct}%)
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
