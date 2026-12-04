// What happens around the mine in the Minecraft style, following the game:
//   a block breaks        it bursts into bits, and its item pops out, bobs,
//                         and flies over to the mascot to be picked up
//   while Claude works    chips fly off the block being mined
//   85%+ used             night is falling: a hostile mob comes out on the
//                         blocks still standing and heads for the miner (a
//                         creeper; a zombie, when the miner is the creeper).
//                         Hit it (click) to knock it back; three hits and
//                         it's gone, leaving gunpowder or rotten flesh
//   100% used             a creeper still there goes off; a zombie waits
//   reset (dawn)          blocks grow back left to right, experience orbs
//                         fly in, and a zombie left out burns in the sun
//
// Pure and deterministic, no runtime imports: plugin/hooks/mine.ts runs it in
// the composer, scripts/build-site.mjs ships it to the website, and tests
// drive it frame by frame. Units are sprite pixels: x grows to the right
// from the bar's left end, y grows down from the top of the lane, and the
// blocks start at y = LANE_H.

export type Level = 'ok' | 'low' | 'critical' | 'out' | 'unknown';
export type MobKind = 'creeper' | 'zombie';
export type Mob = {
  kind: MobKind; x: number;
  mode: 'walk' | 'hiss' | 'knock' | 'flee' | 'burn';
  t: number;          // frames in this mode
  hp: number;         // hits left
  jump: number;       // frames left of a knockback hop
};
export type FxKind = 'drop' | 'chip' | 'smoke' | 'boom' | 'orb' | 'sparkle' | 'flame';
export type Fx = { kind: FxKind; x: number; y: number; t: number; life: number; dx: number; color: string };
export type Mine = {
  frame: number; seed: number;
  mob: Mob | null; fx: Fx[];
  regrow: number;      // frames since the dawn sweep began, or -1
  lastMined: number; lastLevel: Level; lastRested: boolean;
  cooldown: number;    // frames before another mob may come
};
export type MineInput = {
  width: number;    // the lane, in sprite pixels
  face: number;     // where the standing blocks end (the face being mined)
  cell: number;     // a block's width
  blockPx: number;  // a block's height
  mined: number;    // blocks dug out so far
  chip: string;     // colour of the block being mined
  drop: string;     // colour of the item from the block last mined
  level: Level;
  rested: boolean;  // the window has just reset after heavy use
  working: boolean; // Claude is working
  mob: MobKind;
};
export type Rect = [x: number, y: number, w: number, h: number, color: string];

export const LANE_H = 14;
const SIZE: Record<MobKind, [number, number]> = { creeper: [6, 10], zombie: [8, 10] };
export const mobSize = (kind: MobKind) => SIZE[kind];
const HITS = 3;
const COOLDOWN = 320;         // frames before another mob, after one is beaten
const COOLDOWN_BOOM = 600;
const MOB_DROP: Record<MobKind, string> = { creeper: '#5c5c5c', zombie: '#9a5a3a' };

