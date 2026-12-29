# Deterministic Visual Refinement & `dev-linux` Experimentation Protocol

This document defines the reproducible `state -> render` pixel-peeping pipeline for **Architectural Gym Atlas** and how to run parallel visual refinement experiments using **OpenCode (`opencode2`) + DeepSeek** workers on `dev-linux` (`100.66.13.122`).

---

## 1. Deterministic `state -> render` Pipeline

Every experiment evaluates the exact same deterministic dataset (`buildDemoSnapshot()`, fixed timestamps, zero `Date.now()` / `Math.random()`, `reducedMotion: true`, `t=0`) via the zero-chrome probe route:

- **Probe route:** `/lab/render-probe` ([RenderProbeClient.tsx](../src/app/lab/render-probe/RenderProbeClient.tsx))
- **Deterministic state & hash builder:** [renderProbe.ts](../src/lib/gym/renderProbe.ts)
- **CLI runner:** `pnpm run pixel-peep` ([scripts/pixel-peep.mjs](../scripts/pixel-peep.mjs))
- **Pure-Node PNG analyzer & diff engine:** [scripts/lib/png-metrics.mjs](../scripts/lib/png-metrics.mjs) (zero native deps; identical on macOS and Linux)

### Standard 12-Shot Manifest
- **8 Macro Plates (`01`–`08`):** GF Print, B1 Lap Pool & Sauna, L1 Cardio Mezzanine, GF Blueprint + Desire/Muscle/Superset overlays, GF Greyscale Value Check, 3-Floor Stacked Sheet, 3D Cutaway (`Club Sim` baseline), 3D Cutaway (`Ink Print`).
- **4 Native Pixel-Peep Loupes (`09`–`12`):** `3.4×` Oak Rack #1 + Heat Bloom, `3.0×` Pool Edge + Sauna Slats + Showers, `3.2×` Exterior Tree Canopy + Parked Cars + Curb, `2.4×` 3D Cutaway Actors & Racks.

### Commands

```bash
# 1. Build production bundle (once per checkout/edit)
pnpm build

# 2. Capture immutable baseline (with determinism double-pass proof)
pnpm run pixel-peep -- --out temp/peep-baseline --label baseline --verify-determinism

# 3. Capture candidate experiment & compute pixel-diff heatmaps against baseline
pnpm run pixel-peep -- --out temp/peep-exp-a --compare temp/peep-baseline --label exp-a --verify-determinism
```

Each run writes:
- `shots/*.png` — 12 lossless PNGs
- `contact-sheet.png` — stitched 4×3 review sheet
- `diffs/*-diff.png` — 4× amplified pixel diff heatmaps (when `--compare` is set)
- `metrics.json` — `stateHash`, pixel `sha256`, luminance histogram/dynamic range, Sobel edge crispness, oversaturation %, neutral shadow presence %, flat-void %, and baseline MAE/PSNR
- `summary.md` — critic scorecard table + automatic red-flag warnings (`HIGH_SATURATION_TOY_RISK`, `LOW_SHADOW_PRESENCE`, `LOW_EDGE_CRISPNESS`, `HIGH_FLAT_VOID`, `GREYSCALE_LOW_RANGE`)
- `report.html` — self-contained visual review board

---

## 2. Parallel Experimentation on `dev-linux` (`100.66.13.122`)

### One-Time Bootstrap (after `git push` from Mac)

1. Push local `main` from Mac so `origin/main` includes `/lab/render-probe` and `scripts/pixel-peep.mjs`:
   ```bash
   cd /Users/ryankelly/Code/personal/hevy-labs-experiment && git push
   ```
2. On `dev-linux` (`100.66.13.122`), clone and register the repo in Orca (once):
   ```bash
   git clone git@github.com:rtkelly13/hevy-labs-experiment.git /home/ryank/Work/personal/hevy-labs-experiment
   cd /home/ryank/Work/personal/hevy-labs-experiment && pnpm install
   orca repo add --path /home/ryank/Work/personal/hevy-labs-experiment --json
   ```
   *(Ensure `agent-browser` or `playwright` Chromium is installed on `dev-linux` so `pnpm run pixel-peep` can launch headless Chromium.)*

