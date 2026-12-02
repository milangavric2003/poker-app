import { describe, expect, it } from 'vitest';
import { ARENAS, BOARD_HEIGHT, BOARD_WIDTH, DEFAULT_ARENA_ID, findArena } from '../../../frontend/src/games/snake/arenas';
import {
  BACKGROUNDS, DEFAULT_BACKGROUND_ID, DEFAULT_SKIN_ID, SKINS, findBackground, findSkin, rotate, type Bitmap,
} from '../../../frontend/src/games/snake/cosmetics';
import { createGame, step } from '../../../frontend/src/games/snake/engine';

describe('arenas', () => {
  it('have unique ids and a sane start', () => {
    expect(new Set(ARENAS.map(arena => arena.id)).size).toBe(ARENAS.length);
    expect(findArena(DEFAULT_ARENA_ID).walls.size).toBe(0);
    expect(findArena('missing').id).toBe(DEFAULT_ARENA_ID);
  });

  for (const arena of ARENAS) {
    describe(arena.name, () => {
      it('keeps walls inside the board and the start off the walls', () => {
        expect([arena.width, arena.height]).toEqual([BOARD_WIDTH, BOARD_HEIGHT]);
        for (const cell of arena.walls) {
          const [x, y] = cell.split(',').map(Number);
          expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(arena.width);
          expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThan(arena.height);
        }
        for (const part of arena.start.body) expect(arena.walls.has(`${part.x},${part.y}`)).toBe(false);
      });

      it('gives at least three free moves straight ahead', () => {
        let state = createGame(arena, 1, () => 0.999);
        for (let tick = 0; tick < 3; tick++) state = step({ ...state, food: null }, () => 0).state;
        expect(state.status).toBe('playing');
      });

      it('has no sealed-off area: every free cell is reachable from the start', () => {
        const key = (x: number, y: number) => `${x},${y}`;
        const head = arena.start.body[0]!;
        const seen = new Set([key(head.x, head.y)]);
        const queue = [head];
        while (queue.length) {
          const { x, y } = queue.pop()!;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const nx = (x + dx + arena.width) % arena.width;
            const ny = (y + dy + arena.height) % arena.height;
            if (!arena.walls.has(key(nx, ny)) && !seen.has(key(nx, ny))) {
              seen.add(key(nx, ny));
              queue.push({ x: nx, y: ny });
            }
          }
        }
        expect(seen.size).toBe(arena.width * arena.height - arena.walls.size);
      });
    });
  }
});

describe('cosmetics', () => {
  const valid = (bitmap: Bitmap) => bitmap.length === 4 && bitmap.every(row => /^[#.]{4}$/.test(row));

  it('defines every bitmap as 4×4 dots', () => {
    for (const skin of SKINS) {
      expect(valid(skin.head), skin.id).toBe(true);
      expect(skin.body.length).toBeGreaterThan(0);
      for (const body of skin.body) expect(valid(body), skin.id).toBe(true);
    }
  });

  it('has unique ids, one free default each and non-negative prices', () => {
    for (const items of [SKINS, BACKGROUNDS]) {
      expect(new Set(items.map(item => item.id)).size).toBe(items.length);
      expect(items.filter(item => item.price === 0)).toHaveLength(1);
      for (const item of items) expect(Number.isInteger(item.price) && item.price >= 0).toBe(true);
    }
    expect(findSkin(DEFAULT_SKIN_ID).price).toBe(0);
    expect(findBackground(DEFAULT_BACKGROUND_ID).price).toBe(0);
    expect(findSkin('nope').id).toBe(DEFAULT_SKIN_ID);
  });

  it('rotates bitmaps clockwise and back', () => {
    const arrow: Bitmap = ['#...', '....', '....', '....'];
    expect(rotate(arrow, 1)).toEqual(['...#', '....', '....', '....']);
    expect(rotate(arrow, 2)).toEqual(['....', '....', '....', '...#']);
    expect(rotate(arrow, 4)).toEqual(arrow);
    expect(rotate(rotate(arrow, 1), 3)).toEqual(arrow);
  });
});
