import { describe, expect, it } from 'vitest';
import {
  NO_FILTERS, filtersToSearch, matchesFilters, parseFilters, type LobbyFilters,
} from '../../../frontend/src/platform/lobbyFilters';
import { GAME_CATALOG, type GameManifest } from '../../../shared/platform/games';

const game = (extra: Partial<GameManifest>): GameManifest => ({
  id: 'x', title: 'X', tagline: '', kind: 'browser', ai: 'none', wager: 'none', controls: ['keyboard'],
  genre: 'arcade', ...extra,
});
const only = (filters: Partial<LobbyFilters>) => ({ ...NO_FILTERS, ...filters });

describe('catalog tags', () => {
  it('tags every game with AI, wager, controls and genre', () => {
    for (const entry of GAME_CATALOG) {
      expect(['none', 'bots', 'llm']).toContain(entry.ai);
      expect(['none', 'chips']).toContain(entry.wager);
      expect(entry.controls.length).toBeGreaterThan(0);
      expect(entry.genre).toBeTruthy();
    }
  });
});

describe('matchesFilters', () => {
  it('shows everything without filters', () => {
    for (const entry of GAME_CATALOG) expect(matchesFilters(entry, NO_FILTERS)).toBe(true);
  });

  it('treats only LLM games as "with AI"; local bots count as without', () => {
    expect(matchesFilters(game({ ai: 'llm' }), only({ ai: 'yes' }))).toBe(true);
    expect(matchesFilters(game({ ai: 'bots' }), only({ ai: 'yes' }))).toBe(false);
    expect(matchesFilters(game({ ai: 'bots' }), only({ ai: 'no' }))).toBe(true);
    expect(matchesFilters(game({ ai: 'llm' }), only({ ai: 'no' }))).toBe(false);
  });

  it('filters by wager, genre and phone support, combining groups with AND', () => {
    const poker = game({ ai: 'llm', wager: 'chips', genre: 'cards', controls: ['mouse', 'touch'] });
    expect(matchesFilters(poker, only({ wager: 'chips' }))).toBe(true);
    expect(matchesFilters(poker, only({ wager: 'none' }))).toBe(false);
    expect(matchesFilters(poker, only({ genre: 'arcade' }))).toBe(false);
    expect(matchesFilters(poker, only({ phone: true, genre: 'cards', ai: 'yes' }))).toBe(true);
    expect(matchesFilters(game({ controls: ['keyboard'] }), only({ phone: true }))).toBe(false);
  });
});

describe('filters in the URL', () => {
  it('round-trips and leaves an empty query when nothing is set', () => {
    const filters: LobbyFilters = { ai: 'no', wager: 'chips', genre: 'cards', phone: true };
    expect(filtersToSearch(filters)).toBe('?ai=no&wager=chips&genre=cards&phone=1');
    expect(parseFilters(filtersToSearch(filters))).toEqual(filters);
    expect(filtersToSearch(NO_FILTERS)).toBe('');
  });

  it('ignores unknown values', () => {
    expect(parseFilters('?ai=maybe&wager=gold&genre=<script>&phone=yes')).toEqual(NO_FILTERS);
  });
});
