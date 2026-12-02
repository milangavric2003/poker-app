import { describe, expect, it } from 'vitest';
import type { Arena } from '../../../frontend/src/games/snake/arenas';
import {
  BONUS_EVERY, BONUS_TICKS, bonusPoints, clampLevel, createGame, foodPoints, step, tickMs, turn,
  type Point, type SnakeState,
} from '../../../frontend/src/games/snake/engine';

const first = () => 0;

function testArena(overrides: Partial<Arena> = {}): Arena {
  return {
    id: 'test', name: 'Test', description: '', width: 10, height: 6, walls: new Set(),
    start: { body: [{ x: 4, y: 2 }, { x: 3, y: 2 }, { x: 2, y: 2 }], direction: 'right' }, ...overrides,
  };
}

/** A running game with the snake and food placed by hand. */
function game(snake: Point[], food: Point | null, extra: Partial<SnakeState> = {}): SnakeState {
  return { ...createGame(testArena(), 1, first), snake, food, ...extra };
}

describe('createGame', () => {
  it('starts at the arena start and places food on a free cell', () => {
    const state = createGame(testArena(), 3, first);
    expect(state.snake).toEqual(testArena().start.body);
    expect(state.direction).toBe('right');
    expect(state.food).toEqual({ x: 0, y: 0 });
    expect(state).toMatchObject({ level: 3, score: 0, status: 'playing', won: false });
  });

  it('never places food on a wall or the snake', () => {
    const walls = new Set(['0,0', '1,0']);
    const state = createGame(testArena({ walls, start: { body: [{ x: 2, y: 0 }], direction: 'right' } }), 1, first);
    expect(state.food).toEqual({ x: 3, y: 0 });
  });
});

describe('levels and scoring', () => {
  it('clamps levels and gets faster with every level', () => {
    expect(clampLevel(0)).toBe(1);
    expect(clampLevel(12)).toBe(9);
    for (let level = 2; level <= 9; level++) expect(tickMs(level)).toBeLessThan(tickMs(level - 1));
    expect(tickMs(9)).toBeGreaterThanOrEqual(70);
  });

  it('pays more on higher levels and for faster bonus pick-up', () => {
    expect(foodPoints(1)).toBe(2);
    expect(foodPoints(9)).toBe(18);
    expect(bonusPoints(2, BONUS_TICKS)).toBeGreaterThan(bonusPoints(2, 1));
    expect(bonusPoints(1, 0)).toBe(5);
  });
});

describe('movement', () => {
  it('moves one cell per tick and wraps around every edge', () => {
    let state = game([{ x: 9, y: 0 }, { x: 8, y: 0 }], null);
    state = step(state, first).state;
    expect(state.snake).toEqual([{ x: 0, y: 0 }, { x: 9, y: 0 }]);
    state = step(turn(state, 'up'), first).state;
    expect(state.snake[0]).toEqual({ x: 0, y: 5 });
  });

  it('ignores reversing into the neck and repeated directions', () => {
    const state = game([{ x: 4, y: 2 }, { x: 3, y: 2 }], null);
    expect(turn(state, 'left')).toBe(state);
    expect(turn(state, 'right')).toBe(state);
  });

  it('buffers two quick turns and applies one per tick', () => {
    let state = game([{ x: 4, y: 2 }, { x: 3, y: 2 }], null);
    state = turn(turn(turn(state, 'up'), 'left'), 'down');
    expect(state.queue).toEqual(['up', 'left']);
    state = step(state, first).state;
    expect(state.snake[0]).toEqual({ x: 4, y: 1 });
    state = step(state, first).state;
    expect(state.snake[0]).toEqual({ x: 3, y: 1 });
    expect(state.direction).toBe('left');
  });

  it('may follow its own tail, which moves away in the same tick', () => {
    const square = [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 1, y: 2 }];
    const result = step(game(square, null, { direction: 'down' }), first);
    expect(result.events).toEqual([]);
    expect(result.state.snake[0]).toEqual({ x: 1, y: 2 });
  });
});

describe('crashes', () => {
  it('ends the game on a wall', () => {
    const result = step(game([{ x: 4, y: 2 }], null, { walls: new Set(['5,2']) }), first);
    expect(result.events).toEqual(['crash']);
    expect(result.state.status).toBe('over');
    expect(result.state.snake[0]).toEqual({ x: 4, y: 2 });
  });

  it('ends the game on its own body', () => {
    const body = [{ x: 2, y: 2 }, { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 2 }, { x: 3, y: 3 }];
    const result = step(game(body, null, { direction: 'right' }), first);
    expect(result.events).toEqual(['crash']);
  });

  it('does not move after the game is over', () => {
    const over = game([{ x: 1, y: 1 }], null, { status: 'over' });
    expect(step(over, first)).toEqual({ state: over, events: [] });
    expect(turn(over, 'up')).toBe(over);
  });
});

describe('food and bonus', () => {
  it('scores, places new food and grows by one on the next tick', () => {
    let state = game([{ x: 4, y: 2 }, { x: 3, y: 2 }], { x: 5, y: 2 }, { level: 4 });
    const eaten = step(state, first);
    expect(eaten.events).toEqual(['food']);
    state = eaten.state;
    expect(state).toMatchObject({ score: foodPoints(4), foodEaten: 1, grow: 1 });
    expect(state.snake).toHaveLength(2);
    expect(state.food).not.toEqual({ x: 5, y: 2 });
    state = step({ ...state, food: null }, first).state;
    expect(state.snake).toHaveLength(3);
    expect(state.grow).toBe(0);
  });

  it(`shows a bonus after every ${BONUS_EVERY}th food and removes it when time runs out`, () => {
    const eaten = step(game([{ x: 4, y: 2 }], { x: 5, y: 2 }, { foodEaten: BONUS_EVERY - 1 }), first);
    expect(eaten.events).toEqual(['food', 'bonus-appeared']);
    expect(eaten.state.bonus).toMatchObject({ ticksLeft: BONUS_TICKS });

    let state: SnakeState = { ...eaten.state, food: null, bonus: { at: { x: 0, y: 5 }, ticksLeft: 2 } };
    state = step(state, first).state;
    expect(state.bonus?.ticksLeft).toBe(1);
    const expired = step(state, first);
    expect(expired.events).toEqual(['bonus-expired']);
    expect(expired.state.bonus).toBeNull();
  });

  it('pays the bonus when the head enters either of its two cells', () => {
    for (const at of [{ x: 5, y: 2 }, { x: 4, y: 2 }]) {
      const result = step(game([{ x: 4, y: 2 }], null, { level: 3, bonus: { at, ticksLeft: 10 } }), first);
      expect(result.events).toEqual(['bonus']);
      expect(result.state.score).toBe(bonusPoints(3, 10));
      expect(result.state.bonus).toBeNull();
    }
  });

  it('wins when no free cell is left for food', () => {
    const tiny = createGame(testArena({ width: 3, height: 1,
      start: { body: [{ x: 1, y: 0 }, { x: 0, y: 0 }], direction: 'right' } }), 1, first);
    expect(tiny.food).toEqual({ x: 2, y: 0 });
    // Still growing from the previous food, so the tail stays and fills the last cell.
    const result = step({ ...tiny, grow: 1 }, first);
    expect(result.events).toEqual(['food', 'won']);
    expect(result.state).toMatchObject({ status: 'over', won: true });
  });
});
