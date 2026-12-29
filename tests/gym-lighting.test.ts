import { describe, expect, it } from 'vitest';
import {
  BASE_LIGHT,
  EFFECTS,
  RECIPES,
  describeMix,
  isSigned,
  matchingRecipe,
  remix,
} from '@/components/gym/voxel/lighting';

describe('lighting lab', () => {
  it('identifies presets by their settings and leaves the original untouched', () => {
    for (const r of RECIPES) expect(matchingRecipe({ ...r.mix })).toBe(r);
    expect(matchingRecipe({ ...BASE_LIGHT, contact: 41 })).toBeUndefined();
    expect(describeMix(BASE_LIGHT)).toBe('');
  });

  it('varies the recipe with the room lighting, keeping a cool night and a warm morning', () => {
    const night = remix('night', 'scene', () => 0.5);
    const morning = remix('morning', 'scene', () => 0.5);
    expect(night.warmth).toBeLessThan(0);
    expect(night.shafts).toBe(0);
    expect(morning.shafts).toBeGreaterThan(0);
    expect(morning.warmth).toBeGreaterThan(0);
    expect(describeMix(night)).toContain('cool blue grading');
    expect(describeMix(morning)).toContain('window shafts');
  });

  it('chooses three to six unique effects and keeps all intensities in range', () => {
    for (const amount of [0, 0.23, 0.5, 0.79, 0.999999]) {
      const wild = remix('golden', 'wild', () => amount);
      expect(Object.values(wild).filter(Boolean)).toHaveLength(3 + Math.floor(amount * 4));
      for (const mix of [
        wild,
        remix('night', 'scene', () => amount),
        remix('day', 'scene', () => amount),
        remix('golden', 'scene', () => amount),
      ]) {
        for (const { key } of EFFECTS) {
          expect(mix[key]).toBeGreaterThanOrEqual(isSigned(key) ? -100 : 0);
          expect(mix[key]).toBeLessThanOrEqual(100);
        }
      }
    }
  });
});
