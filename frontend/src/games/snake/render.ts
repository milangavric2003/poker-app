/** Canvas drawing in an LCD dot-matrix style: each board cell is 4×4 dots. */
import { bonusCells, type Bonus, type Direction, type Point } from './engine';
import { rotate, type Background, type Bitmap, type Skin } from './cosmetics';

export const DOTS_PER_CELL = 4;
/** Canvas pixels per dot; each dot leaves a 1 px gap like a real LCD. */
export const PIXELS_PER_DOT = 4;

const WALL: Bitmap = ['##.#', '####', '.###', '####'];
const FOOD: Bitmap = ['.#..', '#.#.', '.#..', '....'];
const BONUS: readonly string[] = ['.#....#.', '..####..', '.#.##.#.', '#.####.#'];
const HEAD_TURNS: Record<Direction, number> = { right: 0, down: 1, left: 2, up: 3 };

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
  return { width: width * DOTS_PER_CELL * PIXELS_PER_DOT, height: height * DOTS_PER_CELL * PIXELS_PER_DOT };
}

export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene, skin: Skin, background: Background): void {
  const size = canvasSize(scene.width, scene.height);
  ctx.fillStyle = background.screen;
  ctx.fillRect(0, 0, size.width, size.height);
  drawGhost(ctx, scene, background);

  ctx.fillStyle = background.ink;
  for (const cell of scene.walls) {
    const [x, y] = cell.split(',').map(Number);
    drawBitmap(ctx, WALL, x!, y!);
  }
  if (scene.food) drawBitmap(ctx, FOOD, scene.food.x, scene.food.y);
  if (scene.bonus) {
    const [left] = bonusCells(scene.bonus, scene.width);
    BONUS.forEach((row, dy) => [...row].forEach((dot, dx) => {
      if (dot === '#') drawDot(ctx, left!.x * DOTS_PER_CELL + dx, left!.y * DOTS_PER_CELL + dy);
    }));
  }
  scene.snake.forEach((part, index) => {
    const bitmap = index === 0
      ? rotate(skin.head, HEAD_TURNS[scene.direction])
      : skin.body[(index - 1) % skin.body.length]!;
    drawBitmap(ctx, bitmap, part.x, part.y);
  });
}

function drawGhost(ctx: CanvasRenderingContext2D, scene: Scene, background: Background) {
  ctx.fillStyle = background.ghost;
  const dotsX = scene.width * DOTS_PER_CELL;
  const dotsY = scene.height * DOTS_PER_CELL;
  for (let y = 0; y < dotsY; y++) {
    for (let x = 0; x < dotsX; x++) {
      const visible = background.pattern === 'none'
        || (background.pattern === 'dots' && x % 4 === 1 && y % 4 === 1)
        || (background.pattern === 'grid' && (x % 4 === 0 || y % 4 === 0));
      if (visible) drawDot(ctx, x, y);
    }
  }
}

function drawBitmap(ctx: CanvasRenderingContext2D, bitmap: Bitmap, cellX: number, cellY: number) {
  bitmap.forEach((row, dy) => [...row].forEach((dot, dx) => {
    if (dot === '#') drawDot(ctx, cellX * DOTS_PER_CELL + dx, cellY * DOTS_PER_CELL + dy);
  }));
}

function drawDot(ctx: CanvasRenderingContext2D, dotX: number, dotY: number) {
  ctx.fillRect(dotX * PIXELS_PER_DOT, dotY * PIXELS_PER_DOT, PIXELS_PER_DOT - 1, PIXELS_PER_DOT - 1);
}

/** A short snake for the shop preview. */
export function previewScene(): Scene {
  const snake = [6, 5, 4, 3, 2, 1].map(x => ({ x, y: 1 }));
  return { width: 9, height: 3, walls: new Set(), snake, direction: 'right', food: { x: 8, y: 1 }, bonus: null };
}
