/**
 * Procedurally drawn, original cartoon sprites, rasterized once into offscreen canvases
 * (a lightweight texture cache) so the per-frame cost is one drawImage per entity.
 */
export interface Sprite {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  w: number;
  h: number;
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function makeCanvas(w: number, h: number): { c: HTMLCanvasElement | OffscreenCanvas; ctx: Ctx } {
  const W = Math.max(1, Math.ceil(w));
  const H = Math.max(1, Math.ceil(h));
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(W, H);
    return { c, ctx: c.getContext('2d') as OffscreenCanvasRenderingContext2D };
  }
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  return { c, ctx: c.getContext('2d') as CanvasRenderingContext2D };
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

/** Chibi zombie: round body, stubby arms reaching forward, big friendly eyes. */
export function drawZombie(
  radius: number,
  scale: number,
  color: string,
  accent: string,
  flash: boolean,
  variant: string,
): Sprite {
  const r = radius * scale;
  const pad = r * 0.7;
  const size = (r + pad) * 2;
  const { c, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  ctx.lineWidth = Math.max(1, r * 0.12);
  const body = flash ? '#ffffff' : color;
  const outline = flash ? '#ffffff' : shade(color, -70);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.85, r * 0.85, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  // arms (pointing right = facing direction; sprite is rotated? no: arms drawn to the right & we flip per facing)
  ctx.fillStyle = flash ? '#fff' : shade(color, -20);
  ctx.strokeStyle = outline;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.75, cy + s * r * 0.45, r * 0.42, r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // body
  ctx.fillStyle = body;
  ctx.beginPath();
  if (variant === 'tank') ctx.roundRect(cx - r, cy - r * 0.9, r * 2, r * 1.8, r * 0.5);
  else ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // belly patch / accent
  ctx.fillStyle = flash ? '#fff' : accent;
  ctx.beginPath();
  if (variant === 'shieldZombie') {
    ctx.roundRect(cx + r * 0.45, cy - r * 0.75, r * 0.45, r * 1.5, r * 0.15);
  } else if (variant === 'spitter' || variant === 'toxicZombie') {
    ctx.arc(cx + r * 0.55, cy + r * 0.25, r * 0.22, 0, Math.PI * 2);
  } else if (variant === 'exploder') {
    ctx.arc(cx - r * 0.2, cy - r * 0.95, r * 0.2, 0, Math.PI * 2); // fuse
  } else if (variant === 'summoner') {
    ctx.moveTo(cx - r * 0.7, cy - r * 0.6);
    ctx.lineTo(cx - r * 0.2, cy - r * 1.35);
    ctx.lineTo(cx + r * 0.3, cy - r * 0.6);
  } else if (variant === 'iceZombie') {
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i - 1) * 0.5;
      ctx.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
      ctx.lineTo(cx + Math.cos(a) * r * 1.3, cy + Math.sin(a) * r * 1.3);
      ctx.lineTo(cx + Math.cos(a + 0.2) * r * 0.85, cy + Math.sin(a + 0.2) * r * 0.85);
    }
  } else {
    ctx.ellipse(cx - r * 0.25, cy + r * 0.35, r * 0.3, r * 0.22, 0.3, 0, Math.PI * 2);
  }
  ctx.fill();
  // eyes (looking toward +x)
  const ex = cx + r * 0.3;
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ex, cy + s * r * 0.3, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = flash ? '#ddd' : '#1b1b1e';
    ctx.beginPath();
    ctx.arc(ex + r * 0.1, cy + s * r * 0.3, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  return { canvas: c, w: size, h: size };
}

/** Player hero: round head with hair/hood accent, cape stripe and a visor. */
export function drawHero(radius: number, scale: number, color: string, accent: string): Sprite {
  const r = radius * scale;
  const size = r * 3;
  const { c, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  ctx.lineWidth = Math.max(1.5, r * 0.14);
  ctx.strokeStyle = '#1b1b1e';
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.9, r * 0.9, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  // cape
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.3, cy - r * 0.8);
  ctx.lineTo(cx - r * 1.35, cy);
  ctx.lineTo(cx - r * 0.3, cy + r * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // body
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // hood / hair
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(cx - r * 0.1, cy, r, Math.PI * 0.6, Math.PI * 1.4);
  ctx.closePath();
  ctx.fill();
  // eyes
  ctx.fillStyle = '#1b1b1e';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.45, cy + s * r * 0.28, r * 0.12, r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ff8fab';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + r * 0.25, cy + s * r * 0.55, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  return { canvas: c, w: size, h: size };
}

/** Boss: large round brute with crown/horns and the boss palette. */
export function drawBoss(
  radius: number,
  scale: number,
  color: string,
  accent: string,
  flash: boolean,
): Sprite {
  const s = drawZombie(radius, scale, color, accent, flash, 'boss');
  const ctx = (s.canvas as HTMLCanvasElement).getContext('2d') as Ctx;
  const r = radius * scale;
  const cx = s.w / 2;
  const cy = s.h / 2;
  ctx.fillStyle = flash ? '#fff' : '#ffd60a';
  ctx.strokeStyle = '#1b1b1e';
  ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.9, cy - r * 0.35);
  ctx.lineTo(cx - r * 1.3, cy - r * 0.6);
  ctx.lineTo(cx - r * 1.05, cy - r * 0.1);
  ctx.lineTo(cx - r * 1.4, cy);
  ctx.lineTo(cx - r * 1.05, cy + r * 0.1);
  ctx.lineTo(cx - r * 1.3, cy + r * 0.6);
  ctx.lineTo(cx - r * 0.9, cy + r * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  return s;
}

export function drawGlowDot(radius: number, scale: number, color: string): Sprite {
  const r = radius * scale;
  const size = r * 4;
  const { c, ctx } = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.25, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return { canvas: c, w: size, h: size };
}

/** XP gem: a small faceted crystal. */
export function drawGem(radius: number, scale: number, color: string): Sprite {
  const r = radius * scale;
  const size = r * 2.6;
  const { c, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(1, r * 0.18);
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.7, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.7, cy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.7);
  ctx.lineTo(cx + r * 0.3, cy - r * 0.1);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();
  return { canvas: c, w: size, h: size };
}
