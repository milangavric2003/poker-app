/**
 * Falling-blocks rules: pure TypeScript, no React or DOM. Time is passed in
 * explicitly (`tick(state, dtMs)`), and randomness is injected, so every game
 * can be replayed exactly in tests.
 */
import { findMode, type ModeId } from './modes';
import {
  KICKS, drawFromBag, pieceCells, shapeSize, type Cell, type PieceType, type Rotation,
} from './pieces';

export const COLS = 10;
export const VISIBLE_ROWS = 20;
/** Rows above the visible field where pieces appear. */
export const HIDDEN_ROWS = 2;
export const TOTAL_ROWS = VISIBLE_ROWS + HIDDEN_ROWS;
export const LOCK_DELAY_MS = 500;
export const MAX_LOCK_RESETS = 15;
export const LINES_PER_LEVEL = 10;
export const MIN_LEVEL = 1;
export const MAX_START_LEVEL = 15;
export const QUEUE_SIZE = 5;
const MIN_GRAVITY_MS = 1000 / 60;
const SOFT_DROP_FACTOR = 20;

export type Random = () => number;
export type BoardCell = PieceType | 'garbage' | null;
export type Board = readonly (readonly BoardCell[])[];

export interface ActivePiece {
  readonly type: PieceType;
  readonly rotation: Rotation;
  readonly x: number;
  readonly y: number;
}

export interface BlocksState {
  readonly mode: ModeId;
  readonly board: Board;
  readonly active: ActivePiece | null;
  readonly queue: readonly PieceType[];
  readonly bag: readonly PieceType[];
  readonly hold: PieceType | null;
  /** Hold can be used once per piece. */
  readonly holdUsed: boolean;
  readonly startLevel: number;
  readonly level: number;
  readonly lines: number;
  readonly score: number;
  /** Consecutive pieces that cleared lines, minus one; -1 when the chain is broken. */
  readonly combo: number;
  readonly pieces: number;
  readonly elapsedMs: number;
  readonly softDrop: boolean;
  readonly gravityMs: number;
  /** Time collected towards the next gravity step. */
  readonly fallAcc: number;
  /** Time spent resting on the stack; locks at LOCK_DELAY_MS. Null while falling. */
  readonly lockMs: number | null;
  readonly lockResets: number;
  /** Lowest row the piece has reached; moving lower restores the lock resets. */
  readonly lowestY: number;
  /** `over`: the stack reached the top; `finished`: the mode's goal was reached. */
  readonly status: 'playing' | 'over' | 'finished';
}

export type BlocksEvent =
  | { readonly type: 'lock' }
  | { readonly type: 'clear'; readonly rows: readonly number[]; readonly points: number; readonly combo: number }
  | { readonly type: 'perfect'; readonly points: number }
  | { readonly type: 'level'; readonly level: number }
  | { readonly type: 'hold' }
  | { readonly type: 'over' }
  | { readonly type: 'finished' };

export interface StepResult { readonly state: BlocksState; readonly events: readonly BlocksEvent[] }

const LINE_POINTS = [0, 100, 300, 500, 800] as const;
const COMBO_POINTS = 50;
const PERFECT_POINTS = 1000;

/** Milliseconds per row at a level: 1 s at level 1, about one row per frame by level 15. */
export function gravityMs(level: number): number {
  const n = Math.max(MIN_LEVEL, level) - 1;
  return Math.max(MIN_GRAVITY_MS, 1000 * Math.pow(0.8 - n * 0.007, n));
}

export function clampStartLevel(level: number): number {
  return Math.min(MAX_START_LEVEL, Math.max(MIN_LEVEL, Math.round(level)));
}

export function emptyBoard(): BoardCell[][] {
  return Array.from({ length: TOTAL_ROWS }, () => Array<BoardCell>(COLS).fill(null));
}

export function hasGarbage(board: Board): boolean {
  return board.some(row => row.includes('garbage'));
}

export function createGame(options: { mode: ModeId; startLevel: number; random: Random }): BlocksState {
  const mode = findMode(options.mode);
  const level = clampStartLevel(options.startLevel);
  const board = emptyBoard();
  for (let i = 0; i < mode.garbageRows; i++) {
    const row = board[TOTAL_ROWS - 1 - i]!;
    const hole = Math.min(COLS - 1, Math.floor(options.random() * COLS));
    for (let x = 0; x < COLS; x++) row[x] = x === hole ? null : 'garbage';
  }
  let bag: readonly PieceType[] = [];
  const queue: PieceType[] = [];
  while (queue.length < QUEUE_SIZE + 1) {
    const drawn = drawFromBag(bag, options.random);
    queue.push(drawn.type);
    bag = drawn.bag;
  }
  const base: BlocksState = {
    mode: mode.id, board, active: null, queue, bag, hold: null, holdUsed: false,
    startLevel: level, level, lines: 0, score: 0, combo: -1, pieces: 0, elapsedMs: 0,
    softDrop: false, gravityMs: gravityMs(level), fallAcc: 0, lockMs: null, lockResets: 0, lowestY: 0,
    status: 'playing',
  };
  return spawnNext(base, options.random).state;
}

