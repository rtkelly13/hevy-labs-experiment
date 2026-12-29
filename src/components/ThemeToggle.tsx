'use client';

import { Button, useTheme } from '@rtkelly-labs/design-system';
import { Moon, Sun } from 'lucide-react';

export function ThemeToggle() {
  const { level, cycleLevel } = useTheme();
  const isDark = level === 'midnight';

  return (
    <Button
      type="button"
      variant="inverse"
      size="sm"
      onClick={cycleLevel}
      aria-label={`Switch theme (currently ${level})`}
    >
      {isDark ? (
        <Sun className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
      <span>{level.toUpperCase()}</span>
    </Button>
  );
}
