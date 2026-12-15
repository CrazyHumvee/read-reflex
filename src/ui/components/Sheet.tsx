import { useEffect, useRef, type ReactNode } from 'react';

export function Sheet({ label, children, onDismiss }: { label: string; children: ReactNode; onDismiss?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDismiss]);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={label}>
      <div className="sheet" ref={ref}>
        {children}
      </div>
    </div>
  );
}