function random(m: Mine) {
  let t = (m.seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const emit = (m: Mine, kind: FxKind, x: number, y: number, life: number, color: string, dx = 0) => {
  m.fx.push({ kind, x, y, t: 0, life, dx, color });
};
// Where the mob stops: a few pixels short of the face, on the last block.
const standAt = (input: MineInput, kind: MobKind) => Math.max(0, input.face - SIZE[kind][0] - 2);

export function freshMine(input: MineInput, seed = 1): Mine {
  return {
    frame: 0, seed, mob: null, fx: [], regrow: -1,
    lastMined: input.mined, lastLevel: input.level, lastRested: input.rested, cooldown: 0,
  };
}

function burst(m: Mine, x: number, y: number, color: string, n: number) {
  for (let k = 0; k < n; k++) emit(m, 'chip', x + random(m) * 4 - 2, y + random(m) * 4 - 2, 8 + Math.floor(random(m) * 4), color, random(m) * 2 - 1);
}

// A click in the lane. Returns what it hit, if anything (if not, the click
// falls through to the bars underneath).
export function pokeMine(prev: Mine, x: number, y: number): { mine: Mine; hit: MobKind | null } {
  const mob = prev.mob;
  if (!mob || mob.mode === 'burn' || mob.mode === 'flee') return { mine: prev, hit: null };
  const [w, h] = SIZE[mob.kind];
  if (x < mob.x - 2 || x > mob.x + w + 2 || y < LANE_H - h - 4 || y > LANE_H + 2) return { mine: prev, hit: null };
  const m: Mine = { ...prev, fx: [...prev.fx] };
  const hp = mob.hp - 1;
  if (hp <= 0) {
    // Beaten: a puff of smoke, and it drops its item for the miner.
    for (let k = 0; k < 6; k++) emit(m, 'smoke', mob.x + k, LANE_H - 4 - (k % 3) * 2, 10 + k, '#d0d0d0');
    emit(m, 'drop', mob.x + w / 2, LANE_H - 3, 40, MOB_DROP[mob.kind]);
    m.mob = null;
    m.cooldown = COOLDOWN;
  } else {
    m.mob = { ...mob, x: Math.max(-2, mob.x - 10), mode: 'knock', t: 0, hp, jump: 4 };
  }
  return { mine: m, hit: mob.kind };
}

export function stepMine(prev: Mine, input: MineInput): Mine {
  const m: Mine = { ...prev, frame: prev.frame + 1, fx: [], cooldown: Math.max(0, prev.cooldown - 1) };
  const { width, face, cell, blockPx, level } = input;
  const midY = LANE_H + blockPx / 2;

  // Dawn: the window reset (or the blocks came back).
  const dawn = (input.rested && !prev.lastRested) || input.mined < prev.lastMined;
  if (dawn) {
    m.regrow = 0;
    for (let k = 0; k < 6; k++) emit(m, 'orb', random(m) * width * 0.8, LANE_H - 2 - random(m) * 8, 30 + k * 3, '#7fd81f', 2 + random(m) * 2);
    if (m.mob) m.mob = m.mob.kind === 'zombie' ? { ...m.mob, mode: 'burn', t: 0 } : { ...m.mob, mode: 'flee', t: 0 };
  } else if (input.mined > prev.lastMined) {
    // A block broke: bits, and its item.
    const x = face + cell / 2;
    burst(m, x, midY, input.drop, 8);
    emit(m, 'drop', x, midY, 40, input.drop);
  }
  // Mining: chips off the face while Claude works.
  if (input.working && level !== 'out' && face > 0 && m.frame % 4 === 0) {
    emit(m, 'chip', face - 1, LANE_H + 1 + random(m) * (blockPx - 2), 7, input.chip, 0.8);
  }
  if (m.regrow >= 0) {
    const sweep = m.regrow * 5;
    if (m.regrow % 2 === 0 && sweep < face) emit(m, 'sparkle', sweep + random(m) * 4, LANE_H + random(m) * blockPx, 10, '#e6ffd9');
    m.regrow = sweep > Math.max(face, width) ? -1 : m.regrow + 1;
  }

  // The mob.
  let mob = m.mob ? { ...m.mob, t: m.mob.t + 1, jump: Math.max(0, m.mob.jump - 1) } : null;
  if (!mob && level === 'critical' && m.cooldown === 0 && face > 14) {
    mob = { kind: input.mob, x: -SIZE[input.mob][0], mode: 'walk', t: 0, hp: HITS, jump: 0 };
  }
  if (mob) {
    const stop = standAt(input, mob.kind);
    const safe = level === 'ok' || level === 'low' || level === 'unknown';
    if (safe && mob.mode !== 'burn') mob = { ...mob, mode: 'flee' };
    switch (mob.mode) {
      case 'walk':
        if (mob.x < stop) { if (m.frame % (mob.kind === 'zombie' ? 3 : 2) === 0) mob.x += 1; } else { mob = { ...mob, mode: 'hiss', t: 0 }; }
        break;
      case 'knock':
        if (mob.t > 6) mob = { ...mob, mode: 'walk', t: 0 };
        break;
      case 'hiss':
        // The creeper's fuse fizzes on and off; at 100% it goes off.
        if (level === 'out' && mob.kind === 'creeper') {
          const cx = mob.x + 3;
          for (let k = 0; k < 12; k++) emit(m, 'boom', cx, LANE_H - 4, 9, '#ffffff', (k / 12) * Math.PI * 2);
          for (let k = 0; k < 6; k++) emit(m, 'smoke', cx - 4 + k * 2, LANE_H - 6, 14 + k, '#a0a0a0');
          mob = null;
          m.cooldown = COOLDOWN_BOOM;
        } else if (mob.x < stop - 1) {
          mob = { ...mob, mode: 'walk', t: 0 };
        }
        break;
      case 'flee':
        mob.x -= 1;
        if (mob.x < -10) mob = null;
        break;
      case 'burn':
        if (m.frame % 2 === 0) emit(m, 'flame', mob.x + 1 + random(m) * 6, LANE_H - 9 + random(m) * 6, 6, '#ff9d1f');
        if (m.frame % 3 === 0) emit(m, 'smoke', mob.x + 2 + random(m) * 4, LANE_H - 11, 10, '#8a8a8a');
        if (mob.t > 30) {
          for (let k = 0; k < 5; k++) emit(m, 'smoke', mob.x + k, LANE_H - 5, 10 + k, '#d0d0d0');
          mob = null;
        }
        break;
    }
  }
  m.mob = mob;
  m.fx = [...prev.fx.map(f => ({ ...f, t: f.t + 1 })).filter(f => f.t < f.life), ...m.fx];
  m.lastMined = input.mined;
  m.lastLevel = level;
  m.lastRested = input.rested;
  return m;
}

// ---- Drawing --------------------------------------------------------------

const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = (vs: number[]) => `#${vs.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const tint = (c: string, f: number) => toHex(rgb(c).map(v => v * f));
// Hurt: the game tints a mob red for a moment.
const RED = (c: string) => {
  const [r = 0, g = 0, b = 0] = rgb(c);
  return toHex([r + (255 - r) * 0.55, g * 0.45, b * 0.45]);
};

// Drawn facing right, toward the face.
function drawMob(mob: Mob, frame: number): Rect[] {
  const walking = mob.mode === 'walk' || mob.mode === 'flee';
  const step = walking && frame % 2 === 0;
  if (mob.kind === 'creeper') {
    const lit = mob.mode === 'hiss' && frame % 6 < 3;
    const g = lit ? '#f4f4f4' : '#4fae46';
    const d = lit ? '#d8d8d8' : '#2f7d2b';
    const l = lit ? '#ffffff' : '#82d468';
    const face = lit ? '#9a9a9a' : '#101010';
    const swell = lit ? 1 : 0;
    return [
      [step ? 0 : 1, 8, 2, 2, g], [step ? 4 : 3, 8, 2, 2, g],
      [2, 4, 2, 4, g], [2, 5, 1, 1, d], [3, 7, 1, 1, l],
      [1 - swell, 0 - swell, 4 + 2 * swell, 4 + swell, g], [1, 0, 1, 1, l],
      [4, 1, 1, 1, face], [3, 2, 2, 2, face],
    ];
  }
  const skin = '#4f8a3a';
  return [
    [2, 8, 2, 2, step ? '#352b84' : '#463aa5'], [step ? 1 : 3, 8, 2, 2, '#463aa5'],
    [2, 4, 3, 4, '#00a3a3'], [2, 7, 3, 1, '#008585'],
    [1, 0, 5, 4, skin], [1, 0, 5, 1, '#2c4f22'], [5, 1, 1, 1, '#0e0e0e'], [4, 3, 1, 1, '#3e7030'],
    [4, 4, 4, 1, skin], [4, 5, 4, 1, '#3e7030'],
  ];
}

function drawFx(f: Fx): Rect[] {
  const x = Math.round(f.x);
  const y = Math.round(f.y);
  switch (f.kind) {
    case 'chip': return [[Math.round(f.x + f.dx * f.t * 1.5), y - 2 + Math.floor((f.t * f.t) / 5), 1, 1, f.color]];
    case 'drop': {
      // Pops out, bobs, then flies right to the miner.
      const fly = Math.max(0, f.t - 14);
      const xx = Math.round(f.x + fly * fly * 0.6);
      const yy = f.t < 6 ? y - 2 - f.t : y - 7 + (Math.floor(f.t / 3) % 2);
      return [[xx - 1, yy - 1, 3, 3, f.color], [xx - 1, yy - 1, 2, 1, tint(f.color, 1.25)], [xx + 1, yy, 1, 2, tint(f.color, 0.6)], [xx - 1, yy + 1, 2, 1, tint(f.color, 0.75)]];
    }
    case 'smoke': return [[x, y - Math.floor(f.t / 2), f.t < f.life / 2 ? 2 : 1, f.t < f.life / 2 ? 2 : 1, f.color]];
    case 'boom': {
      const r = f.t * 1.6;
      const size = f.t < 3 ? 3 : f.t < 6 ? 2 : 1;
      const colors = ['#ffffff', '#ffe08a', '#ff9d3b', '#9a9a9a'];
      return [[Math.round(f.x + Math.cos(f.dx) * r), Math.round(f.y + Math.sin(f.dx) * r * 0.6), size, size, colors[Math.floor(f.t / 2) % 4] ?? '#ffffff']];
    }
    case 'orb': {
      // Experience orbs drift to the miner on the right, glowing.
      const xx = Math.round(f.x + f.dx * f.t * f.t * 0.12);
      const glow = (f.t + Math.round(f.x)) % 4 < 2 ? '#fffb9a' : '#d6ff52';
      return [[xx, y + 1, 3, 1, f.color], [xx + 1, y, 1, 3, f.color], [xx + 1, y + 1, 1, 1, glow]];
    }
    case 'sparkle': return f.t % 4 < 2 ? [[x, y, 1, 1, f.color], [x - 1, y, 3, 1, f.color], [x, y - 1, 1, 3, f.color]] : [[x, y, 1, 1, f.color]];
    case 'flame': return [[x, y - Math.floor(f.t / 2), 1, 2, f.t < 3 ? '#ffe14a' : f.color]];
  }
}

// Everything to paint, in lane pixels.
export function drawMine(m: Mine): Rect[] {
  const out: Rect[] = [];
  const mob = m.mob;
  if (mob) {
    const [, h] = SIZE[mob.kind];
    const lift = mob.jump > 0 ? [0, 1, 2, 2, 1][mob.jump] ?? 0 : 0;
    const hurt = mob.mode === 'knock' && mob.t < 4;
    const burning = mob.mode === 'burn' && m.frame % 4 < 2;
    for (const [x, y, w, rh, c] of drawMob(mob, m.frame)) {
      out.push([Math.round(mob.x) + x, LANE_H - h + y - lift, w, rh, hurt || burning ? RED(c) : c]);
    }
  }
  for (const f of m.fx) out.push(...drawFx(f));
  return out;
}
