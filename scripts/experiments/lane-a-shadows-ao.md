Experiment Lane A: Architectural 35° Cast Shadows, Wall Ambient Occlusion & 3-Tier Ink Line Weights

Goal:
Upgrade the Top-Down Architectural Plan renderer so it reads like a tactile architectural monograph rather than flat CAD clip-art. Focus strictly on shadow depth, wall ambient occlusion, and line-weight hierarchy without inflating color saturation.

Editable scope:
- src/components/gym/topdown/renderer.ts
- src/components/gym/topdown/topdownPalette.ts

Workflow:
1. Before editing, run `pnpm install && pnpm build && pnpm run pixel-peep -- --out temp/peep-before --label before-lane-a --verify-determinism`.
2. Implement:
   - Clip the Solar Distance heatmap cleanly inside the building interior footprint so heat blooms never bleed across structural perimeter walls onto the exterior sidewalk (observed in baseline `09-peep-rack-heat.png`).
   - Unified directional 35-degree SE cast shadow pass for structural walls, stations, exterior vehicles, and exterior trees (soft neutral warm-slate multiply/alpha shadows, never harsh black).
   - Interior wall ambient occlusion gradient bands hugging solid and wet perimeter walls so rooms feel recessed and grounded.
   - Crisp 3-tier architectural ink line weights: heavy poche exterior/structural walls, medium equipment outlines, hairline floor/tile/turf markings.
   - Keep greyscale value hierarchy legible (`05-plan-gf-greyscale` dynamic range >= 100).
3. Rebuild and run `pnpm run pixel-peep -- --out temp/peep-after --compare temp/peep-before --label after-lane-a --verify-determinism`.
4. Verify `pnpm typecheck && pnpm lint && pnpm check:tokens && pnpm test`.
5. Commit your changes locally (do not push) and report the before/after `summary.md` scorecard, determinism pass status, and paths to `temp/peep-after/contact-sheet.png` and `temp/peep-after/shots/09-peep-rack-heat.png`.

Placement: 100.66.13.122 (environment 69318c6a-d233-49ea-8567-ee56b6cdef7d), the user named it.
