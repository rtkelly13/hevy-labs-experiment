export interface PublicDataSourceEntry {
  id: string;
  name: string;
  provider: string;
  licenseOrAccess: string;
  scope: string;
  execution: 'server-oauth' | 'server-cached' | 'client-only';
  serverCostTier: 'metered-low' | 'zero-server-bandwidth' | 'zero-server-compute';
  rateLimitPolicy: string;
  attribution: string;
  publicOnly: true;
}

export const PUBLIC_DATA_SOURCES: readonly PublicDataSourceEntry[] = [
  {
    id: 'hevy_public_api',
    name: 'Hevy Public API v1 (OAuth 2.0)',
    provider: 'Hevy',
    licenseOrAccess: 'Official Hevy Public API v1 via least-privilege OAuth 2.0 (or local synthetic Judge Demo sandbox with 0 external calls)',
    scope: 'Authorized user workouts, routines, exercise templates, and events only',
    execution: 'server-oauth',
    serverCostTier: 'metered-low',
    rateLimitPolicy: 'Per-user 15-minute sliding window + daily micro-USD budget cap',
    attribution: 'Hevy Public API v1',
    publicOnly: true,
  },
  {
    id: 'osm_overpass',
    name: 'OpenStreetMap Building Footprints (Overpass API, ODbL)',
    provider: 'OpenStreetMap / Overpass API',
    licenseOrAccess: 'Open Database License (ODbL 1.0) public building polygons',
    scope: 'Public leisure=fitness_centre building footprints only',
    execution: 'server-cached',
    serverCostTier: 'metered-low',
    rateLimitPolicy: 'Strictly rate-limited (10 auth / 6 anon per 15m) + 15-minute spatial grid cache (~110m cells)',
    attribution: '© OpenStreetMap contributors (ODbL)',
    publicOnly: true,
  },
  {
    id: 'osm_standard_tiles',
    name: 'OpenStreetMap Standard Map Tiles (ODbL)',
    provider: 'OpenStreetMap Tile Server',
    licenseOrAccess: 'Open Database License (ODbL 1.0) public raster map tiles',
    scope: 'Client-side Leaflet basemap tiles with OSM attribution ($0 server bandwidth)',
    execution: 'client-only',
    serverCostTier: 'zero-server-bandwidth',
    rateLimitPolicy: 'Browser-direct tile fetches; never proxied through app servers',
    attribution: '© OpenStreetMap contributors',
    publicOnly: true,
  },
  {
    id: 'esri_world_imagery',
    name: 'Esri World Imagery (Public Client-Side Reference)',
    provider: 'Esri ArcGIS Online Public Tile Service',
    licenseOrAccess: 'Public client-side reference tile service with Esri attribution',
    scope: 'Optional user-triggered client-side satellite tile math for roof/parking scale reference ($0 server bandwidth; never proxied or stored server-side)',
    execution: 'client-only',
    serverCostTier: 'zero-server-bandwidth',
    rateLimitPolicy: 'Opt-in client-only reference layer; zero server storage or proxying',
    attribution: 'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    publicOnly: true,
  },
  {
    id: 'browser_local_compute',
    name: 'Browser-Local Compute (Canvas 2D, Video Keyframes, Print Cards, URL Share Compression)',
    provider: 'Local Web Browser APIs',
    licenseOrAccess: '100% client-side Web Platform APIs (no external calls)',
    scope: 'Canvas 2D floorplan rendering, 2x Print Card export, Video Keyframe sampling, URL deflate compression, and A* multi-floor pathfinding ($0 server compute)',
    execution: 'client-only',
    serverCostTier: 'zero-server-compute',
    rateLimitPolicy: 'Unmetered local browser execution ($0 server compute)',
    attribution: 'Runs locally in your browser',
    publicOnly: true,
  },
] as const;

export type MeteredOperation =
  | 'hevy_snapshot'
  | 'hevy_routine_write'
  | 'hevy_events_poll'
  | 'hevy_exercise_history'
  | 'hevy_webhook'
  | 'osm_overpass_lookup'
  | 'osm_overpass_cache_hit'
  | 'auth_demo'
  | 'auth_login';

