/**
 * Player progress kept in the browser: banked points, coins, owned and equipped
 * shop items, settings and records. Pure functions plus a guarded localStorage
 * adapter; anything unreadable falls back to a fresh profile.
 */
import { z } from 'zod';
import { ARENAS, DEFAULT_ARENA_ID } from './arenas';
import { BACKGROUNDS, DEFAULT_BACKGROUND_ID, DEFAULT_SKIN_ID, RETIRED_PRICES, SKINS } from './cosmetics';
import { clampLevel } from './engine';

export const POINTS_PER_COIN = 100;
export const STORAGE_KEY = 'retro-games:snake:v1';

export type ShopKind = 'skin' | 'background';

export interface Progress {
  readonly points: number;
  readonly coins: number;
  readonly ownedSkins: readonly string[];
  readonly ownedBackgrounds: readonly string[];
  readonly skin: string;
  readonly background: string;
  readonly level: number;
  readonly arenaId: string;
  /** Best score per arena id. */
  readonly best: Readonly<Record<string, number>>;
  readonly gamesPlayed: number;
}

const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const ProgressSchema = z.object({
  version: z.literal(1),
  points: count,
  coins: count,
  ownedSkins: z.array(z.string().max(40)).max(100),
  ownedBackgrounds: z.array(z.string().max(40)).max(100),
  skin: z.string().max(40),
  background: z.string().max(40),
  level: z.number().int(),
  arenaId: z.string().max(40),
  best: z.record(z.string().max(40), count),
  gamesPlayed: count,
});

const freeSkins = SKINS.filter(item => item.price === 0).map(item => item.id);
const freeBackgrounds = BACKGROUNDS.filter(item => item.price === 0).map(item => item.id);

export function newProgress(): Progress {
  return {
    points: 0, coins: 0, ownedSkins: freeSkins, ownedBackgrounds: freeBackgrounds,
    skin: DEFAULT_SKIN_ID, background: DEFAULT_BACKGROUND_ID, level: 5, arenaId: DEFAULT_ARENA_ID,
    best: {}, gamesPlayed: 0,
  };
}

/**
 * Drop unknown ids, re-add free items and fix equipped items that are not owned.
 * Items that were retired from the shop are refunded in coins.
 */
function normalize(raw: z.infer<typeof ProgressSchema>): { progress: Progress; refund: number } {
  const skinIds = new Set(SKINS.map(item => item.id));
  const backgroundIds = new Set(BACKGROUNDS.map(item => item.id));
  const arenaIds = new Set(ARENAS.map(item => item.id));
  const ownedSkins = [...new Set([...freeSkins, ...raw.ownedSkins.filter(id => skinIds.has(id))])];
  const ownedBackgrounds = [...new Set([...freeBackgrounds, ...raw.ownedBackgrounds.filter(id => backgroundIds.has(id))])];
  const best = Object.fromEntries(Object.entries(raw.best).filter(([id]) => arenaIds.has(id)));
  const refund = [...new Set([...raw.ownedSkins, ...raw.ownedBackgrounds])]
    .filter(id => !skinIds.has(id) && !backgroundIds.has(id))
    .reduce((sum, id) => sum + (RETIRED_PRICES[id] ?? 0), 0);
  const progress: Progress = {
    points: raw.points, coins: raw.coins + refund, ownedSkins, ownedBackgrounds,
    skin: ownedSkins.includes(raw.skin) ? raw.skin : DEFAULT_SKIN_ID,
    background: ownedBackgrounds.includes(raw.background) ? raw.background : DEFAULT_BACKGROUND_ID,
    level: clampLevel(raw.level),
    arenaId: arenaIds.has(raw.arenaId) ? raw.arenaId : DEFAULT_ARENA_ID,
    best, gamesPlayed: raw.gamesPlayed,
  };
  return { progress, refund };
}

/** A refund is written back immediately so it is paid only once. */
export function loadProgress(storage: (Pick<Storage, 'getItem'> & Partial<Pick<Storage, 'setItem'>>) | undefined): Progress {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    if (!text) return newProgress();
    const parsed = ProgressSchema.safeParse(JSON.parse(text));
    if (!parsed.success) return newProgress();
    const { progress, refund } = normalize(parsed.data);
    if (refund > 0 && storage?.setItem) saveProgress({ setItem: storage.setItem.bind(storage) }, progress);
    return progress;
  } catch {
    return newProgress();
  }
}

/** Returns false when the browser refuses to store (private mode, full quota). */
export function saveProgress(storage: Pick<Storage, 'setItem'> | undefined, progress: Progress): boolean {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify({ version: 1, ...progress }));
    return storage !== undefined;
  } catch {
    return false;
  }
}

/** Bank a finished game's score and update the record for its arena. */
export function recordGame(progress: Progress, arenaId: string, score: number): Progress {
  const safeScore = Math.max(0, Math.floor(score));
  const best = Math.max(progress.best[arenaId] ?? 0, safeScore);
  return {
    ...progress, points: progress.points + safeScore, gamesPlayed: progress.gamesPlayed + 1,
    best: { ...progress.best, [arenaId]: best },
  };
}

export type ExchangeResult =
  | { readonly ok: true; readonly progress: Progress; readonly coins: number }
  | { readonly ok: false; readonly reason: 'not-enough-points' };

/** Convert points into coins; `'all'` converts every full 100 points. */
export function exchangePoints(progress: Progress, coins: number | 'all'): ExchangeResult {
  const affordable = Math.floor(progress.points / POINTS_PER_COIN);
  const wanted = coins === 'all' ? affordable : Math.floor(coins);
  if (wanted < 1 || wanted > affordable) return { ok: false, reason: 'not-enough-points' };
  return {
    ok: true, coins: wanted,
    progress: { ...progress, points: progress.points - wanted * POINTS_PER_COIN, coins: progress.coins + wanted },
  };
}

export type ShopResult =
  | { readonly outcome: 'bought' | 'equipped' | 'already-equipped'; readonly progress: Progress }
  | { readonly outcome: 'not-enough-coins' | 'unknown-item'; readonly progress: Progress };

/** Equip an owned item, or buy and equip it when there are enough coins. */
export function buyOrEquip(progress: Progress, kind: ShopKind, id: string): ShopResult {
  const catalog = kind === 'skin' ? SKINS : BACKGROUNDS;
  const item = catalog.find(candidate => candidate.id === id);
  if (!item) return { outcome: 'unknown-item', progress };
  const owned = kind === 'skin' ? progress.ownedSkins : progress.ownedBackgrounds;
  const equipped = kind === 'skin' ? progress.skin : progress.background;
  if (owned.includes(id)) {
    if (equipped === id) return { outcome: 'already-equipped', progress };
    return { outcome: 'equipped', progress: kind === 'skin' ? { ...progress, skin: id } : { ...progress, background: id } };
  }
  if (progress.coins < item.price) return { outcome: 'not-enough-coins', progress };
  const coins = progress.coins - item.price;
  return {
    outcome: 'bought',
    progress: kind === 'skin'
      ? { ...progress, coins, ownedSkins: [...owned, id], skin: id }
      : { ...progress, coins, ownedBackgrounds: [...owned, id], background: id },
  };
}
