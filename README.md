# Architectural Gym Atlas (`GymSpec 0.1-beta`) — Hevy Labs Experiment

An interactive, multi-floor **Architectural Gym Atlas** and two-way **Hevy API** workbench built for the **Hevy Labs Prize Challenge** with Next.js 16 (App Router), React 19, TypeScript, Leaflet, Canvas 2D architectural/voxel engines, and [`@rtkelly-labs/design-system`](https://github.com/rtkelly-labs/design-system).

Explore immediately without API keys via **Enter Demo Mode** (deterministic 8-week training dataset), or connect your live account with stateless **Hevy OAuth 2.0**.

---

## Core Architecture

### 1. Open Schema: `GymSpec 0.1-beta`
- Defined and strictly validated in `src/lib/gym/schema.ts` (`parseGymSpec`, `serializeGymSpec`) with portable share links (`src/lib/gym/shareCodec.ts`) and print-ready floorplan cards (`src/lib/gym/printExport.ts`).
- Models multi-floor clubs (`B1`, `GF`, `L1`, …) with rooms (`strength`, `cardio`, `turf`, `pool`, `sauna`, `changing`, `showers`, `reception`, `studio`, `lobby`), wall segments (`solid`, `glass`, `wet`), doors (`swing`, `double`, `turnstile`, `open`), reciprocal vertical connectors (`stairs`, `elevator`), 11 floor materials, 31 station kinds, and explicit `hevyBinding` hooks (`templateIds`, `keywords`, `equipment`).
- Powers multi-floor A\* pathfinding (`src/lib/gym/pathfinding.ts`), spatial telemetry & superset distance/risk audits (`src/lib/gym/spatialMetrics.ts`), live NPC crowd simulation (`src/lib/gym/npcSim.ts`), and workout replay (`src/lib/gym/replay.ts`).

### 2. Primary View: Multi-Floor Top-Down Architectural Plan + Secondary 3D Cutaway
- **Top-Down Architectural Plan (`src/components/gym/TopDownGymCanvas.tsx` + `topdown/`)**: Crisp CAD-style multi-floor plan with architectural wall poche, glass partitions, swinging doors, room labels, equipment vector symbols, floor switcher (`B1` / `GF` / `L1`), live workout heatmaps, A\* route paths, and click-to-edit floorplan tools (undo/redo history in `src/lib/gym/editorHistory.ts`).
- **Secondary 3D Cutaway Voxel View (`src/components/gym/IsometricGymCanvas.tsx` + `voxel/`)**: Interactive isometric voxel cutaway with 4 lighting moods (`morning`, `day`, `golden`, `night`), exterior context dioramas (`retail_carpark`, `suburban_garden`, `city_street`, `industrial_yard`), and an inspectable [Gym World Lighting Field Guide](docs/gym-world-lighting.md).
- **World Atlas Map (`src/components/gym/GymAtlasMap.tsx`)**: Interactive Leaflet world map displaying preset and user-authored gyms with coordinate picking, readiness badges, and routine compatibility filters.

---

## Six Two-Way Hevy API Integrations

1. **Stateless Hevy OAuth 2.0 & Synced Snapshot (`/api/auth/*`, `/api/hevy/snapshot`)**:
   - Authorization code exchange with automatic token refresh, CSRF `state` validation, and AES-256-GCM encrypted `HttpOnly` cookies (zero database required).
   - Pulls `user/info`, `workouts`, `routines`, `routine_folders`, `exercise_templates`, and `body_measurements` into the live Atlas.
2. **Spatial Workout Projection & Floorplan Heatmaps (`src/lib/gym/mapper.ts`)**:
   - Maps every Hevy workout set onto specific gym stations using explicit `hevyBinding.templateIds`, keyword matching, and equipment fallbacks to render station volume, tonnage, and visit heatmaps + A\* travel distance.
3. **Two-Way Routine Optimizer & Routine Porter (`/api/hevy/routines`, `/api/hevy/routines/[id]`, `src/lib/gym/routineOptimizer.ts`, `src/lib/gym/compatibility.ts`)**:
   - Evaluates *"Can I Run My Routine Here?"* across any gym in the Atlas, suggests biomechanical alternatives for missing stations, reorders exercises to minimize multi-floor walking and floor climbs, and **writes optimized or station-path routines directly back to Hevy** (`POST` / `PUT`).
4. **Live Exercise History Drawer per Station (`/api/hevy/exercise-history/[templateId]`)**:
   - Clicking any mapped equipment bay fetches real Hevy `exercise_history` progression (PRs, e1RM trends, recent sets) contextualized to that physical station.
5. **Post-Workout Floorplan Pulse via Workout Events & Webhook Receiver (`/api/hevy/events`, `/api/hevy/webhook`)**:
   - Polls `workouts/events` and exposes a constant-time secret-verified webhook endpoint (`HEVY_WEBHOOK_SECRET`) to trigger live post-workout station pulses and replay updates.
6. **Equipment-Aware Taxonomy Audit & Station Pinning (`src/lib/gym/taxonomyAudit.ts`)**:
   - Surfaces ambiguous coarse Hevy equipment types (`machine`, `cable`, `cardio`, `other`) across real user workouts and lets lifters pin explicit `hevyBinding.templateIds` straight onto club stations.

---

## Five Data Acquisition Funnels (`src/lib/gym/acquisition.ts`)

Scaling an Atlas to 10,000+ gyms without expensive server-side GPU pipelines requires layered, progressive acquisition:

1. **Brand Archetype Priors + Location & Overhead Satellite Seeding**:
   - `seedGymFromLocationAndBrand` synthesizes valid multi-floor `GymSpec 0.1-beta` starter clubs for 5 brand priors (`leisure_club_pool` 3F, `budget_24_7` 2F, `strength_warehouse` 1F, `boutique_studio` 1F, `hotel_compact` 1F) combined with user Hevy workout demand and Web Mercator Esri World Imagery scale (`buildSatelliteTileGrid`: tile `z/y/x`, `m/px`, and tile bounds in meters).
2. **Live OpenStreetMap / Overpass Building Footprint Lookup (`/api/gym/osm-lookup`)**:
   - Queries Overpass API (`leisure=fitness_centre` / `sport=fitness`) with a strict 4-second timeout and graceful offline fallback (`SAMPLE_OSM_FOOTPRINTS`), rasterizing real building polygons into metric-scaled, wall-enclosed grids (`importGeoJsonFootprintToGym`).
3. **Workout-Driven Deterministic Layout Solver (`src/lib/gym/layoutSolver.ts`)**:
   - Analyzes a lifter's Hevy workout history (`analyzeWorkoutEquipmentDemand` + co-occurrence/superset adjacency) to place frequently paired stations close together on the floorplan.
4. **Zero-Server-Cost Browser Walkthrough Keyframe Sampler + VLM Prompt Compiler**:
   - Extracts 6 evenly spaced keyframes locally via offscreen HTML5 `<canvas>` (`~$0.004–$0.01/gym` vs `$0.15–$0.80/gym` for GPU 3D Gaussian Splatting, without mirror-reflection SfM explosions) and compiles returned JSON or plain-English floorplan shorthand via `parseTopologyProposal`.
5. **Progressive Crowdsourced Readiness Meter & Micro-Contributions**:
   - Scores every gym (`seeded` → `mapped` → `verified`) across 5 gates (`computeAcquisitionReadiness`) and surfaces 15–30 second 1-click micro-contributions.

---

## Equipment Taxonomy Flywheel (`src/lib/gym/taxonomyAudit.ts` & `TaxonomyHygienePanel.tsx`)

Hevy's coarse equipment buckets (`machine`, `cable`, `cardio`, `other`) blur distinct resistance profiles (e.g., 1:1 vs 2:1 cable stacks, 35° vs 45° plate-loaded leg press sleds, Concept2 flywheel ergs vs motorized treadmills), creating hidden PR variance when switching gyms.

- **Audit**: Classifies user workout templates into canonical machine archetypes with PR-variance risk ratings (`high`, `medium`, `low`).
- **Bind**: Lets lifters bind specific Hevy templates to specific club stations (`hevyBinding.templateIds`) so cross-club comparisons stay biomechanically honest.
- **Propose**: Exports structured `hevy-taxonomy-proposal/0.1-beta` JSON proposals that feed cleaner sub-equipment metadata back into the Atlas community and Hevy ecosystem.

---

## Local Development & Verification

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Open `http://localhost:3000` (or jump straight to `http://localhost:3000/lab/gym-world`) and click **Enter Demo Mode**.

Run the full verification suite before committing or deploying:

```bash
pnpm verify
# Runs: pnpm typecheck && pnpm lint && pnpm check:tokens && pnpm test && pnpm build
```

- `pnpm typecheck` — strict TypeScript check (`tsc --noEmit`)
- `pnpm lint` — ESLint with `--max-warnings 0`
- `pnpm check:tokens` — enforces `@rtkelly-labs/design-system` role-addressed colour tokens at budget zero across `src/**`
- `pnpm test` — Vitest unit & integration suite across schema, pathfinding, mapper, solver, routine optimizer, acquisition, taxonomy, and API routes
- `pnpm build` — production Next.js App Router build

---

## Vercel Deployment & Environment Variables

Configure your OAuth app at [`developers.hevy.com`](https://developers.hevy.com) with redirect URIs:
- Local: `http://localhost:3000/api/auth/callback`
- Production: `https://<your-vercel-domain>/api/auth/callback`

Set the following Environment Variables in `.env.local` and **Vercel Project Settings → Environment Variables**:

| Variable | Required | Description |
| --- | --- | --- |
| `HEVY_CLIENT_ID` | For live OAuth | Hevy OAuth 2.0 application client ID |
| `HEVY_CLIENT_SECRET` | For live OAuth | Hevy OAuth 2.0 application client secret |
| `SESSION_SECRET` | For live OAuth | 32+ byte secret for AES-256-GCM stateless session cookies (`openssl rand -base64 32`) |
| `HEVY_OAUTH_SCOPES` | Optional | Space-separated OAuth scopes (default: `read-workout read-routine`; add `write-routine` for two-way routine push) |
| `APP_URL` | Optional | Canonical origin (e.g. `https://your-app.vercel.app`); inferred from request URL when unset |
| `HEVY_WEBHOOK_SECRET` | Optional | Shared secret checked in constant time on `POST /api/hevy/webhook` (`Authorization: Bearer` or `x-hevy-webhook-secret`) |
| `HEVY_API_KEY` | Local dev only | Optional personal Hevy Pro API key fallback — **never set in public/shared deployments** |
