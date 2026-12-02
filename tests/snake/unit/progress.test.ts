import { describe, expect, it } from 'vitest';
import {
  POINTS_PER_COIN, STORAGE_KEY, buyOrEquip, exchangePoints, loadProgress, newProgress, recordGame, saveProgress,
  type Progress,
} from '../../../frontend/src/games/snake/progress';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    data,
  };
}

const rich = (extra: Partial<Progress> = {}): Progress => ({ ...newProgress(), ...extra });

describe('loading and saving', () => {
  it('starts fresh without storage, without a save or with unreadable data', () => {
    expect(loadProgress(undefined)).toEqual(newProgress());
    expect(loadProgress(memoryStorage())).toEqual(newProgress());
    expect(loadProgress(memoryStorage({ [STORAGE_KEY]: '{not json' }))).toEqual(newProgress());
    expect(loadProgress(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ version: 1, coins: -5 }) })))
      .toEqual(newProgress());
    expect(loadProgress({ getItem: () => { throw new Error('denied'); } })).toEqual(newProgress());
  });

  it('round-trips a profile', () => {
    const storage = memoryStorage();
    const progress = rich({ points: 140, coins: 7, ownedSkins: ['classic', 'cyborg'], skin: 'cyborg', level: 8,
      arenaId: 'box', best: { box: 92 }, gamesPlayed: 3 });
    expect(saveProgress(storage, progress)).toBe(true);
    expect(loadProgress(storage)).toEqual(progress);
  });

  it('repairs tampered or outdated ids instead of trusting them', () => {
    const saved = { version: 1, ...newProgress(), ownedSkins: ['ghost', 'dragon'], skin: 'fire',
      ownedBackgrounds: [], background: 'night', level: 42, arenaId: 'moon', best: { moon: 5, box: 9 } };
    const progress = loadProgress(memoryStorage({ [STORAGE_KEY]: JSON.stringify(saved) }));
    expect(progress.ownedSkins).toEqual(['classic', 'dragon']);
    expect(progress.skin).toBe('classic');
    expect(progress.ownedBackgrounds).toEqual(['olive']);
    expect(progress.background).toBe('olive');
    expect(progress.level).toBe(9);
    expect(progress.arenaId).toBe('open');
    expect(progress.best).toEqual({ box: 9 });
  });

  it('refunds items retired from the shop once and saves the refund', () => {
    const saved = { version: 1, ...newProgress(), coins: 1, ownedSkins: ['classic', 'chain', 'dragon'], skin: 'chain',
      ownedBackgrounds: ['olive', 'night'], background: 'night' };
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify(saved) });
    const progress = loadProgress(storage);
    expect(progress).toMatchObject({ coins: 1 + 12 + 15, ownedSkins: ['classic', 'dragon'], skin: 'classic',
      ownedBackgrounds: ['olive'], background: 'olive' });
    expect(loadProgress(storage).coins).toBe(28);
  });

  it('reports a storage that refuses to save', () => {
    expect(saveProgress({ setItem: () => { throw new Error('quota'); } }, newProgress())).toBe(false);
    expect(saveProgress(undefined, newProgress())).toBe(false);
  });
});

describe('recordGame', () => {
  it('banks points across games and keeps the best score per arena', () => {
    let progress = recordGame(newProgress(), 'box', 60);
    progress = recordGame(progress, 'box', 40);
    progress = recordGame(progress, 'open', 15);
    expect(progress).toMatchObject({ points: 115, gamesPlayed: 3, best: { box: 60, open: 15 } });
  });
});

describe('exchangePoints', () => {
  it(`trades ${POINTS_PER_COIN} points for one coin`, () => {
    const result = exchangePoints(rich({ points: 250 }), 1);
    expect(result).toMatchObject({ ok: true, coins: 1, progress: { points: 150, coins: 1 } });
  });

  it('can trade every full hundred at once', () => {
    expect(exchangePoints(rich({ points: 399, coins: 2 }), 'all'))
      .toMatchObject({ ok: true, coins: 3, progress: { points: 99, coins: 5 } });
  });

  it('refuses without enough points', () => {
    expect(exchangePoints(rich({ points: 99 }), 1)).toEqual({ ok: false, reason: 'not-enough-points' });
    expect(exchangePoints(rich({ points: 99 }), 'all')).toEqual({ ok: false, reason: 'not-enough-points' });
    expect(exchangePoints(rich({ points: 500 }), 6)).toEqual({ ok: false, reason: 'not-enough-points' });
  });
});

describe('buyOrEquip', () => {
  it('buys and equips an item when there are enough coins', () => {
    const result = buyOrEquip(rich({ coins: 10 }), 'skin', 'neon');
    expect(result.outcome).toBe('bought');
    expect(result.progress).toMatchObject({ coins: 6, skin: 'neon', ownedSkins: ['classic', 'neon'] });
  });

  it('refuses without enough coins and leaves progress unchanged', () => {
    const progress = rich({ coins: 2 });
    expect(buyOrEquip(progress, 'background', 'jungle')).toEqual({ outcome: 'not-enough-coins', progress });
  });

  it('equips owned items for free', () => {
    const owner = rich({ coins: 1, ownedBackgrounds: ['olive', 'space'] });
    const result = buyOrEquip(owner, 'background', 'space');
    expect(result).toMatchObject({ outcome: 'equipped', progress: { background: 'space', coins: 1 } });
    expect(buyOrEquip(result.progress, 'background', 'space').outcome).toBe('already-equipped');
  });

  it('rejects unknown items', () => {
    const progress = rich({ coins: 100 });
    expect(buyOrEquip(progress, 'skin', 'unicorn')).toEqual({ outcome: 'unknown-item', progress });
  });
});
