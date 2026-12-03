import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BlocksGame } from '../../../frontend/src/games/blocks/BlocksGame';
import { STORAGE_KEY, type Progress } from '../../../frontend/src/games/blocks/progress';

beforeEach(() => {
  window.localStorage.clear();
  // jsdom has no canvas; drawing is checked in E2E.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const press = (key: string) => fireEvent.keyDown(window, { key });
const selected = () => screen.getByRole('button', { current: true });
const saved = (): Progress => JSON.parse(window.localStorage.getItem(STORAGE_KEY)!) as Progress;
const score = () => Number(screen.getByTestId('blocks-score').textContent);

describe('Blokovi menu', () => {
  it('shows new game, mode, start level and the other options', () => {
    render(<BlocksGame random={() => 0} />);
    const menu = screen.getByRole('list', { name: 'BLOKOVI' });
    expect(within(menu).getByRole('button', { name: 'Nova igra' })).toHaveAttribute('aria-current', 'true');
    for (const name of [/Mod/, /Početni nivo/, /Senka komada/, /Rekordi/, /Kontrole/]) {
      expect(within(menu).getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('changes mode, start level and ghost, and remembers them', () => {
    render(<BlocksGame random={() => 0} />);
    press('ArrowDown'); press('Enter');                       // Mod
    fireEvent.click(screen.getByRole('button', { name: /Trka 40/ }));
    expect(selected()).toHaveTextContent('ModTrka 40');
    expect(screen.getByText('Očisti 40 linija što brže.')).toBeInTheDocument();

    press('ArrowDown'); press('Enter');                       // Početni nivo
    for (let i = 0; i < 4; i++) press('ArrowDown');
    press('Enter');
    expect(selected()).toHaveTextContent('Početni nivo5');

    press('ArrowDown'); press('Enter');                       // Senka
    expect(selected()).toHaveTextContent('isklj.');
    expect(saved()).toMatchObject({ mode: 'sprint', startLevel: 5, ghost: false });
    expect(screen.getByTestId('blocks-lines')).toHaveTextContent('0/40');
  });

  it('scrolls the menu with the mouse wheel', () => {
    const { container } = render(<BlocksGame random={() => 0} />);
    const overlay = container.querySelector('.blocks-overlay')!;
    expect(fireEvent.wheel(overlay, { deltaY: 100 })).toBe(false);
    expect(selected()).toHaveTextContent('Mod');
    fireEvent.wheel(overlay, { deltaY: -100 });
    expect(selected()).toHaveTextContent('Nova igra');
  });

  it('lists a record line for every mode', () => {
    render(<BlocksGame random={() => 0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Rekordi' }));
    const list = screen.getByRole('list', { name: 'Rekordi' });
    expect(within(list).getAllByRole('button')).toHaveLength(4);
    press('Escape');
    expect(selected()).toHaveTextContent('Rekordi');
  });
});

describe('playing', () => {
  it('drops pieces with the keyboard, pauses and resumes', () => {
    render(<BlocksGame random={() => 0} />);
    press('Enter');
    expect(score()).toBe(0);
    press('ArrowLeft'); press('ArrowUp'); press(' ');
    expect(score()).toBeGreaterThan(30);

    press('Escape');
    expect(screen.getByRole('heading', { name: 'Pauza' })).toBeInTheDocument();
    expect(selected()).toHaveTextContent('Nastavi');
    press('Enter');
    expect(screen.queryByRole('heading', { name: 'Pauza' })).not.toBeInTheDocument();
  });

  it('holds a piece once per drop', () => {
    render(<BlocksGame random={() => 0} />);
    press('Enter');
    expect(screen.getByRole('img', { name: 'Nema čuvanog komada' })).toBeInTheDocument();
    press('c');
    expect(screen.getByRole('img', { name: /Čuvan komad/ })).toBeInTheDocument();
  });

  it('plays with the on-screen touch buttons', () => {
    render(<BlocksGame random={() => 0} />);
    press('Enter');
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Levo' }));
    fireEvent.pointerUp(screen.getByRole('button', { name: 'Levo' }));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Okreni' }));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Spusti odmah' }));
    expect(score()).toBeGreaterThan(30);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Pauza' }));
    expect(screen.getByRole('heading', { name: 'Pauza' })).toBeInTheDocument();
  });

  it('ends when the stack reaches the top and saves the record', () => {
    render(<BlocksGame random={() => 0} />);
    press('Enter');
    for (let i = 0; i < 80 && !screen.queryByRole('heading', { name: 'Kraj igre' }); i++) press(' ');
    expect(screen.getByRole('heading', { name: 'Kraj igre' })).toBeInTheDocument();
    expect(screen.getByText('Novi rekord!')).toBeInTheDocument();
    expect(saved().gamesPlayed).toBe(1);
    expect(saved().records.marathon!.score).toBe(score());
    expect(selected()).toHaveTextContent('Ponovo');
    press('Enter');
    expect(score()).toBe(0);
  });
});