// ---- geometry -------------------------------------------------------------------

export function collides(board: Board, piece: ActivePiece): boolean {
  return pieceCells(piece.type, piece.rotation, piece.x, piece.y).some(({ x, y }) =>
    x < 0 || x >= COLS || y >= TOTAL_ROWS || (y >= 0 && board[y]![x] !== null));
}

function onGround(state: BlocksState): boolean {
  return state.active !== null && collides(state.board, { ...state.active, y: state.active.y + 1 });
}

/** Where the active piece would land if dropped now (the "ghost"). */
export function ghostPiece(state: BlocksState): ActivePiece | null {
  if (!state.active) return null;
  let piece = state.active;
  while (!collides(state.board, { ...piece, y: piece.y + 1 })) piece = { ...piece, y: piece.y + 1 };
  return piece;
}

export function activeCells(state: BlocksState): Cell[] {
  const piece = state.active;
  return piece ? pieceCells(piece.type, piece.rotation, piece.x, piece.y) : [];
}

function spawnPiece(type: PieceType): ActivePiece {
  const size = shapeSize(type);
  // The top filled row sits in the last hidden row, so the piece shows at once.
  return { type, rotation: 0, x: Math.floor((COLS - size) / 2), y: type === 'I' ? HIDDEN_ROWS - 2 : HIDDEN_ROWS - 1 };
}

/** After a move or rotation on the stack, restart the lock timer (limited times). */
function afterShift(state: BlocksState): BlocksState {
  if (!onGround(state)) return { ...state, lockMs: null };
  if (state.lockMs === null) return { ...state, lockMs: 0 };
  if (state.lockResets >= MAX_LOCK_RESETS) return state;
  return { ...state, lockMs: 0, lockResets: state.lockResets + 1 };
}

// ---- player actions -------------------------------------------------------------

export function move(state: BlocksState, dx: -1 | 1): StepResult {
  if (state.status !== 'playing' || !state.active) return { state, events: [] };
  const moved = { ...state.active, x: state.active.x + dx };
  if (collides(state.board, moved)) return { state, events: [] };
  return { state: afterShift({ ...state, active: moved }), events: [] };
}

export function rotate(state: BlocksState, direction: 1 | -1): StepResult {
  if (state.status !== 'playing' || !state.active || state.active.type === 'O') return { state, events: [] };
  const rotation = ((state.active.rotation + direction + 4) % 4) as Rotation;
  for (const [dx, dy] of KICKS) {
    const candidate = { ...state.active, rotation, x: state.active.x + dx, y: state.active.y + dy };
    if (!collides(state.board, candidate)) return { state: afterShift({ ...state, active: candidate }), events: [] };
  }
  return { state, events: [] };
}

export function setSoftDrop(state: BlocksState, on: boolean): BlocksState {
  return state.softDrop === on ? state : { ...state, softDrop: on, fallAcc: 0 };
}

/** One row down right now (a drag on a touch screen); 1 point, like soft drop. */
export function softStep(state: BlocksState): StepResult {
  if (state.status !== 'playing' || !state.active) return { state, events: [] };
  const moved = { ...state.active, y: state.active.y + 1 };
  if (collides(state.board, moved)) return { state, events: [] };
  const lowestY = Math.max(state.lowestY, moved.y);
  return {
    state: afterShift({ ...state, active: moved, score: state.score + 1, fallAcc: 0, lowestY,
      lockResets: moved.y > state.lowestY ? 0 : state.lockResets }),
    events: [],
  };
}

/** Drop straight down and lock at once; 2 points per row. */
export function hardDrop(state: BlocksState, random: Random): StepResult {
  if (state.status !== 'playing' || !state.active) return { state, events: [] };
  const landed = ghostPiece(state)!;
  const rows = landed.y - state.active.y;
  return lockPiece({ ...state, active: landed, score: state.score + rows * 2 }, random);
}

export function holdPiece(state: BlocksState, random: Random): StepResult {
  if (state.status !== 'playing' || !state.active || state.holdUsed) return { state, events: [] };
  const current = state.active.type;
  if (state.hold) {
    const active = spawnPiece(state.hold);
    const next = { ...state, hold: current, holdUsed: true, active, fallAcc: 0, lockMs: null, lockResets: 0, lowestY: active.y };
    if (collides(next.board, active)) return { state: { ...next, status: 'over' }, events: [{ type: 'over' }] };
    return { state: next, events: [{ type: 'hold' }] };
  }
  const spawned = spawnNext({ ...state, hold: current }, random);
  return { state: { ...spawned.state, holdUsed: true }, events: [{ type: 'hold' }, ...spawned.events] };
}

