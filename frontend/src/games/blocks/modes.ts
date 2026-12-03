/** Game types. The record of a mode is either the best score or the best time. */

export type ModeId = 'marathon' | 'sprint' | 'timed' | 'cleanup';

export interface Mode {
  readonly id: ModeId;
  readonly name: string;
  readonly description: string;
  /** Finish when this many lines are cleared. */
  readonly lineGoal: number | null;
  /** Finish when the clock reaches this. */
  readonly timeLimitMs: number | null;
  /** Rows of junk with holes at the bottom at the start; finish when all of it is gone. */
  readonly garbageRows: number;
  readonly record: 'score' | 'time';
}

export const MODES: readonly Mode[] = [
  { id: 'marathon', name: 'Klasično', description: 'Bez kraja; brzina raste svakih 10 linija.',
    lineGoal: null, timeLimitMs: null, garbageRows: 0, record: 'score' },
  { id: 'sprint', name: 'Trka 40', description: 'Očisti 40 linija što brže.',
    lineGoal: 40, timeLimitMs: null, garbageRows: 0, record: 'time' },
  { id: 'timed', name: '2 minuta', description: 'Što više poena za dva minuta.',
    lineGoal: null, timeLimitMs: 120_000, garbageRows: 0, record: 'score' },
  { id: 'cleanup', name: 'Čišćenje', description: 'Ukloni sve sivo smeće sa dna.',
    lineGoal: null, timeLimitMs: null, garbageRows: 8, record: 'time' },
];

export const DEFAULT_MODE_ID: ModeId = 'marathon';

export function findMode(id: string): Mode {
  return MODES.find(mode => mode.id === id) ?? MODES[0]!;
}
