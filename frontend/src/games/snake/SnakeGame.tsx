import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { navigate } from '../../platform/router';
import { GameHeader } from '../../ui/GameHeader';
import { ARENAS, findArena } from './arenas';
import { BACKGROUNDS, SKINS, findBackground, findSkin, type Background, type Skin } from './cosmetics';
import {
  BONUS_TICKS, MAX_LEVEL, createGame, step, tickMs, turn, type Direction, type Random, type SnakeState,
} from './engine';
import {
  POINTS_PER_COIN, buyOrEquip, exchangePoints, loadProgress, recordGame, saveProgress, type Progress, type ShopKind,
} from './progress';
import { previewScene } from './render';
import { LcdCanvas, LcdHeader, LcdList, Phone, SoftKeys, type LcdRow, type PhoneAction } from './Phone';
import './snake.css';

type ScreenId = 'menu' | 'level' | 'arena' | 'shop' | 'skins' | 'backgrounds' | 'records' | 'help' | 'play' | 'over';

interface Finished {
  readonly score: number;
  readonly best: number;
  readonly record: boolean;
  readonly won: boolean;
}

const KEY_ACTIONS: Readonly<Record<string, PhoneAction>> = {
  ArrowUp: 'up', w: 'up', W: 'up', 2: 'up',
  ArrowDown: 'down', s: 'down', S: 'down', 8: 'down',
  ArrowLeft: 'left', a: 'left', A: 'left', 4: 'left',
  ArrowRight: 'right', d: 'right', D: 'right', 6: 'right',
  Enter: 'select', ' ': 'select', 5: 'select',
  Escape: 'back', Backspace: 'back',
};

const HELP_LINES = [
  'Jedi tačkice i rasti.',
  'Ne udaraj u zid ni u rep.',
  'Svaka 5. hrana: buba!',
  'Brža buba, više poena.',
  'Viši nivo: brže, više.',
  `${POINTS_PER_COIN} poena = 1 novčić.`,
  '¤ za skinove, pozadine.',
  'Strelice, WASD ili 2/4/6/8.',
  'Enter ili 5: izaberi/pauza.',
  'Esc ili C: nazad.',
];

const SWIPE_MIN_PX = 18;
/** Wheel distance per menu step; one mouse-wheel notch is about 100 px. */
const WHEEL_STEP_PX = 40;
const MESSAGE_MS = 2200;

const score4 = (value: number) => String(value).padStart(4, '0');

function browserStorage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