### 4 Parallel Experiment Lanes (`scripts/experiments/`)

| Lane | Spec File | Scope | Visual Hypothesis |
| --- | --- | --- | --- |
| **A** | `scripts/experiments/lane-a-shadows-ao.md` | `topdown/renderer.ts` | Unified 35° directional cast shadows, interior wall AO, 3-tier architectural ink line weights |
| **B** | `scripts/experiments/lane-b-materials-trees.md` | `topdown/renderer.ts`, `symbols.ts`, `topdownPalette.ts` | Cached offscreen micro-textures (limestone, oak grain, brushed concrete, turf stripes) + organic multi-lobed architectural trees & cars |
| **C** | `scripts/experiments/lane-c-mechanical-symbols.md` | `topdown/symbols.ts` | High-craft overhead mechanical equipment plans (knurled bars, plates, cables, treadmills, lockers, showers, turnstiles) + 1:100 architectural scale entourage |
| **D** | `scripts/experiments/lane-d-architectural-cutaway.md` | `voxel/clubModels.ts`, `voxel/renderer.ts`, `IsometricGymCanvas.tsx` | Retire 2000s Flash balloon/tube `Club Sim` primitives & rainbow mural; replace with crisp architectural isometric cutaway (flat shading + dark ink edges + realistic proportions) |

### Launching All 4 OpenCode Workers in Parallel via Orca

Once `<REPO_ID>` is returned by `orca repo list --environment 100.66.13.122 --json`:

```bash
d=$(mktemp -d)
orca orchestration worker-start --on 100.66.13.122 --repo id:<REPO_ID> --worktree new-child --name exp-shadows-ao --agent opencode2 --spec-file scripts/experiments/lane-a-shadows-ao.md --setup run >"$d/a.out" 2>"$d/a.err" & p1=$!
orca orchestration worker-start --on 100.66.13.122 --repo id:<REPO_ID> --worktree new-child --name exp-materials-trees --agent opencode2 --spec-file scripts/experiments/lane-b-materials-trees.md --setup run >"$d/b.out" 2>"$d/b.err" & p2=$!
orca orchestration worker-start --on 100.66.13.122 --repo id:<REPO_ID> --worktree new-child --name exp-mechanical-symbols --agent opencode2 --spec-file scripts/experiments/lane-c-mechanical-symbols.md --setup run >"$d/c.out" 2>"$d/c.err" & p3=$!
orca orchestration worker-start --on 100.66.13.122 --repo id:<REPO_ID> --worktree new-child --name exp-arch-cutaway --agent opencode2 --spec-file scripts/experiments/lane-d-architectural-cutaway.md --setup run >"$d/d.out" 2>"$d/d.err" & p4=$!
wait "$p1" "$p2" "$p3" "$p4"
for f in "$d"/*; do echo "== $f"; cat "$f"; done
```

---

## 3. Acceptance Rubric for Merging an Experiment

Every experiment branch MUST report:
1. `pnpm typecheck && pnpm lint && pnpm check:tokens && pnpm test && pnpm build` — all green, zero warnings, zero token violations.
2. `pnpm run pixel-peep -- --out temp/peep-after --compare temp/peep-before --verify-determinism` — **determinism PASS** (byte-identical frame hashes across consecutive runs).
3. Quantitative scorecard improvement in `summary.md` (zero new `HIGH_SATURATION_TOY_RISK` or `GREYSCALE_LOW_RANGE` flags; measurable gains in `crispEdgePct` and `shadowPresence` without crushing `luminance.dynamicRange`).
4. Human/critic visual approval of `contact-sheet.png` and the `3.0×–3.4×` loupe crops (`09`–`12`).