export interface OperationQuotaPolicy {
  operation: MeteredOperation;
  label: string;
  route: string;
  windowSeconds: number;
  maxRequestsAuth: number;
  maxRequestsAnon: number;
  unitMicroUsd: number;
  dataSource: string;
}

const DEFAULT_WINDOW_SECONDS = 900;

export const QUOTA_POLICIES: Readonly<Record<MeteredOperation, OperationQuotaPolicy>> = {
  hevy_snapshot: {
    operation: 'hevy_snapshot',
    label: 'Hevy Snapshot Sync',
    route: '/api/hevy/snapshot',
    windowSeconds: DEFAULT_WINDOW_SECONDS,
    maxRequestsAuth: 30,
    maxRequestsAnon: 20,
    unitMicroUsd: 50,
    dataSource: 'hevy_public_api',
  },
  hevy_routine_write: {
    operation: 'hevy_routine_write',
    label: 'Hevy Routine Write',
    route: '/api/hevy/routines',
    windowSeconds: DEFAULT_WINDOW_SECONDS,
    maxRequestsAuth: 15,
    maxRequestsAnon: 10,
    unitMicroUsd: 100,
    dataSource: 'hevy_public_api',
  },
  hevy_events_poll: {
    operation: 'hevy_events_poll',
    label: 'Hevy Events Poll',
    route: '/api/hevy/events',
    windowSeconds: DEFAULT_WINDOW_SECONDS,
    maxRequestsAuth: 60,
    maxRequestsAnon: 30,
    unitMicroUsd: 20,
    dataSource: 'hevy_public_api',
  },
  hevy_exercise_history: {
    operation: 'hevy_exercise_history',
    label: 'Hevy Exercise History',
    route: '/api/hevy/exercise-history/[templateId]',
    windowSeconds: DEFAULT_WINDOW_SECONDS,
    maxRequestsAuth: 45,
    maxRequestsAnon: 25,
    unitMicroUsd: 40,
    dataSource: 'hevy_public_api',
  },
  hevy_webhook: {
    operation: 'hevy_webhook',
    label: 'Hevy Webhook Ingest',
    route: '/api/hevy/webhook',
    windowSeconds: DEFAULT_WINDOW_SECONDS,
    maxRequestsAuth: 60,
    maxRequestsAnon: 60,
    unitMicroUsd: 15,
    dataSource: 'hevy_public_api',
  },
  osm_overpass_lookup: {
    operation: 'osm_overpass_lookup',
    label: 'OSM Overpass Footprint Lookup',
    route: '/api/gym/osm-lookup',
    windowSeconds: DEFAULT_WINDOW_SECONDS,
    maxRequestsAuth: 10,
    maxRequestsAnon: 6,
    unitMicroUsd: 250,
    dataSource: 'osm_overpass',
  },
  osm_overpass_cache_hit: {
    operation: 'osm_overpass_cache_hit',
    label: 'OSM Spatial Cache Hit',
    route: '/api/gym/osm-lookup',
    windowSeconds: DEFAULT_WINDOW_SECONDS,
    maxRequestsAuth: 60,
    maxRequestsAnon: 30,
    unitMicroUsd: 10,
    dataSource: 'osm_overpass',
  },
  auth_demo: {
    operation: 'auth_demo',
    label: 'Judge Demo Session',
    route: '/api/auth/demo',
    windowSeconds: DEFAULT_WINDOW_SECONDS,
    maxRequestsAuth: 20,
    maxRequestsAnon: 20,
    unitMicroUsd: 10,
    dataSource: 'hevy_public_api',
  },
  auth_login: {
    operation: 'auth_login',
    label: 'Hevy OAuth Login',
    route: '/api/auth/login',
    windowSeconds: DEFAULT_WINDOW_SECONDS,
    maxRequestsAuth: 20,
    maxRequestsAnon: 15,
    unitMicroUsd: 20,
    dataSource: 'hevy_public_api',
  },
} as const;

