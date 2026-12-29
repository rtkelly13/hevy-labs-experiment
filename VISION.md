# VISION — Architectural Gym Atlas (`hevy-labs-experiment`)

**One line:** Strava for indoor gym space — an open, multi-floor architectural floorplan standard (`GymSpec 0.1-beta`) wired two-way into Hevy.

---

## 1. The Product Thesis
Strength trackers record *what* you lifted (`weight × reps`), never *where* or *how* you moved through a real building. Meanwhile, lifters train in complex multi-floor spaces — basement lap pools, saunas, changing rooms, barbell platforms, sprint turf, cardio mezzanines — and constantly switch between home gyms, work clubs, and travel drop-ins.

By grounding Hevy workouts and routines in a clean, portable architectural floorplan:
- **Lifters** get spatial heatmaps, multi-floor workout replays, zero-backtrack routine optimization, cross-gym routine porting with biomechanical swaps, and frame-worthy session prints.
- **Travellers & communities** get a geographic Atlas showing *which* nearby club fits their actual Hevy program (`95% Fit`) and *when* the squat racks peak (`18:00 Crunch`).
- **Hevy** gains a long-term crowdsourced **Equipment Taxonomy Flywheel** — turning coarse `"machine"` / `"other"` tags and noisy custom exercises into typed machine archetypes and station-scoped PRs (solving pulley-ratio drift across clubs).

---

## 2. Design & Aesthetic Principles
- **Adult, architectural, never childish:** Inspired by Swiss architectural presentation drawings and tactile drafting sheets — crisp wall poche, door swings, oak platforms, turquoise lap-pool lanes, pale stone floors, and smooth **Solar Distance** thermal blooms. No chibi avatars, no uncanny-valley photorealism, no plastic neon clutter.
- **Top-Down Plan first, 3D optional:** Top-down orthographic is zero-occlusion, 60fps on phones, effortless to trace/edit, and instantly readable in greyscale. The multi-style **3D Cutaway** (Club Sim, Storybook, Ink Print, Toybox, Afterglow, Lighting Lab) lives one click away as a secondary inspection view over the exact same `.gym.json`.
- **Two-way, not read-only:** Every spatial insight terminates in a real Hevy action — click stations on the floorplan to push a new routine (`POST /v1/routines`), reorder an existing routine to eliminate stair backtracking (`PUT /v1/routines/{id}`), or port a routine to a travel gym with selectable swaps.
- **Strict HUD/World separation:** `@rtkelly-labs/design-system` owns all UI chrome at budget-zero token violations; the architectural canvas owns its own calm drafting palette.

---

## 3. Data Acquisition & Economics (Public Data Only)
An empty gym atlas fails on Day 1. The product must scale to 10,000+ clubs with **strictly publicly accessible data** and near-zero marginal server cost:
1. **Hevy history synthesis (`$0`):** Seed a starter gym deterministically from a lifter's own workouts and exercise co-occurrence graph.
2. **OpenStreetMap / Overture footprints + Chain Brand Priors (`~$0.00025` uncached, `$0.00001` cached):** Pull public ODbL building polygons via a 15-minute spatial-cached Overpass proxy + chain kit-of-parts priors (`Leisure Club w/ Pool`, `24/7 Chain`, `Strength Warehouse`, `Boutique Studio`, `Hotel Compact`) + client-side Esri World Imagery scale reference.
3. **Fire-escape / satellite Tracing Underlay (`$0` client-side):** Drop any photo behind the grid and calibrate with 2 clicks (`25m` pool or `10m` wall).
4. **Walkthrough Video Keyframe Sampler (`$0` client sampling + `~$0.004/gym` VLM):** Sample 6 keyframes locally in-browser and feed a compact `GymSpec 0.1-beta` topology prompt rather than `$0.45/gym` GPU Gaussian splats.
5. **Progressive verification (`Seeded → Mapped → Verified`):** Members fix 3–4 stations in 30 seconds instead of authoring CAD from scratch.

---

## 4. Operational & Cost Guardrails
- **Public data only:** No scraping behind logins, no paid proprietary map APIs, no committed personal financial/health data.
- **Client-first compute:** Canvas rendering, multi-floor A\* solving, 2× print cards, video keyframe sampling, and deflate URL sharing run 100% in the browser (`$0` server compute).
- **Hard per-user rate limits & cost budgets:** Every server API route enforces sliding/fixed-window rate limits, per-user daily micro-USD caps (`$0.05/day` authenticated, `$0.01/day` anonymous), and a global daily circuit breaker (`$5.00/day`) backed by zero-dep Upstash Redis REST on Vercel (or bounded memory locally).

---

## 5. What This Explicitly Refuses to Be
- Not a bloated 3D game engine that drains mobile batteries or buries workout data behind walls.
- Not a static dashboard that only re-charts sets and reps Hevy already shows natively.
- Not a walled garden — `GymSpec 0.1-beta` is plain, diffable JSON that compresses into a zero-backend URL and exports cleanly anywhere.
