/**
 * Shop items. The free defaults are the retro look: a dot-matrix skin on an LCD
 * screen. Everything for sale is modern: smooth, shaded skins and animated
 * themed worlds (drawn in render.ts and scenes.ts, no image files).
 */

/** Four rows of four characters; `#` is a lit dot. */
export type Bitmap = readonly [string, string, string, string];

export interface DotSkin {
  readonly kind: 'dots';
  readonly id: string;
  readonly name: string;
  readonly price: number;
  /** Head looking right; rotated for other directions. */
  readonly head: Bitmap;
  /** Body segments cycle through these patterns from the neck to the tail. */
  readonly body: readonly Bitmap[];
}

export type SkinPattern = 'core' | 'scales' | 'bands' | 'flame' | 'facets' | 'shine';

export interface ModernSkin {
  readonly kind: 'modern';
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly head: string;
  /** Body colour at the neck and at the tail. */
  readonly body: readonly [string, string];
  readonly outline: string;
  readonly glow: string | null;
  readonly pattern: SkinPattern;
  readonly eyes: 'round' | 'slit' | 'visor';
  readonly horns: boolean;
  /** Body opacity, for see-through skins. */
  readonly alpha: number;
}

export type Skin = DotSkin | ModernSkin;

export interface LcdBackground {
  readonly kind: 'lcd';
  readonly id: string;
  readonly name: string;
  readonly price: number;
  /** LCD glass. */
  readonly screen: string;
  /** Lit dots and text. */
  readonly ink: string;
  /** Unlit dots, barely visible like on a real LCD. */
  readonly ghost: string;
}

export type SceneId = 'neon-city' | 'castle' | 'space' | 'reef' | 'jungle';
export type WallStyle = 'neon' | 'stone' | 'rock' | 'coral' | 'hedge';

export interface SceneBackground {
  readonly kind: 'scene';
  readonly id: SceneId;
  readonly name: string;
  readonly price: number;
  /** Colour under the animated scene (also shown while it loads). */
  readonly base: string;
  /** Menu text and the score line. */
  readonly ink: string;
  /** Selected menu row. */
  readonly selectBg: string;
  readonly selectFg: string;
  /** Translucent panel behind menus so text stays readable. */
  readonly panel: string;
  readonly wall: { readonly style: WallStyle; readonly fill: string; readonly edge: string };
  readonly food: string;
  readonly bonus: string;
}

export type Background = LcdBackground | SceneBackground;

export const SKINS: readonly Skin[] = [
  { kind: 'dots', id: 'classic', name: 'Osnovna', price: 0,
    head: ['###.', '#.##', '####', '###.'],
    body: [['.##.', '####', '####', '.##.']] },
  { kind: 'modern', id: 'neon', name: 'Neon', price: 4, head: '#b8fcff', body: ['#25e3ff', '#7a3cff'],
    outline: '#0b1b3a', glow: '#2ee8ff', pattern: 'core', eyes: 'round', horns: false, alpha: 1 },
  { kind: 'modern', id: 'dragon', name: 'Zmaj', price: 8, head: '#4fae3f', body: ['#5cbf4a', '#1f5e2a'],
    outline: '#0f3314', glow: null, pattern: 'scales', eyes: 'slit', horns: true, alpha: 1 },
  { kind: 'modern', id: 'cyborg', name: 'Kiborg', price: 10, head: '#d5dde6', body: ['#b4bfcb', '#4f5964'],
    outline: '#1b2027', glow: null, pattern: 'bands', eyes: 'visor', horns: false, alpha: 1 },
  { kind: 'modern', id: 'fire', name: 'Vatra', price: 12, head: '#ffe680', body: ['#ffb32b', '#d7261e'],
    outline: '#5a0d00', glow: '#ff7a1a', pattern: 'flame', eyes: 'round', horns: false, alpha: 1 },
  { kind: 'modern', id: 'crystal', name: 'Kristal', price: 15, head: '#effcff', body: ['#9eeaff', '#7a6cff'],
    outline: '#2c3d7a', glow: '#bff4ff', pattern: 'facets', eyes: 'round', horns: false, alpha: 0.82 },
  { kind: 'modern', id: 'gold', name: 'Zlatna', price: 20, head: '#ffe58a', body: ['#ffd24a', '#a86f0c'],
    outline: '#4d3100', glow: '#ffd86b', pattern: 'shine', eyes: 'slit', horns: false, alpha: 1 },
];

export const BACKGROUNDS: readonly Background[] = [
  { kind: 'lcd', id: 'olive', name: 'Retro LCD', price: 0, screen: '#b7c25a', ink: '#283010', ghost: '#afba55' },
  { kind: 'scene', id: 'neon-city', name: 'Neon grad', price: 5, base: '#0b0420', ink: '#e9f6ff',
    selectBg: '#ff2bd6', selectFg: '#140022', panel: 'rgba(10, 4, 30, 0.62)',
    wall: { style: 'neon', fill: '#1a0638', edge: '#ff2bd6' }, food: '#2ef2ff', bonus: '#ffe44d' },
  { kind: 'scene', id: 'castle', name: 'Srednji vek', price: 8, base: '#1b1724', ink: '#f3e6c4',
    selectBg: '#c8963a', selectFg: '#1b1208', panel: 'rgba(22, 15, 10, 0.66)',
    wall: { style: 'stone', fill: '#77716a', edge: '#35312c' }, food: '#ffd34d', bonus: '#e0344a' },
  { kind: 'scene', id: 'space', name: 'Svemir', price: 10, base: '#05060f', ink: '#dfe8ff',
    selectBg: '#7d8bff', selectFg: '#05060f', panel: 'rgba(5, 6, 22, 0.6)',
    wall: { style: 'rock', fill: '#8a7564', edge: '#2e241d' }, food: '#fff6a0', bonus: '#ff6ad5' },
  { kind: 'scene', id: 'reef', name: 'Podvodni svet', price: 12, base: '#06324a', ink: '#e6fbff',
    selectBg: '#ffb070', selectFg: '#05263a', panel: 'rgba(2, 30, 48, 0.58)',
    wall: { style: 'coral', fill: '#ff7f6e', edge: '#9c2f45' }, food: '#fdf8ec', bonus: '#ffd166' },
  { kind: 'scene', id: 'jungle', name: 'Džungla', price: 15, base: '#0d2a14', ink: '#effbe0',
    selectBg: '#f2c14e', selectFg: '#132a10', panel: 'rgba(6, 24, 10, 0.6)',
    wall: { style: 'hedge', fill: '#2f8a3e', edge: '#123d1b' }, food: '#ff4d5e', bonus: '#ffd23f' },
];

export const DEFAULT_SKIN_ID = 'classic';
export const DEFAULT_BACKGROUND_ID = 'olive';

/** Items sold in earlier versions; owners get their coins back once. */
export const RETIRED_PRICES: Readonly<Record<string, number>> = {
  hollow: 3, striped: 5, checker: 8, chain: 12, ice: 3, amber: 5, paper: 8, rose: 12, night: 15,
};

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
