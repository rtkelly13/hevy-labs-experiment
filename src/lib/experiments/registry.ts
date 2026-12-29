export type HevyLabsCategory =
  | 'Foundation'
  | 'Data Visualization'
  | 'Utility'
  | 'Niche Solution'
  | 'Funniest Idea'
  | 'Insight'
  | 'AI & Agents';

export type ExperimentStatus = 'foundation' | 'prototype' | 'candidate' | 'slot';

export interface LabExperiment {
  id: string;
  slug: string;
  title: string;
  href: string;
  category: HevyLabsCategory;
  status: ExperimentStatus;
  requiredScopes: readonly string[];
  summary: string;
}

export const LAB_EXPERIMENTS: readonly LabExperiment[] = [
  {
    id: 'gym-world',
    slug: 'gym-world',
    title: 'Gym Atlas',
    href: '/lab/gym-world',
    category: 'Data Visualization',
    status: 'candidate',
    requiredScopes: ['read-workout', 'read-routine', 'write-routine'],
    summary:
      'Multi-Floor Architectural Gym Atlas with two-way Hevy routine sync, live post-workout floorplan pulses, station heatmaps, superset risk audit, and A* workout replay.',
  },
  {
    id: 'model-gym',
    slug: 'model-gym',
    title: 'Model Gym',
    href: '/lab/model-gym',
    category: 'Utility',
    status: 'candidate',
    requiredScopes: ['read-workout', 'read-routine'],
    summary:
      'On-the-rails 5-step guided gym questionnaire with UK regional templates (Village Gym Liverpool, Manchester Vault, Bristol 24/7, Edinburgh, Birmingham), OSM lookup, and 68 copyright-clean machine archetypes.',
  },
  {
    id: 'explorer',
    slug: 'explorer',
    title: 'Data Explorer',
    href: '/lab/explorer',
    category: 'Foundation',
    status: 'foundation',
    requiredScopes: ['read-workout', 'read-routine'],
    summary:
      'Inspect live or synthetic workouts, routines, exercise templates, and raw Hevy API payloads.',
  },
  {
    id: 'settings',
    slug: 'settings',
    title: 'OAuth & Diagnostics',
    href: '/lab/settings',
    category: 'Foundation',
    status: 'foundation',
    requiredScopes: [],
    summary:
      'Verify Hevy OAuth callback, scopes, webhook receiver status, and server environment variables.',
  },
];