export interface ClientZeroCostOperation {
  id: string;
  label: string;
  description: string;
  serverCostMicroUsd: 0;
}

export const CLIENT_ZERO_COST_OPERATIONS: readonly ClientZeroCostOperation[] = [
  {
    id: 'canvas_2d_rendering',
    label: 'Canvas 2D Rendering',
    description: 'Interactive top-down and voxel gym world rendering directly on client GPU/Canvas 2D.',
    serverCostMicroUsd: 0,
  },
  {
    id: 'print_card_export',
    label: '2x Print Card Export',
    description: 'High-DPI printable gym workout cards rendered and exported locally in the browser.',
    serverCostMicroUsd: 0,
  },
  {
    id: 'video_keyframe_sampling',
    label: 'Video Keyframe Sampling',
    description: 'Local video frame extraction and floorplan tracing using browser Media/Canvas APIs.',
    serverCostMicroUsd: 0,
  },
  {
    id: 'url_deflate_sharing',
    label: 'URL Deflate Sharing',
    description: 'Stateless CompressionStream deflate encoding of gym blueprints into shareable URLs.',
    serverCostMicroUsd: 0,
  },
  {
    id: 'astar_multifloor_solver',
    label: 'A* Multi-Floor Solver',
    description: 'Client-side A* pathfinding and equipment transition optimization across gym floors.',
    serverCostMicroUsd: 0,
  },
] as const;

export interface QuotaBudgetConfig {
  authDailyCapMicroUsd: number;
  anonDailyCapMicroUsd: number;
  globalDailyCapMicroUsd: number;
  authDailyCapUsd: number;
  anonDailyCapUsd: number;
  globalDailyCapUsd: number;
}

const DEFAULT_AUTH_DAILY_CAP_USD = 0.05;
const DEFAULT_ANON_DAILY_CAP_USD = 0.01;
const DEFAULT_GLOBAL_DAILY_CAP_USD = 5.0;

function parseUsdEnv(raw: string | undefined, fallbackUsd: number): number {
  if (!raw || raw.trim() === '') return fallbackUsd;
  const parsed = Number(raw.trim());
  if (!Number.isFinite(parsed) || parsed < 0) return fallbackUsd;
  return parsed;
}

export function getQuotaBudgetConfig(): QuotaBudgetConfig {
  const authDailyCapUsd = parseUsdEnv(
    process.env.HEVY_LABS_DAILY_COST_CAP_USD,
    DEFAULT_AUTH_DAILY_CAP_USD,
  );
  const anonDailyCapUsd = parseUsdEnv(
    process.env.HEVY_LABS_ANON_DAILY_COST_CAP_USD,
    DEFAULT_ANON_DAILY_CAP_USD,
  );
  const globalDailyCapUsd = parseUsdEnv(
    process.env.HEVY_LABS_GLOBAL_DAILY_CAP_USD,
    DEFAULT_GLOBAL_DAILY_CAP_USD,
  );

  return {
    authDailyCapUsd,
    anonDailyCapUsd,
    globalDailyCapUsd,
    authDailyCapMicroUsd: Math.round(authDailyCapUsd * 1_000_000),
    anonDailyCapMicroUsd: Math.round(anonDailyCapUsd * 1_000_000),
    globalDailyCapMicroUsd: Math.round(globalDailyCapUsd * 1_000_000),
  };
}

export function formatMicroUsd(microUsd: number): string {
  const safe = Number.isFinite(microUsd) ? microUsd : 0;
  const sign = safe < 0 ? '-' : '';
  const absMicro = Math.abs(safe);
  const usd = absMicro / 1_000_000;

  if (absMicro === 0) {
    return '$0.0000';
  }

  if (usd < 0.01) {
    const fixed6 = usd.toFixed(6);
    const trimmed = fixed6.replace(/0+$/, '');
    const [, decimals = ''] = trimmed.split('.');
    if (decimals.length < 4) {
      return `${sign}$${usd.toFixed(4)}`;
    }
    return `${sign}$${trimmed}`;
  }

  return `${sign}$${usd.toFixed(4)}`;
}
