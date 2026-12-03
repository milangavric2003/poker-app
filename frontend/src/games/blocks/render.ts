/** Canvas drawing: glossy blocks on a dark glass well. */
import { COLS, HIDDEN_ROWS, VISIBLE_ROWS, activeCells, ghostPiece, type BlocksState, type BoardCell } from './engine';
import { pieceCells, type PieceType } from './pieces';

export const CELL_PX = 32;
export const BOARD_WIDTH = COLS * CELL_PX;
export const BOARD_HEIGHT = VISIBLE_ROWS * CELL_PX;
export const FLASH_MS = 320;

type Ctx = CanvasRenderingContext2D;

/** Our own palette, one colour per shape. */
export const PIECE_COLORS: Record<PieceType | 'garbage', string> = {
  I: '#ff6b6b', O: '#ffd166', T: '#06d6a0', S: '#4cc9f0', Z: '#9b5de5', J: '#f15bb5', L: '#ff9f1c',
  garbage: '#5c677d',
};

/** Lighten (amount > 0) or darken (amount < 0) a `#rrggbb` colour. */
export function shade(hex: string, amount: number, alpha = 1): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const c = (value >> shift) & 255;
    return Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount));
  };
  return `rgba(${channel(16)}, ${channel(8)}, ${channel(0)}, ${alpha})`;
}

export function drawBlock(ctx: Ctx, px: number, py: number, size: number, color: string, alpha = 1) {
  const inset = Math.max(1, size * 0.05);
  const radius = size * 0.16;
  const x = px + inset, y = py + inset, s = size - inset * 2;
  const body = ctx.createLinearGradient(x, y, x, y + s);
  body.addColorStop(0, shade(color, 0.28, alpha));
  body.addColorStop(1, shade(color, -0.22, alpha));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(x, y, s, s, radius);
  ctx.fill();
  ctx.fillStyle = `rgba(255, 255, 255, ${0.32 * alpha})`;
  ctx.beginPath();
  ctx.roundRect(x + s * 0.12, y + s * 0.08, s * 0.76, s * 0.2, radius * 0.6);
  ctx.fill();
  ctx.strokeStyle = shade(color, -0.45, alpha);
  ctx.lineWidth = Math.max(1, size * 0.04);
  ctx.beginPath();
  ctx.roundRect(x, y, s, s, radius);
  ctx.stroke();
}

function drawGhostBlock(ctx: Ctx, px: number, py: number, color: string) {
  const inset = 3;
  ctx.fillStyle = shade(color, 0, 0.12);
  ctx.strokeStyle = shade(color, 0.2, 0.7);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(px + inset, py + inset, CELL_PX - inset * 2, CELL_PX - inset * 2, 5);
  ctx.fill();
  ctx.stroke();
}

export interface Flash {
  /** Visible row indices (0 = top of the visible field). */
  readonly rows: readonly number[];
  readonly startedAt: number;
}

export interface BoardOptions {
  readonly ghost: boolean;
  readonly flashes: readonly Flash[];
  readonly now: number;
}

const toScreenY = (boardY: number) => (boardY - HIDDEN_ROWS) * CELL_PX;

export function drawBoard(ctx: Ctx, state: BlocksState | null, options: BoardOptions): void {
  const background = ctx.createLinearGradient(0, 0, 0, BOARD_HEIGHT);
  background.addColorStop(0, '#111a2e');
  background.addColorStop(1, '#080c17');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

  // Faint column under the falling piece helps aiming.
  const active = state ? activeCells(state) : [];
  if (state?.active && active.length) {
    const xs = active.map(cell => cell.x);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.fillRect(Math.min(...xs) * CELL_PX, 0, (Math.max(...xs) - Math.min(...xs) + 1) * CELL_PX, BOARD_HEIGHT);
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < COLS; x++) { ctx.moveTo(x * CELL_PX + 0.5, 0); ctx.lineTo(x * CELL_PX + 0.5, BOARD_HEIGHT); }
  for (let y = 1; y < VISIBLE_ROWS; y++) { ctx.moveTo(0, y * CELL_PX + 0.5); ctx.lineTo(BOARD_WIDTH, y * CELL_PX + 0.5); }
  ctx.stroke();
  if (!state) return;

  // Warn when the stack gets close to the top.
  const danger = state.board.slice(HIDDEN_ROWS, HIDDEN_ROWS + 4).some(row => row.some(cell => cell !== null));
  if (danger && state.status === 'playing') {
    const pulse = 0.18 + 0.12 * Math.sin(options.now / 160);
    const warn = ctx.createLinearGradient(0, 0, 0, CELL_PX * 5);
    warn.addColorStop(0, `rgba(255, 70, 90, ${pulse})`);
    warn.addColorStop(1, 'rgba(255, 70, 90, 0)');
    ctx.fillStyle = warn;
    ctx.fillRect(0, 0, BOARD_WIDTH, CELL_PX * 5);
  }

  state.board.forEach((row: readonly BoardCell[], y) => row.forEach((cell, x) => {
    if (cell && y >= HIDDEN_ROWS) drawBlock(ctx, x * CELL_PX, toScreenY(y), CELL_PX, PIECE_COLORS[cell]);
  }));

  if (state.active) {
    const color = PIECE_COLORS[state.active.type];
    if (options.ghost) {
      const ghost = ghostPiece(state)!;
      if (ghost.y !== state.active.y) {
        for (const cell of pieceCells(ghost.type, ghost.rotation, ghost.x, ghost.y)) {
          if (cell.y >= HIDDEN_ROWS) drawGhostBlock(ctx, cell.x * CELL_PX, toScreenY(cell.y), color);
        }
      }
    }
    ctx.save();
    ctx.shadowColor = shade(color, 0.1, 0.8);
    ctx.shadowBlur = 14;
    for (const cell of active) if (cell.y >= HIDDEN_ROWS) drawBlock(ctx, cell.x * CELL_PX, toScreenY(cell.y), CELL_PX, color);
    ctx.restore();
  }

  for (const flash of options.flashes) {
    const progress = (options.now - flash.startedAt) / FLASH_MS;
    if (progress < 0 || progress >= 1) continue;
    for (const row of flash.rows) {
      const grow = progress * CELL_PX * 0.6;
      ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * (1 - progress)})`;
      ctx.fillRect(0, row * CELL_PX - grow / 2, BOARD_WIDTH, CELL_PX + grow);
    }
  }

  if (state.status !== 'playing') {
    ctx.fillStyle = 'rgba(5, 8, 16, 0.45)';
    ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
  }
}

/** A piece centred in a small preview canvas (hold and next). */
export function drawPreview(ctx: Ctx, type: PieceType | null, width: number, height: number, dimmed = false): void {
  ctx.clearRect(0, 0, width, height);
  if (!type) return;
  const cells = pieceCells(type, 0, 0, 0);
  const size = Math.min(width / 4.4, height / 2.6);
  const xs = cells.map(cell => cell.x), ys = cells.map(cell => cell.y);
  const w = (Math.max(...xs) - Math.min(...xs) + 1) * size;
  const h = (Math.max(...ys) - Math.min(...ys) + 1) * size;
  const offsetX = (width - w) / 2 - Math.min(...xs) * size;
  const offsetY = (height - h) / 2 - Math.min(...ys) * size;
  for (const cell of cells) {
    drawBlock(ctx, offsetX + cell.x * size, offsetY + cell.y * size, size, PIECE_COLORS[type], dimmed ? 0.35 : 1);
  }
}
