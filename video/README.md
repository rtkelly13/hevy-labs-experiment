# Architectural Gym Atlas — Deterministic Launch Reel

A self-contained, zero-dependency HTML5 Canvas 2D launch film (`video/launch-reel.html`) driven by a pure function of time: **`window.seek(t)`** (`0.00s` to `24.00s` at `60fps`).

Built without external CDNs, video frameworks, or CSS drift: calling `window.seek(10.5)` produces the exact same frame pixel-for-pixel in any browser, inside Orca, or under headless Chromium.

---

## Three Marketing Treatments (Variants as Data)

Switch live inside the preview bar (`1` / `2` / `3`) or pass `?variant=<id>` when rendering:

| Key | Variant ID | Visual Treatment | Best For |
| --- | --- | --- | --- |
| `1` | `monograph` | **A · Architectural Monograph** — warm drafting paper (`#F4F2EC`), dark charcoal desk (`#181C22`), registration ticks, Solar Distance blooms, Ocean Depth pool, Swiss sans + mono title block. | Design showcases, Product Hunt, Hevy Labs judges |
| `2` | `telemetry` | **B · Midnight Telemetry HUD** — deep obsidian canvas (`#0A0E14`), blueprint lines, cyan (`#22D3EE`) multi-floor vectors, tabular KPI tickers, sharp brutalist frames. | X / Reddit / Developer launch posts |
| `3` | `editorial` | **C · Split-Frame Storyboard** — asymmetric `65/35` split with architectural plan + detail loupe on the left and kinetic story cards on the right. | Social cuts (`16:9` or `1:1`), feature walkthroughs |

---

## 6-Shot Storyboard (24.0s · 5 Simulated Gyms)

Every camera push uses quartic/cubic easing (never linear), labels stagger by `40–80ms`, confirmation stamps use analytical spring settle, and every major cut or zoom holds calmly for `≥ 0.5s`.

| Shot | Window | Simulated Gym(s) | Action & Callouts |
| --- | --- | --- | --- |
| **01 Hook** | `0.0–3.8s` | Foundry Athletic Club (London, 3F — GF) | Opens live in Frame 1 (no logo intro): Solar Distance blooms + dotted workout route, smooth `1.0× → 1.85×` zoom onto **Oak Platform Rack #1** (`142.5 kg Squat · OHP Plateau 4w`), `1.25s` hold. |
| **02 Multi-Floor** | `3.8–8.2s` | Foundry Athletic Club (B1 → L1) | Floor-wipe to **B1 Pool & Wellness** (4-lane 25m turquoise pool with deterministic caustics, cedar sauna, changing rooms) → wipe to **L1 Cardio Mezzanine** (atrium crosshatch + Concept2 erg row) + animating **Strava-style Elevation Profile (`141m walked · 2F climbed`)**. |
| **03 Porting** | `8.2–13.4s` | Koto Swim & Barbell (Tokyo, 2F) → WFH Kettlebell Studio (London, 1F) | Great-circle arc cut, compatibility badge `93% → 68%`, coral missing-station pulse, biomechanical swap **`Leg Press → 24kg Goblet Squat`**, route compression **`136m → 55m · Saves 81m & 3 stair climbs`**, spring-settled **`PUSHED TO HEVY · POST /v1/routines`** stamp. |
| **04 Data Viz** | `13.4–17.8s` | East River Iron & Turf (NYC, 2F) · Nordic Thermal & Strength (Copenhagen, 2F) | Weighted **Desire-Path Flow Ribbons** with moving chevrons, **Muscle-Group Territory Map** (`QUADS / CHEST / BACK / GLUTES`), **Cross-Floor Superset Risk** tether, and **18:00 Peak-Hour Crunch** heatmap wave. |
| **05 OSM Seed** | `17.8–21.4s` | Public Footprint → `GymSpec 0.1-beta` | Angled OpenStreetMap footprint rotates (`18° → 0°`) and snaps onto an orthographic floorplan (`Public Data Only · $0.004/gym · $0.05/user/day cap`) + **`machine → dual_pulley_cable_stack`** taxonomy cleanup card. |
| **06 End** | `21.4–24.0s` | 3-Floor Miniature Silhouette | Stacked `B1 / GF / L1` isometric plates settle with **`ARCHITECTURAL GYM ATLAS`** (`GymSpec 0.1-beta · Strava for indoor gym space · Built for Hevy Labs`), holding calmly for the final `1.4s`. |

---

## Live Interactive Preview

Open `video/launch-reel.html` directly in any browser (works offline via `file://`):

```bash
open video/launch-reel.html
```

**Controls & shortcuts:**
- `Space` — Play / Pause
- `1`, `2`, `3` — Switch live between `monograph`, `telemetry`, and `editorial`
- `←` / `→` — Step ±1 frame (`Shift + ←/→` steps ±1 second)
- **Shot markers** — Jump directly to any of the 6 shots
- **16:9 / 1:1** — Preview widescreen (`1280×720`) or square social (`1080×1080`) framing
- **Download Contact Sheet (4×3 PNG)** — Generates a 12-frame architectural contact sheet on an offscreen canvas via `window.captureContactSheet()`

### Headless Render Mode Query Parameters

Append `?render=1` to hide all playback chrome and expose a pure full-bleed canvas for deterministic frame capture:

```text
video/launch-reel.html?render=1&variant=monograph&width=1280&height=720
video/launch-reel.html?render=1&variant=editorial&width=1080&height=1080
```

Public hooks exposed on `window`:
- `window.REEL_DURATION` (`24`)
- `window.REEL_FPS` (`60`)
- `window.setDesignVariant(id)` (`'monograph' | 'telemetry' | 'editorial'`)
- `window.seek(seconds)` (deterministic pure frame render)
- `window.captureContactSheet(options)` (returns a 4×3 offscreen `HTMLCanvasElement`)

---

## Rendering PNG Frames, Contact Sheets & MP4

`scripts/render-video.mjs` drives `window.seek(t)` frame-by-frame in headless Chromium via Playwright:

```bash
# Fast 4×3 contact sheet only (~2s)
node scripts/render-video.mjs --variant monograph --contact-sheet-only

# Full 60fps capture (1,440 PNG frames + 4×3 contact sheet + MP4 if ffmpeg is installed)
node scripts/render-video.mjs --variant monograph --fps 60 --width 1280 --height 720

# Square 1:1 social cut for Split-Frame Editorial treatment
node scripts/render-video.mjs --variant editorial --width 1080 --height 1080
```

Outputs default to `temp/video/<variant>/` (gitignored).

### Installing `ffmpeg` (if missing)

If `ffmpeg` is not on your `PATH`, `scripts/render-video.mjs` finishes cleanly after writing all PNG frames and the 4×3 contact sheet, then prints the exact commands to stitch them:

```bash
brew install ffmpeg

ffmpeg -y -framerate 60 -i temp/video/monograph/frames/frame_%04d.png \
  -c:v libx264 -pix_fmt yuv420p -crf 16 -preset slow -movflags +faststart \
  temp/video/monograph/launch-reel-monograph.mp4
```
