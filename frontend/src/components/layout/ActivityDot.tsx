import { useEffect, useState } from 'react';
import { fetchHealth } from '../../lib/api';

export function ActivityDot({ label }: { label: string }) {
  const [status, setStatus] = useState<'ok' | 'offline'>('offline');

  useEffect(() => {
    let cancelled = false;
    fetchHealth()
      .then(() => !cancelled && setStatus('ok'))
      .catch(() => !cancelled && setStatus('offline'));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex items-center justify-between px-6 py-3 text-[12px]">
      <div className="flex items-center gap-2">
        <span
          className={`relative flex size-2 rounded-full ${status === 'ok' ? 'bg-com' : 'bg-muted'} after:absolute after:inset-[-2px] after:rounded-full after:border after:border-[var(--color-accent)] after:opacity-30 ${status === 'ok' ? 'after:animate-pulse' : ''}`}
          aria-hidden
        />
        {status === 'ok' ? 'Physics engine online' : 'Engine offline — demo data'}
      </div>
      <span className="text-muted">{label}</span>
    </div>
  );
}
