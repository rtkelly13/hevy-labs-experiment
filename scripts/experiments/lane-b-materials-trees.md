Experiment Lane B: Cached Micro-Surface Materiality & Organic Ink-and-Wash Exterior Landscape

Goal:
Eliminate flat solid-fill surfaces and concentric-circle cartoon trees in the Top-Down Architectural Plan by introducing deterministic cached micro-textures and organic architectural landscape drawing.

Editable scope:
- src/components/gym/topdown/renderer.ts
- src/components/gym/topdown/symbols.ts
- src/components/gym/topdown/topdownPalette.ts

Workflow:
1. Before editing, run `pnpm install && pnpm build && pnpm run pixel-peep -- --out temp/peep-before --label before-lane-b --verify-determinism`.
2. Implement (all deterministic PRNG-seeded, zero Math.random()):
   - Cached offscreen pattern canvases (`createPattern`) for subtle limestone/concrete speckle, warm oak plank woodgrain + end joints, brushed rubber mat texture, subtle asphalt aggregate, and alternating sprint-turf mowing stripes.
   - Replace concentric-circle trees in `drawTopDownTree` with multi-lobed organic architectural ink-and-wash canopies (clustered scalloped foliage lobes, fine branch/ink rim detail, warm sunlit crown side + cool shaded side, and ground cast shadow).
   - Refine `drawTopDownCar` into crisp architectural plan vehicles (windscreen reflection, roof panel seam, side mirrors, crisp neutral slate/silver/charcoal paints).
3. Rebuild and run `pnpm run pixel-peep -- --out temp/peep-after --compare temp/peep-before --label after-lane-b --verify-determinism`.
4. Verify `pnpm typecheck && pnpm lint && pnpm check:tokens && pnpm test`.
5. Commit locally (do not push) and report `summary.md` metrics + paths to `temp/peep-after/contact-sheet.png` and `temp/peep-after/shots/11-peep-exterior-site.png`.

Placement: 100.66.13.122 (environment 69318c6a-d233-49ea-8567-ee56b6cdef7d), the user named it.
