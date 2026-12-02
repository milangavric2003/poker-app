import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SnakeGame } from '../../../frontend/src/games/snake/SnakeGame';
import { tickMs } from '../../../frontend/src/games/snake/engine';
import { STORAGE_KEY, newProgress, type Progress } from '../../../frontend/src/games/snake/progress';

beforeEach(() => {
  window.localStorage.clear();
  // jsdom has no canvas; drawing is covered by the engine tests and E2E.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

function seed(progress: Partial<Progress>) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, ...newProgress(), ...progress }));
}
const saved = (): Progress => JSON.parse(window.localStorage.getItem(STORAGE_KEY)!) as Progress;
const press = (key: string) => fireEvent.keyDown(window, { key });
const selected = () => screen.getByRole('button', { current: true });
const list = (name: string) => screen.getByRole('list', { name });

describe('Zmijica menu', () => {
  it('shows the phone menu with new game, level and game type', () => {
    render(<SnakeGame />);
    expect(screen.getByRole('heading', { name: 'ZMIJICA' })).toBeInTheDocument();
    const menu = list('Zmijica');
    expect(within(menu).getByRole('button', { name: 'Nova igra' })).toHaveAttribute('aria-current', 'true');
    expect(within(menu).getByRole('button', { name: /Nivo/ })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: 'Vrsta igre' })).toBeInTheDocument();
  });

  it('moves the selection with arrows and the phone keys, wrapping around', () => {
    render(<SnakeGame />);
    press('ArrowDown');
    expect(selected()).toHaveTextContent('Nivo');
    fireEvent.click(screen.getByRole('button', { name: 'Gore (2)' }));
    expect(selected()).toHaveTextContent('Nova igra');
    press('ArrowUp');
    expect(selected()).toHaveTextContent('Uputstvo');
  });

  it('scrolls menus with the mouse wheel without scrolling the page', () => {
    render(<SnakeGame />);
    const phone = screen.getByLabelText('Telefon sa igrom Zmijica');
    expect(fireEvent.wheel(phone, { deltaY: 100 })).toBe(false);   // default prevented
    expect(selected()).toHaveTextContent('Nivo');
    fireEvent.wheel(phone, { deltaY: -100 });
    expect(selected()).toHaveTextContent('Nova igra');

    // Small trackpad deltas add up to one step.
    fireEvent.wheel(phone, { deltaY: 15 });
    fireEvent.wheel(phone, { deltaY: 15 });
    expect(selected()).toHaveTextContent('Nova igra');
    fireEvent.wheel(phone, { deltaY: 15 });
    expect(selected()).toHaveTextContent('Nivo');

    // It works in sub-menus too: open Nivo (5) and scroll to 6.
    press('Enter');
    fireEvent.wheel(phone, { deltaY: 3, deltaMode: 1 });
    expect(selected()).toHaveTextContent('Nivo 6');
  });

  it('changes level and game type and remembers them', () => {
    render(<SnakeGame />);
    press('ArrowDown'); press('Enter');
    expect(selected()).toHaveTextContent('Nivo 5');
    for (let i = 0; i < 4; i++) press('ArrowDown');
    press('Enter');
    expect(selected()).toHaveTextContent('Nivo9');
    expect(saved().level).toBe(9);

    press('ArrowDown'); press('Enter');
    fireEvent.click(within(list('Vrsta igre')).getByRole('button', { name: /Kutija/ }));
    expect(saved().arenaId).toBe('box');
    expect(screen.getByText('Rekord · Kutija')).toBeInTheDocument();
  });
});

