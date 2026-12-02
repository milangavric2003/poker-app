/**
 * Board drawing. The retro LCD draws 4×4 dots per cell; scene backgrounds draw
 * on a transparent board over the animated backdrop. Dot skins stay pixelated,
 * modern skins are smooth, shaded and animated.
 */
import { bonusCells, type Bonus, type Direction, type Point } from './engine';
import { rotate, type Background, type Bitmap, type ModernSkin, type SceneBackground, type Skin } from './cosmetics';

export const DOTS_PER_CELL = 4;
/** Canvas pixels per board cell; CSS scales the canvas down to the screen. */
export const CELL_PX = 32;
const DOT_PX = CELL_PX / DOTS_PER_CELL;
const DOT_FILL = DOT_PX - 2;

const WALL: Bitmap = ['##.#', '####', '.###', '####'];
const FOOD: Bitmap = ['.#..', '#.#.', '.#..', '....'];
const BONUS: readonly string[] = ['.#....#.', '..####..', '.#.##.#.', '#.####.#'];
const HEAD_TURNS: Record<Direction, number> = { right: 0, down: 1, left: 2, up: 3 };
const ANGLE: Record<Direction, number> = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

type Ctx = CanvasRenderingContext2D;

export interface Scene {
  readonly width: number;
  readonly height: number;
  readonly walls: ReadonlySet<string>;
  readonly snake: readonly Point[];
  readonly direction: Direction;
  readonly food: Point | null;
  readonly bonus: Bonus | null;
}

export function canvasSize(width: number, height: number) {
  return { width: width * CELL_PX, height: height * CELL_PX };
}

/** True when the picture changes over time and should be redrawn every frame. */
export function isAnimated(skin: Skin, background: Background): boolean {
  return skin.kind === 'modern' || background.kind === 'scene';
}

export function drawScene(ctx: Ctx, scene: Scene, skin: Skin, background: Background, timeMs = 0): void {
  const size = canvasSize(scene.width, scene.height);
  ctx.save();
  if (background.kind === 'lcd') {
    ctx.fillStyle = background.screen;
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.fillStyle = background.ghost;
    for (let y = 0; y < scene.height * DOTS_PER_CELL; y++) {
      for (let x = 0; x < scene.width * DOTS_PER_CELL; x++) drawDot(ctx, x, y);
    }
  } else {
    ctx.clearRect(0, 0, size.width, size.height);
  }

  const ink = background.ink;
  for (const cell of scene.walls) {
    const [x, y] = cell.split(',').map(Number) as [number, number];
    if (background.kind === 'lcd') { ctx.fillStyle = ink; drawBitmap(ctx, WALL, x, y); } else drawWall(ctx, background, x, y);
  }
  if (scene.food) {
    if (background.kind === 'lcd') { ctx.fillStyle = ink; drawBitmap(ctx, FOOD, scene.food.x, scene.food.y); }
    else drawOrb(ctx, scene.food, background.food, timeMs);
  }
  if (scene.bonus) {
    const [left] = bonusCells(scene.bonus, scene.width);
    if (background.kind === 'lcd') {
      ctx.fillStyle = ink;
      BONUS.forEach((row, dy) => [...row].forEach((dot, dx) => {
        if (dot === '#') drawDot(ctx, left!.x * DOTS_PER_CELL + dx, left!.y * DOTS_PER_CELL + dy);
      }));
    } else drawGem(ctx, left!, background.bonus, timeMs);
  }

  if (skin.kind === 'dots') {
    ctx.fillStyle = ink;
    scene.snake.forEach((part, index) => {
      const bitmap = index === 0 ? rotate(skin.head, HEAD_TURNS[scene.direction]) : skin.body[(index - 1) % skin.body.length]!;
      drawBitmap(ctx, bitmap, part.x, part.y);
    });
  } else {
    drawModernSnake(ctx, scene, skin, timeMs);
  }
  ctx.restore();
}

// ---- retro dots ---------------------------------------------------------------------
function drawBitmap(ctx: Ctx, bitmap: Bitmap, cellX: number, cellY: number) {
  bitmap.forEach((row, dy) => [...row].forEach((dot, dx) => {
    if (dot === '#') drawDot(ctx, cellX * DOTS_PER_CELL + dx, cellY * DOTS_PER_CELL + dy);
  }));
}

function drawDot(ctx: Ctx, dotX: number, dotY: number) {
  ctx.fillRect(dotX * DOT_PX + 1, dotY * DOT_PX + 1, DOT_FILL, DOT_FILL);
}

