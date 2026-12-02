import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react';
import { findGame } from '../../../shared/platform/games';

/**
 * Minimal History API router: `/` is the lobby, `/<gameId>` is a game.
 * Vite dev/preview already serve index.html for unknown paths (SPA fallback).
 */
export type Route =
  | { kind: 'lobby' }
  | { kind: 'game'; gameId: string }
  | { kind: 'not-found'; path: string };

export function resolveRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { kind: 'lobby' };
  const segment = /^\/([^/]+)$/.exec(path)?.[1];
  const game = segment === undefined ? undefined : findGame(decodeURIComponent(segment));
  return game ? { kind: 'game', gameId: game.id } : { kind: 'not-found', path };
}

const listeners = new Set<() => void>();
function notify() { for (const listener of listeners) listener(); }
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => { listeners.delete(listener); window.removeEventListener('popstate', listener); };
}

export function navigate(to: string): void {
  if (to === window.location.pathname) return;
  window.history.pushState(null, '', to);
  notify();
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname);
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: string };

/** Real `<a href>` (open in new tab, copy link) with client-side navigation on plain clicks. */
export function Link({ to, onClick, ...rest }: LinkProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey
      || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  }
  return <a href={to} onClick={handleClick} {...rest} />;
}
