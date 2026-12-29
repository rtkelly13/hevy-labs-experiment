'use client';

import { Button, useCopyToClipboard } from '@rtkelly-labs/design-system';
import { Check, Copy } from 'lucide-react';

export interface CopyableEndpointProps {
  value: string;
  label: string;
}

export function CopyableEndpoint({ value, label }: CopyableEndpointProps) {
  const { copied, copy } = useCopyToClipboard();

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <code className="break-all font-mono text-xs text-content-primary">{value}</code>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        aria-label={`Copy ${label}`}
        onClick={() => {
          void copy(value);
        }}
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>COPIED</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>COPY</span>
          </>
        )}
      </Button>
    </div>
  );
}