describe('playing', () => {
  it('plays a game, scores, crashes and banks the points', () => {
    vi.useFakeTimers();
    seed({ arenaId: 'box', level: 5 });
    // Random 0 puts food on the first free cell: (1,1) inside the box.
    render(<SnakeGame random={() => 0} />);
    press('Enter');
    expect(screen.getByTestId('snake-score')).toHaveTextContent('0000');
    const tick = tickMs(5);

    press('ArrowUp');
    act(() => { vi.advanceTimersByTime(tick * 4); });     // (6,5) → (6,1)
    press('ArrowLeft');
    act(() => { vi.advanceTimersByTime(tick * 5); });     // → (1,1): food
    expect(screen.getByTestId('snake-score')).toHaveTextContent('0010');
    act(() => { vi.advanceTimersByTime(tick); });         // → wall

    expect(screen.getByText('Kraj igre!')).toBeInTheDocument();
    expect(screen.getByText('Novi rekord!')).toBeInTheDocument();
    expect(screen.getByTestId('snake-points')).toHaveTextContent('10');
    expect(saved()).toMatchObject({ points: 10, gamesPlayed: 1, best: { box: 10 } });
  });

  it('pauses with Escape, offers to continue and resumes', () => {
    vi.useFakeTimers();
    render(<SnakeGame random={() => 0} />);
    press('Enter');
    press('Escape');
    expect(selected()).toHaveTextContent('Nastavi');
    expect(screen.getByText('pauza')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.queryByText('Kraj igre!')).not.toBeInTheDocument();
    press('Enter');
    expect(screen.getByTestId('snake-score')).toBeInTheDocument();
  });

  it('turns the snake with a swipe on the screen', () => {
    vi.useFakeTimers();
    seed({ arenaId: 'box', level: 5 });
    render(<SnakeGame random={() => 0} />);
    press('Enter');
    const board = screen.getByRole('img', { name: /Tabla/ });
    fireEvent.pointerDown(board, { clientX: 100, clientY: 100 });
    fireEvent.pointerUp(board, { clientX: 102, clientY: 40 });
    // Up for 4 ticks reaches row 1; the fifth tick hits the top wall.
    act(() => { vi.advanceTimersByTime(tickMs(5) * 5); });
    expect(screen.getByText('Kraj igre!')).toBeInTheDocument();
  });
});

describe('shop', () => {
  function openShop() {
    for (let i = 0; i < 3; i++) press('ArrowDown');
    press('Enter');
  }

  it('exchanges points for coins', () => {
    seed({ points: 250 });
    render(<SnakeGame />);
    openShop();
    press('Enter');
    expect(saved()).toMatchObject({ points: 150, coins: 1 });
    press('ArrowDown'); press('Enter');
    expect(saved()).toMatchObject({ points: 50, coins: 2 });
    expect(screen.getByTestId('snake-coins')).toHaveTextContent('2¤');
    press('Enter');
    expect(screen.getAllByText('Treba 100 poena.').length).toBeGreaterThan(0);
  });

  it('refuses a skin it cannot afford, then buys and equips one it can', () => {
    seed({ coins: 4 });
    render(<SnakeGame />);
    openShop();
    press('ArrowDown'); press('ArrowDown'); press('Enter');           // Skinovi
    expect(selected()).toHaveTextContent('Osnovna✓');
    press('ArrowDown'); press('ArrowDown');                           // Zmaj, 8¤
    press('Enter');
    expect(screen.getAllByText('Treba 8¤, imaš 4¤.').length).toBeGreaterThan(0);
    press('ArrowUp'); press('Enter');                                 // Neon, 4¤
    expect(saved()).toMatchObject({ coins: 0, skin: 'neon', ownedSkins: ['classic', 'neon'] });
    expect(selected()).toHaveTextContent('Neon✓');
  });

  it('previews a background while browsing and restores it on the way out', () => {
    render(<SnakeGame />);
    openShop();
    press('ArrowDown'); press('ArrowDown'); press('ArrowDown'); press('Enter');  // Pozadine
    const lcd = document.querySelector<HTMLElement>('.lcd')!;
    expect(lcd).toHaveAttribute('data-background', 'olive');
    press('ArrowDown');
    const themed = document.querySelector<HTMLElement>('.lcd')!;
    expect(themed).toHaveAttribute('data-background', 'neon-city');
    expect(themed).toHaveClass('lcd-scene');
    expect(themed.style.getPropertyValue('--lcd-screen')).toBe('#0b0420');
    press('Escape');
    expect(document.querySelector('.lcd')).toHaveAttribute('data-background', 'olive');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();   // nothing bought, nothing saved
  });
});
