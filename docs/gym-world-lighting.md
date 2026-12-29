# A lighting field guide for Gym World

Open **/lab/gym-world → Lighting lab → Compare looks**. Each preview uses the same camera, workout and instant of animation. Select a preview, open **Effect controls** and try **Split view**. The left side keeps the original art direction and room lighting. Uncheck an effect to isolate its contribution, then check it to restore its strength.

## Give each effect a job

| Question | Technique to try | What to watch |
| --- | --- | --- |
| Why does the rack look weightless? | Start with **Showroom**. Toggle contact shadows. | The feet should touch the floor. Too much shadow merges the weights. |
| Where is the light coming from? | In **Sunroom**, mute window shafts, then temperature. | Stripes imply a specific window. Amber grading alone changes the whole scene. |
| Which object should catch the eye? | In **Night shift**, alternate bloom and vignette. | One spreads light around lamps. The other darkens the edges, including parked cars. |
| How big is this world? | In **Model town**, compare tilt-shift at 0 and 65. | The narrow focus band suggests a miniature. Rotate and check the far equipment. |
| Does the image need texture? | In **Film still**, mute grain, then contrast. | Grain breaks up smooth surfaces. Lifted blacks soften the whole palette. Check the small labels. |

Try **Remix scene** to vary a recipe matched to the room's time of day. **Wild mix** chooses three to six independent effects. For a surprising result, identify the first thing you notice, mute the strongest effect and check whether that focal point survives. **Swap back** retrieves the preceding mix. **Copy prompt** describes the current settings. Percentages refer to this lab's sliders and don't transfer directly to another engine.

## Translating a prompt into a shot

> Morning gym. Sunlight from the left windows skims the floor. Keep the far wall slightly hazy, the weight plates distinct and the lifter in sharp focus.

Start with source and direction. Add a cue for depth, then decide which detail must remain clear. [Epic's guide to post-process volumes](https://dev.epicgames.com/documentation/en-us/unreal-engine/add-post-process-volumes) shows how looks can change with the player's location. A useful follow-up experiment is to give the entrance and training floor different lighting, then check where the viewer looks as the camera turns.

## Where the simulation stops

- [Unreal's post-processing reference](https://dev.epicgames.com/documentation/unreal-engine/post-process-effects-in-unreal-engine) distinguishes ambient occlusion, depth of field and camera effects. Here the voxel models have baked occlusion. Contact shadows add grounding on the floor. Tilt-shift softens screen edges using a vertical mask, so it cannot focus on a particular lifter at arbitrary depth.
- [Unity's bloom controls](https://docs.unity.com/en-us/engine/6000.0/manual/post-processing-and-full-screen-effects/urp/effect-list/bloom) can isolate bright pixels by threshold. This Canvas renderer knows which props are lights and draws their halos explicitly, keeping white pavement from glowing.
- [GPU Gems on volumetric light scattering](https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-13-volumetric-light-scattering-post-process) describes how occlusion shapes visible beams. Gym World projects translucent bands from the cutaway wall. Equipment does not cast volumetric shadows through those bands.
