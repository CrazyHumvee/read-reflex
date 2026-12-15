import { useEffect, useState } from 'react';
import type { ExerciseKind } from '../domain/records';

export type Route =
  | { name: 'home' }
  | { name: 'onboarding' }
  | { name: 'preview'; routine: 'default' | 'awareness' | 'quick' | 'baseline' | ExerciseKind }
  | { name: 'session'; id: string }
  | { name: 'summary'; id: string }
  | { name: 'progress' }
  | { name: 'settings' }
  | { name: 'help' }
  | { name: 'drills' };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  switch (parts[0]) {
    case 'onboarding':
      return { name: 'onboarding' };
    case 'preview':
      return { name: 'preview', routine: (parts[1] as Extract<Route, { name: 'preview' }>['routine']) ?? 'default' };
    case 'session':
      return parts[1] ? { name: 'session', id: parts[1] } : { name: 'home' };
    case 'summary':
      return parts[1] ? { name: 'summary', id: parts[1] } : { name: 'home' };
    case 'progress':
      return { name: 'progress' };
    case 'settings':
      return { name: 'settings' };
    case 'help':
      return { name: 'help' };
    case 'drills':
      return { name: 'drills' };
    default:
      return { name: 'home' };
  }
}

export function routeToHash(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'preview':
      return `#/preview/${route.routine}`;
    case 'session':
      return `#/session/${route.id}`;
    case 'summary':
      return `#/summary/${route.id}`;
    default:
      return `#/${route.name}`;
  }
}

export function navigate(route: Route, replace = false): void {
  const hash = routeToHash(route);
  if (replace) window.location.replace(hash);
  else window.location.hash = hash;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseRoute(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
