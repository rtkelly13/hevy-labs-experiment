import type { LightingMood } from '@/lib/gym/schema';

export const EFFECTS = [
  {
    key: 'contact',
    name: 'Contact shadows',
    group: 'Light',
    hint: 'Darken the floor immediately under shoes and equipment. Heavy shadows make small props merge.',
  },
  {
    key: 'shafts',
    name: 'Window shafts',
    group: 'Light',
    hint: 'Cast bands of light from the window across the floor. Look for long stripes behind the racks.',
  },
  {
    key: 'bloom',
    name: 'Bloom',
    group: 'Light',
    hint: 'Spread light from bright signs and lamps. Excess glow hides their edges.',
  },
  {
    key: 'haze',
    name: 'Distance haze',
    group: 'Air & colour',
    hint: 'Reduce contrast in the far scenery to separate it from the room.',
  },
  {
    key: 'warmth',
    name: 'Temperature',
    group: 'Air & colour',
    hint: 'Slide left for cool blue shadows or right for amber light. Check the white window frames.',
  },
  {
    key: 'contrast',
    name: 'Contrast',
    group: 'Air & colour',
    hint: 'Slide left for faded blacks or right for a punchier image. Watch the dark plates.',
  },
  {
    key: 'focus',
    name: 'Tilt-shift',
    group: 'Camera',
    hint: 'Soften the top and bottom of the frame to suggest a miniature. The centre stays sharp.',
  },
  {
    key: 'vignette',
    name: 'Vignette',
    group: 'Camera',
    hint: 'Darken the frame edges to draw attention inward. Check the outer parking bays.',
  },
  {
    key: 'grain',
    name: 'Film grain',
    group: 'Camera',
    hint: 'Add fine speckle to the final image. Watch the sky and pale floors at full size.',
  },
] as const;

export type EffectKey = (typeof EFFECTS)[number]['key'];
export type LightingMix = Record<EffectKey, number>;
export const BASE_LIGHT: LightingMix = {
  contact: 0,
  shafts: 0,
  bloom: 0,
  haze: 0,
  warmth: 0,
  contrast: 0,
  focus: 0,
  vignette: 0,
  grain: 0,
};
const recipes = {
  original: {
    name: 'Original',
    why: 'Keep the current art direction and room lighting. All extra effects start at zero.',
    mix: BASE_LIGHT,
  },
  showroom: {
    name: 'Showroom',
    why: 'Contact shadows and contrast separate the machines while keeping the whole floor sharp.',
    mix: { ...BASE_LIGHT, contact: 73, contrast: 35, warmth: 9, bloom: 12 },
  },
  sunroom: {
    name: 'Sunroom',
    why: 'Warm light through the windows and pale haze give the back wall a sunlit softness.',
    mix: {
      ...BASE_LIGHT,
      contact: 45,
      shafts: 86,
      haze: 36,
      warmth: 69,
      bloom: 26,
      contrast: 12,
      vignette: 18,
    },
  },
  night: {
    name: 'Night shift',
    why: 'Cool shadows and bright lamp halos guide the eye to the entrance. Check the streetlights.',
    mix: { ...BASE_LIGHT, contact: 62, bloom: 90, warmth: -82, contrast: 48, vignette: 76, grain: 12 },
  },
  model: {
    name: 'Model town',
    why: 'A narrow band of focus and stronger contact shadows make the gym feel pocket-sized.',
    mix: { ...BASE_LIGHT, contact: 86, focus: 65, haze: 28, warmth: 19, contrast: 27, vignette: 38 },
  },
  film: {
    name: 'Film still',
    why: 'Lifted blacks, amber light and grain soften the scene like a faded photograph.',
    mix: { ...BASE_LIGHT, shafts: 44, haze: 22, warmth: 47, contrast: -47, grain: 42, vignette: 60 },
  },
} as const;
export const RECIPES = Object.values(recipes);

export function isSigned(key: EffectKey) {
  return key === 'warmth' || key === 'contrast';
}

export function matchingRecipe(mix: LightingMix) {
  return RECIPES.find((recipe) => EFFECTS.every(({ key }) => mix[key] === recipe.mix[key]));
}

// A scene-aware variation keeps the main light and palette together. Free mixes
// sample independent controls without replacement so the result stays inspectable.
export function remix(mood: LightingMood, mode: 'scene' | 'wild', random = Math.random): LightingMix {
  if (mode === 'scene') {
    const recipe = {
      morning: recipes.sunroom,
      day: recipes.showroom,
      golden: recipes.film,
      night: recipes.night,
    }[mood];
    const mix: LightingMix = { ...recipe.mix };
    for (const { key } of EFFECTS) {
      if (mix[key] !== 0) mix[key] = Math.round(mix[key] * (0.6 + random() * 0.5));
    }
    const extra: EffectKey = random() < 0.5 ? 'focus' : 'haze';
    mix[extra] = Math.floor(12 + random() * 44);
    return mix;
  }
  const mix = { ...BASE_LIGHT },
    pool = EFFECTS.map((e) => e.key);
  const count = 3 + Math.floor(random() * 4);
  for (let i = 0; i < count; i++) {
    const [key] = pool.splice(Math.floor(random() * pool.length), 1);
    mix[key] = (isSigned(key) && random() < 0.5 ? -1 : 1) * Math.round(25 + random() * 75);
  }
  return mix;
}

export function describeMix(mix: LightingMix) {
  return EFFECTS.filter(({ key }) => mix[key] !== 0)
    .map(({ key, name }) => {
      const label =
        key === 'warmth'
          ? mix[key] < 0
            ? 'cool blue grading'
            : 'warm amber grading'
          : key === 'contrast'
            ? mix[key] < 0
              ? 'lifted blacks'
              : 'contrast boost'
            : name.toLowerCase();
      const intensity = Math.abs(mix[key]);
      return (
        (intensity < 30 ? 'subtle ' : intensity < 65 ? 'moderate ' : 'strong ') +
        label +
        ' (' +
        intensity +
        '%)'
      );
    })
    .join(', ');
}
