import type { GameAi, GameGenre, GameManifest, GameWager } from '../../../shared/platform/games';

/** Lobby filters. Groups combine with AND; `all` means the group is off. */
export interface LobbyFilters {
  readonly ai: 'all' | 'yes' | 'no';
  readonly wager: 'all' | GameWager;
  readonly genre: 'all' | GameGenre;
  /** Only games that can be played by touch. */
  readonly phone: boolean;
}

export const NO_FILTERS: LobbyFilters = { ai: 'all', wager: 'all', genre: 'all', phone: false };

export const GENRE_LABELS: Record<GameGenre, string> = {
  cards: 'Karte', arcade: 'Arkadne', puzzle: 'Logičke', strategy: 'Strategija', party: 'Društvene',
};
export const AI_BADGES: Record<GameAi, string | null> = { none: null, bots: 'Botovi', llm: 'AI' };

const AI_VALUES = ['all', 'yes', 'no'] as const;
const WAGER_VALUES = ['all', 'chips', 'none'] as const;
const GENRE_VALUES = ['all', ...Object.keys(GENRE_LABELS)] as readonly string[];

/** `yes` means an AI model (LLM); simple local bots count as "no AI". */
export function matchesFilters(game: GameManifest, filters: LobbyFilters): boolean {
  if (filters.ai === 'yes' && game.ai !== 'llm') return false;
  if (filters.ai === 'no' && game.ai === 'llm') return false;
  if (filters.wager !== 'all' && game.wager !== filters.wager) return false;
  if (filters.genre !== 'all' && game.genre !== filters.genre) return false;
  if (filters.phone && !game.controls.includes('touch')) return false;
  return true;
}

const oneOf = <T extends string>(values: readonly string[], value: string | null, fallback: T): T =>
  value !== null && values.includes(value) ? (value as T) : fallback;

/** Read filters from `?ai=yes&wager=chips&genre=cards&phone=1`; unknown values are ignored. */
export function parseFilters(search: string): LobbyFilters {
  const params = new URLSearchParams(search);
  return {
    ai: oneOf(AI_VALUES, params.get('ai'), 'all'),
    wager: oneOf(WAGER_VALUES, params.get('wager'), 'all'),
    genre: oneOf(GENRE_VALUES, params.get('genre'), 'all'),
    phone: params.get('phone') === '1',
  };
}

export function filtersToSearch(filters: LobbyFilters): string {
  const params = new URLSearchParams();
  if (filters.ai !== 'all') params.set('ai', filters.ai);
  if (filters.wager !== 'all') params.set('wager', filters.wager);
  if (filters.genre !== 'all') params.set('genre', filters.genre);
  if (filters.phone) params.set('phone', '1');
  const text = params.toString();
  return text ? `?${text}` : '';
}
