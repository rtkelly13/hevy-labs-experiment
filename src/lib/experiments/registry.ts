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
    id: 'slot-01',
    slug: 'slot-01',
    title: 'Experiment Slot 01',
    href: '/',
    category: 'Insight',
    status: 'slot',
    requiredScopes: ['read-workout'],
    summary:
      'Reserved module slot. Register a new prototype in src/lib/experiments/registry.ts and add src/app/lab/<slug>/page.tsx.',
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
