Experiment Lane C: High-Craft Mechanical Equipment Overhead Symbols & Facility Fixtures

Goal:
Upgrade the overhead architectural symbols in `symbols.ts` so zooming to 3.4x (`09-peep-rack-heat`, `10-peep-pool-sauna`) reveals crisp mechanical fidelity and authentic gym/club fixture density instead of simple boxes.

Editable scope:
- src/components/gym/topdown/symbols.ts
- src/components/gym/topdown/topdownPalette.ts

Workflow:
1. Before editing, run `pnpm install && pnpm build && pnpm run pixel-peep -- --out temp/peep-before --label before-lane-c --verify-determinism`.
2. Upgrade overhead mechanical drawings:
   - Power racks & deadlift stages: distinct oak inlay planks + rubber bumper wings, four steel upright posts with spotter arms, barbell sleeve/knurling markings, calibrated red/blue/yellow bumper plates, and plate storage pegs.
   - Benches, cable crossovers, lat pulldowns, leg presses, treadmills, RowErgs, BikeErgs: crisp steel frame rails, stitched seat cushions, pulley guide rods, flywheel housings, and tread deck belts.
   - Wet & club fixtures: detailed locker doors with bench slats, individual rain-shower drains + glass partitions, sauna cedar bench tiers + glowing stove rocks, lap pool lane floats + starting blocks + wall ladders, espresso machine + reception counter detail.
3. Rebuild and run `pnpm run pixel-peep -- --out temp/peep-after --compare temp/peep-before --label after-lane-c --verify-determinism`.
4. Verify `pnpm typecheck && pnpm lint && pnpm check:tokens && pnpm test`.
5. Commit locally (do not push) and report `summary.md` metrics + paths to `temp/peep-after/shots/09-peep-rack-heat.png` and `temp/peep-after/shots/10-peep-pool-sauna.png`.

Placement: 100.66.13.122 (environment 69318c6a-d233-49ea-8567-ee56b6cdef7d), the user named it.
