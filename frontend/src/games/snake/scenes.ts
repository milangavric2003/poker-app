/**
 * Animated, procedurally drawn worlds behind the board. Everything is drawn
 * with canvas paths and gradients (no image files), seeded so a scene looks the
 * same in every frame and only the animated parts move.
 */
import type { SceneId } from './cosmetics';

type Ctx = CanvasRenderingContext2D;

/** Internal size of the backdrop canvas; CSS stretches it over the whole LCD. */
export const BACKDROP_WIDTH = 640;
export const BACKDROP_HEIGHT = 440;

/** Small deterministic PRNG (mulberry32). */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function vertical(ctx: Ctx, y0: number, y1: number, stops: readonly (readonly [number, string])[]) {
  const gradient = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  return gradient;
}

function glowDot(ctx: Ctx, x: number, y: number, radius: number, color: string, alpha: number) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = 1;
}

function stars(ctx: Ctx, w: number, h: number, t: number, count: number, seed: number, maxSize = 1.8) {
  const random = seeded(seed);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < count; i++) {
    const x = random() * w;
    const y = random() * h;
    const size = 0.5 + random() * maxSize;
    const phase = random() * 6.28;
    ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t / (700 + random() * 900) + phase));
    ctx.fillRect(x, y, size, size);
  }
  ctx.globalAlpha = 1;
}

// ---- Neon grad (futuristic) -------------------------------------------------------
function neonCity(ctx: Ctx, w: number, h: number, t: number) {
  const horizon = h * 0.58;
  ctx.fillStyle = vertical(ctx, 0, horizon, [[0, '#0d0026'], [0.6, '#3a0b5c'], [1, '#ff3fa4']]);
  ctx.fillRect(0, 0, w, horizon);
  stars(ctx, w, horizon * 0.6, t, 50, 7, 1.2);

  // Striped sun on the horizon.
  const sunX = w / 2, sunY = horizon, sunR = h * 0.22;
  ctx.save();
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, Math.PI, 0);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = vertical(ctx, sunY - sunR, sunY, [[0, '#ffe66d'], [1, '#ff2bd6']]);
  ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR);
  ctx.fillStyle = '#5a0f6e';
  for (let k = 0; k < 6; k++) ctx.fillRect(sunX - sunR, sunY - sunR * 0.5 + k * sunR * 0.09, sunR * 2, 1 + k * 0.9);
  ctx.restore();

  // Skyline with flickering windows.
  const random = seeded(11);
  for (let x = -6; x < w;) {
    const width = 20 + random() * 36;
    // Lower buildings in the middle leave the sun visible.
    const fromCenter = Math.min(1, Math.abs(x + width / 2 - w / 2) / (w / 2));
    const height = h * (0.08 + random() * 0.24) * (0.3 + 0.7 * fromCenter);
    ctx.fillStyle = '#12032b';
    ctx.fillRect(x, horizon - height, width - 3, height);
    for (let wy = horizon - height + 6; wy < horizon - 4; wy += 9) {
      for (let wx = x + 4; wx < x + width - 7; wx += 7) {
        if (random() > 0.62) {
          ctx.fillStyle = random() > 0.5 ? '#2ef2ff' : '#ff6ad5';
          ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(t / 1300 + wx * 0.7 + wy));
          ctx.fillRect(wx, wy, 3, 4);
        }
      }
    }
    ctx.globalAlpha = 1;
    x += width;
  }

  // Moving perspective grid floor.
  ctx.fillStyle = vertical(ctx, horizon, h, [[0, '#24063f'], [1, '#07021a']]);
  ctx.fillRect(0, horizon, w, h - horizon);
  ctx.save();
  ctx.strokeStyle = '#ff2bd6';
  ctx.shadowColor = '#ff2bd6';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 1.5;
  const offset = (t / 1600) % 1;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const p = (i + offset) / 10;
    const y = horizon + (h - horizon) * p * p;
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  for (let i = -12; i <= 12; i++) {
    ctx.moveTo(w / 2 + i * w * 0.02, horizon);
    ctx.lineTo(w / 2 + i * w * 0.14, h);
  }
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 120, 230, 0.8)';
  ctx.fillRect(0, horizon - 1, w, 2);
}

