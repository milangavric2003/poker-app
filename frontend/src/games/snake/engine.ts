/**
 * Snake rules: pure TypeScript, no React or DOM. The board wraps around its
 * edges; arenas add walls. Randomness is injected so tests are deterministic.
 */
import type { Arena } from './arenas';

export type Direction = 'up' | 'down' | 'left' | 'right';
export interface Point { readonly x: number; readonly y: number }
export type Random = () => number;

export interface Bonus {
  /** Left cell; a bonus covers this cell and the one to its right. */
  readonly at: Point;
  readonly ticksLeft: number;
}

export interface SnakeState {
  readonly width: number;
  readonly height: number;
  readonly arenaId: string;
  readonly level: number;
  /** Head first. */
  readonly snake: readonly Point[];
  readonly direction: Direction;
  /** Buffered turns, applied one per tick, so quick double turns are not lost. */
  readonly queue: readonly Direction[];
  readonly food: Point | null;
  readonly bonus: Bonus | null;
  readonly foodEaten: number;
  readonly score: number;
  /** Segments still to grow. */
  readonly grow: number;
  readonly status: 'playing' | 'over';
  /** True when the snake filled every free cell. */
  readonly won: boolean;
  readonly walls: ReadonlySet<string>;
}

export type StepEvent = 'food' | 'bonus' | 'bonus-appeared' | 'bonus-expired' | 'crash' | 'won';

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 9;
export const BONUS_EVERY = 5;
export const BONUS_TICKS = 24;
const MAX_QUEUE = 2;

const DELTA: Record<Direction, Point> = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
};
const OPPOSITE: Record<Direction, Direction> = { up: 'down', down: 'up', left: 'right', right: 'left' };

export const key = (p: Point) => `${p.x},${p.y}`;
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

/** Milliseconds per tick: level 1 is relaxed, level 9 is fast. */
export function tickMs(level: number): number {
  return 300 - (clampLevel(level) - 1) * 28;
}

export function clampLevel(level: number): number {
  return Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.round(level)));
}

export function foodPoints(level: number): number {
  return clampLevel(level) * 2;
}

/** Faster pick-up is worth more: 5–11 × level. */
export function bonusPoints(level: number, ticksLeft: number): number {
  return clampLevel(level) * (5 + Math.ceil(Math.max(0, ticksLeft) / 4));
}

export function bonusCells(bonus: Bonus, width: number): Point[] {
  return [bonus.at, { x: (bonus.at.x + 1) % width, y: bonus.at.y }];
}

export function createGame(arena: Arena, level: number, random: Random): SnakeState {
  const base: SnakeState = {
    width: arena.width, height: arena.height, arenaId: arena.id, level: clampLevel(level),
    snake: arena.start.body, direction: arena.start.direction, queue: [], food: null, bonus: null,
    foodEaten: 0, score: 0, grow: 0, status: 'playing', won: false, walls: arena.walls,
  };
  return { ...base, food: pickFreeCell(base, random) };
}

/** Queue a turn. Reversing into the neck or repeating a direction is ignored. */
export function turn(state: SnakeState, direction: Direction): SnakeState {
  if (state.status !== 'playing' || state.queue.length >= MAX_QUEUE) return state;
  const last = state.queue.at(-1) ?? state.direction;
  if (direction === last || direction === OPPOSITE[last]) return state;
  return { ...state, queue: [...state.queue, direction] };
}

export function step(state: SnakeState, random: Random): { state: SnakeState; events: StepEvent[] } {
  if (state.status !== 'playing') return { state, events: [] };
  const events: StepEvent[] = [];
  const [nextDirection, ...queue] = state.queue;
  const direction = nextDirection ?? state.direction;
  const head = state.snake[0]!;
  const delta = DELTA[direction];
  const next = {
    x: (head.x + delta.x + state.width) % state.width,
    y: (head.y + delta.y + state.height) % state.height,
  };

  // The tail moves away this tick unless the snake is growing.
  const body = state.grow > 0 ? state.snake : state.snake.slice(0, -1);
  if (state.walls.has(key(next)) || body.some(part => same(part, next))) {
    return { state: { ...state, direction, queue, status: 'over' }, events: ['crash'] };
  }

  const snake = [next, ...body];
  let grow = state.grow > 0 ? state.grow - 1 : 0;
  let { score, foodEaten, food, bonus } = state;

  if (bonus && bonusCells(bonus, state.width).some(cell => same(cell, next))) {
    score += bonusPoints(state.level, bonus.ticksLeft);
    bonus = null;
    events.push('bonus');
  } else if (bonus) {
    bonus = bonus.ticksLeft > 1 ? { ...bonus, ticksLeft: bonus.ticksLeft - 1 } : null;
    if (!bonus) events.push('bonus-expired');
  }

  let afterMove: SnakeState = { ...state, snake, direction, queue, grow, score, foodEaten, food, bonus };
  if (food && same(food, next)) {
    score += foodPoints(state.level);
    foodEaten += 1;
    grow += 1;
    events.push('food');
    afterMove = { ...afterMove, score, foodEaten, grow, food: null };
    food = pickFreeCell(afterMove, random);
    if (!food) {
      return { state: { ...afterMove, status: 'over', won: true }, events: [...events, 'won'] };
    }
    afterMove = { ...afterMove, food };
    if (foodEaten % BONUS_EVERY === 0 && !afterMove.bonus) {
      const at = pickBonusCell(afterMove, random);
      if (at) {
        afterMove = { ...afterMove, bonus: { at, ticksLeft: BONUS_TICKS } };
        events.push('bonus-appeared');
      }
    }
  }
  return { state: afterMove, events };
}

function occupied(state: SnakeState): Set<string> {
  const taken = new Set(state.walls);
  for (const part of state.snake) taken.add(key(part));
  if (state.food) taken.add(key(state.food));
  if (state.bonus) for (const cell of bonusCells(state.bonus, state.width)) taken.add(key(cell));
  return taken;
}

function pickFreeCell(state: SnakeState, random: Random): Point | null {
  const taken = occupied(state);
  const free: Point[] = [];
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) if (!taken.has(`${x},${y}`)) free.push({ x, y });
  }
  return pick(free, random);
}

/** Two horizontally adjacent free cells, not wrapping across the edge. */
function pickBonusCell(state: SnakeState, random: Random): Point | null {
  const taken = occupied(state);
  const free: Point[] = [];
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width - 1; x++) {
      if (!taken.has(`${x},${y}`) && !taken.has(`${x + 1},${y}`)) free.push({ x, y });
    }
  }
  return pick(free, random);
}

function pick<T>(items: readonly T[], random: Random): T | null {
  if (items.length === 0) return null;
  const index = Math.min(items.length - 1, Math.floor(random() * items.length));
  return items[index]!;
}
