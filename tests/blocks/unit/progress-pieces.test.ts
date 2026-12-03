import { describe, expect, it } from 'vitest';
import { MODES, findMode } from '../../../frontend/src/games/blocks/modes';
import { KICKS, PIECE_TYPES, ROTATIONS, drawFromBag, pieceCells } from '../../../frontend/src/games/blocks/pieces';
import {
  STORAGE_KEY, formatTime, isBetter, loadProgress, newProgress, recordResult, saveProgress,
} from '../../../frontend/src/games/blocks/progress';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
}

describe('pieces', () => {
  it('has seven shapes of exactly four cells in every rotation', () => {
    expect(PIECE_TYPES).toHaveLength(7);
    for (const type of PIECE_TYPES) {
      expect(ROTATIONS[type]).toHaveLength(4);
      for (const rotation of [0, 1, 2, 3] as const) expect(pieceCells(type, rotation, 0, 0)).toHaveLength(4);
    }
  });

  it('deals every shape once per bag of seven', () => {
    let bag: readonly (typeof PIECE_TYPES)[number][] = [];
    const seen: string[] = [];
    let seed = 0.13;
    const random = () => (seed = (seed * 9301 + 0.49297) % 1);
    for (let i = 0; i < 21; i++) {
      const drawn = drawFromBag(bag, random);
      seen.push(drawn.type);
      bag = drawn.bag;
    }
    for (let start = 0; start < 21; start += 7) expect([...seen.slice(start, start + 7)].sort()).toEqual([...PIECE_TYPES].sort());
  });

  it('tries staying in place first when rotating', () => {
    expect(KICKS[0]).toEqual([0, 0]);
  });
});

describe('modes', () => {
  it('have unique ids and a goal that matches the kind of record', () => {
    expect(new Set(MODES.map(mode => mode.id)).size).toBe(MODES.length);
    for (const mode of MODES) {
      if (mode.record === 'time') expect(mode.lineGoal !== null || mode.garbageRows > 0).toBe(true);
    }
    expect(findMode('nope').id).toBe('marathon');
  });
});

describe('progress', () => {
  it('starts fresh without a save or with unreadable data', () => {
    expect(loadProgress(undefined)).toEqual(newProgress());
    expect(loadProgress(memoryStorage({ [STORAGE_KEY]: '{oops' }))).toEqual(newProgress());
    expect(loadProgress(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ version: 1, startLevel: 'x' }) }))).toEqual(newProgress());
  });

  it('round-trips settings and records and repairs unknown values', () => {
    const storage = memoryStorage();
    const progress = { ...newProgress(), mode: 'sprint' as const, startLevel: 7, ghost: false,
      records: { sprint: { score: 5000, lines: 40, timeMs: 61_230 } }, gamesPlayed: 4 };
    expect(saveProgress(storage, progress)).toBe(true);
    expect(loadProgress(storage)).toEqual(progress);

    const tampered = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ version: 1, ...progress, mode: 'moon', startLevel: 99,
      records: { ...progress.records, moon: { score: 1, lines: 1, timeMs: 1 } } }) });
    expect(loadProgress(tampered)).toMatchObject({ mode: 'marathon', startLevel: 15, records: progress.records });
  });

  it('keeps the highest score in score modes', () => {
    const result = { mode: 'marathon' as const, score: 900, lines: 8, timeMs: 50_000, completed: false };
    expect(isBetter(result, undefined)).toBe(true);
    expect(isBetter({ ...result, score: 0 }, undefined)).toBe(false);
    expect(isBetter(result, { score: 1000, lines: 9, timeMs: 1 })).toBe(false);
    const recorded = recordResult(newProgress(), result);
    expect(recorded.newRecord).toBe(true);
    expect(recorded.progress).toMatchObject({ gamesPlayed: 1, records: { marathon: { score: 900, lines: 8 } } });
  });

  it('keeps the fastest completed run in time modes and ignores failed runs', () => {
    const run = { mode: 'sprint' as const, score: 4000, lines: 40, timeMs: 70_000, completed: true };
    expect(isBetter(run, { score: 0, lines: 40, timeMs: 80_000 })).toBe(true);
    expect(isBetter(run, { score: 0, lines: 40, timeMs: 60_000 })).toBe(false);
    expect(isBetter({ ...run, completed: false, timeMs: 1000 }, undefined)).toBe(false);
  });

  it('formats times as m:ss.hh', () => {
    expect(formatTime(0)).toBe('0:00.00');
    expect(formatTime(65_321)).toBe('1:05.32');
    expect(formatTime(-5)).toBe('0:00.00');
  });
});
