/**
 * Catalog of every game in the arcade. Both the backend (API prefix) and the
 * frontend lobby read it, so a game is added in exactly one place.
 */
export type GameKind = 'server' | 'browser';

export interface GameManifest {
  /** URL-safe id: lobby path `/<id>`, API prefix `/api/games/<id>`. */
  readonly id: string;
  readonly title: string;
  /** One line for the lobby card. */
  readonly tagline: string;
  /** `server`: rules and state live in the backend; `browser`: client-only. */
  readonly kind: GameKind;
}

export const GAME_CATALOG = [
  {
    id: 'poker',
    title: 'Retro Poker',
    tagline: "No-Limit Texas Hold'em protiv 1–5 botova.",
    kind: 'server',
  },
  {
    id: 'snake',
    title: 'Zmijica',
    tagline: 'Retro zmija na LCD ekranu starog telefona. Poeni, novčići i prodavnica skinova.',
    kind: 'browser',
  },
] as const satisfies readonly GameManifest[];

export type GameId = (typeof GAME_CATALOG)[number]['id'];

const GAME_ID_PATTERN = /^[a-z][a-z0-9-]*$/;

export function findGame(id: string): GameManifest | undefined {
  return GAME_CATALOG.find(game => game.id === id);
}

export function gameApiPrefix(id: GameId): string {
  if (!GAME_ID_PATTERN.test(id)) throw new Error(`Invalid game id: ${id}`);
  return `/api/games/${id}`;
}
