/**
 * Shop items. A skin is drawn from 4×4 dot bitmaps (one board cell is 4×4 LCD
 * dots); a background is an LCD palette with an optional dot pattern.
 */

/** Four rows of four characters; `#` is a lit dot. */
export type Bitmap = readonly [string, string, string, string];

export interface Skin {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  /** Head looking right; rotated for other directions. */
  readonly head: Bitmap;
  /** Body segments cycle through these patterns from the neck to the tail. */
  readonly body: readonly Bitmap[];
}

export interface Background {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  /** LCD glass. */
  readonly screen: string;
  /** Lit dots and text. */
  readonly ink: string;
  /** Unlit dots, barely visible like on a real LCD. */
  readonly ghost: string;
  readonly pattern: 'none' | 'dots' | 'grid';
}

export const SKINS: readonly Skin[] = [
  { id: 'classic', name: 'Osnovna', price: 0,
    head: ['###.', '#.##', '####', '###.'],
    body: [['.##.', '####', '####', '.##.']] },
  { id: 'hollow', name: 'Šuplja', price: 3,
    head: ['###.', '#.##', '#..#', '###.'],
    body: [['####', '#..#', '#..#', '####']] },
  { id: 'striped', name: 'Prugasta', price: 5,
    head: ['###.', '#.##', '####', '###.'],
    body: [['####', '####', '####', '####'], ['#..#', '.##.', '.##.', '#..#']] },
  { id: 'checker', name: 'Šahovska', price: 8,
    head: ['#.#.', '.#.#', '#.##', '.#..'],
    body: [['#.#.', '.#.#', '#.#.', '.#.#'], ['.#.#', '#.#.', '.#.#', '#.#.']] },
  { id: 'chain', name: 'Lanac', price: 12,
    head: ['.##.', '#.##', '####', '.##.'],
    body: [['.##.', '#..#', '#..#', '.##.'], ['....', '####', '####', '....']] },
  { id: 'dragon', name: 'Zmaj', price: 20,
    head: ['#.#.', '####', '#.##', '####'],
    body: [['#..#', '####', '.##.', '####'], ['.#.#', '####', '.##.', '####']] },
];

export const BACKGROUNDS: readonly Background[] = [
  { id: 'olive', name: 'Maslina', price: 0, screen: '#b7c25a', ink: '#283010', ghost: '#afba55', pattern: 'none' },
  { id: 'ice', name: 'Led', price: 3, screen: '#9cc8d8', ink: '#0f2d3c', ghost: '#94c0d0', pattern: 'none' },
  { id: 'amber', name: 'Ćilibar', price: 5, screen: '#efb44a', ink: '#3a1c02', ghost: '#e2a943', pattern: 'dots' },
  { id: 'paper', name: 'Papir', price: 8, screen: '#cfd1c4', ink: '#202420', ghost: '#c4c6b9', pattern: 'grid' },
  { id: 'rose', name: 'Ruža', price: 12, screen: '#e8a9b9', ink: '#3d0f22', ghost: '#dea0b0', pattern: 'dots' },
  { id: 'night', name: 'Noć', price: 15, screen: '#142012', ink: '#8ff06c', ghost: '#1a2917', pattern: 'grid' },
];

export const DEFAULT_SKIN_ID = 'classic';
export const DEFAULT_BACKGROUND_ID = 'olive';

export function findSkin(id: string): Skin {
  return SKINS.find(skin => skin.id === id) ?? SKINS[0]!;
}

export function findBackground(id: string): Background {
  return BACKGROUNDS.find(background => background.id === id) ?? BACKGROUNDS[0]!;
}

/** Rotate a right-facing bitmap clockwise `quarterTurns` times. */
export function rotate(bitmap: Bitmap, quarterTurns: number): Bitmap {
  let rows = [...bitmap];
  for (let turn = 0; turn < ((quarterTurns % 4) + 4) % 4; turn++) {
    rows = [0, 1, 2, 3].map(column => [3, 2, 1, 0].map(row => rows[row]![column]).join(''));
  }
  return rows as unknown as Bitmap;
}