// ---- time -----------------------------------------------------------------------

export function tick(state: BlocksState, dtMs: number, random: Random): StepResult {
  if (state.status !== 'playing' || dtMs <= 0) return { state, events: [] };
  const mode = findMode(state.mode);
  let next: BlocksState = { ...state, elapsedMs: state.elapsedMs + dtMs };
  if (mode.timeLimitMs !== null && next.elapsedMs >= mode.timeLimitMs) {
    return { state: { ...next, elapsedMs: mode.timeLimitMs, status: 'finished' }, events: [{ type: 'finished' }] };
  }
  if (!next.active) return { state: next, events: [] };

  const interval = next.softDrop ? Math.max(MIN_GRAVITY_MS, next.gravityMs / SOFT_DROP_FACTOR) : next.gravityMs;
  let fallAcc = next.fallAcc + dtMs;
  let { active, score, lockMs, lockResets, lowestY } = next;
  while (fallAcc >= interval && active && !collides(next.board, { ...active, y: active.y + 1 })) {
    fallAcc -= interval;
    active = { ...active, y: active.y + 1 };
    if (next.softDrop) score += 1;
    lockMs = null;
    if (active.y > lowestY) { lowestY = active.y; lockResets = 0; }
  }
  next = { ...next, active, score, lockMs, lockResets, lowestY, fallAcc };
  if (!onGround(next)) return { state: next, events: [] };

  // Resting on the stack: no point in saving up gravity, count the lock delay instead.
  // The timer starts when the piece lands and grows while it keeps resting.
  const resting = next.lockMs === null ? 0 : next.lockMs + dtMs;
  next = { ...next, fallAcc: 0, lockMs: resting };
  if (resting >= LOCK_DELAY_MS) return lockPiece(next, random);
  return { state: next, events: [] };
}

// ---- locking, clearing, spawning ------------------------------------------------

function lockPiece(state: BlocksState, random: Random): StepResult {
  const piece = state.active!;
  const cells = pieceCells(piece.type, piece.rotation, piece.x, piece.y);
  const board = state.board.map(row => [...row]);
  for (const { x, y } of cells) if (y >= 0) board[y]![x] = piece.type;
  const events: BlocksEvent[] = [{ type: 'lock' }];

  // Locked entirely above the visible field: the stack has reached the top.
  if (cells.every(({ y }) => y < HIDDEN_ROWS)) {
    return { state: { ...state, board, active: null, status: 'over' }, events: [...events, { type: 'over' }] };
  }

  const full = board.flatMap((row, y) => (row.every(cell => cell !== null) ? [y] : []));
  const kept = board.filter((_, y) => !full.includes(y));
  const cleared: BoardCell[][] = [...Array.from({ length: full.length }, () => Array<BoardCell>(COLS).fill(null)), ...kept];

  let { score, combo, level } = state;
  const lines = state.lines + full.length;
  if (full.length > 0) {
    combo += 1;
    const points = LINE_POINTS[full.length as 1 | 2 | 3 | 4] * level + COMBO_POINTS * combo * level;
    score += points;
    events.push({ type: 'clear', rows: full, points, combo });
    if (cleared.every(row => row.every(cell => cell === null))) {
      score += PERFECT_POINTS * level;
      events.push({ type: 'perfect', points: PERFECT_POINTS * level });
    }
    const reached = state.startLevel + Math.floor(lines / LINES_PER_LEVEL);
    if (reached > level) {
      level = reached;
      events.push({ type: 'level', level });
    }
  } else {
    combo = -1;
  }

  const locked: BlocksState = {
    ...state, board: cleared, active: null, score, combo, level, lines, pieces: state.pieces + 1,
    gravityMs: gravityMs(level), holdUsed: false,
  };
  const mode = findMode(state.mode);
  const goalReached = (mode.lineGoal !== null && lines >= mode.lineGoal)
    || (mode.garbageRows > 0 && full.length > 0 && !hasGarbage(cleared));
  if (goalReached) {
    return { state: { ...locked, status: 'finished' }, events: [...events, { type: 'finished' }] };
  }
  const spawned = spawnNext(locked, random);
  return { state: spawned.state, events: [...events, ...spawned.events] };
}

function spawnNext(state: BlocksState, random: Random): StepResult {
  const [type, ...rest] = state.queue;
  const drawn = drawFromBag(state.bag, random);
  const active = spawnPiece(type!);
  const next: BlocksState = {
    ...state, active, queue: [...rest, drawn.type], bag: drawn.bag,
    fallAcc: 0, lockMs: null, lockResets: 0, lowestY: active.y,
  };
  if (collides(next.board, active)) {
    return { state: { ...next, status: 'over' }, events: [{ type: 'over' }] };
  }
  return { state: next, events: [] };
}
