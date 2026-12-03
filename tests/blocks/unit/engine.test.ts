import { describe, expect, it } from 'vitest';
import {
  COLS, HIDDEN_ROWS, LOCK_DELAY_MS, MAX_LOCK_RESETS, QUEUE_SIZE, TOTAL_ROWS, activeCells, clampStartLevel, createGame,
  emptyBoard, ghostPiece, gravityMs, hardDrop, hasGarbage, holdPiece, move, rotate, setSoftDrop, tick,
  type ActivePiece, type BlocksState, type BoardCell,
} from '../../../frontend/src/games/blocks/engine';
import { PIECE_TYPES, type PieceType, type Rotation } from '../../../frontend/src/games/blocks/pieces';

const zero = () => 0;
const fresh = (extra: Partial<Parameters<typeof createGame>[0]> = {}) =>
  createGame({ mode: 'marathon', startLevel: 1, random: zero, ...extra });

/** Bottom rows from strings: `.` empty, anything else filled. The last string is the floor row. */
function board(bottom: string[]): BoardCell[][] {
  const rows = emptyBoard();
  bottom.forEach((line, i) => {
    const y = TOTAL_ROWS - bottom.length + i;
    [...line].forEach((char, x) => { rows[y]![x] = char === '.' ? null : char === 'g' ? 'garbage' : 'T'; });
  });
  return rows;
}

function withPiece(state: BlocksState, type: PieceType, x: number, y: number, rotation: Rotation = 0): BlocksState {
  const active: ActivePiece = { type, x, y, rotation };
  return { ...state, active, lockMs: null, lockResets: 0, lowestY: y };
}

const filledRows = (state: BlocksState) => state.board.filter(row => row.some(cell => cell !== null)).length;

describe('createGame', () => {
  it('spawns the first piece in the middle with a queue from a shuffled bag of all seven', () => {
    const state = fresh();
    expect(state.queue).toHaveLength(QUEUE_SIZE + 1);
    expect([state.active!.type, ...state.queue.slice(0, 6)].sort()).toEqual([...PIECE_TYPES].sort());
    const xs = activeCells(state).map(cell => cell.x);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...xs)).toBeLessThanOrEqual(6);
    expect(activeCells(state).some(cell => cell.y >= HIDDEN_ROWS)).toBe(true);
  });

  it('clamps the start level and speeds up with every level', () => {
    expect(clampStartLevel(0)).toBe(1);
    expect(clampStartLevel(99)).toBe(15);
    expect(gravityMs(1)).toBe(1000);
    for (let level = 2; level <= 20; level++) expect(gravityMs(level)).toBeLessThanOrEqual(gravityMs(level - 1));
    expect(gravityMs(20)).toBeCloseTo(1000 / 60);
  });

  it('starts the cleanup mode with rows of garbage, each with one hole', () => {
    const state = fresh({ mode: 'cleanup', random: () => 0.55 });
    const junk = state.board.filter(row => row.includes('garbage'));
    expect(junk).toHaveLength(8);
    for (const row of junk) expect(row.filter(cell => cell === null)).toHaveLength(1);
  });
});