// ---- Srednji vek (medieval) --------------------------------------------------------
function castle(ctx: Ctx, w: number, h: number, t: number) {
  const ground = h * 0.74;
  ctx.fillStyle = vertical(ctx, 0, ground, [[0, '#0f1533'], [0.65, '#3b2c52'], [1, '#8a5440']]);
  ctx.fillRect(0, 0, w, ground);
  stars(ctx, w, h * 0.45, t, 45, 3, 1.2);
  glowDot(ctx, w * 0.82, h * 0.17, h * 0.2, 'rgba(255, 240, 200, 0.35)', 1);
  ctx.fillStyle = '#f4ecd0';
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.17, h * 0.06, 0, Math.PI * 2);
  ctx.fill();

  // Distant hills.
  ctx.fillStyle = '#271e38';
  ctx.beginPath();
  ctx.moveTo(0, ground);
  for (let x = 0; x <= w; x += 20) ctx.lineTo(x, ground - 30 - Math.sin(x / 70) * 18 - Math.sin(x / 23) * 5);
  ctx.lineTo(w, ground);
  ctx.fill();

  // Castle silhouette: wall, towers with crenellations, roofs and flags.
  const stone = '#17121f';
  const merlons = (x: number, y: number, width: number) => {
    for (let mx = x; mx < x + width - 4; mx += 12) ctx.fillRect(mx, y - 8, 7, 8);
  };
  ctx.fillStyle = stone;
  const wallTop = ground - h * 0.16;
  ctx.fillRect(w * 0.2, wallTop, w * 0.6, ground - wallTop);
  merlons(w * 0.2, wallTop, w * 0.6);
  const towers: Array<[number, number, number]> = [[0.2, 38, 0.32], [0.38, 32, 0.38], [0.62, 32, 0.38], [0.8, 38, 0.32]];
  for (const [fx, width, height] of [...towers, [0.5, 70, 0.5] as [number, number, number]]) {
    const x = w * fx - width / 2;
    const top = ground - h * height;
    ctx.fillStyle = stone;
    ctx.fillRect(x, top, width, ground - top);
    merlons(x, top, width);
    ctx.fillStyle = '#2b1f36';
    ctx.beginPath();
    ctx.moveTo(x - 4, top - 8);
    ctx.lineTo(x + width / 2, top - 8 - width * 0.9);
    ctx.lineTo(x + width + 4, top - 8);
    ctx.fill();
    // Flag waving on the roof tip.
    const tipX = x + width / 2, tipY = top - 8 - width * 0.9;
    ctx.fillStyle = '#5b4a3a';
    ctx.fillRect(tipX - 1, tipY - 16, 2, 16);
    ctx.fillStyle = '#b3263c';
    ctx.beginPath();
    ctx.moveTo(tipX + 1, tipY - 16);
    const wave = Math.sin(t / 260 + fx * 9) * 3;
    ctx.quadraticCurveTo(tipX + 8, tipY - 16 + wave, tipX + 15, tipY - 13 + wave);
    ctx.lineTo(tipX + 1, tipY - 9);
    ctx.fill();
    // Warm windows.
    ctx.fillStyle = '#ffb347';
    ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t / 180 + fx * 13);
    for (let wy = top + 16; wy < ground - 30; wy += 30) {
      ctx.beginPath();
      ctx.roundRect(x + width / 2 - 3, wy, 6, 10, [3, 3, 0, 0]);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#0a070d';
  ctx.beginPath();
  ctx.roundRect(w * 0.5 - 14, ground - 34, 28, 34, [14, 14, 0, 0]);
  ctx.fill();

  // Cobblestone yard.
  ctx.fillStyle = '#2b241f';
  ctx.fillRect(0, ground, w, h - ground);
  const random = seeded(5);
  for (let y = ground + 6; y < h + 8; y += 12) {
    for (let x = (y / 12) % 2 ? 0 : 10; x < w; x += 22) {
      ctx.fillStyle = random() > 0.5 ? '#3d342c' : '#352d26';
      ctx.beginPath();
      ctx.ellipse(x + random() * 3, y, 9, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Torches with flickering flames.
  for (const fx of [0.07, 0.93]) {
    const x = w * fx, y = h * 0.56;
    ctx.fillStyle = '#4a3424';
    ctx.fillRect(x - 3, y, 6, h * 0.2);
    const flicker = 1 + Math.sin(t / 70 + fx * 10) * 0.12 + Math.sin(t / 37) * 0.06;
    glowDot(ctx, x, y - 6, 60 * flicker, 'rgba(255, 150, 40, 0.45)', 1);
    for (const [color, scale] of [['#ff6a00', 1], ['#ffd34d', 0.6]] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - 26 * scale * flicker);
      ctx.quadraticCurveTo(x + 9 * scale, y - 6, x, y + 2);
      ctx.quadraticCurveTo(x - 9 * scale, y - 6, x, y - 26 * scale * flicker);
      ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(8, 5, 16, 0.18)';
  ctx.fillRect(0, 0, w, h);
}

// ---- Svemir (space) ----------------------------------------------------------------
function space(ctx: Ctx, w: number, h: number, t: number) {
  ctx.fillStyle = '#04050d';
  ctx.fillRect(0, 0, w, h);
  const drift = Math.sin(t / 9000) * 14;
  ctx.globalCompositeOperation = 'lighter';
  glowDot(ctx, w * 0.7 + drift, h * 0.38, h * 0.62, 'rgba(150, 60, 220, 0.38)', 1);
  glowDot(ctx, w * 0.28 - drift, h * 0.72, h * 0.52, 'rgba(40, 170, 200, 0.28)', 1);
  glowDot(ctx, w * 0.52, h * 0.08 + drift, h * 0.4, 'rgba(255, 90, 160, 0.16)', 1);
  ctx.globalCompositeOperation = 'source-over';
  stars(ctx, w, h, t, 170, 21, 1.8);

  // Ringed planet.
  const px = w * 0.17, py = h * 0.27, pr = h * 0.13;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-0.35);
  ctx.strokeStyle = 'rgba(232, 195, 154, 0.75)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(0, 0, pr * 1.9, pr * 0.42, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  const planet = ctx.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr);
  planet.addColorStop(0, '#ffc98a');
  planet.addColorStop(0.6, '#b4532a');
  planet.addColorStop(1, '#2a0f08');
  ctx.fillStyle = planet;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-0.35);
  ctx.strokeStyle = 'rgba(232, 195, 154, 0.85)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(0, 0, pr * 1.9, pr * 0.42, 0, 0, Math.PI);
  ctx.stroke();
  ctx.restore();

  const moon = ctx.createRadialGradient(w * 0.86 - 5, h * 0.78 - 5, 2, w * 0.86, h * 0.78, 16);
  moon.addColorStop(0, '#d9dde6');
  moon.addColorStop(1, '#4a4f5c');
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(w * 0.86, h * 0.78, 16, 0, Math.PI * 2);
  ctx.fill();

  // An occasional shooting star.
  const phase = (t % 7000) / 900;
  if (phase < 1) {
    const sx = w * (0.95 - phase * 0.5), sy = h * (0.08 + phase * 0.25);
    const trail = ctx.createLinearGradient(sx, sy, sx + 70, sy - 35);
    trail.addColorStop(0, 'rgba(255,255,255,0.9)');
    trail.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = trail;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 70, sy - 35);
    ctx.stroke();
  }
}

// ---- Podvodni svet (underwater) ----------------------------------------------------
function reef(ctx: Ctx, w: number, h: number, t: number) {
  ctx.fillStyle = vertical(ctx, 0, h, [[0, '#38c3e0'], [0.45, '#0e6c90'], [1, '#063047']]);
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 5; i++) {
    const x = w * (0.08 + i * 0.21) + Math.sin(t / 3000 + i) * 22;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.05 + 0.03 * Math.sin(t / 1700 + i * 2)})`;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 40, 0);
    ctx.lineTo(x + 130, h * 0.85);
    ctx.lineTo(x + 50, h * 0.85);
    ctx.fill();
  }

  // Fish swimming across.
  const random = seeded(17);
  for (let i = 0; i < 4; i++) {
    const speed = 0.02 + random() * 0.025;
    const y = h * (0.15 + random() * 0.45);
    const x = ((t * speed + random() * w) % (w + 80)) - 40;
    ctx.fillStyle = ['#ffb070', '#ffd166', '#7ef0ff', '#ff8fb1'][i]!;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(x, y, 12, 6, 0, 0, Math.PI * 2);
    ctx.moveTo(x - 10, y);
    ctx.lineTo(x - 20, y - 7);
    ctx.lineTo(x - 20, y + 7);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Sand dunes.
  ctx.fillStyle = vertical(ctx, h * 0.78, h, [[0, '#e3cf98'], [1, '#b89f63']]);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.84);
  for (let x = 0; x <= w; x += 40) ctx.quadraticCurveTo(x + 20, h * (0.8 + Math.sin(x) * 0.02), x + 40, h * 0.83);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();

  // Swaying seaweed and corals.
  const weeds = seeded(23);
  for (let i = 0; i < 10; i++) {
    const base = weeds() * w;
    const height = h * (0.18 + weeds() * 0.24);
    const sway = Math.sin(t / 1100 + i) * 14;
    ctx.strokeStyle = weeds() > 0.5 ? '#2e9e5b' : '#1f7a45';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base, h * 0.86);
    ctx.bezierCurveTo(base - 12, h * 0.86 - height * 0.4, base + 12 + sway / 2, h * 0.86 - height * 0.7,
      base + sway, h * 0.86 - height);
    ctx.stroke();
  }
  for (let i = 0; i < 7; i++) {
    const x = weeds() * w, y = h * (0.88 + weeds() * 0.08);
    ctx.fillStyle = ['#ff7f6e', '#ffa45c', '#e05a8a'][i % 3]!;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.arc(x + (k - 1.5) * 6, y - (k % 2) * 6, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Rising bubbles.
  const bubbles = seeded(31);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 20; i++) {
    const baseX = bubbles() * w, speed = 0.025 + bubbles() * 0.03, offset = bubbles() * h, radius = 2 + bubbles() * 4;
    const y = h - ((t * speed + offset) % (h + 20));
    ctx.beginPath();
    ctx.arc(baseX + Math.sin(t / 600 + i) * 5, y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0, 20, 40, 0.15)';
  ctx.fillRect(0, 0, w, h);
}

// ---- Džungla (jungle) --------------------------------------------------------------
function leaf(ctx: Ctx, x: number, y: number, length: number, angle: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(length * 0.5, -length * 0.32, length, 0);
  ctx.quadraticCurveTo(length * 0.5, length * 0.32, 0, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 255, 180, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length * 0.95, 0);
  ctx.stroke();
  ctx.restore();
}

function jungle(ctx: Ctx, w: number, h: number, t: number) {
  ctx.fillStyle = vertical(ctx, 0, h, [[0, '#2f7a3b'], [0.55, '#174a23'], [1, '#0b2611']]);
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = `rgba(255, 240, 160, ${0.05 + 0.02 * Math.sin(t / 2000 + i)})`;
    ctx.beginPath();
    const x = w * (0.45 + i * 0.16);
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 30, 0);
    ctx.lineTo(x - 90, h);
    ctx.lineTo(x - 150, h);
    ctx.fill();
  }

  // Dense foliage at the top and bottom.
  const random = seeded(41);
  const greens = ['#1d5a2a', '#236b31', '#18492a', '#2a7a37'];
  for (let i = 0; i < 46; i++) {
    const top = i % 2 === 0;
    const x = random() * w;
    const y = top ? random() * h * 0.16 - 20 : h - random() * h * 0.14 + 20;
    ctx.fillStyle = greens[i % greens.length]!;
    ctx.beginPath();
    ctx.arc(x, y, 26 + random() * 40, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hanging vines.
  for (let i = 0; i < 6; i++) {
    const x = w * (0.08 + i * 0.17) + random() * 20;
    const length = h * (0.3 + random() * 0.3);
    const sway = Math.sin(t / 1500 + i) * 10;
    ctx.strokeStyle = '#2d6b2a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + sway, length * 0.5, x + sway * 1.5, length);
    ctx.stroke();
    for (let k = 1; k < 6; k++) {
      const p = k / 6;
      leaf(ctx, x + sway * 1.5 * p * p, length * p, 14, (k % 2 ? 0.6 : 2.5) + sway * 0.02, '#3c8f3a');
    }
  }

  // Big leaves framing the corners.
  const sway = Math.sin(t / 1300) * 0.05;
  leaf(ctx, -10, h * 0.2, 150, 0.35 + sway, '#2f8a3e');
  leaf(ctx, -10, h * 0.85, 170, -0.4 - sway, '#256f33');
  leaf(ctx, w + 10, h * 0.15, 150, Math.PI - 0.3 - sway, '#2f8a3e');
  leaf(ctx, w + 10, h * 0.9, 170, Math.PI + 0.35 + sway, '#1f6a2e');

  // Fireflies.
  const flies = seeded(43);
  for (let i = 0; i < 16; i++) {
    const bx = flies() * w, by = h * (0.2 + flies() * 0.6);
    const x = bx + Math.sin(t / 1500 + i) * 22, y = by + Math.cos(t / 1100 + i * 2) * 14;
    glowDot(ctx, x, y, 9, 'rgba(230, 255, 120, 0.9)', 0.4 + 0.6 * Math.abs(Math.sin(t / 500 + i)));
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(0, 0, w, h);
}

const SCENES: Record<SceneId, (ctx: Ctx, w: number, h: number, t: number) => void> = {
  'neon-city': neonCity, castle, space, reef, jungle,
};

export function drawBackdrop(ctx: Ctx, id: SceneId, width: number, height: number, timeMs: number): void {
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  SCENES[id](ctx, width, height, timeMs);
  ctx.restore();
}
