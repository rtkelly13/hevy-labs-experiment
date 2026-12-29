'use client';

import { useMemo, useRef, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  InlineAction,
  Input,
  Progress,
  Select,
  SeverityBadge,
  StatCard,
  TextArea,
  useCopyToClipboard,
  useToast,
} from '@rtkelly-labs/design-system';
import {
  AlertTriangle,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  CircleDashed,
  Compass,
  Copy,
  DollarSign,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Globe,
  Layers,
  MapPin,
  Satellite,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  BRAND_ARCHETYPES,
  BRAND_ARCHETYPE_BY_ID,
  SAMPLE_OSM_FOOTPRINTS,
  buildOverpassGymQuery,
  buildSatelliteTileGrid,
  computeAcquisitionReadiness,
  estimateWalkthroughCost,
  importGeoJsonFootprintToGym,
  seedGymFromLocationAndBrand,
  type AcquisitionReadinessTier,
  type BrandArchetypeId,
  type GeoJsonFootprintImportMetrics,
  type MicroContributionPrompt,
  type OsmFootprintSample,
  type OverpassElement,
} from '@/lib/gym/acquisition';
import { buildGymTopologyPrompt, parseTopologyProposal } from '@/lib/gym/layoutSolver';
import type { GymSpec } from '@/lib/gym/schema';
import type { HevyExerciseTemplate, HevyWorkout } from '@/lib/hevy/types';

export interface DataAcquisitionPanelProps {
  activeGym: GymSpec;
  workouts: readonly HevyWorkout[];
  templates: readonly HevyExerciseTemplate[];
  onImportGym: (gym: GymSpec) => void;
  onApplyMicroContribution?: (contribution: MicroContributionPrompt) => void;
  className?: string;
}

interface SampledKeyframe {
  id: string;
  index: number;
  dataUrl: string;
  timestampSeconds: number | null;
  timestampLabel: string;
  sourceName: string;
}

const TARGET_KEYFRAME_COUNT = 6;
const SCALE_PRESETS: readonly number[] = [100, 1_000, 10_000];

interface LocationSeedPreset {
  id: string;
  label: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
}

const LOCATION_SEED_PRESETS: readonly LocationSeedPreset[] = [
  { id: 'london', label: 'London', city: 'London', country: 'United Kingdom', lat: 51.5229, lng: -0.0856 },
  { id: 'tokyo', label: 'Tokyo', city: 'Tokyo', country: 'Japan', lat: 35.6495, lng: 139.7031 },
  { id: 'nyc', label: 'NYC', city: 'New York', country: 'United States', lat: 40.7421, lng: -73.9918 },
  { id: 'berlin', label: 'Berlin', city: 'Berlin', country: 'Germany', lat: 52.5072, lng: 13.4465 },
];

interface OsmLookupSuccessPayload {
  ok: true;
  source: 'overpass' | 'offline_fallback';
  elements?: OverpassElement[];
  fallbackSample?: OsmFootprintSample;
  note?: string;
}

interface OsmLookupErrorPayload {
  ok: false;
  error?: string;
}

type OsmLookupPayload = OsmLookupSuccessPayload | OsmLookupErrorPayload;

function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function tierToSeverity(tier: AcquisitionReadinessTier): 'resolved' | 'warning' | 'critical' {
  switch (tier) {
    case 'verified':
      return 'resolved';
    case 'mapped':
      return 'warning';
    case 'seeded':
      return 'critical';
  }
}

function tierToAccent(tier: AcquisitionReadinessTier): 'success' | 'warning' | 'danger' {
  switch (tier) {
    case 'verified':
      return 'success';
    case 'mapped':
      return 'warning';
    case 'seeded':
      return 'danger';
  }
}

function formatUsd(amount: number, decimals = 2): string {
  return `$${amount.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

async function sampleKeyframesFromVideoFile(
  file: File,
  count: number,
): Promise<SampledKeyframe[]> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(
        () => reject(new Error('Timed out loading video metadata.')),
        10_000,
      );
      video.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('Browser could not decode this video file.'));
      };
    });

    const duration =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const rawW = video.videoWidth || 640;
    const rawH = video.videoHeight || 360;
    const maxW = 320;
    const scale = Math.min(1, maxW / rawW);
    const canvasW = Math.max(120, Math.round(rawW * scale));
    const canvasH = Math.max(68, Math.round(rawH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas context for keyframe sampling.');
    }

    const frames: SampledKeyframe[] = [];
    for (let i = 0; i < count; i++) {
      const targetTime = Math.min(
        Math.max(0, duration - 0.05),
        duration * ((i + 0.5) / count),
      );

      await new Promise<void>((resolve) => {
        const seekTimeout = window.setTimeout(() => resolve(), 2500);
        const onSeeked = () => {
          window.clearTimeout(seekTimeout);
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
        try {
          video.currentTime = targetTime;
        } catch {
          window.clearTimeout(seekTimeout);
          video.removeEventListener('seeked', onSeeked);
          resolve();
        }
      });

      ctx.drawImage(video, 0, 0, canvasW, canvasH);
      frames.push({
        id: `kf-${i}-${Math.round(targetTime * 100)}`,
        index: i + 1,
        dataUrl: canvas.toDataURL('image/jpeg', 0.72),
        timestampSeconds: targetTime,
        timestampLabel: formatTimestamp(targetTime),
        sourceName: file.name,
      });
    }

    return frames;
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

async function readImageFileAsThumbnail(
  file: File,
  index: number,
): Promise<SampledKeyframe> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error(`Could not read ${file.name}.`));
      }
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}.`));
    reader.readAsDataURL(file);
  });

  return {
    id: `img-${index}-${file.name}`,
    index: index + 1,
    dataUrl,
    timestampSeconds: null,
    timestampLabel: `IMG ${index + 1}`,
    sourceName: file.name,
  };
}