// ---- colour helpers -----------------------------------------------------------------
function rgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** Blend two `#rrggbb` colours; `amount` 0 gives `a`, 1 gives `b`. */
export function mix(a: string, b: string, amount: number, alpha = 1): string {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  const k = Math.min(1, Math.max(0, amount));
  return `rgba(${Math.round(r1 + (r2 - r1) * k)}, ${Math.round(g1 + (g2 - g1) * k)}, ${Math.round(b1 + (b2 - b1) * k)}, ${alpha})`;
}

const center = (p: Point) => ({ x: (p.x + 0.5) * CELL_PX, y: (p.y + 0.5) * CELL_PX });

// ---- modern walls, food and bonus -----------------------------------------------------
function drawWall(ctx: Ctx, theme: SceneBackground, x: number, y: number) {
  const px = x * CELL_PX, py = y * CELL_PX, s = CELL_PX;
  const { style, fill, edge } = theme.wall;
  ctx.save();
  switch (style) {
    case 'neon':
      ctx.fillStyle = fill;
      ctx.fillRect(px + 2, py + 2, s - 4, s - 4);
      ctx.strokeStyle = edge;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = edge;
      ctx.shadowBlur = 12;
      ctx.strokeRect(px + 4, py + 4, s - 8, s - 8);
      break;
    case 'stone': {
      const gradient = ctx.createLinearGradient(px, py, px, py + s);
      gradient.addColorStop(0, mix(fill, '#ffffff', 0.15));
      gradient.addColorStop(1, mix(fill, edge, 0.35));
      ctx.fillStyle = gradient;
      ctx.fillRect(px, py, s, s);
      ctx.strokeStyle = edge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py + s / 2); ctx.lineTo(px + s, py + s / 2);
      const shift = (x + y) % 2 ? s / 2 : s / 4;
      ctx.moveTo(px + shift, py); ctx.lineTo(px + shift, py + s / 2);
      ctx.moveTo(px + (shift + s / 2) % s, py + s / 2); ctx.lineTo(px + (shift + s / 2) % s, py + s);
      ctx.stroke();
      ctx.strokeRect(px + 1, py + 1, s - 2, s - 2);
      break;
    }
    case 'rock': {
      const c = { x: px + s / 2, y: py + s / 2 };
      const gradient = ctx.createRadialGradient(c.x - 5, c.y - 5, 2, c.x, c.y, s * 0.6);
      gradient.addColorStop(0, mix(fill, '#ffffff', 0.3));
      gradient.addColorStop(1, edge);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      for (let k = 0; k < 9; k++) {
        const angle = (k / 9) * Math.PI * 2;
        const radius = s * (0.44 + 0.07 * Math.sin(k * 2.7 + x * 1.3 + y * 0.7));
        ctx.lineTo(c.x + Math.cos(angle) * radius, c.y + Math.sin(angle) * radius);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath();
      ctx.arc(c.x + 5, c.y + 3, 4, 0, Math.PI * 2);
      ctx.arc(c.x - 6, c.y + 6, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'coral': {
      const gradient = ctx.createLinearGradient(px, py, px, py + s);
      gradient.addColorStop(0, mix(fill, '#ffffff', 0.25));
      gradient.addColorStop(1, edge);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.roundRect(px + 1, py + 1, s - 2, s - 2, 10);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 240, 230, 0.55)';
      for (const [dx, dy] of [[8, 9], [20, 7], [14, 18], [24, 22], [7, 24]] as const) {
        ctx.beginPath();
        ctx.arc(px + dx, py + dy, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'hedge': {
      ctx.fillStyle = edge;
      ctx.fillRect(px, py, s, s);
      for (const [dx, dy, r, k] of [[9, 10, 10, 0.1], [23, 9, 10, 0.25], [10, 23, 10, 0.2], [23, 23, 10, 0.05], [16, 16, 9, 0.35]] as const) {
        ctx.fillStyle = mix(fill, '#c8ff9a', k);
        ctx.beginPath();
        ctx.arc(px + dx, py + dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }
  ctx.restore();
}

function drawOrb(ctx: Ctx, at: Point, color: string, timeMs: number) {
  const c = center(at);
  const pulse = 1 + Math.sin(timeMs / 220) * 0.08;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  const gradient = ctx.createRadialGradient(c.x - 4, c.y - 4, 1, c.x, c.y, CELL_PX * 0.36 * pulse);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.45, color);
  gradient.addColorStop(1, mix(color, '#000000', 0.45));
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(c.x, c.y, CELL_PX * 0.32 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A faceted gem spanning both bonus cells. */
function drawGem(ctx: Ctx, left: Point, color: string, timeMs: number) {
  const cx = (left.x + 1) * CELL_PX, cy = (left.y + 0.5) * CELL_PX;
  const bob = Math.sin(timeMs / 260) * 2;
  const w = CELL_PX * 0.85, h = CELL_PX * 0.42;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.shadowColor = color;
  ctx.shadowBlur = 20;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-w * 0.55, -h * 0.25);
  ctx.lineTo(-w * 0.3, -h);
  ctx.lineTo(w * 0.3, -h);
  ctx.lineTo(w * 0.55, -h * 0.25);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-w * 0.55, -h * 0.25); ctx.lineTo(w * 0.55, -h * 0.25);
  ctx.moveTo(-w * 0.15, -h); ctx.lineTo(-w * 0.25, -h * 0.25); ctx.lineTo(0, h);
  ctx.moveTo(w * 0.15, -h); ctx.lineTo(w * 0.25, -h * 0.25); ctx.lineTo(0, h);
  ctx.stroke();
  const sparkle = (Math.sin(timeMs / 180) + 1) / 2;
  ctx.fillStyle = `rgba(255, 255, 255, ${0.4 + sparkle * 0.6})`;
  ctx.beginPath();
  ctx.arc(-w * 0.28, -h * 0.62, 2 + sparkle * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---- modern snake -------------------------------------------------------------------
function drawModernSnake(ctx: Ctx, scene: Scene, skin: ModernSkin, timeMs: number) {
  const { snake } = scene;
  const count = snake.length;
  if (count === 0) return;
  const centers = snake.map(center);
  const share = (i: number) => (count > 1 ? i / (count - 1) : 0);
  const sizeAt = (i: number) => CELL_PX * (i === 0 ? 0.84 : 0.76 - 0.3 * share(i));
  const colorAt = (i: number) => mix(skin.body[0], skin.body[1], share(i), skin.alpha);
  const joined = (i: number) => {
    const a = snake[i]!, b = snake[i - 1]!;
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Pass 1: outline (with glow), pass 2: body colour. Tail first so the neck is on top.
  for (const pass of ['outline', 'fill'] as const) {
    if (pass === 'outline' && skin.glow) {
      ctx.shadowColor = skin.glow;
      ctx.shadowBlur = 16;
    } else {
      ctx.shadowBlur = 0;
    }
    for (let i = count - 1; i >= 1; i--) {
      const width = sizeAt(i) + (pass === 'outline' ? 4 : 0);
      const color = pass === 'outline' ? skin.outline : colorAt(i);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = width;
      if (joined(i)) {
        ctx.beginPath();
        ctx.moveTo(centers[i]!.x, centers[i]!.y);
        ctx.lineTo(centers[i - 1]!.x, centers[i - 1]!.y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(centers[i]!.x, centers[i]!.y, width / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.shadowBlur = 0;

  for (let i = 1; i < count; i++) drawPattern(ctx, skin, centers[i]!, sizeAt(i), segmentAngle(snake, i), i, timeMs);
  drawHead(ctx, skin, centers[0]!, sizeAt(0), ANGLE[scene.direction], timeMs);
  ctx.restore();
}

function segmentAngle(snake: readonly Point[], i: number): number {
  const a = snake[i]!, b = snake[i - 1]!;
  const dx = Math.sign(b.x - a.x) * (Math.abs(b.x - a.x) > 1 ? -1 : 1);
  const dy = Math.sign(b.y - a.y) * (Math.abs(b.y - a.y) > 1 ? -1 : 1);
  return Math.atan2(dy, dx);
}

function drawPattern(ctx: Ctx, skin: ModernSkin, c: { x: number; y: number }, size: number, angle: number,
  index: number, timeMs: number) {
  const r = size / 2;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(angle);
  switch (skin.pattern) {
    case 'core':
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = r * 0.45;
      ctx.beginPath();
      ctx.moveTo(-CELL_PX / 2, 0);
      ctx.lineTo(CELL_PX / 2, 0);
      ctx.stroke();
      break;
    case 'scales':
      ctx.strokeStyle = mix(skin.body[1], skin.outline, 0.5, 0.8);
      ctx.lineWidth = 2;
      for (const offset of [-r * 0.45, r * 0.45]) {
        ctx.beginPath();
        ctx.arc(-r * 0.2, offset, r * 0.42, -Math.PI / 2.4, Math.PI / 2.4);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(240, 220, 140, 0.55)';
      ctx.fillRect(-r * 0.5, -1.5, r, 3);
      break;
    case 'bands':
      ctx.fillStyle = skin.outline;
      ctx.fillRect(-2, -r, 4, r * 2);
      if (index % 3 === 0) {
        ctx.shadowColor = '#4dd2ff';
        ctx.shadowBlur = 8;
        ctx.fillStyle = `rgba(77, 210, 255, ${0.6 + 0.4 * Math.sin(timeMs / 200 + index)})`;
        ctx.beginPath();
        ctx.arc(r * 0.45, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'flame': {
      const flicker = 0.6 + 0.4 * Math.sin(timeMs / 90 + index * 1.7);
      ctx.fillStyle = `rgba(255, 236, 120, ${0.55 * flicker})`;
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, -r * 0.2);
      ctx.quadraticCurveTo(0, -r * (1.1 + flicker * 0.5), r * 0.6, -r * 0.2);
      ctx.quadraticCurveTo(0, r * 0.4, -r * 0.6, -r * 0.2);
      ctx.fill();
      break;
    }
    case 'facets': {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, 0); ctx.lineTo(0, -r * 0.7); ctx.lineTo(r * 0.7, 0); ctx.lineTo(0, r * 0.7); ctx.closePath();
      ctx.moveTo(-r * 0.7, 0); ctx.lineTo(r * 0.7, 0);
      ctx.stroke();
      const sparkle = Math.max(0, Math.sin(timeMs / 300 + index * 2.1));
      if (sparkle > 0.85) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-r * 0.25, -r * 0.3, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'shine': {
      const gleam = (Math.sin(timeMs / 400 - index * 0.5) + 1) / 2;
      ctx.fillStyle = `rgba(255, 255, 255, ${0.2 + gleam * 0.45})`;
      ctx.beginPath();
      ctx.ellipse(-r * 0.15, -r * 0.4, r * 0.55, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function drawHead(ctx: Ctx, skin: ModernSkin, c: { x: number; y: number }, size: number, angle: number, timeMs: number) {
  const r = size / 2;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(angle);

  // Forked tongue flicks out now and then.
  if (Math.sin(timeMs / 280) > 0.55) {
    ctx.strokeStyle = '#e8364f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r * 0.9, 0); ctx.lineTo(r * 1.45, 0);
    ctx.lineTo(r * 1.7, -r * 0.2);
    ctx.moveTo(r * 1.45, 0); ctx.lineTo(r * 1.7, r * 0.2);
    ctx.stroke();
  }
  if (skin.horns) {
    ctx.fillStyle = '#eadcae';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, side * r * 0.55);
      ctx.lineTo(-r * 1.25, side * r * 1.05);
      ctx.lineTo(-r * 0.55, side * r * 0.25);
      ctx.fill();
    }
  }
  if (skin.glow) {
    ctx.shadowColor = skin.glow;
    ctx.shadowBlur = 16;
  }
  ctx.fillStyle = skin.outline;
  ctx.beginPath();
  ctx.ellipse(r * 0.08, 0, r * 1.08 + 2, r * 0.9 + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  const head = ctx.createRadialGradient(r * 0.2, -r * 0.35, 1, 0, 0, r * 1.1);
  head.addColorStop(0, mix(skin.head, '#ffffff', 0.35, skin.alpha));
  head.addColorStop(1, mix(skin.head, skin.body[1], 0.45, skin.alpha));
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.ellipse(r * 0.08, 0, r * 1.08, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();

  if (skin.eyes === 'visor') {
    ctx.fillStyle = '#1b2027';
    ctx.beginPath();
    ctx.roundRect(r * 0.2, -r * 0.55, r * 0.5, r * 1.1, 3);
    ctx.fill();
    ctx.shadowColor = '#ff3b3b';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ff3b3b';
    const scan = Math.sin(timeMs / 350) * r * 0.35;
    ctx.beginPath();
    ctx.arc(r * 0.45, scan, r * 0.17, 0, Math.PI * 2);
    ctx.fill();
  } else {
    for (const side of [-1, 1]) {
      ctx.fillStyle = skin.eyes === 'slit' ? '#ffd33d' : '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.42, side * r * 0.42, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      if (skin.eyes === 'slit') ctx.ellipse(r * 0.48, side * r * 0.42, r * 0.06, r * 0.2, 0, 0, Math.PI * 2);
      else ctx.arc(r * 0.5, side * r * 0.42, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(r * 0.38, side * r * 0.42 - r * 0.09, r * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** A short snake for the shop preview. */
export function previewScene(): Scene {
  const snake = [6, 5, 4, 3, 2, 1].map(x => ({ x, y: 1 }));
  return { width: 9, height: 3, walls: new Set(), snake, direction: 'right', food: { x: 8, y: 1 }, bonus: null };
}
