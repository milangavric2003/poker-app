import { Suspense, useEffect } from 'react';
import { findGame } from '../../shared/platform/games';
import { Lobby, NotFound } from './platform/Lobby';
import { GAME_COMPONENTS } from './platform/registry';
import { resolveRoute, usePathname } from './platform/router';
import './platform/platform.css';

/** Platform shell: the lobby at `/`, one game per `/<gameId>`. */
export function App() {
  const route = resolveRoute(usePathname());
  const gameTitle = route.kind === 'game' ? findGame(route.gameId)?.title : undefined;
  useEffect(() => {
    document.title = gameTitle ? `${gameTitle} · Retro Games` : 'Retro Games';
  }, [gameTitle]);

  if (route.kind === 'lobby') return <Lobby />;
  if (route.kind === 'not-found') return <NotFound />;
  const Game = GAME_COMPONENTS[route.gameId as keyof typeof GAME_COMPONENTS];
  return <Suspense fallback={<p className="empty" role="status">Učitavanje igre…</p>}>
    <Game key={route.gameId} />
  </Suspense>;
}
