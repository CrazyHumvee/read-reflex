import type { ReactNode } from 'react';
import { navigate, type Route } from '../router';

interface ScreenProps {
  title?: string;
  back?: Route;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Screen({ title, back, actions, children, className }: ScreenProps) {
  return (
    <main className={`screen ${className ?? ''}`}>
      {(title || back || actions) && (
        <header className="topbar">
          {back && (
            <button className="btn ghost icon" onClick={() => navigate(back)} aria-label="Back">
              ←
            </button>
          )}
          {title && <h1>{title}</h1>}
          {actions}
        </header>
      )}
      {children}
    </main>
  );
}
