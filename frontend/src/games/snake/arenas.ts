/** Game types: the board always wraps around; an arena adds walls and a start. */
import type { Direction, Point } from './engine';

export const BOARD_WIDTH = 20;
export const BOARD_HEIGHT = 11;

export interface Arena {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly width: number;
  readonly height: number;
  readonly walls: ReadonlySet<string>;
  readonly start: { readonly body: readonly Point[]; readonly direction: Direction };
}

type Segment = readonly [x1: number, y1: number, x2: number, y2: number];

function walls(...segments: Segment[]): ReadonlySet<string> {
  const cells = new Set<string>();
  for (const [x1, y1, x2, y2] of segments) {
    for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
      for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) cells.add(`${x},${y}`);
    }
  }
  return cells;
}

const W = BOARD_WIDTH - 1;
const H = BOARD_HEIGHT - 1;
const border: Segment[] = [[0, 0, W, 0], [0, H, W, H], [0, 0, 0, H], [W, 0, W, H]];

/** Body of length 4, head first, lying behind the head opposite to `direction`. */
function start(x: number, y: number, direction: Direction) {
  const back = { up: [0, 1], down: [0, -1], left: [1, 0], right: [-1, 0] }[direction];
  const body = [0, 1, 2, 3].map(i => ({ x: x + back[0]! * i, y: y + back[1]! * i }));
  return { body, direction };
}

function arena(id: string, name: string, description: string, wallCells: ReadonlySet<string>,
  startAt: Arena['start']): Arena {
  return { id, name, description, width: BOARD_WIDTH, height: BOARD_HEIGHT, walls: wallCells, start: startAt };
}

export const ARENAS: readonly Arena[] = [
  arena('open', 'Bez granica', 'Nema zidova; izlaziš na suprotnoj strani.', walls(), start(6, 5, 'right')),
  arena('box', 'Kutija', 'Ivice ekrana su zid.', walls(...border), start(6, 5, 'right')),
  arena('tunnel', 'Tunel', 'Dva duga zida, prolaz kroz ivice.',
    walls([3, 2, 16, 2], [3, 8, 16, 8]), start(6, 5, 'right')),
  arena('rooms', 'Sobe', 'Četiri sobe spojene vratima.',
    walls(...border, [9, 1, 9, 2], [9, 4, 9, 6], [9, 8, 9, 9],
      [1, 5, 3, 5], [5, 5, 13, 5], [15, 5, 18, 5]), start(4, 2, 'right')),
  arena('corridors', 'Hodnici', 'Vijugavi hodnici između zidova.',
    walls(...border, [5, 1, 5, 6], [10, 4, 10, 9], [15, 1, 15, 6]), start(2, 6, 'up')),
];

export const DEFAULT_ARENA_ID = 'open';

export function findArena(id: string): Arena {
  return ARENAS.find(candidate => candidate.id === id) ?? ARENAS[0]!;
}