describe('moving and rotating', () => {
  it('falls one row per gravity interval', () => {
    const state = fresh();
    const y = state.active!.y;
    expect(tick(state, 999, zero).state.active!.y).toBe(y);
    expect(tick(state, 1000, zero).state.active!.y).toBe(y + 1);
  });

  it('moves sideways until a wall stops it', () => {
    let state = withPiece(fresh(), 'O', 4, 5);
    for (let i = 0; i < 10; i++) state = move(state, -1).state;
    expect(state.active!.x).toBe(0);
    expect(move(state, -1).state).toBe(state);
    for (let i = 0; i < 20; i++) state = move(state, 1).state;
    expect(state.active!.x).toBe(COLS - 2);
  });

  it('rotates through four states and back, and never rotates the square', () => {
    let state = withPiece(fresh(), 'T', 4, 5);
    const start = activeCells(state);
    for (let i = 0; i < 4; i++) state = rotate(state, 1).state;
    expect(activeCells(state)).toEqual(start);
    expect(rotate(withPiece(state, 'O', 4, 5), 1).state.active!.rotation).toBe(0);
  });

  it('kicks away from a wall when the rotation would not fit', () => {
    // Vertical bar against the right wall: rotating flat needs a step to the left.
    let state = withPiece(fresh(), 'I', COLS - 3, 8, 1);
    expect(Math.max(...activeCells(state).map(cell => cell.x))).toBe(COLS - 1);
    state = rotate(state, 1).state;
    expect(state.active!.rotation).toBe(2);
    for (const cell of activeCells(state)) expect(cell.x).toBeLessThan(COLS);
  });

  it('shows where the piece will land', () => {
    const state = withPiece({ ...fresh(), board: board(['##########']) }, 'O', 4, 5);
    const ghost = ghostPiece(state)!;
    expect(Math.max(...activeCells({ ...state, active: ghost }).map(cell => cell.y))).toBe(TOTAL_ROWS - 2);
  });
});

describe('dropping and locking', () => {
  it('hard drop lands, scores 2 points per row, locks and spawns the next piece', () => {
    const start = withPiece(fresh(), 'O', 4, 2);
    const next = start.queue[0];
    const result = hardDrop(start, zero);
    expect(result.state.score).toBe((TOTAL_ROWS - 2 - 2) * 2);
    expect(result.state.board[TOTAL_ROWS - 1]![4]).toBe('O');
    expect(result.state.pieces).toBe(1);
    expect(result.state.active!.type).toBe(next);
    expect(result.events[0]).toEqual({ type: 'lock' });
  });

  it('soft drop falls 20× faster and scores 1 point per row', () => {
    const state = setSoftDrop(withPiece(fresh(), 'O', 4, 2), true);
    const result = tick(state, 250, zero);
    expect(result.state.active!.y).toBe(2 + 5);
    expect(result.state.score).toBe(5);
  });

  it('locks only after resting for the lock delay', () => {
    let state = withPiece(fresh(), 'O', 4, TOTAL_ROWS - 2);
    state = tick(state, 16, zero).state;
    state = tick(state, LOCK_DELAY_MS - 20, zero).state;
    expect(state.pieces).toBe(0);
    state = tick(state, 30, zero).state;
    expect(state.pieces).toBe(1);
  });

  it('restarts the lock delay when the piece moves, but only a limited number of times', () => {
    let state = withPiece(fresh(), 'O', 4, TOTAL_ROWS - 2);
    state = tick(state, 16, zero).state;
    for (let i = 0; i < MAX_LOCK_RESETS; i++) {
      state = tick(state, LOCK_DELAY_MS - 50, zero).state;
      state = move(state, i % 2 === 0 ? -1 : 1).state;
      expect(state.pieces).toBe(0);
    }
    state = move(state, 1).state;          // no more resets
    state = tick(state, LOCK_DELAY_MS, zero).state;
    expect(state.pieces).toBe(1);
  });
});

