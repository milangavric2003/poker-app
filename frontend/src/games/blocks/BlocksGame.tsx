import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { GameHeader } from '../../ui/GameHeader';
import {
  COLS, HIDDEN_ROWS, MAX_START_LEVEL, createGame, hardDrop, holdPiece, move, rotate, setSoftDrop, softStep, tick,
  type BlocksState, type Random, type StepResult,
} from './engine';
import { MODES, findMode } from './modes';
import type { PieceType } from './pieces';
import { formatTime, loadProgress, recordResult, saveProgress, type Progress } from './progress';
import { BOARD_HEIGHT, BOARD_WIDTH, FLASH_MS, drawBoard, drawPreview, type Flash } from './render';
import './blocks.css';

type Screen = 'menu' | 'mode' | 'level' | 'records' | 'help' | 'play' | 'paused' | 'over';

interface MenuItem {
  readonly id: string;
  readonly label: string;
  readonly detail?: string | undefined;
}

interface Hud {
  readonly score: number;
  readonly level: number;
  readonly lines: number;
  readonly elapsedMs: number;
  readonly hold: PieceType | null;
  readonly holdUsed: boolean;
  readonly next: readonly PieceType[];
  readonly garbageRows: number;
}

interface Finish {
  readonly score: number;
  readonly lines: number;
  readonly timeMs: number;
  readonly status: 'over' | 'finished';
  readonly newRecord: boolean;
}

/** Delay before a held left/right key starts repeating, then the repeat interval. */
const DAS_MS = 150;
const ARR_MS = 40;
const PREVIEW_W = 160;
const PREVIEW_H = 100;
const CLEAR_NAMES = ['', 'Linija', 'Dupla', 'Trostruka', 'Četvorka!'];

const HELP_LINES = [
  '← → pomeranje (drži za brzo)',
  '↓ brži pad · razmak: spusti odmah',
  '↑ ili X okreni · Z okreni nazad',
  'C ili Shift: čuvaj komad',
  'Esc ili P: pauza',
  'Dodir: tap okreće, prevuci pomera',
  'Brzo nadole spušta, nagore čuva',
];

function browserStorage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

function hudOf(state: BlocksState): Hud {
  return {
    score: state.score, level: state.level, lines: state.lines, elapsedMs: state.elapsedMs, hold: state.hold,
    holdUsed: state.holdUsed, next: state.queue.slice(0, 3),
    garbageRows: state.board.filter(row => row.includes('garbage')).length,
  };
}

const hudKey = (hud: Hud) => JSON.stringify({ ...hud, elapsedMs: Math.floor(hud.elapsedMs / 100) });

