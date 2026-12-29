'use client';

import type { ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  AppMain,
  AppShell,
  AppSidebar,
  AppSidebarNav,
  AppTopbar,
  Badge,
  type AppNavItem,
} from '@rtkelly-labs/design-system';
import { Database, FlaskConical, LayoutDashboard, Settings, Sparkles } from 'lucide-react';
import { LAB_EXPERIMENTS } from '@/lib/experiments/registry';
import type { LabConnectionMode } from '@/lib/hevy/types';
import { ConnectionControls } from './ConnectionControls';
import { ThemeToggle } from './ThemeToggle';

export interface LabShellProps {
  mode: LabConnectionMode;
  oauthReady: boolean;
  userLabel?: string | null;
  children: ReactNode;
}

function modeBadge(mode: LabConnectionMode) {
  switch (mode) {
    case 'oauth':
      return <Badge accent="success">HEVY OAUTH</Badge>;
    case 'demo':
      return <Badge accent="info">DEMO SANDBOX</Badge>;
    case 'api-key':
      return <Badge accent="warning">LOCAL API KEY</Badge>;
    default:
      return <Badge accent="quiet">DISCONNECTED</Badge>;
  }
}

export function LabShell({ mode, oauthReady, userLabel, children }: LabShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const foundationItems: AppNavItem[] = [
    { id: 'overview', label: 'Overview', href: '/', icon: LayoutDashboard },
    { id: 'explorer', label: 'Data Explorer', href: '/lab/explorer', icon: Database },
    { id: 'settings', label: 'OAuth & Setup', href: '/lab/settings', icon: Settings },
  ];

  const prototypeItems: AppNavItem[] = LAB_EXPERIMENTS.filter(
    (exp) => exp.status !== 'foundation',
  ).map((exp) => ({
    id: exp.id,
    label: exp.title,
    href: exp.href,
    icon: exp.status === 'slot' ? Sparkles : FlaskConical,
    badge: (
      <Badge accent={exp.status === 'candidate' ? 'primary' : 'quiet'}>
        {exp.status.toUpperCase()}
      </Badge>
    ),
  }));

  const activeId =
    pathname === '/'
      ? 'overview'
      : pathname.startsWith('/lab/explorer')
        ? 'explorer'
        : pathname.startsWith('/lab/settings')
          ? 'settings'
          : LAB_EXPERIMENTS.find((e) => pathname.startsWith(e.href) && e.href !== '/')?.id;

  const sidebar = (
    <AppSidebar
      label="Hevy Labs Navigation"
      header={
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 font-display text-lg font-extrabold uppercase tracking-wider text-content-primary">
            <FlaskConical className="h-5 w-5 text-accent-primary" aria-hidden="true" />
            <span>HEVY LABS</span>
          </div>
          <p className="font-mono text-xs text-content-muted">
            &gt; experiment suite · 2027
          </p>
        </div>
      }
      footer={
        <div className="flex flex-col gap-2 font-mono text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-content-muted">SESSION</span>
            {modeBadge(mode)}
          </div>
          {userLabel && (
            <p className="truncate text-content-primary">
              &gt; {userLabel}
            </p>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <AppSidebarNav
          label="Foundation"
          heading="FOUNDATION"
          items={foundationItems}
          activeId={activeId}
          onNavigate={(id) => {
            const match = foundationItems.find((item) => item.id === id);
            if (match?.href) {
              router.push(match.href);
            }
          }}
        />
        <AppSidebarNav
          label="Experiments"
          heading="LAB MODULES"
          items={prototypeItems}
          activeId={activeId}
          onNavigate={(id) => {
            const match = prototypeItems.find((item) => item.id === id);
            if (match?.href) {
              router.push(match.href);
            }
          }}
        />
      </div>
    </AppSidebar>
  );

  const topbar = (
    <AppTopbar
      label="Lab Workbench"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <ThemeToggle />
          <ConnectionControls mode={mode} oauthReady={oauthReady} compact />
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono text-xs font-bold uppercase tracking-widest text-content-muted">
          rtkelly13/hevy-labs-experiment
        </span>
        {modeBadge(mode)}
      </div>
    </AppTopbar>
  );

  return (
    <AppShell sidebar={sidebar} topbar={topbar}>
      <AppMain label="Hevy Labs Experiment Workbench">{children}</AppMain>
    </AppShell>
  );
}
