/** Presentational pieces: the phone shell, keypad and LCD widgets. */
import { useEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import type { Background, Skin } from './cosmetics';
import { canvasSize, drawScene, type Scene } from './render';

export type PhoneAction = 'up' | 'down' | 'left' | 'right' | 'select' | 'back';

/** Keep focus where it is when a phone key is clicked or tapped. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

export function Phone({ background, children, onAction }: {
  background: Background;
  children: ReactNode;
  onAction: (action: PhoneAction) => void;
}) {
  const palette = {
    '--lcd-screen': background.screen, '--lcd-ink': background.ink, '--lcd-ghost': background.ghost,
  } as CSSProperties;
  const key = (action: PhoneAction | null, main: string, sub: string, label?: string) => action
    ? <button type="button" className="phone-key" tabIndex={-1} aria-label={label}
      onMouseDown={keepFocus} onClick={() => onAction(action)}>
      <span className="phone-key-main">{main}</span><span className="phone-key-sub">{sub}</span>
    </button>
    : <span className="phone-key phone-key-idle" aria-hidden="true">
      <span className="phone-key-main">{main}</span><span className="phone-key-sub">{sub}</span>
    </span>;

  return <div className="phone" aria-label="Telefon sa igrom Zmijica">
    <div className="phone-top" aria-hidden="true">
      <span className="phone-speaker" />
      <span className="phone-brand">RETRO GAMES</span>
    </div>
    <div className="phone-bezel">
      <div className="lcd" style={palette}>{children}</div>
    </div>
    <div className="phone-nav">
      <button type="button" className="phone-soft" tabIndex={-1} aria-label="Leva soft tipka (izaberi)"
        onMouseDown={keepFocus} onClick={() => onAction('select')}><span /></button>
      <div className="phone-rocker">
        <button type="button" tabIndex={-1} aria-label="Navigacija gore" onMouseDown={keepFocus}
          onClick={() => onAction('up')}>▲</button>
        <button type="button" tabIndex={-1} aria-label="Navigacija dole" onMouseDown={keepFocus}
          onClick={() => onAction('down')}>▼</button>
      </div>
      <button type="button" className="phone-soft phone-soft-c" tabIndex={-1} aria-label="Taster C (nazad)"
        onMouseDown={keepFocus} onClick={() => onAction('back')}>C</button>
    </div>
    <div className="phone-keypad">
      {key(null, '1', '·')}
      {key('up', '2', '▲', 'Gore (2)')}
      {key(null, '3', 'def')}
      {key('left', '4', '◀', 'Levo (4)')}
      {key('select', '5', 'OK', 'Izaberi (5)')}
      {key('right', '6', '▶', 'Desno (6)')}
      {key(null, '7', 'pqrs')}
      {key('down', '8', '▼', 'Dole (8)')}
      {key(null, '9', 'wxyz')}
      {key(null, '*', '+')}
      {key(null, '0', '␣')}
      {key(null, '#', '⇧')}
    </div>
  </div>;
}

export function LcdHeader({ title, right }: { title: string; right?: string | undefined }) {
  return <div className="lcd-header"><span>{title}</span>{right && <span>{right}</span>}</div>;
}

export interface LcdRow {
  readonly id: string;
  readonly label: string;
  readonly detail?: string | undefined;
}

export const VISIBLE_ROWS = 3;

/** A scrolling list with the selected row inverted, like an old phone menu. */
export function LcdList({ rows, cursor, label, onPick }: {
  rows: readonly LcdRow[];
  cursor: number;
  label: string;
  onPick: (index: number) => void;
}) {
  const first = Math.min(Math.max(0, cursor - VISIBLE_ROWS + 1), Math.max(0, rows.length - VISIBLE_ROWS));
  const visible = rows.slice(first, first + VISIBLE_ROWS);
  const thumb = rows.length > 1 ? (cursor / (rows.length - 1)) * 100 : 0;
  return <div className="lcd-list-wrap">
    <ul className="lcd-list" aria-label={label}>
      {visible.map((row, offset) => {
        const index = first + offset;
        return <li key={row.id}>
          <button type="button" tabIndex={-1} className={index === cursor ? 'lcd-row selected' : 'lcd-row'}
            aria-current={index === cursor ? 'true' : undefined} onMouseDown={keepFocus} onClick={() => onPick(index)}>
            <span>{row.label}</span>{row.detail && <span className="lcd-detail">{row.detail}</span>}
          </button>
        </li>;
      })}
    </ul>
    {rows.length > VISIBLE_ROWS && <div className="lcd-scroll" aria-hidden="true">
      <span style={{ top: `${thumb}%`, transform: `translateY(-${thumb}%)` }} />
    </div>}
  </div>;
}

export function SoftKeys({ left, right, onLeft, onRight }: {
  left: string; right: string; onLeft: () => void; onRight: () => void;
}) {
  return <div className="lcd-softkeys">
    <button type="button" tabIndex={-1} onMouseDown={keepFocus} onClick={onLeft}>{left}</button>
    <button type="button" tabIndex={-1} onMouseDown={keepFocus} onClick={onRight}>{right}</button>
  </div>;
}

export function LcdCanvas({ scene, skin, background, className, label }: {
  scene: Scene; skin: Skin; background: Background; className: string; label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const size = canvasSize(scene.width, scene.height);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawScene(ctx, scene, skin, background);
  }, [scene, skin, background]);
  return <canvas ref={ref} className={className} width={size.width} height={size.height} role="img"
    aria-label={label} />;
}
