/**
 * Catalog of every game in the arcade. Both the backend (API prefix) and the
 * frontend lobby read it, so a game is added in exactly one place.
 */
export type GameKind = 'server' | 'browser';
/** `none`: no opponents; `bots`: local rule-based bots; `llm`: optional AI model (Gemini). */
export type GameAi = 'none' | 'bots' | 'llm';
/** `chips`: the game is about betting virtual chips (never real money). */
export type GameWager = 'none' | 'chips';
export type GameControl = 'mouse' | 'keyboard' | 'touch';
export type GameGenre = 'cards' | 'arcade' | 'puzzle' | 'strategy' | 'party';

export interface GameManifest {
  /** URL-safe id: lobby path `/<id>`, API prefix `/api/games/<id>`. */
  readonly id: string;
  readonly title: string;
  /** One line for the lobby card. */
  readonly tagline: string;
  /** `server`: rules and state live in the backend; `browser`: client-only. */
  readonly kind: GameKind;
  readonly ai: GameAi;
  readonly wager: GameWager;
  /** `touch` means the game is playable on a phone. */
  readonly controls: readonly GameControl[];
  readonly genre: GameGenre;
}

export const GAME_CATALOG = [
  {
    id: 'poker',
    title: 'Retro Poker',
    tagline: "No-Limit Texas Hold'em protiv 1–5 botova.",
    kind: 'server',
    ai: 'llm',
    wager: 'chips',
    controls: ['mouse', 'keyboard', 'touch'],
    genre: 'cards',
  },
  {
    id: 'snake',
    title: 'Zmijica',
    tagline: 'Zmija na ekranu starog telefona. Skupljaj poene i kupuj moderne skinove i svetove.',
    kind: 'browser',
    ai: 'none',
    wager: 'none',
    controls: ['keyboard', 'mouse', 'touch'],
    genre: 'arcade',
  },
  {
    id: 'blocks',
    title: 'Blokovi',
    tagline: 'Padajući blokovi: slaži redove, četiri moda i rekordi.',
    kind: 'browser',
    ai: 'none',
    wager: 'none',
    controls: ['keyboard', 'touch'],
    genre: 'puzzle',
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