export function BlocksGame({ random = Math.random }: { random?: Random }) {
  const [progress, setProgress] = useState<Progress>(() => loadProgress(browserStorage()));
  const progressRef = useRef(progress);
  const [screen, setScreen] = useState<Screen>('menu');
  const [cursor, setCursor] = useState(0);
  const [hud, setHud] = useState<Hud | null>(null);
  const hudKeyRef = useRef('');
  const [finish, setFinish] = useState<Finish | null>(null);
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const stateRef = useRef<BlocksState | null>(null);
  const flashesRef = useRef<Flash[]>([]);
  const heldRef = useRef({ dir: null as -1 | 1 | null, pressedAt: 0, lastRepeat: 0, left: false, right: false });
  const gestureRef = useRef<{ x0: number; y0: number; t0: number; stepX: number; stepY: number; moved: boolean } | null>(null);
  const boardRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const holdCanvas = useRef<HTMLCanvasElement>(null);
  const nextCanvases = [useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null)];

  const mode = findMode(progress.mode);
  const playing = screen === 'play';

  function commit(next: Progress) {
    progressRef.current = next;
    setProgress(next);
    saveProgress(browserStorage(), next);
  }

  function go(next: Screen, nextCursor = 0) {
    setScreen(next);
    setCursor(nextCursor);
  }

  function syncHud(state: BlocksState) {
    const next = hudOf(state);
    const key = hudKey(next);
    if (key !== hudKeyRef.current) {
      hudKeyRef.current = key;
      setHud(next);
    }
  }

  function draw(now: number) {
    const ctx = boardRef.current?.getContext('2d');
    flashesRef.current = flashesRef.current.filter(flash => now - flash.startedAt < FLASH_MS);
    if (ctx) drawBoard(ctx, stateRef.current, { ghost: progressRef.current.ghost, flashes: flashesRef.current, now });
  }

  // ---- game flow ----------------------------------------------------------------
  function finishGame(state: BlocksState) {
    const result = {
      mode: state.mode, score: state.score, lines: state.lines, timeMs: state.elapsedMs,
      completed: state.status === 'finished',
    };
    const recorded = recordResult(progressRef.current, result);
    commit(recorded.progress);
    const status = state.status === 'finished' ? 'finished' : 'over';
    setFinish({ score: state.score, lines: state.lines, timeMs: state.elapsedMs, status, newRecord: recorded.newRecord });
    setAnnouncement(`Kraj igre. Poeni ${state.score}, linije ${state.lines}.`);
    resetHeld();
    go('over');
  }

  function apply(result: StepResult, now: number) {
    stateRef.current = result.state;
    const texts: string[] = [];
    for (const event of result.events) {
      if (event.type === 'clear') {
        flashesRef.current.push({ rows: event.rows.map(row => row - HIDDEN_ROWS).filter(row => row >= 0), startedAt: now });
        const name = CLEAR_NAMES[event.rows.length] ?? '';
        texts.push(`${name}${event.combo > 0 ? ` · kombo ${event.combo}` : ''} +${event.points}`);
      } else if (event.type === 'perfect') {
        texts.push(`Čist sto! +${event.points}`);
      } else if (event.type === 'level') {
        texts.push(`Nivo ${event.level}`);
      }
    }
    if (texts.length) {
      const text = texts.join(' · ');
      setToast(previous => ({ text, key: (previous?.key ?? 0) + 1 }));
      setAnnouncement(text);
    }
    syncHud(result.state);
    if (result.events.some(event => event.type === 'over' || event.type === 'finished')) finishGame(result.state);
  }

  function act(step: (state: BlocksState) => StepResult) {
    const state = stateRef.current;
    if (!state || screen !== 'play' || state.status !== 'playing') return;
    apply(step(state), performance.now());
  }

  function resetHeld() {
    heldRef.current = { dir: null, pressedAt: 0, lastRepeat: 0, left: false, right: false };
    if (stateRef.current) stateRef.current = setSoftDrop(stateRef.current, false);
  }

  function press(dir: -1 | 1) {
    const now = performance.now();
    const held = heldRef.current;
    if (dir === -1) held.left = true; else held.right = true;
    heldRef.current = { ...held, dir, pressedAt: now, lastRepeat: now };
    act(state => move(state, dir));
  }

  function release(dir: -1 | 1) {
    const held = { ...heldRef.current };
    if (dir === -1) held.left = false; else held.right = false;
    if (held.dir === dir) {
      const other: -1 | 1 | null = dir === -1 ? (held.right ? 1 : null) : (held.left ? -1 : null);
      held.dir = other;
      held.pressedAt = performance.now();
      held.lastRepeat = held.pressedAt;
    }
    heldRef.current = held;
  }

  function soft(on: boolean) {
    if (stateRef.current) stateRef.current = setSoftDrop(stateRef.current, on);
  }

  function autoRepeat(now: number) {
    const held = heldRef.current;
    if (held.dir === null || now - held.pressedAt < DAS_MS || now - held.lastRepeat < ARR_MS) return;
    heldRef.current = { ...held, lastRepeat: now };
    act(state => move(state, held.dir!));
  }

  function frame(now: number, dt: number) {
    if (!stateRef.current || stateRef.current.status !== 'playing') return;
    autoRepeat(now);
    if (stateRef.current.status === 'playing') apply(tick(stateRef.current, dt, random), now);
    draw(now);
  }

  function startGame() {
    const p = progressRef.current;
    stateRef.current = createGame({ mode: p.mode, startLevel: p.startLevel, random });
    flashesRef.current = [];
    resetHeld();
    setFinish(null);
    setToast(null);
    syncHud(stateRef.current);
    go('play');
  }

  function pause() {
    if (screen !== 'play') return;
    resetHeld();
    go('paused');
  }

  // ---- menus --------------------------------------------------------------------
  function recordText(id: (typeof MODES)[number]['id']): string {
    const record = progress.records[id];
    if (!record) return '—';
    return findMode(id).record === 'time' ? formatTime(record.timeMs) : String(record.score);
  }

  function itemsFor(current: Screen): MenuItem[] {
    switch (current) {
      case 'menu': return [
        { id: 'new', label: 'Nova igra' },
        { id: 'mode', label: 'Mod', detail: mode.name },
        { id: 'level', label: 'Početni nivo', detail: String(progress.startLevel) },
        { id: 'ghost', label: 'Senka komada', detail: progress.ghost ? 'uklj.' : 'isklj.' },
        { id: 'records', label: 'Rekordi' },
        { id: 'help', label: 'Kontrole' },
      ];
      case 'mode': return MODES.map(item => ({ id: item.id, label: item.name, detail: item.id === progress.mode ? '✓' : undefined }));
      case 'level': return Array.from({ length: MAX_START_LEVEL }, (_, index) => ({
        id: String(index + 1), label: `Nivo ${index + 1}`, detail: progress.startLevel === index + 1 ? '✓' : undefined,
      }));
      case 'records': return MODES.map(item => ({ id: item.id, label: item.name, detail: recordText(item.id) }));
      case 'help': return HELP_LINES.map((line, index) => ({ id: String(index), label: line }));
      case 'paused': return [
        { id: 'resume', label: 'Nastavi' }, { id: 'new', label: 'Nova igra' }, { id: 'menu', label: 'Glavni meni' },
      ];
      case 'over': return [{ id: 'new', label: 'Ponovo' }, { id: 'menu', label: 'Glavni meni' }];
      default: return [];
    }
  }

  const items = itemsFor(screen);
  const menuIndex = (id: string) => Math.max(0, itemsFor('menu').findIndex(item => item.id === id));

  function pick(index: number) {
    const item = items[index];
    if (!item) return;
    const p = progressRef.current;
    if (item.id === 'new') { startGame(); return; }
    if (item.id === 'menu') { stateRef.current = null; go('menu'); return; }
    if (item.id === 'resume') { go('play'); return; }
    switch (screen) {
      case 'menu':
        if (item.id === 'mode') go('mode', Math.max(0, MODES.findIndex(m => m.id === p.mode)));
        else if (item.id === 'level') go('level', p.startLevel - 1);
        else if (item.id === 'ghost') commit({ ...p, ghost: !p.ghost });
        else go(item.id as Screen);
        return;
      case 'mode':
        commit({ ...p, mode: findMode(item.id).id });
        go('menu', menuIndex('mode'));
        return;
      case 'level':
        commit({ ...p, startLevel: index + 1 });
        go('menu', menuIndex('level'));
        return;
      default:
        return;
    }
  }

  function back() {
    switch (screen) {
      case 'mode': case 'level': case 'records': case 'help': go('menu', menuIndex(screen)); return;
      case 'paused': go('play'); return;
      case 'over': stateRef.current = null; go('menu'); return;
      default: return;
    }
  }

  function navigate(delta: 1 | -1) {
    const count = items.length;
    if (count) setCursor(value => (value + delta + count) % count);
  }

  // ---- input --------------------------------------------------------------------
  function onKeyDown(event: KeyboardEvent): boolean {
    const key = event.key;
    if (screen === 'play') {
      if (['ArrowLeft', 'a', 'A'].includes(key)) { if (!event.repeat) press(-1); }
      else if (['ArrowRight', 'd', 'D'].includes(key)) { if (!event.repeat) press(1); }
      else if (['ArrowDown', 's', 'S'].includes(key)) soft(true);
      else if (key === ' ') { if (!event.repeat) act(state => hardDrop(state, random)); }
      else if (['ArrowUp', 'x', 'X', 'w', 'W'].includes(key)) { if (!event.repeat) act(state => rotate(state, 1)); }
      else if (['z', 'Z', 'q', 'Q'].includes(key)) { if (!event.repeat) act(state => rotate(state, -1)); }
      else if (['c', 'C', 'Shift'].includes(key)) { if (!event.repeat) act(state => holdPiece(state, random)); }
      else if (['Escape', 'p', 'P'].includes(key)) pause();
      else return false;
      return true;
    }
    if (['ArrowUp', 'w', 'W'].includes(key)) navigate(-1);
    else if (['ArrowDown', 's', 'S'].includes(key)) navigate(1);
    else if (key === 'Enter' || key === ' ') pick(cursor);
    else if (key === 'Escape' || key === 'Backspace') back();
    else return false;
    return true;
  }

  function onKeyUp(event: KeyboardEvent) {
    if (['ArrowLeft', 'a', 'A'].includes(event.key)) release(-1);
    else if (['ArrowRight', 'd', 'D'].includes(event.key)) release(1);
    else if (['ArrowDown', 's', 'S'].includes(event.key)) soft(false);
  }

  // Listeners and the loop always call the handlers of the latest render.
  const latest = useRef({ onKeyDown, onKeyUp, frame, pause, navigate });
  latest.current = { onKeyDown, onKeyUp, frame, pause, navigate };

  useEffect(() => {
    function keyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      // Enter/Space on a focused link (e.g. back to the lobby) keeps its normal meaning.
      // Game buttons are not focusable (tabIndex -1), so they never get here.
      if ((event.key === 'Enter' || event.key === ' ') && target?.closest('a, button:not([tabindex="-1"])')) return;
      if (latest.current.onKeyDown(event)) event.preventDefault();
    }
    function keyUp(event: KeyboardEvent) { latest.current.onKeyUp(event); }
    function hide() { latest.current.pause(); }
    function visibility() { if (document.hidden) hide(); }
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', hide);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  // Mouse wheel scrolls the menus (native listener so the page does not scroll).
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    let pending = 0;
    function onWheel(event: WheelEvent) {
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 400 : 1);
      pending = Math.sign(pending) === Math.sign(delta) ? pending + delta : delta;
      if (Math.abs(pending) < 40) return;
      latest.current.navigate(pending > 0 ? 1 : -1);
      pending = 0;
    }
    overlay.addEventListener('wheel', onWheel, { passive: false });
    return () => overlay.removeEventListener('wheel', onWheel);
  }, [playing]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let id = requestAnimationFrame(function loop(now) {
      const dt = Math.min(100, Math.max(0, now - last));
      last = now;
      latest.current.frame(now, dt);
      id = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(id);
  }, [playing]);

  // Static redraw for menus, pause and game over.
  useEffect(() => {
    if (!playing) draw(performance.now());
  });

  useEffect(() => {
    const holdCtx = holdCanvas.current?.getContext('2d');
    if (holdCtx) drawPreview(holdCtx, hud?.hold ?? null, PREVIEW_W, PREVIEW_H, hud?.holdUsed ?? false);
    nextCanvases.forEach((ref, index) => {
      const ctx = ref.current?.getContext('2d');
      if (ctx) drawPreview(ctx, hud?.next[index] ?? null, PREVIEW_W, PREVIEW_H);
    });
  });

  // ---- touch --------------------------------------------------------------------
  function touchHold(start: () => void, end?: () => void) {
    return {
      onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        start();
      },
      onPointerUp: () => end?.(),
      onPointerCancel: () => end?.(),
      onLostPointerCapture: () => end?.(),
    };
  }

  function onWellDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!playing || event.pointerType === 'mouse') return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    gestureRef.current = { x0: event.clientX, y0: event.clientY, t0: performance.now(), stepX: event.clientX,
      stepY: event.clientY, moved: false };
  }

  function onWellMove(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture) return;
    const cell = (boardRef.current?.clientWidth || BOARD_WIDTH) / COLS;
    while (event.clientX - gesture.stepX >= cell) { act(state => move(state, 1)); gesture.stepX += cell; gesture.moved = true; }
    while (event.clientX - gesture.stepX <= -cell) { act(state => move(state, -1)); gesture.stepX -= cell; gesture.moved = true; }
    while (event.clientY - gesture.stepY >= cell) { act(softStep); gesture.stepY += cell; gesture.moved = true; }
  }

  function onWellUp(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (!gesture) return;
    const cell = (boardRef.current?.clientWidth || BOARD_WIDTH) / COLS;
    const dt = Math.max(1, performance.now() - gesture.t0);
    const dx = event.clientX - gesture.x0, dy = event.clientY - gesture.y0;
    if (!gesture.moved && Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 300) act(state => rotate(state, 1));
    else if (dy > cell * 2 && dy / dt > 0.8 && Math.abs(dx) < cell) act(state => hardDrop(state, random));
    else if (dy < -cell * 2 && -dy / dt > 0.8 && Math.abs(dx) < cell) act(state => holdPiece(state, random));
  }

  // ---- view ---------------------------------------------------------------------
  const titles: Partial<Record<Screen, string>> = {
    menu: 'BLOKOVI', mode: 'Mod', level: 'Početni nivo', records: 'Rekordi', help: 'Kontrole', paused: 'Pauza',
  };
  const remaining = mode.timeLimitMs !== null && hud ? Math.max(0, mode.timeLimitMs - hud.elapsedMs) : null;

  function overTitle(): string {
    if (!finish) return '';
    if (finish.status === 'over') return 'Kraj igre';
    return mode.timeLimitMs !== null ? 'Vreme je isteklo!' : 'Cilj!';
  }

  function overSummary(): string[] {
    if (!finish) return [];
    const lines = [`Poeni ${finish.score} · linije ${finish.lines}`];
    if (mode.record === 'time') lines.push(finish.status === 'finished' ? `Vreme ${formatTime(finish.timeMs)}` : 'Cilj nije dostignut');
    lines.push(finish.newRecord ? 'Novi rekord!' : `Rekord: ${recordText(mode.id)}`);
    return lines;
  }

  return <div className="app-shell blocks-page">
    <GameHeader title="BLOKOVI" subtitle="10×20 // 4 MODA // 15 NIVOA" />
    <div className="blocks-layout">
      <aside className="blocks-side blocks-left">
        <section className="blocks-panel">
          <h2>Čuvano</h2>
          <canvas ref={holdCanvas} className="blocks-preview" width={PREVIEW_W} height={PREVIEW_H} role="img"
            aria-label={hud?.hold ? `Čuvan komad ${hud.hold}` : 'Nema čuvanog komada'} />
        </section>
        <dl className="blocks-stats" aria-label="Rezultat">
          <div><dt>Poeni</dt><dd data-testid="blocks-score">{hud?.score ?? 0}</dd></div>
          <div><dt>Nivo</dt><dd data-testid="blocks-level">{hud?.level ?? progress.startLevel}</dd></div>
          <div><dt>Linije</dt>
            <dd data-testid="blocks-lines">{hud?.lines ?? 0}{mode.lineGoal !== null ? `/${mode.lineGoal}` : ''}</dd></div>
          {mode.garbageRows > 0 && <div><dt>Smeće</dt><dd>{hud?.garbageRows ?? mode.garbageRows}</dd></div>}
          <div><dt>{remaining !== null ? 'Preostalo' : 'Vreme'}</dt>
            <dd>{formatTime(remaining ?? hud?.elapsedMs ?? 0)}</dd></div>
        </dl>
      </aside>

      <div className={playing ? 'blocks-well playing' : 'blocks-well'}
        onPointerDown={onWellDown} onPointerMove={onWellMove} onPointerUp={onWellUp}
        onPointerCancel={() => { gestureRef.current = null; }}>
        <canvas ref={boardRef} width={BOARD_WIDTH} height={BOARD_HEIGHT} role="img"
          aria-label={`Tabla, mod ${mode.name}. Poeni ${hud?.score ?? 0}, linije ${hud?.lines ?? 0}.`} />
        {toast && playing && <div key={toast.key} className="blocks-toast" aria-hidden="true">{toast.text}</div>}
        {!playing && <div ref={overlayRef} className="blocks-overlay">
          <div className="blocks-menu">
            <h2>{screen === 'over' ? overTitle() : titles[screen]}</h2>
            {screen === 'menu' && <p className="blocks-menu-sub">{mode.description}</p>}
            {screen === 'over' && overSummary().map(line => <p key={line} className="blocks-menu-sub">{line}</p>)}
            <ul aria-label={titles[screen] ?? overTitle()}>
              {items.map((item, index) => <li key={item.id}>
                <button type="button" tabIndex={-1} className={index === cursor ? 'selected' : undefined}
                  aria-current={index === cursor ? 'true' : undefined} onMouseDown={event => event.preventDefault()}
                  onMouseEnter={() => setCursor(index)} onClick={() => { setCursor(index); pick(index); }}>
                  <span>{item.label}</span>{item.detail && <span className="blocks-detail">{item.detail}</span>}
                </button>
              </li>)}
            </ul>
            {screen !== 'menu' && screen !== 'over' && <button type="button" tabIndex={-1} className="blocks-back"
              onMouseDown={event => event.preventDefault()} onClick={back}>
              {screen === 'paused' ? 'Nastavi (Esc)' : '◀ Nazad (Esc)'}</button>}
          </div>
        </div>}
      </div>

      <aside className="blocks-side blocks-right">
        <section className="blocks-panel">
          <h2>Sledeće</h2>
          {nextCanvases.map((ref, index) => <canvas key={index} ref={ref} width={PREVIEW_W} height={PREVIEW_H}
            className={index === 0 ? 'blocks-preview' : 'blocks-preview small'} role="img"
            aria-label={hud?.next[index] ? `Sledeći komad ${index + 1}: ${hud.next[index]}` : 'Prazno'} />)}
        </section>
        <p className="blocks-keys">← → ↓ · razmak spusti<br />↑/X okreni · Z nazad<br />C čuvaj · Esc pauza</p>
      </aside>
    </div>

    <div className="blocks-touch" aria-label="Dodirne kontrole">
      <button type="button" tabIndex={-1} aria-label="Čuvaj" {...touchHold(() => act(state => holdPiece(state, random)))}>Čuvaj</button>
      <button type="button" tabIndex={-1} aria-label="Okreni nazad" {...touchHold(() => act(state => rotate(state, -1)))}>⟲</button>
      <button type="button" tabIndex={-1} aria-label="Okreni" {...touchHold(() => act(state => rotate(state, 1)))}>⟳</button>
      <button type="button" tabIndex={-1} aria-label="Pauza" {...touchHold(() => (playing ? pause() : undefined))}>❚❚</button>
      <button type="button" tabIndex={-1} aria-label="Levo" {...touchHold(() => press(-1), () => release(-1))}>◀</button>
      <button type="button" tabIndex={-1} aria-label="Brži pad" {...touchHold(() => soft(true), () => soft(false))}>▼</button>
      <button type="button" tabIndex={-1} aria-label="Desno" {...touchHold(() => press(1), () => release(1))}>▶</button>
      <button type="button" tabIndex={-1} aria-label="Spusti odmah" {...touchHold(() => act(state => hardDrop(state, random)))}>⤓</button>
    </div>
    <p className="sr-only" aria-live="polite">{announcement}</p>
  </div>;
}
