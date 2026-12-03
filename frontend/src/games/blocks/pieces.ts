/** The seven four-cell shapes, their rotation states and the shuffled bag. */

export type PieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export type Rotation = 0 | 1 | 2 | 3;
export type Matrix = readonly (readonly number[])[];
export interface Cell { readonly x: number; readonly y: number }

export const PIECE_TYPES: readonly PieceType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

const BASE: Record<PieceType, Matrix> = {
  I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
  O: [[1, 1], [1, 1]],
  T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
  S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
  Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
  J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
  L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
};

export function rotateClockwise(matrix: Matrix): Matrix {
  const size = matrix.length;
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => matrix[size - 1 - col]![row]!));
}

/** Rotation states 0–3 (clockwise) for every shape. */
export const ROTATIONS: Record<PieceType, readonly Matrix[]> = Object.fromEntries(PIECE_TYPES.map(type => {
  const states: Matrix[] = [BASE[type]];
  for (let i = 1; i < 4; i++) states.push(rotateClockwise(states[i - 1]!));
  return [type, states];
})) as unknown as Record<PieceType, readonly Matrix[]>;

export function shapeSize(type: PieceType): number {
  return BASE[type].length;
}

/** Board cells covered by a shape whose box has its top-left corner at (x, y). */
export function pieceCells(type: PieceType, rotation: Rotation, x: number, y: number): Cell[] {
  const cells: Cell[] = [];
  ROTATIONS[type][rotation]!.forEach((row, dy) => row.forEach((filled, dx) => {
    if (filled) cells.push({ x: x + dx, y: y + dy });
  }));
  return cells;
}

/**
 * Offsets tried in order when a rotation is blocked (negative y is up): stay,
 * step sideways, step up, then wider steps. Simple and symmetric on purpose.
 */
export const KICKS: readonly (readonly [number, number])[] = [
  [0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1],
];

/** Take the next piece from a shuffled bag of all seven, refilling it when empty. */
export function drawFromBag(bag: readonly PieceType[], random: () => number): { type: PieceType; bag: PieceType[] } {
  let next = [...bag];
  if (next.length === 0) {
    next = [...PIECE_TYPES];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.min(i, Math.floor(random() * (i + 1)));
      [next[i], next[j]] = [next[j]!, next[i]!];
    }
  }
  const [type, ...rest] = next;
  return { type: type!, bag: rest };
}
