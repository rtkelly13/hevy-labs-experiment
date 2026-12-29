'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, useToast } from '@rtkelly-labs/design-system';
import type { LabConnectionMode } from '@/lib/hevy/types';

export interface ConnectionControlsProps {
  mode: LabConnectionMode;
  oauthReady: boolean;
  compact?: boolean;
}

export function ConnectionControls({
  mode,
  oauthReady,
  compact = false,
}: ConnectionControlsProps) {
  const router = useRouter();
  const { show } = useToast();
  const [busyAction, setBusyAction] = useState<'demo' | 'logout' | null>(null);
  const size = compact ? 'sm' : 'md';

  const handleToggleDemo = async (enabled: boolean) => {
    setBusyAction('demo');
    try {
      const response = await fetch('/api/auth/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      if (!response.ok) {
        throw new Error(`Status ${response.status}`);
      }
      show({
        title: enabled ? 'Demo mode enabled' : 'Demo mode disabled',
        description: enabled
          ? 'Loaded deterministic 8-week synthetic Hevy training dataset.'
          : 'Cleared synthetic demo session.',
        intent: 'info',
      });
      router.refresh();
    } catch {
      show({
        title: 'Unable to update demo mode',
        intent: 'danger',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisconnect = async () => {
    setBusyAction('logout');
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) {
        throw new Error(`Status ${response.status}`);
      }
      show({
        title: 'Session disconnected',
        description: 'Cleared Hevy session cookies from this browser.',
        intent: 'info',
      });
      router.refresh();
    } catch {
      show({
        title: 'Disconnect failed',
        intent: 'danger',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {mode !== 'oauth' && (
        <Button
          href={oauthReady ? '/api/auth/login' : '/lab/settings'}
          variant="primary"
          size={size}
          bracketed={!compact}
        >
          {oauthReady ? 'Connect Hevy' : 'Setup OAuth'}
        </Button>
      )}

      {mode === 'demo' ? (
        <Button
          type="button"
          variant="secondary"
          size={size}
          pending={busyAction === 'demo'}
          onClick={() => handleToggleDemo(false)}
        >
          Exit Demo
        </Button>
      ) : (
        <Button
          type="button"
          variant="secondary"
          size={size}
          pending={busyAction === 'demo'}
          onClick={() => handleToggleDemo(true)}
        >
          Try Demo Mode
        </Button>
      )}

      {mode === 'oauth' && (
        <Button
          type="button"
          variant="tertiary"
          size={size}
          pending={busyAction === 'logout'}
          onClick={handleDisconnect}
        >
          Disconnect
        </Button>
      )}
    </div>
  );
}
