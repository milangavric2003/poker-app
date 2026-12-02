import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../../frontend/src/App';
import { navigate, resolveRoute } from '../../../frontend/src/platform/router';
import { GAME_COMPONENTS } from '../../../frontend/src/platform/registry';
import { GAME_CATALOG } from '../../../shared/platform/games';

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  // The poker screen loads its state on mount; the lobby must not call the API.
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ game: null }),
    { status: 200, headers: { 'content-type': 'application/json' } })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('resolveRoute', () => {
  it('maps lobby, known games and everything else', () => {
    expect(resolveRoute('/')).toEqual({ kind: 'lobby' });
    expect(resolveRoute('')).toEqual({ kind: 'lobby' });
    expect(resolveRoute('/poker')).toEqual({ kind: 'game', gameId: 'poker' });
    expect(resolveRoute('/poker/')).toEqual({ kind: 'game', gameId: 'poker' });
    expect(resolveRoute('/nope')).toEqual({ kind: 'not-found', path: '/nope' });
    expect(resolveRoute('/poker/extra')).toEqual({ kind: 'not-found', path: '/poker/extra' });
  });
});

describe('game registry', () => {
  it('has a frontend component for every catalog game', () => {
    for (const game of GAME_CATALOG) expect(GAME_COMPONENTS[game.id]).toBeDefined();
  });
});

describe('Lobby and navigation', () => {
  it('lists every catalog game as a link and makes no API call', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'RETRO GAMES' })).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Igre' });
    for (const game of GAME_CATALOG) {
      expect(list).toContainElement(screen.getByRole('link', { name: new RegExp(game.title) }));
      expect(screen.getByRole('link', { name: new RegExp(game.title) })).toHaveAttribute('href', `/${game.id}`);
    }
    expect(document.title).toBe('Retro Games');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('opens a game from the lobby and returns with the lobby link', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('link', { name: /Retro Poker/ }));
    expect(window.location.pathname).toBe('/poker');
    expect(await screen.findByRole('heading', { level: 1, name: 'RETRO POKER' })).toBeInTheDocument();
    expect(document.title).toBe('Retro Poker · Retro Games');
    fireEvent.click(screen.getByRole('link', { name: 'Nazad u lobi' }));
    expect(window.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { level: 1, name: 'RETRO GAMES' })).toBeInTheDocument();
  });

  it('follows browser back/forward', async () => {
    render(<App />);
    act(() => navigate('/poker'));
    expect(await screen.findByRole('heading', { level: 1, name: 'RETRO POKER' })).toBeInTheDocument();
    await act(async () => {
      window.history.back();
      await new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    });
    expect(screen.getByRole('heading', { level: 1, name: 'RETRO GAMES' })).toBeInTheDocument();
  });

  it('keeps modified clicks for the browser (new tab)', () => {
    render(<App />);
    const link = screen.getByRole('link', { name: /Retro Poker/ });
    fireEvent.click(link, { ctrlKey: true });
    expect(window.location.pathname).toBe('/');
  });

  it('shows not-found for unknown paths with a way back', () => {
    window.history.replaceState(null, '', '/missing-game');
    render(<App />);
    expect(screen.getByRole('alert')).toHaveTextContent('Igra nije pronađena.');
    expect(screen.getByRole('link', { name: /Nazad u lobi/ })).toHaveAttribute('href', '/');
  });
});