export function DataAcquisitionPanel({
  activeGym,
  workouts,
  templates,
  onImportGym,
  onApplyMicroContribution,
  className = '',
}: DataAcquisitionPanelProps) {
  const { show } = useToast();
  const vlmClipboard = useCopyToClipboard(2400);
  const overpassClipboard = useCopyToClipboard(2400);

  const mediaInputRef = useRef<HTMLInputElement | null>(null);

  // Location, Brand Archetype & Satellite seeding state
  const [seedClubName, setSeedClubName] = useState<string>('');
  const [seedCity, setSeedCity] = useState<string>('London');
  const [seedCountry, setSeedCountry] = useState<string>('United Kingdom');
  const [seedLatText, setSeedLatText] = useState<string>('51.5229');
  const [seedLngText, setSeedLngText] = useState<string>('-0.0856');
  const [seedArchetype, setSeedArchetype] = useState<BrandArchetypeId>('leisure_club_pool');
  const [isFetchingOsm, setIsFetchingOsm] = useState<boolean>(false);
  const [fetchedFootprint, setFetchedFootprint] = useState<unknown>(null);
  const [fetchedFootprintStatus, setFetchedFootprintStatus] = useState<{
    source: 'overpass' | 'offline_fallback';
    summary: string;
    note?: string;
  } | null>(null);
  const [showSatellitePreview, setShowSatellitePreview] = useState<boolean>(false);

  // Walkthrough keyframe sampler state
  const [keyframes, setKeyframes] = useState<SampledKeyframe[]>([]);
  const [isSampling, setIsSampling] = useState(false);
  const [samplerError, setSamplerError] = useState<string | null>(null);
  const [walkthroughGymName, setWalkthroughGymName] = useState<string>('');
  const [walkthroughFloors, setWalkthroughFloors] = useState<1 | 2 | 3>(2);
  const [proposalText, setProposalText] = useState<string>('');
  const [proposalErrors, setProposalErrors] = useState<string[]>([]);
  const [proposalWarnings, setProposalWarnings] = useState<string[]>([]);

  // OSM / GeoJSON footprint importer state
  const [geoJsonText, setGeoJsonText] = useState<string>('');
  const [geoJsonErrors, setGeoJsonErrors] = useState<string[]>([]);
  const [geoJsonWarnings, setGeoJsonWarnings] = useState<string[]>([]);
  const [lastImportMetrics, setLastImportMetrics] =
    useState<GeoJsonFootprintImportMetrics | null>(null);
  const [seedFromWorkouts, setSeedFromWorkouts] = useState<boolean>(true);
  const [overpassRadiusMeters, setOverpassRadiusMeters] = useState<string>('500');

  // Cost comparison scale state
  const [targetGymScale, setTargetGymScale] = useState<number>(10_000);

  const readiness = useMemo(
    () => computeAcquisitionReadiness(activeGym, workouts, templates),
    [activeGym, workouts, templates],
  );

  const parsedRadius = useMemo(() => {
    const n = Number.parseInt(overpassRadiusMeters, 10);
    return Number.isFinite(n) && n >= 50 ? Math.min(10_000, n) : 500;
  }, [overpassRadiusMeters]);

  const activeCoords = useMemo(
    () => ({
      lat: activeGym.location?.lat ?? 51.5155,
      lng: activeGym.location?.lng ?? -0.0922,
      label: activeGym.location
        ? `${activeGym.location.city}, ${activeGym.location.country}`
        : 'Default London Pin',
    }),
    [activeGym.location],
  );

  const overpassQuery = useMemo(
    () => buildOverpassGymQuery(activeCoords.lat, activeCoords.lng, parsedRadius),
    [activeCoords.lat, activeCoords.lng, parsedRadius],
  );

  const costEstimate = useMemo(
    () =>
      estimateWalkthroughCost({
        gymCount: targetGymScale,
        keyframesPerGym: keyframes.length > 0 ? keyframes.length : TARGET_KEYFRAME_COUNT,
      }),
    [keyframes.length, targetGymScale],
  );

  const parsedSeedLat = useMemo(() => {
    const n = Number.parseFloat(seedLatText);
    return Number.isFinite(n) ? Math.max(-90, Math.min(90, n)) : 51.5229;
  }, [seedLatText]);

  const parsedSeedLng = useMemo(() => {
    const n = Number.parseFloat(seedLngText);
    return Number.isFinite(n) ? Math.max(-180, Math.min(180, n)) : -0.0856;
  }, [seedLngText]);

  const activeArchetypeDef = BRAND_ARCHETYPE_BY_ID[seedArchetype];

  const brandArchetypeOptions = useMemo(
    () =>
      BRAND_ARCHETYPES.map((arch) => ({
        value: arch.id,
        label: `${arch.label} — ${arch.exampleChains} (${arch.defaultFloors}F)`,
      })),
    [],
  );

  const satelliteTile = useMemo(
    () => buildSatelliteTileGrid(parsedSeedLat, parsedSeedLng, 18),
    [parsedSeedLat, parsedSeedLng],
  );

  const handleApplyCityPreset = (preset: LocationSeedPreset) => {
    setSeedCity(preset.city);
    setSeedCountry(preset.country);
    setSeedLatText(preset.lat.toFixed(4));
    setSeedLngText(preset.lng.toFixed(4));
    setFetchedFootprint(null);
    setFetchedFootprintStatus(null);
  };

  const handleFetchLiveOsmFootprint = async () => {
    setIsFetchingOsm(true);
    try {
      const params = new URLSearchParams({
        lat: parsedSeedLat.toFixed(5),
        lng: parsedSeedLng.toFixed(5),
        radius: '350',
      });
      const response = await fetch(`/api/gym/osm-lookup?${params.toString()}`, {
        cache: 'no-store',
      });
      const payload = (await response.json()) as OsmLookupPayload;

      if (!payload.ok) {
        const errMsg = payload.error ?? 'Invalid coordinates for OSM lookup.';
        show({
          title: 'OSM lookup rejected',
          description: errMsg,
          intent: 'danger',
        });
        return;
      }

      if (payload.source === 'overpass' && payload.elements && payload.elements.length > 0) {
        const overpassBundle = { elements: payload.elements };
        setFetchedFootprint(overpassBundle);
        setGeoJsonText(JSON.stringify(overpassBundle, null, 2));
        setFetchedFootprintStatus({
          source: 'overpass',
          summary: `Live Overpass: ${payload.elements.length} fitness footprint${payload.elements.length === 1 ? '' : 's'} within 350m`,
        });
        show({
          title: 'Fetched live OSM building footprint',
          description: `Found ${payload.elements.length} polygon${payload.elements.length === 1 ? '' : 's'} from Overpass API. Ready to synthesize.`,
          intent: 'success',
        });
      } else {
        const fallback = payload.fallbackSample ?? SAMPLE_OSM_FOOTPRINTS[0];
        setFetchedFootprint(fallback.geojson);
        setGeoJsonText(JSON.stringify(fallback.geojson, null, 2));
        setFetchedFootprintStatus({
          source: 'offline_fallback',
          summary: `Offline fallback: ${fallback.label} (${fallback.shapeSummary})`,
          note: payload.note,
        });
        show({
          title: 'Loaded offline OSM fallback footprint',
          description: payload.note ?? `${fallback.label} loaded so synthesis works offline.`,
          intent: 'info',
        });
      }
    } catch {
      const fallback = SAMPLE_OSM_FOOTPRINTS[0];
      setFetchedFootprint(fallback.geojson);
      setGeoJsonText(JSON.stringify(fallback.geojson, null, 2));
      setFetchedFootprintStatus({
        source: 'offline_fallback',
        summary: `Offline fallback: ${fallback.label}`,
        note: 'Network unavailable — using bundled OpenStreetMap polygon.',
      });
      show({
        title: 'Using bundled OSM sample offline',
        description: `Loaded ${fallback.label} so you can synthesize without network access.`,
        intent: 'info',
      });
    } finally {
      setIsFetchingOsm(false);
    }
  };

  const handleSynthesizeStarterGym = () => {
    try {
      const gym = seedGymFromLocationAndBrand({
        name: seedClubName.trim() || undefined,
        city: seedCity,
        country: seedCountry,
        lat: parsedSeedLat,
        lng: parsedSeedLng,
        archetype: seedArchetype,
        footprint: fetchedFootprint ?? undefined,
        workouts: seedFromWorkouts ? workouts : [],
        templates: seedFromWorkouts ? templates : [],
      });
      const totalStations = gym.levels.reduce((sum, lvl) => sum + lvl.stations.length, 0);
      onImportGym(gym);
      show({
        title: `Synthesized ${gym.name}`,
        description: `${activeArchetypeDef.label} · ${gym.levels.length}F · ${totalStations} stations${fetchedFootprint ? ' · OSM polygon footprint' : ' · brand prior envelope'}.`,
        intent: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to synthesize starter gym.';
      show({
        title: 'Synthesis failed',
        description: msg,
        intent: 'danger',
      });
    }
  };

  const handleMediaSelection = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setSamplerError(null);
    setIsSampling(true);

    try {
      const fileArray = Array.from(files);
      const videoFile = fileArray.find(
        (f) =>
          f.type.startsWith('video/') ||
          /\.(mp4|mov|webm|m4v|ogv)$/i.test(f.name),
      );

      if (videoFile) {
        const sampled = await sampleKeyframesFromVideoFile(
          videoFile,
          TARGET_KEYFRAME_COUNT,
        );
        setKeyframes(sampled);
        show({
          title: `Sampled ${sampled.length} keyframes locally`,
          description: `${videoFile.name} processed in browser canvas — zero video uploaded.`,
          intent: 'success',
        });
      } else {
        const imageFiles = fileArray
          .filter(
            (f) =>
              f.type.startsWith('image/') ||
              /\.(png|jpe?g|webp|gif)$/i.test(f.name),
          )
          .slice(0, TARGET_KEYFRAME_COUNT);

        if (imageFiles.length === 0) {
          throw new Error('Select a walkthrough video (.mp4/.mov/.webm) or up to 6 gym photos.');
        }

        const loaded = await Promise.all(
          imageFiles.map((file, idx) => readImageFileAsThumbnail(file, idx)),
        );
        setKeyframes(loaded);
        show({
          title: `Loaded ${loaded.length} walkthrough frame${loaded.length === 1 ? '' : 's'}`,
          description: 'Ready to attach alongside the copied Keyframe VLM prompt.',
          intent: 'success',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sample walkthrough media.';
      setSamplerError(msg);
      show({
        title: 'Keyframe sampling failed',
        description: msg,
        intent: 'danger',
      });
    } finally {
      setIsSampling(false);
      if (mediaInputRef.current) {
        mediaInputRef.current.value = '';
      }
    }
  };

  const handleCopyKeyframePrompt = async () => {
    const resolvedName = walkthroughGymName.trim() || activeGym.name;
    const frameSummary =
      keyframes.length > 0
        ? `Attached ${keyframes.length} evenly-spaced walkthrough keyframes (${keyframes
            .map((kf) => `KF${kf.index}@${kf.timestampLabel}`)
            .join(', ')}). Ignore mirror reflections and stitch doorway/stair transitions cleanly.`
        : 'Attached 6 evenly-spaced smartphone walkthrough keyframes. Ignore mirror reflections and stitch doorway/stair transitions cleanly.';

    const bundle = buildGymTopologyPrompt({
      gymName: resolvedName,
      floorsHint: walkthroughFloors,
      walkthroughNotes: frameSummary,
      includeExampleJson: true,
    });

    const fullPrompt = `${bundle.systemPrompt}\n\n---\n\n${bundle.userPrompt}`;
    const ok = await vlmClipboard.copy(fullPrompt);
    if (ok) {
      show({
        title: 'Keyframe VLM prompt copied',
        description: `Attach your ${keyframes.length || TARGET_KEYFRAME_COUNT} keyframes to any vision model and paste the JSON below.`,
        intent: 'success',
      });
    } else {
      show({
        title: 'Clipboard unavailable',
        description: 'Allow clipboard permission or paste shorthand directly into the box below.',
        intent: 'warning',
      });
    }
  };

  const handleParseTopologyProposal = () => {
    const result = parseTopologyProposal(proposalText);
    if (!result.ok) {
      setProposalErrors(result.errors);
      setProposalWarnings([]);
      show({
        title: 'Could not parse walkthrough topology',
        description: result.errors[0] ?? 'Check JSON syntax or equipment shorthand.',
        intent: 'danger',
      });
      return;
    }

    setProposalErrors([]);
    setProposalWarnings(result.warnings);
    onImportGym(result.gym);
    show({
      title: `Loaded ${result.gym.name}`,
      description: `Imported via ${result.source === 'json' ? 'VLM GymSpec JSON' : 'walkthrough shorthand'} (${result.gym.levels.length}F).`,
      intent: 'success',
    });
  };

  const handleImportSampleFootprint = (sample: OsmFootprintSample) => {
    const result = importGeoJsonFootprintToGym(sample.geojson, {
      floors: sample.floors,
      surroundings: sample.surroundings,
      workouts: seedFromWorkouts ? workouts : [],
      templates: seedFromWorkouts ? templates : [],
    });

    if (!result.ok) {
      setGeoJsonErrors(result.errors);
      setGeoJsonWarnings([]);
      return;
    }

    setGeoJsonErrors([]);
    setGeoJsonWarnings(result.warnings);
    setLastImportMetrics(result.metrics);
    setGeoJsonText(JSON.stringify(sample.geojson, null, 2));
    onImportGym(result.gym);
    show({
      title: `Imported ${result.gym.name}`,
      description: `${result.metrics.footprintWidthMeters}m × ${result.metrics.footprintDepthMeters}m → ${result.metrics.gridWidth}×${result.metrics.gridHeight} grid (${result.metrics.stationCount} stations).`,
      intent: 'success',
    });
  };

  const handleImportCustomGeoJson = () => {
    const result = importGeoJsonFootprintToGym(geoJsonText, {
      workouts: seedFromWorkouts ? workouts : [],
      templates: seedFromWorkouts ? templates : [],
    });

    if (!result.ok) {
      setGeoJsonErrors(result.errors);
      setGeoJsonWarnings([]);
      show({
        title: 'Footprint import failed',
        description: result.errors[0] ?? 'Provide a valid GeoJSON Polygon or Overpass JSON.',
        intent: 'danger',
      });
      return;
    }

    setGeoJsonErrors([]);
    setGeoJsonWarnings(result.warnings);
    setLastImportMetrics(result.metrics);
    onImportGym(result.gym);
    show({
      title: `Imported ${result.gym.name}`,
      description: `Converted ${result.metrics.sourceFormat} (${result.metrics.footprintAreaSqm} m²) into GymSpec 0.1-beta.`,
      intent: 'success',
    });
  };

  const handleCopyOverpassQuery = async () => {
    const ok = await overpassClipboard.copy(overpassQuery);
    if (ok) {
      show({
        title: 'Overpass QL query copied',
        description: `Queries fitness_centre footprints within ${parsedRadius}m of ${activeCoords.label}.`,
        intent: 'success',
      });
    } else {
      show({
        title: 'Clipboard blocked',
        description: 'Copy the Overpass QL block shown below.',
        intent: 'warning',
      });
    }
  };

  const handleMicroContributionClick = (contribution: MicroContributionPrompt) => {
    if (onApplyMicroContribution) {
      onApplyMicroContribution(contribution);
      return;
    }
    show({
      title: contribution.title,
      description: `${contribution.description} (+${contribution.impactPoints} readiness pts · ~${contribution.estimatedSeconds}s)`,
      intent: 'info',
    });
  };

  return (
    <div className={`flex flex-col gap-4 ${className}`.trim()}>
      {/* 0. Seed From Location, Brand & Overhead Satellite */}
      <Card
        variant="panel"
        accent="primary"
        badge="BRAND PRIOR + SATELLITE"
        title="Seed From Location, Brand & Overhead Satellite"
        description="Combine coordinates, a chain archetype prior, live OpenStreetMap footprints, Esri World Imagery ground scale, and your own Hevy workout demand into a starter GymSpec 0.1-beta."
      >
        <div className="mt-3 flex flex-col gap-3 font-mono text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold uppercase text-content-muted">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>1-Click City Coordinates</span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="City coordinate presets">
              {LOCATION_SEED_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={seedCity === preset.city}
                  onClick={() => handleApplyCityPreset(preset)}
                  className={`inline-flex items-center gap-1 border px-2 py-1 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                    seedCity === preset.city
                      ? 'border-edge-strong bg-accent-primary font-semibold text-content-inverse'
                      : 'border-edge-default bg-surface-base text-content-secondary hover:border-edge-strong hover:text-content-primary'
                  }`}
                >
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Input
              label="Club Name"
              placeholder={`${seedCity} ${activeArchetypeDef.label}`}
              value={seedClubName}
              onChange={(e) => setSeedClubName(e.target.value)}
            />
            <Input
              label="Latitude"
              type="number"
              step="0.0001"
              min={-90}
              max={90}
              value={seedLatText}
              onChange={(e) => {
                setSeedLatText(e.target.value);
                setFetchedFootprint(null);
                setFetchedFootprintStatus(null);
              }}
            />
            <Input
              label="Longitude"
              type="number"
              step="0.0001"
              min={-180}
              max={180}
              value={seedLngText}
              onChange={(e) => {
                setSeedLngText(e.target.value);
                setFetchedFootprint(null);
                setFetchedFootprintStatus(null);
              }}
            />
          </div>

          <Select
            id="brand-archetype-select"
            label="Brand Archetype Prior"
            options={brandArchetypeOptions}
            value={seedArchetype}
            onValueChange={(value) => setSeedArchetype(value as BrandArchetypeId)}
          />

          <div className="flex flex-col gap-1.5 border border-edge-default bg-surface-raised p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="font-bold text-content-primary">
                {activeArchetypeDef.label} · {activeArchetypeDef.exampleChains}
              </span>
              <div className="flex flex-wrap items-center gap-1">
                <Badge accent="info">{activeArchetypeDef.defaultFloors}F PRIOR</Badge>
                <Badge accent="quiet">
                  {activeArchetypeDef.defaultWidthMeters}m × {activeArchetypeDef.defaultDepthMeters}m
                </Badge>
                <Badge accent="quiet">{activeArchetypeDef.defaultSurroundings}</Badge>
              </div>
            </div>
            <p className="text-[11px] text-content-secondary">{activeArchetypeDef.summary}</p>
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {activeArchetypeDef.amenities.map((amenity) => (
                <Badge key={amenity} accent="quiet">
                  {amenity}
                </Badge>
              ))}
            </div>
          </div>

          {/* Satellite Ground Scale Strip (Esri World Imagery Web Mercator) */}
          <div className="flex flex-col gap-2 border-2 border-edge-default bg-surface-sunken p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Satellite className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
                <span className="font-bold uppercase text-content-primary">
                  Overhead Satellite Scale
                </span>
                <Badge accent="info">
                  z{satelliteTile.zoom}/{satelliteTile.tileY}/{satelliteTile.tileX}
                </Badge>
                <Badge accent="success">
                  {satelliteTile.metersPerPixel.toFixed(3)} m/px
                </Badge>
                <Badge accent="quiet">
                  {satelliteTile.tileSpanMeters.toFixed(1)}m × {satelliteTile.tileSpanMeters.toFixed(1)}m tile
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setShowSatellitePreview((prev) => !prev)}
                >
                  {showSatellitePreview ? (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{showSatellitePreview ? 'Hide Tile' : 'Preview Tile'}</span>
                </Button>
                <a
                  href={satelliteTile.tileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 border border-edge-strong bg-surface-raised px-2 py-1 text-[11px] font-bold text-content-primary hover:bg-surface-sunken"
                >
                  <span>Esri Imagery</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </div>

            {showSatellitePreview && (
              <figure className="flex flex-col border border-edge-default bg-surface-raised">
                <img
                  src={satelliteTile.tileUrl}
                  alt={`Esri World Imagery overhead satellite tile z${satelliteTile.zoom}/${satelliteTile.tileY}/${satelliteTile.tileX} at ${satelliteTile.lat.toFixed(4)}, ${satelliteTile.lng.toFixed(4)}`}
                  className="h-48 w-full object-cover"
                />
                <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-edge-subtle px-2 py-1 text-[10px] text-content-muted">
                  <span>
                    {satelliteTile.attribution} · {satelliteTile.tileSizePx}×{satelliteTile.tileSizePx}px
                  </span>
                  <span>
                    Area: {Math.round(satelliteTile.boundsMeters.areaSqm).toLocaleString('en-US')} m² · Pin px ({satelliteTile.pinOffsetPx.x}, {satelliteTile.pinOffsetPx.y})
                  </span>
                </figcaption>
              </figure>
            )}
          </div>

          {fetchedFootprintStatus && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-edge-strong bg-surface-raised px-2.5 py-2">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    accent={
                      fetchedFootprintStatus.source === 'overpass' ? 'success' : 'warning'
                    }
                  >
                    {fetchedFootprintStatus.source === 'overpass'
                      ? 'LIVE OVERPASS'
                      : 'OFFLINE FALLBACK'}
                  </Badge>
                  <span className="font-bold text-content-primary">
                    {fetchedFootprintStatus.summary}
                  </span>
                </div>
                {fetchedFootprintStatus.note && (
                  <span className="text-[11px] text-content-secondary">
                    {fetchedFootprintStatus.note}
                  </span>
                )}
              </div>
              <InlineAction
                tone="quiet"
                onClick={() => {
                  setFetchedFootprint(null);
                  setFetchedFootprintStatus(null);
                }}
              >
                clear footprint
              </InlineAction>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              pending={isFetchingOsm}
              onClick={() => void handleFetchLiveOsmFootprint()}
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isFetchingOsm ? 'Querying Overpass…' : 'Fetch OSM Footprint'}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={handleSynthesizeStarterGym}
            >
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Synthesize Starter Gym</span>
            </Button>
            <span className="text-[11px] text-content-muted">
              {seedFromWorkouts
                ? `Seeds ${workouts.length} Hevy workouts cleanly into ${activeArchetypeDef.defaultFloors}F layout.`
                : 'Seeds archetype baseline equipment kit.'}
            </span>
          </div>
        </div>
      </Card>

      {/* 1. Gym Readiness & Progressive Crowdsourcing Meter */}
      <Card
        variant="panel"
        accent={tierToAccent(readiness.tier)}
        badge={`${readiness.score}/100 READINESS`}
        title="Gym Completeness & Verification Meter"
        description={`Progressive crowdsourcing checklist for ${activeGym.name} across geo-coordinates, architecture, Hevy bindings, and amenities.`}
      >
        <div className="mt-3 flex flex-col gap-3 font-mono text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <SeverityBadge severity={tierToSeverity(readiness.tier)}>
                {readiness.tier.toUpperCase()}
              </SeverityBadge>
              <Badge accent="info">
                {readiness.passedCount}/{readiness.totalChecks} GATES
              </Badge>
              <Badge accent={readiness.coveragePct >= 75 ? 'success' : 'warning'}>
                {readiness.coveragePct}% HEVY FIT
              </Badge>
            </div>
            <span className="text-[11px] text-content-muted">
              {readiness.tier === 'verified'
                ? 'Ready for Community Atlas publishing'
                : 'Complete micro-contributions to reach VERIFIED'}
            </span>
          </div>

          <Progress
            value={readiness.score}
            max={100}
            label="Verification Readiness"
            showValue
            accent={tierToAccent(readiness.tier)}
          />

          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {readiness.checks.map((check) => (
              <li
                key={check.id}
                className="flex items-start gap-2 border border-edge-default bg-surface-raised p-2"
              >
                {check.passed ? (
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-intent-success"
                    aria-hidden="true"
                  />
                ) : (
                  <CircleDashed
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-content-muted"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-content-primary">{check.label}</span>
                    <span className="text-[10px] text-content-muted">
                      {check.passed ? `+${check.weight}` : `0/${check.weight}`}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-content-secondary">{check.detail}</p>
                </div>
              </li>
            ))}
          </ul>

          {readiness.microContributions.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase text-content-muted">
                  Crowdsourced Micro-Contributions ({readiness.microContributions.length})
                </span>
                <span className="text-[11px] text-content-muted">1-click cleanup tasks</span>
              </div>

              <ul className="flex flex-col gap-1.5">
                {readiness.microContributions.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-2 border-edge-default bg-surface-sunken px-2.5 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-content-primary">{item.title}</div>
                      <p className="mt-0.5 text-[11px] text-content-secondary">
                        {item.description}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge accent="quiet">~{item.estimatedSeconds}s</Badge>
                      <InlineAction onClick={() => handleMicroContributionClick(item)}>
                        +{item.impactPoints} pts
                      </InlineAction>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Card>

      {/* 2. Client-Side Walkthrough Video Keyframe Sampler (Zero Server Cost) */}
      <Card
        variant="panel"
        accent="primary"
        badge="ZERO SERVER COST"
        title="Walkthrough Video Keyframe Sampler"
        description="Drop a smartphone gym walkthrough (.mp4/.mov/.webm) or photos — samples 6 evenly spaced keyframes in-browser via offscreen canvas."
      >
        <div className="mt-3 flex flex-col gap-3 font-mono text-xs">
          <input
            ref={mediaInputRef}
            id="gym-walkthrough-media-input"
            type="file"
            accept="video/*,image/*"
            multiple
            aria-label="Upload gym walkthrough video or photos for keyframe sampling"
            className="sr-only"
            onChange={(e) => void handleMediaSelection(e.target.files)}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-dashed border-edge-strong bg-surface-sunken p-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Film className="h-4 w-4 shrink-0 text-accent-primary" aria-hidden="true" />
              <div className="min-w-0">
                <div className="font-bold text-content-primary">
                  Local Browser Keyframe Extractor
                </div>
                <div className="text-[11px] text-content-muted">
                  Extracts {TARGET_KEYFRAME_COUNT} frames locally in memory — no GPU pipeline or cloud upload required.
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="primary"
                pending={isSampling}
                onClick={() => mediaInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isSampling ? 'Sampling…' : 'Drop Video or Photos'}</span>
              </Button>
              {keyframes.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setKeyframes([]);
                    setSamplerError(null);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </Button>
              )}
            </div>
          </div>

          {samplerError && (
            <div className="flex items-center gap-2 border-2 border-intent-danger bg-surface-sunken px-2.5 py-2 text-intent-danger">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{samplerError}</span>
            </div>
          )}

          {keyframes.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] text-content-muted">
                <span className="inline-flex items-center gap-1 font-bold uppercase">
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sampled Contact Sheet ({keyframes.length} Keyframes)</span>
                </span>
                <Badge accent="success">LOCAL MEMORY</Badge>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {keyframes.map((frame) => (
                  <figure
                    key={frame.id}
                    className="flex flex-col border-2 border-edge-default bg-surface-raised"
                  >
                    <img
                      src={frame.dataUrl}
                      alt={`Walkthrough keyframe ${frame.index} at ${frame.timestampLabel}`}
                      className="aspect-video w-full object-cover"
                    />
                    <figcaption className="flex items-center justify-between border-t border-edge-subtle px-2 py-1 text-[10px]">
                      <span className="font-bold text-content-primary">
                        KF {frame.index}/{keyframes.length}
                      </span>
                      <span className="text-content-muted">{frame.timestampLabel}</span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Input
              label="Target Gym Name (for VLM prompt)"
              placeholder={activeGym.name}
              value={walkthroughGymName}
              onChange={(e) => setWalkthroughGymName(e.target.value)}
            />
            <div className="flex flex-col justify-between gap-1">
              <span className="text-[11px] font-bold uppercase text-content-muted">
                Floors Hint
              </span>
              <div className="flex items-center gap-1.5" role="group" aria-label="Walkthrough floors hint">
                {([1, 2, 3] as const).map((floors) => (
                  <Button
                    key={floors}
                    type="button"
                    size="sm"
                    variant={walkthroughFloors === floors ? 'primary' : 'secondary'}
                    onClick={() => setWalkthroughFloors(floors)}
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{floors}F</span>
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void handleCopyKeyframePrompt()}
            >
              {vlmClipboard.copied ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {vlmClipboard.copied
                  ? 'Keyframe Prompt Copied'
                  : 'Copy Keyframe VLM Prompt'}
              </span>
            </Button>
            <span className="text-[11px] text-content-muted">
              Paste the returned JSON or plain-English floorplan below.
            </span>
          </div>

          <TextArea
            label="VLM Output JSON or Walkthrough Shorthand"
            rows={4}
            value={proposalText}
            onChange={(e) => setProposalText(e.target.value)}
            placeholder='{"schemaVersion":"0.1-beta", ...} or "2 floors: ground 3 power racks + turf, upper 4 treadmills and 2 rowers"'
            helperText="Validates directly against GymSpec 0.1-beta or compiles natural-language shorthand."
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

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={!proposalText.trim()}
              onClick={handleParseTopologyProposal}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Compile to Live GymSpec</span>
            </Button>
          </div>
        </div>
      </Card>

      {/* 3. OpenStreetMap / GeoJSON Building Footprint Importer */}
      <Card
        variant="panel"
        accent="secondary"
        badge="OSM + GEOJSON"
        title="OpenStreetMap Footprint Importer"
        description="Convert real building perimeters from GeoJSON or Overpass API into metric-scaled, wall-enclosed GymSpec 0.1-beta grids."
      >
        <div className="mt-3 flex flex-col gap-3 font-mono text-xs">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold uppercase text-content-muted">
                1-Click Offline OSM Samples
              </span>
              <InlineAction
                tone="quiet"
                onClick={() => setSeedFromWorkouts((prev) => !prev)}
              >
                {seedFromWorkouts
                  ? `hevy demand seed: on (${workouts.length} workouts)`
                  : 'hevy demand seed: starter kit'}
              </InlineAction>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {SAMPLE_OSM_FOOTPRINTS.map((sample) => (
                <Button
                  key={sample.id}
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => handleImportSampleFootprint(sample)}
                >
                  <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{sample.label}</span>
                </Button>
              ))}
            </div>
          </div>

          {lastImportMetrics && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-edge-strong bg-surface-sunken px-2.5 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge accent="success">
                  {lastImportMetrics.footprintWidthMeters}m ×{' '}
                  {lastImportMetrics.footprintDepthMeters}m
                </Badge>
                <Badge accent="info">
                  {lastImportMetrics.gridWidth}×{lastImportMetrics.gridHeight} GRID (
                  {lastImportMetrics.tileSizeMeters}m/tile)
                </Badge>
                <Badge accent="quiet">{lastImportMetrics.wallSegmentCount} WALLS</Badge>
                <Badge accent="quiet">{lastImportMetrics.stationCount} STATIONS</Badge>
              </div>
              <span className="text-[11px] text-content-muted">
                {lastImportMetrics.centroid.lat.toFixed(4)},{' '}
                {lastImportMetrics.centroid.lng.toFixed(4)}
              </span>
            </div>
          )}

          <TextArea
            label="Paste GeoJSON Polygon / FeatureCollection or Overpass JSON"
            rows={4}
            value={geoJsonText}
            onChange={(e) => setGeoJsonText(e.target.value)}
            placeholder='{"type":"Feature","geometry":{"type":"Polygon","coordinates":[[[-0.085,51.522],...]]}}'
            helperText="Accepts GeoJSON Polygon, Feature, FeatureCollection, or Overpass elements[].geometry."
          />

          {geoJsonErrors.length > 0 && (
            <ul className="border-2 border-intent-danger bg-surface-sunken p-2.5 text-intent-danger">
              {geoJsonErrors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          )}

          {geoJsonWarnings.length > 0 && (
            <ul className="border border-edge-default bg-surface-sunken p-2.5 text-content-muted">
              {geoJsonWarnings.map((warn, idx) => (
                <li key={idx}>{warn}</li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={!geoJsonText.trim()}
              onClick={handleImportCustomGeoJson}
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Convert Footprint to GymSpec</span>
            </Button>
          </div>

          {/* Overpass QL Generator */}
          <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="flex items-center gap-1.5 text-content-secondary">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Overpass QL around {activeCoords.label} ({activeCoords.lat.toFixed(4)},{' '}
                  {activeCoords.lng.toFixed(4)})
                </span>
              </div>
              <div className="w-36">
                <Input
                  label="Radius (m)"
                  type="number"
                  min={50}
                  max={10000}
                  step={50}
                  value={overpassRadiusMeters}
                  onChange={(e) => setOverpassRadiusMeters(e.target.value)}
                />
              </div>
            </div>

            <pre className="overflow-x-auto border border-edge-default bg-surface-sunken p-2.5 text-[11px] text-content-secondary">
              <code>{overpassQuery}</code>
            </pre>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void handleCopyOverpassQuery()}
              >
                {overpassClipboard.copied ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {overpassClipboard.copied
                    ? 'Overpass QL Copied'
                    : 'Copy Overpass QL Query'}
                </span>
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* 4. Compact Acquisition Cost & Scale Comparison Strip */}
      <Card
        variant="panel"
        accent="quiet"
        badge="UNIT ECONOMICS"
        title="10,000-Gym Acquisition Economics"
        description="Why client-side keyframe VLM + deterministic layout solving scales cleanly while GPU 3D Gaussian Splatting stalls on mirrors and jump cuts."
      >
        <div className="mt-3 flex flex-col gap-3 font-mono text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold uppercase text-content-muted">Fleet Scale</span>
            <div className="flex items-center gap-1.5" role="group" aria-label="Target gym fleet scale">
              {SCALE_PRESETS.map((scale) => (
                <Button
                  key={scale}
                  type="button"
                  size="sm"
                  variant={targetGymScale === scale ? 'primary' : 'secondary'}
                  onClick={() => setTargetGymScale(scale)}
                >
                  {scale.toLocaleString('en-US')} gyms
                </Button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <StatCard
              title="Keyframe VLM + Solver"
              value={`~${formatUsd(costEstimate.keyframeVlm.perGymUsd, 3)}/gym`}
              subtitle={`${formatUsd(costEstimate.keyframeVlm.totalUsd, 0)} total · ${costEstimate.keyframesPerGym} local frames`}
              icon={Sparkles}
              accent="success"
            />
            <StatCard
              title="GPU 3D Gaussian Splat"
              value={`~${formatUsd(costEstimate.gpu3dgs.perGymUsd, 2)}/gym`}
              subtitle={`${formatUsd(costEstimate.gpu3dgs.totalUsd, 0)} total · Mirror/jump-cut risk`}
              icon={DollarSign}
              accent="danger"
            />
            <StatCard
              title="Unit Cost Advantage"
              value={`${costEstimate.savingsMultiplier}× cheaper`}
              subtitle={`${costEstimate.costReductionPct}% less · Saves ${formatUsd(costEstimate.totalSavingsUsd, 0)}`}
              icon={TrendingDown}
              accent="info"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 border-t border-edge-subtle pt-2.5 sm:grid-cols-2">
            <div className="border border-edge-default bg-surface-raised p-2.5">
              <div className="font-bold uppercase text-intent-success">
                Keyframe VLM + Solver (${costEstimate.keyframeVlm.rangeUsd.min}–$
                {costEstimate.keyframeVlm.rangeUsd.max}/gym)
              </div>
              <ul className="mt-1.5 flex flex-col gap-1 text-[11px] text-content-secondary">
                {costEstimate.keyframeVlm.strengths.map((item, idx) => (
                  <li key={idx}>• {item}</li>
                ))}
              </ul>
            </div>

            <div className="border border-edge-default bg-surface-raised p-2.5">
              <div className="font-bold uppercase text-intent-danger">
                GPU 3DGS Pipeline (${costEstimate.gpu3dgs.rangeUsd.min}–$
                {costEstimate.gpu3dgs.rangeUsd.max}/gym)
              </div>
              <ul className="mt-1.5 flex flex-col gap-1 text-[11px] text-content-secondary">
                {costEstimate.gpu3dgs.failureModes.map((item, idx) => (
                  <li key={idx}>• {item}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
