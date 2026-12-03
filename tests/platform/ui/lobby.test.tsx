import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

  it('filters games by AI, wager, genre and phone, keeping the filter in the URL', () => {
    render(<App />);
    const games = () => screen.getByRole('list', { name: 'Igre' });
    const card = (name: RegExp) => within(games()).queryByRole('link', { name });

    fireEvent.click(within(screen.getByRole('group', { name: 'AI' })).getByRole('button', { name: 'Sa AI' }));
    expect(card(/Retro Poker/)).toBeInTheDocument();
    expect(card(/Zmijica/)).not.toBeInTheDocument();
    expect(window.location.search).toBe('?ai=yes');
    expect(screen.getByText(`Prikazano 1 od ${GAME_CATALOG.length}`)).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole('group', { name: 'Žanr' })).getByRole('button', { name: 'Arkadne' }));
    expect(screen.getByText('Nijedna igra ne odgovara filterima.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Poništi filtere' }));
    expect(card(/Retro Poker/)).toBeInTheDocument();
    expect(card(/Zmijica/)).toBeInTheDocument();
    expect(window.location.search).toBe('');

    fireEvent.click(within(screen.getByRole('group', { name: 'Ulog' })).getByRole('button', { name: 'Bez uloga' }));
    expect(card(/Zmijica/)).toBeInTheDocument();
    expect(card(/Retro Poker/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bez uloga' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('starts from the filters in the URL and shows badges on cards', () => {
    window.history.replaceState(null, '', '/?genre=arcade&phone=1');
    render(<App />);
    const snake = screen.getByRole('link', { name: /Zmijica/ });
    expect(snake).toHaveTextContent('Arkadne');
    expect(snake).toHaveTextContent('Telefon');
    expect(screen.queryByRole('link', { name: /Retro Poker/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Za telefon' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows not-found for unknown paths with a way back', () => {
    window.history.replaceState(null, '', '/missing-game');
    render(<App />);
    expect(screen.getByRole('alert')).toHaveTextContent('Igra nije pronađena.');
    expect(screen.getByRole('link', { name: /Nazad u lobi/ })).toHaveAttribute('href', '/');
  });
});
