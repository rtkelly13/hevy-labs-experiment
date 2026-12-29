'use client';

import { useRef, useState } from 'react';
import { Button } from '@rtkelly-labs/design-system';
import { Dices, SlidersHorizontal, Shuffle } from 'lucide-react';
import type { LightingMood } from '@/lib/gym/schema';
import {
  BASE_LIGHT,
  EFFECTS,
  RECIPES,
  describeMix,
  isSigned,
  matchingRecipe,
  remix,
  type EffectKey,
  type LightingMix,
} from './voxel/lighting';
import { ART_DIRECTIONS, type ArtDirection } from './voxel/materials';

export interface LightingState {
  mix: LightingMix;
  bypass: boolean;
  split: boolean;
}

interface Props {
  compare: (apply: (mix: LightingMix) => void) => void;
  value: LightingState;
  onChange: (state: LightingState) => void;
  mood: LightingMood;
  direction: ArtDirection;
}

export function LightingLab({ value, onChange, mood, direction, compare }: Props) {
  const [previous, setPrevious] = useState<LightingMix | null>(null);
  const [hint, setHint] = useState<string>('');
  const [copied, setCopied] = useState('');
  const promptText = useRef<HTMLParagraphElement>(null);
  const remembered = useRef<Partial<LightingMix>>({});

  const { mix, split, bypass } = value;
  const recipe = matchingRecipe(mix);
  const active = EFFECTS.filter(({ key }) => mix[key] !== 0).length;
  const art = ART_DIRECTIONS.find((d) => d.id === direction)!;
  const prompt =
    'Isometric miniature gym, ' +
    art.description.toLowerCase() +
    ', ' +
    (mood === 'golden' ? 'golden hour' : mood) +
    ' lighting' +
    (active ? ', ' + describeMix(mix) : '') +
    '. Keep the lifters and exercise stations readable.';
  const adjust = (key: EffectKey, amount: number) => {
    if (mix[key]) remembered.current[key] = mix[key];
    const next = { ...mix, [key]: amount };
    if (recipe) setPrevious(mix);
    setCopied('');
    onChange({ mix: next, bypass: false, split: split && matchingRecipe(next)?.mix !== BASE_LIGHT });
  };
  const apply = (next: LightingMix) => {
    setPrevious(mix);
    setHint('');
    setCopied('');
    onChange({ mix: next, bypass: false, split: split && matchingRecipe(next)?.mix !== BASE_LIGHT });
  };
  return (
    <section
      aria-label="Lighting lab"
      className="border-t border-edge-strong bg-surface-raised text-xs text-content-primary"
    >
      <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2">
        <span className="mr-1 font-mono font-bold uppercase">Lighting lab</span>
        {RECIPES.map((r) => (
          <button
            type="button"
            key={r.name}
            className="border border-edge-subtle bg-surface-base px-2 py-1.5 font-semibold hover:border-edge-strong aria-pressed:border-edge-strong aria-pressed:bg-accent-primary aria-pressed:text-content-inverse"
            aria-pressed={r === recipe}
            onClick={() => apply(r.mix)}
          >
            {r.name}
          </button>
        ))}
      </div>
      <p className="px-3 py-2 text-content-muted" aria-live="polite">
        {bypass
          ? 'Showing the original. Turn bypass off to see your mix.'
          : (recipe?.why ??
            'Custom mix · ' +
              active +
              ' effects. ' +
              EFFECTS.filter((e) => mix[e.key])
                .map((e) => e.name)
                .join(' · '))}
      </p>
      <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2">
        <Button type="button" size="sm" variant="secondary" onClick={() => compare(apply)}>
          Compare looks
        </Button>
        <Button
          type="button"
          size="sm"
          variant="inverse"
          title={'Vary a recipe suited to the current ' + mood + ' lighting'}
          onClick={() => apply(remix(mood, 'scene'))}
        >
          <Shuffle aria-hidden="true" className="size-3.5" />
          Remix scene
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          title="Pick three to six effects independently"
          onClick={() => apply(remix(mood, 'wild'))}
        >
          <Dices aria-hidden="true" className="size-3.5" />
          Wild mix
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!previous}
          onClick={() => previous && apply(previous)}
        >
          Swap back
        </Button>
        <Button
          type="button"
          size="sm"
          variant={bypass ? 'primary' : 'secondary'}
          disabled={!active}
          aria-pressed={bypass}
          onClick={() => onChange({ ...value, bypass: !bypass, split: false })}
        >
          Bypass
        </Button>
        <Button
          type="button"
          size="sm"
          variant={split ? 'primary' : 'secondary'}
          disabled={!active}
          aria-pressed={split}
          onClick={() => onChange({ ...value, split: !split, bypass: false })}
        >
          Split view
        </Button>
      </div>
      <details className="border-t border-edge-subtle px-3 py-2">
        <summary className="cursor-pointer font-mono font-semibold uppercase">
          <SlidersHorizontal className="mx-1 inline size-3.5" aria-hidden="true" />
          Effect controls · {active} / {EFFECTS.length}
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {(['Light', 'Air & colour', 'Camera'] as const).map((group) => (
            <fieldset key={group} className="min-w-0 space-y-1">
              <legend className="mb-1 font-bold">{group}</legend>
              {EFFECTS.filter((e) => e.group === group).map(({ key, name, hint: help }) => (
                <div
                  key={key}
                  className="text-content-muted"
                  title={help}
                  onMouseEnter={() => setHint(help)}
                >
                  <div className="flex justify-between gap-1">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        aria-label={'Enable ' + name}
                        className="accent-accent-primary"
                        checked={mix[key] !== 0}
                        onFocus={() => setHint(help)}
                        onChange={(e) =>
                          adjust(key, e.currentTarget.checked ? (remembered.current[key] ?? 50) : 0)
                        }
                      />
                      {name}
                    </label>
                    <span className="font-mono text-content-primary">{mix[key]}</span>
                  </div>
                  <span id={'tip-' + key} className="sr-only">
                    {help}
                  </span>
                  <input
                    className="block w-full cursor-pointer accent-accent-primary"
                    type="range"
                    min={isSigned(key) ? -100 : 0}
                    max={100}
                    step={1}
                    value={mix[key]}
                    aria-label={name}
                    aria-describedby={'tip-' + key}
                    onFocus={() => setHint(help)}
                    onChange={(event) => adjust(key, event.currentTarget.valueAsNumber)}
                  />
                </div>
              ))}
            </fieldset>
          ))}
        </div>
        <p className="my-2 text-content-muted">
          {hint ||
            'Hover or focus a slider for a viewing tip. Uncheck an effect to mute it and check it again to restore its strength.'}
        </p>
        <div className="flex flex-wrap items-center gap-2 border-t border-edge-subtle pt-2">
          <p ref={promptText} className="min-w-48 flex-1 select-text leading-relaxed">
            {prompt}
          </p>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(prompt);
                setCopied(prompt);
              } catch {
                if (promptText.current) window.getSelection()?.selectAllChildren(promptText.current);
                setCopied('Copy manually');
              }
            }}
          >
            {copied === prompt ? 'Copied' : copied === 'Copy manually' ? copied : 'Copy prompt'}
          </Button>
        </div>
      </details>
    </section>
  );
}