export function SnakeGame({ random = Math.random }: { random?: Random }) {
  const [progress, setProgress] = useState<Progress>(() => loadProgress(browserStorage()));
  const progressRef = useRef(progress);
  const [screen, setScreen] = useState<ScreenId>('menu');
  const [cursor, setCursor] = useState(0);
  const [game, setGame] = useState<SnakeState | null>(null);
  const gameRef = useRef<SnakeState | null>(null);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const equippedSkin = findSkin(progress.skin);
  const equippedBackground = findBackground(progress.background);
  const arena = findArena(progress.arenaId);
  const paused = game !== null && game.status === 'playing' && screen !== 'play';

  function commit(next: Progress) {
    progressRef.current = next;
    setProgress(next);
    saveProgress(browserStorage(), next);
  }

  function updateGame(next: SnakeState | null) {
    gameRef.current = next;
    setGame(next);
  }

  function go(next: ScreenId, nextCursor = 0) {
    setScreen(next);
    setCursor(nextCursor);
  }

  // ---- rows of every list screen ------------------------------------------------
  function menuRows(withContinue: boolean): LcdRow[] {
    return [
      ...(withContinue ? [{ id: 'continue', label: 'Nastavi' }] : []),
      { id: 'new', label: 'Nova igra' },
      { id: 'level', label: 'Nivo', detail: String(progress.level) },
      { id: 'arena', label: 'Vrsta igre' },
      { id: 'shop', label: 'Prodavnica' },
      { id: 'records', label: 'Rekordi' },
      { id: 'help', label: 'Uputstvo' },
    ];
  }

  function itemDetail(kind: ShopKind, item: Skin | Background): string {
    const owned = kind === 'skin' ? progress.ownedSkins : progress.ownedBackgrounds;
    const equipped = kind === 'skin' ? progress.skin : progress.background;
    if (equipped === item.id) return '✓';
    return owned.includes(item.id) ? 'imaš' : `${item.price}¤`;
  }

  function rowsFor(id: ScreenId): LcdRow[] {
    switch (id) {
      case 'menu': return menuRows(paused);
      case 'level': return Array.from({ length: MAX_LEVEL }, (_, index) => ({
        id: String(index + 1), label: `Nivo ${index + 1}`, detail: progress.level === index + 1 ? '✓' : undefined,
      }));
      case 'arena': return ARENAS.map(item => ({
        id: item.id, label: item.name, detail: item.id === progress.arenaId ? '✓' : undefined,
      }));
      case 'shop': return [
        { id: 'one', label: `${POINTS_PER_COIN} p → 1¤` },
        { id: 'all', label: 'Zameni sve' },
        { id: 'skins', label: 'Skinovi' },
        { id: 'backgrounds', label: 'Pozadine' },
      ];
      case 'skins': return SKINS.map(item => ({ id: item.id, label: item.name, detail: itemDetail('skin', item) }));
      case 'backgrounds': return BACKGROUNDS.map(item => ({
        id: item.id, label: item.name, detail: itemDetail('background', item),
      }));
      case 'records': return ARENAS.map(item => ({
        id: item.id, label: item.name, detail: score4(progress.best[item.id] ?? 0),
      }));
      case 'help': return HELP_LINES.map((line, index) => ({ id: String(index), label: line }));
      default: return [];
    }
  }

  const rows = rowsFor(screen);
  const menuIndex = (id: string) => Math.max(0, menuRows(paused).findIndex(row => row.id === id));

  // ---- game flow ----------------------------------------------------------------
  function bank(state: SnakeState): Finished {
    const before = progressRef.current.best[state.arenaId] ?? 0;
    commit(recordGame(progressRef.current, state.arenaId, state.score));
    return { score: state.score, best: Math.max(before, state.score), record: state.score > before, won: state.won };
  }

  function startGame() {
    const current = gameRef.current;
    if (current?.status === 'playing' && current.score > 0) bank(current);
    const p = progressRef.current;
    updateGame(createGame(findArena(p.arenaId), p.level, random));
    setFinished(null);
    go('play');
  }

  function tick() {
    const current = gameRef.current;
    if (!current || current.status !== 'playing') return;
    const result = step(current, random);
    if (result.state.status === 'over') {
      if (result.events.includes('crash')) navigator.vibrate?.(180);
      updateGame(null);
      setFinished(bank(result.state));
      go('over');
      return;
    }
    updateGame(result.state);
  }

  function pause() {
    if (screen === 'play') go('menu', 0);
  }

  function flash(text: string) {
    setMessage(text);
  }

  function selectRow(index: number) {
    const row = rows[index];
    if (!row) return;
    const p = progressRef.current;
    switch (screen) {
      case 'menu':
        if (row.id === 'continue') go('play');
        else if (row.id === 'new') startGame();
        else if (row.id === 'level') go('level', p.level - 1);
        else if (row.id === 'arena') go('arena', Math.max(0, ARENAS.findIndex(item => item.id === p.arenaId)));
        else go(row.id as ScreenId);
        return;
      case 'level':
        commit({ ...p, level: index + 1 });
        go('menu', menuIndex('level'));
        return;
      case 'arena':
        commit({ ...p, arenaId: row.id });
        go('menu', menuIndex('arena'));
        return;
      case 'shop': {
        if (row.id === 'skins') { go('skins', Math.max(0, SKINS.findIndex(item => item.id === p.skin))); return; }
        if (row.id === 'backgrounds') {
          go('backgrounds', Math.max(0, BACKGROUNDS.findIndex(item => item.id === p.background)));
          return;
        }
        const result = exchangePoints(p, row.id === 'all' ? 'all' : 1);
        if (result.ok) {
          commit(result.progress);
          flash(`+${result.coins}¤ za ${result.coins * POINTS_PER_COIN} p`);
        } else flash(`Treba ${POINTS_PER_COIN} poena.`);
        return;
      }
      case 'skins':
      case 'backgrounds': {
        const kind: ShopKind = screen === 'skins' ? 'skin' : 'background';
        const item = (kind === 'skin' ? SKINS : BACKGROUNDS)[index]!;
        const result = buyOrEquip(p, kind, item.id);
        if (result.outcome === 'bought') flash(`Kupljeno: ${item.name}`);
        else if (result.outcome === 'equipped') flash(`Postavljeno: ${item.name}`);
        else if (result.outcome === 'already-equipped') flash('Već u upotrebi.');
        else if (result.outcome === 'not-enough-coins') flash(`Treba ${item.price}¤, imaš ${p.coins}¤.`);
        if (result.progress !== p) commit(result.progress);
        return;
      }
      default:
        return;
    }
  }

  function back() {
    switch (screen) {
      case 'play': pause(); return;
      case 'skins': go('shop', 2); return;
      case 'backgrounds': go('shop', 3); return;
      case 'over': go('menu', 0); return;
      case 'menu': return;
      default: go('menu', menuIndex(screen));
    }
  }

  function act(action: PhoneAction) {
    if (screen === 'play') {
      const current = gameRef.current;
      if (action === 'select' || action === 'back') { pause(); return; }
      if (current) updateGame(turn(current, action as Direction));
      return;
    }
    if (screen === 'over') {
      if (action === 'select' || action === 'right') startGame();
      else if (action === 'back' || action === 'left') back();
      return;
    }
    const count = rows.length;
    if (action === 'up') setCursor(value => (value - 1 + count) % count);
    else if (action === 'down') setCursor(value => (value + 1) % count);
    else if (action === 'select' || action === 'right') selectRow(cursor);
    else back();
  }

  // Event listeners and the game loop call the handlers of the latest render.
  const scrollable = () => screen !== 'play' && screen !== 'over';
  const latest = useRef({ act, tick, pause, scrollable });
  latest.current = { act, tick, pause, scrollable };

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const action = KEY_ACTIONS[event.key];
      if (!action) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      // Enter/Space on the lobby link or another page control keeps its normal meaning.
      if ((action === 'select' || action === 'back') && target?.closest('a, button') && !target.closest('.phone')) return;
      event.preventDefault();
      latest.current.act(action);
    }
    function onVisibility() {
      if (document.hidden) latest.current.pause();
    }
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const playing = screen === 'play';
  const speed = tickMs(game?.level ?? progress.level);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => latest.current.tick(), speed);
    return () => window.clearInterval(id);
  }, [playing, speed]);

  useEffect(() => {
    if (!message) return;
    const id = window.setTimeout(() => setMessage(null), MESSAGE_MS);
    return () => window.clearTimeout(id);
  }, [message]);

  // The mouse wheel scrolls menu lists. Native listener: React wheel handlers are passive
  // and could not stop the page from scrolling under the phone.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let pending = 0;
    function onWheel(event: WheelEvent) {
      if (!latest.current.scrollable()) return;
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 400 : 1);
      pending = Math.sign(pending) === Math.sign(delta) ? pending + delta : delta;
      if (Math.abs(pending) < WHEEL_STEP_PX) return;
      latest.current.act(pending > 0 ? 'down' : 'up');
      pending = 0;
    }
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, []);

  // A game left unfinished (leaving the page) still banks its points.
  useEffect(() => () => {
    const current = gameRef.current;
    if (current?.status === 'playing' && current.score > 0) {
      saveProgress(browserStorage(), recordGame(progressRef.current, current.arenaId, current.score));
    }
  }, []);

  function onSwipeStart(event: PointerEvent) {
    if (playing) swipeStart.current = { x: event.clientX, y: event.clientY };
  }

  function onSwipeEnd(event: PointerEvent) {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || !playing) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN_PX) return;
    act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  }

  // ---- view ---------------------------------------------------------------------
  const background = screen === 'backgrounds' ? BACKGROUNDS[cursor] ?? equippedBackground : equippedBackground;
  const shownSkin = screen === 'skins' ? SKINS[cursor] ?? equippedSkin : equippedSkin;
  const titles: Partial<Record<ScreenId, string>> = {
    menu: 'Zmijica', level: 'Nivo', arena: 'Vrsta igre', shop: 'Prodavnica', skins: 'Skinovi',
    backgrounds: 'Pozadine', records: 'Rekordi', help: 'Uputstvo',
  };
  const wallet = `${progress.points} p · ${progress.coins}¤`;

  function leftLabel(): string {
    if (screen === 'records' || screen === 'help') return '';
    if (screen === 'skins' || screen === 'backgrounds') {
      const kind: ShopKind = screen === 'skins' ? 'skin' : 'background';
      const item = (kind === 'skin' ? SKINS : BACKGROUNDS)[cursor];
      if (!item) return '';
      const owned = (kind === 'skin' ? progress.ownedSkins : progress.ownedBackgrounds).includes(item.id);
      return owned ? 'Stavi' : 'Kupi';
    }
    return 'Izaberi';
  }

  function lcdContent() {
    if (screen === 'play' && game) {
      const bonusShare = game.bonus ? game.bonus.ticksLeft / BONUS_TICKS : 0;
      return <>
        <LcdCanvas scene={game} skin={equippedSkin} background={background}
          className={equippedSkin.kind === 'dots' && background.kind === 'lcd' ? 'lcd-board crisp' : 'lcd-board'}
          label={`Tabla: ${arena.name}, nivo ${game.level}, rezultat ${game.score}`} />
        <div className="lcd-status">
          <span data-testid="snake-score">{score4(game.score)}</span>
          {game.bonus && <span className="lcd-bonus-bar" aria-label="Buba nestaje">
            <span style={{ width: `${Math.round(bonusShare * 100)}%` }} />
          </span>}
        </div>
      </>;
    }
    if (screen === 'over' && finished) {
      return <>
        <LcdHeader title={finished.won ? 'Pobeda!' : 'Kraj igre!'} />
        <div className="lcd-text">
          <p>Rezultat <strong>{score4(finished.score)}</strong></p>
          <p>{finished.record && finished.score > 0 ? 'Novi rekord!' : `Rekord ${score4(finished.best)}`}</p>
          <p>+{finished.score} poena</p>
        </div>
        <SoftKeys left="Ponovo" right="Meni" onLeft={startGame} onRight={() => go('menu', 0)} />
      </>;
    }
    const showWallet = screen === 'shop' || screen === 'skins' || screen === 'backgrounds';
    return <>
      <LcdHeader title={titles[screen] ?? ''} right={screen === 'menu' ? String(cursor + 1) : undefined} />
      {(showWallet || message) && <div className="lcd-info">
        <span>{message ?? wallet}</span>
        {screen === 'skins' && <LcdCanvas scene={previewScene()} skin={shownSkin} background={background}
          className={shownSkin.kind === 'dots' && background.kind === 'lcd' ? 'lcd-preview crisp' : 'lcd-preview'} label={`Izgled skina ${shownSkin.name}`} />}
      </div>}
      <LcdList rows={rows} cursor={cursor} label={titles[screen] ?? ''}
        onPick={pickRow} />
      <SoftKeys left={leftLabel()} right={screen === 'menu' ? 'Lobi' : 'Nazad'}
        onLeft={() => selectRow(cursor)} onRight={() => (screen === 'menu' ? navigate('/') : back())} />
    </>;
  }

  /** Click or tap on a row. In the shop the first tap only previews the item. */
  function pickRow(index: number) {
    setCursor(index);
    if ((screen === 'skins' || screen === 'backgrounds') && index !== cursor) return;
    selectRow(index);
  }

  const best = progress.best[arena.id] ?? 0;
  const announcement = message
    ?? (screen === 'over' && finished ? `Kraj igre. Rezultat ${finished.score}.` : rows[cursor]?.label ?? '');

  return <div className="app-shell snake-page">
    <GameHeader title="ZMIJICA" subtitle="LCD // 9 NIVOA // 5 ARENA" />
    <dl className="snake-wallet" aria-label="Stanje">
      <div><dt>Poeni</dt><dd data-testid="snake-points">{progress.points}</dd></div>
      <div><dt>Novčići</dt><dd data-testid="snake-coins">{progress.coins}¤</dd></div>
      <div><dt>Rekord · {arena.name}</dt><dd>{best}</dd></div>
      {paused && <div><dt>Igra</dt><dd>pauza</dd></div>}
    </dl>
    <div ref={stageRef} className={playing ? 'snake-stage playing' : 'snake-stage'}
      onPointerDown={onSwipeStart} onPointerUp={onSwipeEnd} onPointerCancel={() => { swipeStart.current = null; }}>
      <Phone background={background} onAction={action => act(action)}>
        <div className="lcd-screen" data-screen={screen}>{lcdContent()}</div>
      </Phone>
    </div>
    <p className="snake-hint">
      Strelice / WASD / 2-4-6-8 za pravac · Enter ili 5 za izbor i pauzu · Esc ili C nazad · na telefonu prevuci
      prstom po ekranu.
    </p>
    <p className="sr-only" aria-live="polite">{announcement}</p>
  </div>;
}