describe('clearing lines', () => {
  it('clears a full row, scores by level and moves everything down', () => {
    let state: BlocksState = { ...fresh({ startLevel: 3 }), board: board(['g.........', 'ggg....ggg']) };
    state = withPiece(state, 'I', 3, 2);
    const result = hardDrop(state, zero);
    const clear = result.events.find(event => event.type === 'clear');
    expect(clear).toMatchObject({ type: 'clear', rows: [TOTAL_ROWS - 1], points: 300 });
    expect(result.state.lines).toBe(1);
    expect(result.state.board[TOTAL_ROWS - 1]![0]).toBe('garbage');
    expect(filledRows(result.state)).toBe(1);
  });

  it('pays the most for four rows at once, plus a bonus for an empty field', () => {
    let state: BlocksState = { ...fresh(), board: board(['.ggggggggg', '.ggggggggg', '.ggggggggg', '.ggggggggg']) };
    state = withPiece(state, 'I', -2, 4, 1);
    const result = hardDrop(state, zero);
    const points = result.events.flatMap(event => (event.type === 'clear' || event.type === 'perfect' ? [event.points] : []));
    expect(points).toEqual([800, 1000]);
    expect(filledRows(result.state)).toBe(0);
  });

  it('adds combo points for clears on consecutive pieces and resets the chain on a miss', () => {
    let state: BlocksState = { ...fresh(), board: board(['ggggg..ggg', 'ggggg..ggg']) };
    state = withPiece(state, 'I', 3, 2);                            // flat bar: no clear
    state = hardDrop({ ...state, board: board(['gggg....gg', 'gggg....gg']) }, zero).state;
    expect(state.combo).toBe(-1);

    state = { ...state, board: board(['gggggggg..', 'gggggggg..']) };
    state = withPiece(state, 'O', 8, 4);
    let result = hardDrop(state, zero);
    expect(result.events.find(e => e.type === 'clear')).toMatchObject({ points: 300, combo: 0 });
    state = { ...result.state, board: board(['gggggggg..', 'gggggggg..']) };
    result = hardDrop(withPiece(state, 'O', 8, 4), zero);
    expect(result.events.find(e => e.type === 'clear')).toMatchObject({ points: 300 + 50, combo: 1 });
  });

  it('levels up every 10 lines', () => {
    let state: BlocksState = { ...fresh(), lines: 9, board: board(['ggggggggg.']) };
    state = withPiece(state, 'I', 7, 4, 1);
    const result = hardDrop(state, zero);
    expect(result.events).toContainEqual({ type: 'level', level: 2 });
    expect(result.state.level).toBe(2);
    expect(result.state.gravityMs).toBe(gravityMs(2));
  });
});

describe('hold', () => {
  it('keeps the current piece, takes the next one and allows one hold per piece', () => {
    const start = fresh();
    const first = start.active!.type;
    const next = start.queue[0];
    const held = holdPiece(start, zero).state;
    expect(held.hold).toBe(first);
    expect(held.active!.type).toBe(next);
    expect(holdPiece(held, zero).state).toBe(held);

    const afterLock = hardDrop(held, zero).state;
    expect(afterLock.holdUsed).toBe(false);
    const swapped = holdPiece(afterLock, zero).state;
    expect(swapped.active!.type).toBe(first);
    expect(swapped.hold).toBe(afterLock.active!.type);
  });
});

describe('ending', () => {
  it('ends when a new piece has no room at the top', () => {
    const full = emptyBoard().map(row => row.map(() => 'garbage' as BoardCell));
    for (let y = 0; y < TOTAL_ROWS; y++) full[y]![0] = null;          // a column so rows never clear
    const state = withPiece({ ...fresh(), board: full }, 'O', 4, -2);
    const result = hardDrop({ ...state, board: full.map((row, y) => (y < HIDDEN_ROWS ? row.map(() => null) : row)) }, zero);
    expect(result.state.status).toBe('over');
    expect(result.events).toContainEqual({ type: 'over' });
    expect(tick(result.state, 1000, zero).state).toBe(result.state);
  });

  it('finishes the 40-line race on the 40th line', () => {
    let state: BlocksState = { ...fresh({ mode: 'sprint' }), lines: 39, board: board(['ggggggggg.']) };
    state = withPiece(state, 'I', 7, 4, 1);
    const result = hardDrop(state, zero);
    expect(result.state).toMatchObject({ status: 'finished', lines: 40 });
  });

  it('finishes the timed mode when the clock runs out', () => {
    let state = fresh({ mode: 'timed' });
    state = tick(state, 119_000, zero).state;
    const result = tick(state, 5_000, zero);
    expect(result.state).toMatchObject({ status: 'finished', elapsedMs: 120_000 });
  });

  it('finishes the cleanup mode when the last garbage is cleared', () => {
    let state: BlocksState = { ...fresh({ mode: 'cleanup' }), board: board(['ggggggggg.']) };
    expect(hasGarbage(state.board)).toBe(true);
    state = withPiece(state, 'I', 7, 4, 1);
    const result = hardDrop(state, zero);
    expect(result.state.status).toBe('finished');
  });
});
