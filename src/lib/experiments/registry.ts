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
    title: 'Gym World & Atlas',
    href: '/lab/gym-world',
    category: 'Data Visualization',
    status: 'candidate',
    requiredScopes: ['read-workout', 'read-routine'],
    summary:
      'Isometric gym builder with four art directions, open .gym.json interchange format, Hevy station heatmaps, A* workout replay, and Community Gym Atlas map.',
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
      'Inspect live or synthetic workouts, routines, exercise templates, and raw Hevy API payloads while ideating.',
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
      'Verify developers.hevy.com OAuth setup, callback URL, least-privilege scopes, and session encryption.',
  },
  {
    id: 'slot-02',
    slug: 'slot-02',
    title: 'Experiment Slot 02',
    href: '/',
    category: 'Utility',
    status: 'slot',
    requiredScopes: ['read-workout', 'read-routine'],
    summary:
      'Reserved module slot. Shares the same OAuth session, typed HevyClient, and synthetic demo snapshot automatically.',
  },
];
