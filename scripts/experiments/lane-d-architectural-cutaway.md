Experiment Lane D: Replace Flash-Style Club Sim Balloons With Mature Architectural Isometric Cutaway

Goal:
Eliminate the late-2000s Flash stick/balloon aesthetic in the 3D Cutaway view (`07-cutaway-club`, `12-peep-cutaway-detail`): remove airbrushed radial-gradient sphere trees, giant bobblehead noodle-limb characters, floating Sims plumbobs, and the retro pastel rainbow wall mural. Replace `club` with a crisp, mature architectural isometric cutaway inspired by modern architectural illustration (flat-shaded planes, dark ink edge strokes, proportioned steel equipment, slender 1:100 architectural scale figures, and calm architectural glazing/timber walls).

Editable scope:
- src/components/gym/voxel/clubModels.ts
- src/components/gym/voxel/architecture.ts
- src/components/gym/voxel/renderer.ts
- src/components/gym/voxel/materials.ts
- src/components/gym/IsometricGymCanvas.tsx

Workflow:
1. Before editing, run `pnpm install && pnpm build && pnpm run pixel-peep -- --out temp/peep-before --label before-lane-d --verify-determinism`.
2. Redesign the `club` renderer path:
   - Replace `oval()` radial-gradient spheres and thick `lineCap: 'round'` tubes with crisp faceted architectural polygons and fine dark ink contour edges (`#232830`).
   - Replace the pastel rainbow HEVY wall mural with clean architectural concrete/limestone + tall mullions/glazing + subtle matte architectural signage.
   - Replace balloon-head actors with slender, realistic architectural-scale entourage figures (natural head-to-body ratio ~1:7, crisp silhouettes, no floating plumbob in default architectural mode).
   - Replace glossy 3-sphere trees with faceted/layered architectural canopies and clean ground shadows.
   - Ensure `pnpm check:tokens` remains at 0 violations (keep hex colors inside `materials.ts` only).
3. Rebuild and run `pnpm run pixel-peep -- --out temp/peep-after --compare temp/peep-before --label after-lane-d --verify-determinism`.
4. Verify `pnpm typecheck && pnpm lint && pnpm check:tokens && pnpm test`.
5. Commit locally (do not push) and report `summary.md` metrics + paths to `temp/peep-after/shots/07-cutaway-club.png` and `temp/peep-after/shots/12-peep-cutaway-detail.png`.

Placement: 100.66.13.122 (environment 69318c6a-d233-49ea-8567-ee56b6cdef7d), the user named it.
