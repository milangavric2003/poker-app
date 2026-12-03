/**
 * Settings and records kept in the browser. Unreadable or tampered data falls
 * back to defaults; nothing here is trusted beyond its schema.
 */
import { z } from 'zod';
import { clampStartLevel } from './engine';
import { DEFAULT_MODE_ID, MODES, findMode, type ModeId } from './modes';

export const STORAGE_KEY = 'retro-games:blocks:v1';

export interface ModeRecord {
  readonly score: number;
  readonly lines: number;
  readonly timeMs: number;
}

export interface Progress {
  readonly mode: ModeId;
  readonly startLevel: number;
  readonly ghost: boolean;
  readonly records: Readonly<Partial<Record<ModeId, ModeRecord>>>;
  readonly gamesPlayed: number;
}

export interface GameResult {
  readonly mode: ModeId;
  readonly score: number;
  readonly lines: number;
  readonly timeMs: number;
  /** False when the stack topped out before the goal of a goal mode. */
  readonly completed: boolean;
}

const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const RecordSchema = z.object({ score: count, lines: count, timeMs: count });
const ProgressSchema = z.object({
  version: z.literal(1),
  mode: z.string().max(20),
  startLevel: z.number().int(),
  ghost: z.boolean(),
  records: z.record(z.string().max(20), RecordSchema),
  gamesPlayed: count,
});

export function newProgress(): Progress {
  return { mode: DEFAULT_MODE_ID, startLevel: 1, ghost: true, records: {}, gamesPlayed: 0 };
}

export function loadProgress(storage: Pick<Storage, 'getItem'> | undefined): Progress {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    if (!text) return newProgress();
    const parsed = ProgressSchema.safeParse(JSON.parse(text));
    if (!parsed.success) return newProgress();
    const ids = new Set<string>(MODES.map(mode => mode.id));
    const records = Object.fromEntries(Object.entries(parsed.data.records).filter(([id]) => ids.has(id)));
    return {
      mode: findMode(parsed.data.mode).id, startLevel: clampStartLevel(parsed.data.startLevel),
      ghost: parsed.data.ghost, records, gamesPlayed: parsed.data.gamesPlayed,
    };
  } catch {
    return newProgress();
  }
}

export function saveProgress(storage: Pick<Storage, 'setItem'> | undefined, progress: Progress): boolean {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify({ version: 1, ...progress }));
    return storage !== undefined;
  } catch {
    return false;
  }
}

/** Score modes keep the highest score; time modes keep the fastest completed run. */
export function isBetter(result: GameResult, previous: ModeRecord | undefined): boolean {
  const mode = findMode(result.mode);
  if (mode.record === 'time') return result.completed && (!previous || result.timeMs < previous.timeMs);
  return result.score > 0 && (!previous || result.score > previous.score);
}

export function recordResult(progress: Progress, result: GameResult): { progress: Progress; newRecord: boolean } {
  const previous = progress.records[result.mode];
  const newRecord = isBetter(result, previous);
  const records = newRecord
    ? { ...progress.records, [result.mode]: { score: result.score, lines: result.lines, timeMs: Math.round(result.timeMs) } }
    : progress.records;
  return { progress: { ...progress, records, gamesPlayed: progress.gamesPlayed + 1 }, newRecord };
}

/** `1:05.32` */
export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 10));
  const minutes = Math.floor(total / 6000);
  const seconds = Math.floor(total / 100) % 60;
  const hundredths = total % 100;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}
