// The pasture above the grass-block bar, in the Minecraft style: sheep graze
// at the edge of what's been eaten (the 5-hour window used so far), a creeper
// sneaks in near the limit, and a cat chases it off once you're safe again.
// When two of them meet, something happens:
//   creeper + sheep          → it hisses; the sheep jumps, "!", and bolts
//   creeper hisses 3 times   → the cat hears it and comes running
//   cat + creeper            → the creeper flees in a puff of smoke, the cat
//                             hard on its heels, then sits, pleased
//   cat + sheep              → the sheep hops out of the way
//   cat + lamb               → they play: both hop, a heart
//   creeper + sheep, at 100% → it goes off: a crater, the sheep knocked back,
//                             wool flying, the cat (if about) leaps
//   two sheep in love        → a lamb, with hearts (pet or click a sheep)
// and when the window resets, bone meal sparkles over the grass growing back.
//
// Pure and deterministic, no runtime imports: plugin/hooks/pasture.ts runs it
// in the composer, scripts/build-site.mjs ships it to the website, and tests
// drive it frame by frame. Units are sprite pixels: x grows to the right,
// y grows down from the top of the lane, and the grass starts at y = LANE_H.

export type Level = 'ok' | 'low' | 'critical' | 'out' | 'unknown';
export type Kind = 'sheep' | 'lamb' | 'creeper' | 'cat';
export type Animal = {
  id: number; kind: Kind; x: number; dir: -1 | 1;
  mode: string; t: number;        // what it's doing, and for how many frames
  target: number;                 // where it's heading
  jump: number;                   // frames left of a hop
  love: number;                   // frames left in love (sheep)
  age: number;                    // frames alive (lambs grow up); hisses (creepers)
  calm: number;                   // frames before it startles again
};
export type FxKind = 'heart' | 'smoke' | 'boom' | 'crumb' | 'bonemeal' | 'wool' | 'alert';
export type Fx = { kind: FxKind; x: number; y: number; t: number; life: number; dx: number };
export type Pasture = {
  frame: number; seed: number; nextId: number;
  animals: Animal[]; fx: Fx[];
  crater: { x: number; t: number } | null;
  lastEdge: number; lastLevel: Level; lastRested: boolean;
  creeperCooldown: number;
  width: number;
};
export type PastureInput = {
  width: number;   // lane width in sprite pixels
  edge: number;    // where the eaten dirt ends, in sprite pixels
  level: Level;
  rested: boolean; // the window has just reset after heavy use
};
export type Rect = [x: number, y: number, w: number, h: number, color: string];

export const LANE_H = 14;
const SIZE: Record<Kind, [number, number]> = { sheep: [12, 9], lamb: [8, 6], creeper: [6, 10], cat: [10, 6] };
export const sizeOf = (kind: Kind) => SIZE[kind];
const MAX_SHEEP = 3;
const MAX_LAMBS = 2;
const GROW_UP = 900;
const HISSES_BEFORE_CAT = 3;   // near the limit, the cat comes after this many
const CREEPER_BACK = 280;      // frames before another creeper, after a chase
const CREEPER_BACK_BOOM = 600; // and after one goes off

function random(p: Pasture) {
  let t = (p.seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const nervous = (level: Level) => level === 'critical' || level === 'out';
// Where the grazing sheep stands: its head over the first uneaten column.
const grazeAt = (input: PastureInput) => clamp(Math.round(input.edge) - 10, 0, Math.max(0, input.width - 12));

function spawn(p: Pasture, kind: Kind, x: number, dir: -1 | 1, mode: string, target = x): Animal {
  const animal: Animal = { id: p.nextId++, kind, x, dir, mode, t: 0, target, jump: 0, love: 0, age: 0, calm: 0 };
  p.animals.push(animal);
  return animal;
}
function emit(p: Pasture, kind: FxKind, x: number, y: number, life: number, dx = 0) {
  p.fx.push({ kind, x, y, t: 0, life, dx });
}
const overlap = (a: Animal, b: Animal) => {
  const [aw] = SIZE[a.kind];
  const [bw] = SIZE[b.kind];
  return a.x < b.x + bw && b.x < a.x + aw;
};
const center = (a: Animal) => a.x + SIZE[a.kind][0] / 2;

export function freshPasture(input: PastureInput, seed = 1): Pasture {
  const p: Pasture = {
    frame: 0, seed, nextId: 1, animals: [], fx: [], crater: null,
    lastEdge: input.edge, lastLevel: input.level, lastRested: input.rested, creeperCooldown: 0, width: input.width,
  };
  const at = grazeAt(input);
  spawn(p, 'sheep', at, 1, 'graze', at);
  // A second sheep wanders the grass still left, when there's room for it.
  if (input.width >= 60) {
    const x = clamp(Math.round((input.edge + input.width) / 2), 0, input.width - 12);
    spawn(p, 'sheep', x, -1, 'wander', x);
  }
  return p;
}

// A click on the pasture. Returns whether it hit an animal (if not, the
// click falls through to the bar underneath).
export function pokePasture(p: Pasture, x: number, y: number): { pasture: Pasture; hit: Kind | null } {
  const next: Pasture = { ...p, animals: p.animals.map(a => ({ ...a })), fx: [...p.fx] };
  const hit = [...next.animals].reverse().find(a => {
    const [w, h] = SIZE[a.kind];
    return x >= a.x - 1 && x <= a.x + w + 1 && y >= LANE_H - h - 3 && y <= LANE_H + 1;
  });
  if (!hit) return { pasture: p, hit: null };
  if (hit.kind === 'sheep' || hit.kind === 'lamb') {
    hit.jump = 4;
    if (hit.kind === 'sheep') hit.love = 200;
    emit(next, 'heart', center(hit), LANE_H - SIZE[hit.kind][1] - 3, 10);
  } else if (hit.kind === 'creeper') {
    // A poke makes it hiss, and calls the cat.
    if (hit.mode !== 'flee') { hit.mode = 'hiss'; hit.t = 0; }
    if (!next.animals.some(a => a.kind === 'cat')) callCat(next, hit);
  } else {
    hit.jump = 4;
    emit(next, 'heart', center(hit), LANE_H - 9, 10);
  }
  return { pasture: next, hit: hit.kind };
}

// Petting: quick strokes back and forth over a sheep.
export function petPasture(p: Pasture, x: number): Pasture {
  const sheep = p.animals.find(a => (a.kind === 'sheep' || a.kind === 'lamb') && x >= a.x && x <= a.x + SIZE[a.kind][0]);
  if (!sheep) return p;
  const next: Pasture = { ...p, animals: p.animals.map(a => (a.id === sheep.id ? { ...a, love: a.kind === 'sheep' ? 200 : 0 } : a)), fx: [...p.fx] };
  emit(next, 'heart', center(sheep), LANE_H - SIZE[sheep.kind][1] - 3, 10);
  return next;
}

function callCat(p: Pasture, creeper: Animal) {
  // It runs in from the right, where the mascot is.
  spawn(p, 'cat', Math.max(p.width, creeper.x + 12), -1, 'chase', creeper.x);
}

export function stepPasture(prev: Pasture, input: PastureInput): Pasture {
  const p: Pasture = { ...prev, frame: prev.frame + 1, animals: prev.animals.map(a => ({ ...a, t: a.t + 1 })), fx: [] };
  const { width, edge, level } = input;
  p.creeperCooldown = Math.max(0, p.creeperCooldown - 1);
  p.width = width;

  // The grass grows back (a reset): bone meal over what regrew, and the cat
  // comes for any creeper still about.
  if (edge < p.lastEdge - Math.max(6, width * 0.25) || (input.rested && !prev.lastRested)) {
    const from = Math.max(0, Math.min(edge, p.lastEdge));
    const to = Math.max(edge, p.lastEdge, from + 12);
    for (let x = from; x < to; x += 3) emit(p, 'bonemeal', x + random(p) * 3, LANE_H + random(p) * 4, 14 + Math.floor(random(p) * 8));
  } else if (edge > p.lastEdge + 0.5) {
    // A mouthful: grass bits fly where the sheep is eating.
    for (let k = 0; k < 3; k++) emit(p, 'crumb', edge + random(p) * 2 - 1, LANE_H - 1, 6, random(p) - 0.5);
  }
  p.lastEdge = edge;

  // Near the limit a creeper sneaks in from the left.
  const creeper = p.animals.find(a => a.kind === 'creeper' && a.mode !== 'flee');
  if (nervous(level) && !creeper && p.creeperCooldown === 0 && !p.animals.some(a => a.kind === 'creeper')) {
    spawn(p, 'creeper', -6, 1, 'sneak');
  }
    // Safe again (or reset), or it's been hissing a while: the cat comes.
  if (creeper && (!nervous(level) || input.rested || creeper.age >= HISSES_BEFORE_CAT) && !p.animals.some(a => a.kind === 'cat')) callCat(p, creeper);
  p.lastLevel = level;
  p.lastRested = input.rested;

  const sheep = p.animals.filter(a => a.kind === 'sheep');
  const at = grazeAt(input);
  for (const a of p.animals) {
    const [w] = SIZE[a.kind];
    if (a.jump > 0) a.jump -= 1;
    if (a.calm > 0) a.calm -= 1;
    if (a.love > 0) {
      a.love -= 1;
      if (a.love % 12 === 0) emit(p, 'heart', center(a), LANE_H - SIZE[a.kind][1] - 2, 10);
    }
    const walk = (to: number, speed: number) => {
      if (Math.abs(to - a.x) <= speed) { a.x = to; return true; }
      a.dir = to > a.x ? 1 : -1;
      a.x += a.dir * speed;
      return false;
    };
    if ((a.kind === 'sheep' || a.kind === 'lamb') && a.mode === 'startle') {
      // Bolting from a hiss, then back to what it was doing.
      a.x = clamp(a.x + a.dir * 2, 0, Math.max(0, width - w));
      if (a.t > 5) { a.mode = a.kind === 'lamb' ? 'stand' : a === sheep[0] ? 'walk' : 'wander'; a.t = 0; }
    } else if (a.kind === 'sheep') {
      if (a.mode === 'knock') {
        a.x = clamp(a.x + a.dir * 2, 0, Math.max(0, width - w));
        if (a.t > 6) { a.mode = a === sheep[0] ? 'graze' : 'wander'; a.t = 0; }
      } else if (a === sheep[0]) {
        // The first sheep keeps up with the eaten edge, head down eating.
        a.mode = walk(at, 1) ? 'graze' : 'walk';
        if (a.mode === 'graze') a.dir = 1;
      } else {
        // The others wander the grass that's left, stopping to nibble.
        if (a.mode !== 'walk' && a.t > 20 + (a.id * 13) % 30 && random(p) < 0.08) {
          a.target = clamp(Math.round(edge + random(p) * (width - edge)), 0, Math.max(0, width - w));
          a.mode = 'walk'; a.t = 0;
        }
        if (a.mode === 'walk' && walk(a.target, a.love > 0 ? 2 : 1)) { a.mode = random(p) < 0.6 ? 'graze' : 'wander'; a.t = 0; }
      }
    } else if (a.kind === 'lamb') {
      // Lambs trot after the nearest grown sheep, and grow up in time.
      a.age += 1;
      const parent = sheep.reduce<Animal | null>((best, s) => (!best || Math.abs(s.x - a.x) < Math.abs(best.x - a.x) ? s : best), null);
      if (parent) {
        const to = clamp(parent.x - 9 * parent.dir, 0, Math.max(0, width - w));
        a.mode = walk(to, 1) ? 'stand' : 'walk';
      }
      if (a.age >= GROW_UP && sheep.length < MAX_SHEEP) { a.kind = 'sheep'; a.mode = 'wander'; a.t = 0; }
    } else if (a.kind === 'creeper') {
      if (a.mode === 'flee') {
        a.dir = -1;
        a.x -= 2;
        if (a.t % 4 === 0) emit(p, 'smoke', center(a) + 2, LANE_H - 4, 8);
      } else if (a.mode === 'fuse') {
        if (a.t >= 8) {
          // It goes off.
          const cx = center(a);
          for (let k = 0; k < 10; k++) emit(p, 'boom', cx, LANE_H - 5, 8 + Math.floor(random(p) * 5), (k / 10) * Math.PI * 2);
          for (let k = 0; k < 6; k++) emit(p, 'smoke', cx + random(p) * 8 - 4, LANE_H - 6 - random(p) * 4, 12 + Math.floor(random(p) * 8));
          p.crater = { x: cx, t: 0 };
          for (const s of p.animals) {
            if ((s.kind === 'sheep' || s.kind === 'lamb') && Math.abs(center(s) - cx) < 24) {
              s.mode = 'knock'; s.t = 0; s.dir = center(s) < cx ? -1 : 1; s.jump = 5;
              for (let k = 0; k < 4; k++) emit(p, 'wool', center(s) + random(p) * 6 - 3, LANE_H - 6, 14, random(p) - 0.5);
            }
          }
          for (const c of p.animals) if (c.kind === 'cat') c.jump = 5;
          a.mode = 'gone';
          p.creeperCooldown = CREEPER_BACK_BOOM;
        }
      } else if (a.mode === 'hiss') {
        if (a.t >= 10) { a.mode = 'sneak'; a.t = 0; a.x = Math.max(-2, a.x - 3); }
      } else {
        // Sneak toward the nearest sheep; it hisses when close, and at 100% it goes off.
        const prey = sheep.reduce<Animal | null>((best, s) => (!best || Math.abs(s.x - a.x) < Math.abs(best.x - a.x) ? s : best), null);
        if (prey) {
          const close = Math.abs(center(prey) - center(a)) <= 8;
          if (close) {
            a.mode = level === 'out' ? 'fuse' : 'hiss'; a.t = 0;
            if (a.mode === 'hiss') a.age += 1;
            // The sheep it hissed at jumps, and bolts.
            for (const s of p.animals) {
              if ((s.kind === 'sheep' || s.kind === 'lamb') && s.mode !== 'knock' && s.calm === 0 && Math.abs(center(s) - center(a)) < 14) {
                s.mode = 'startle'; s.t = 0; s.jump = 4; s.calm = 30; s.dir = center(s) < center(a) ? -1 : 1;
                emit(p, 'alert', center(s), LANE_H - SIZE[s.kind][1] - 5, 10);
              }
            }
          } else {
            // Quick while it's far off, creeping once it's near.
            walk(prey.x - 3, Math.abs(prey.x - a.x) > 40 ? 2 : 1);
          }
        }
      }
    } else if (a.kind === 'cat') {
      const target = p.animals.find(c => c.kind === 'creeper' && c.mode !== 'flee' && c.mode !== 'gone');
      const fleeing = p.animals.find(c => c.kind === 'creeper' && c.mode === 'flee');
      if (a.mode === 'chase') {
        if (target) walk(target.x, 3);
        else { a.mode = 'proud'; a.t = 0; }
      } else if (a.mode === 'pursue') {
        // Hard on its heels, bounding, until it's out of the pasture.
        if (fleeing) {
          walk(Math.max(0, fleeing.x + SIZE.creeper[0] + 1), 2);
          if (a.t % 6 === 0) a.jump = 4;
        } else { a.mode = 'proud'; a.t = 0; a.dir = 1; }
      } else if (a.mode === 'proud') {
        if (a.t === 1) emit(p, 'heart', center(a), LANE_H - 9, 10);
        if (a.t > 24) { a.mode = 'leave'; a.t = 0; }
      } else if (a.mode === 'leave') {
        a.dir = 1;
        a.x += 2;
      }
    }
  }

  // When two meet.
  for (const cat of p.animals.filter(a => a.kind === 'cat' && a.mode === 'chase')) {
    for (const c of p.animals.filter(a => a.kind === 'creeper' && a.mode !== 'flee' && a.mode !== 'gone')) {
      if (overlap(cat, c)) {
        c.mode = 'flee'; c.t = 0;
        for (let k = 0; k < 4; k++) emit(p, 'smoke', center(c) + random(p) * 4 - 2, LANE_H - 8 - random(p) * 3, 10 + Math.floor(random(p) * 6));
        cat.mode = 'pursue'; cat.t = 0; cat.jump = 4;
        p.creeperCooldown = CREEPER_BACK;
      }
    }
  }
  // The cat running through: sheep hop aside; a lamb wants to play.
  for (const cat of p.animals.filter(a => a.kind === 'cat')) {
    for (const s of p.animals.filter(a => (a.kind === 'sheep' || a.kind === 'lamb') && a.calm === 0 && a.mode !== 'knock' && overlap(cat, a))) {
      s.jump = 4; s.calm = 40;
      if (s.kind === 'lamb' && cat.mode !== 'chase' && cat.mode !== 'pursue') {
        cat.jump = 4;
        emit(p, 'heart', Math.round((center(s) + center(cat)) / 2), LANE_H - 10, 12);
      }
    }
  }
  const lovers = p.animals.filter(a => a.kind === 'sheep' && a.love > 0 && a.mode !== 'knock');
  const lambs = p.animals.filter(a => a.kind === 'lamb').length;
  if (lovers.length >= 2 && lambs < MAX_LAMBS) {
    const [a, b] = lovers as [Animal, Animal];
    if (Math.abs(center(a) - center(b)) <= 10) {
      const x = Math.round((center(a) + center(b)) / 2) - 4;
      spawn(p, 'lamb', clamp(x, 0, Math.max(0, width - 8)), 1, 'stand');
      for (let k = 0; k < 5; k++) emit(p, 'heart', x + k * 2, LANE_H - 10 - (k % 2) * 2, 12 + k);
      a.love = 0; b.love = 0;
    } else {
      // In love, they walk toward each other.
      a.target = clamp(b.x - 8, 0, Math.max(0, width - 12));
      if (a !== sheep[0]) { a.mode = 'walk'; }
      b.target = clamp(a.x + 8, 0, Math.max(0, width - 12));
      if (b !== sheep[0]) { b.mode = 'walk'; }
    }
  }

  // Leave the lane: fled creepers, departed cats, spent creepers.
  p.animals = p.animals.filter(a => a.mode !== 'gone' && a.x > -16 && !(a.kind === 'cat' && a.mode === 'leave' && a.x > width + 2));
  // Effects age, and new ones join.
  p.fx = [...prev.fx.map(f => ({ ...f, t: f.t + 1 })).filter(f => f.t < f.life), ...p.fx];
  if (p.crater) p.crater = p.crater.t >= 70 ? null : { ...p.crater, t: p.crater.t + 1 };
  // Make sure there's always a grazing sheep.
  if (!p.animals.some(a => a.kind === 'sheep')) spawn(p, 'sheep', at, 1, 'graze', at);
  return p;
}

// ---- Drawing --------------------------------------------------------------

const WOOL = '#ececec';
const WOOL_HI = '#fafafa';
const WOOL_LO = '#cfcfcf';
const FACE = '#c8a487';
const FACE_LO = '#a8846a';

// Drawn facing right; mirrored when facing left.
function drawSheep(a: Animal, frame: number, lamb: boolean): Rect[] {
  const eating = (a.mode === 'graze') && frame % 24 < 18;
  const step = (a.mode === 'walk' || a.mode === 'startle') && frame % 2 === 0;
  const blink = frame % 40 === 0;
  if (lamb) {
    const legs: Rect[] = [[1, 4, 1, step ? 1 : 2, FACE], [4, 4, 1, step ? 2 : 1, FACE]];
    return [...legs, [0, 1, 5, 3, WOOL], [1, 1, 2, 1, WOOL_HI], [0, 3, 5, 1, WOOL_LO],
      [5, 0, 3, 3, FACE], [5, 0, 2, 1, WOOL], [6, 1, 1, 1, blink ? FACE_LO : '#202020']];
  }
  const head: Rect[] = eating
    ? [[9, 3, 3, 2, WOOL], [9, 5, 3, 3, FACE], [10, 5, 1, 1, '#202020'], [11, 7, 1, 1, frame % 6 < 3 ? '#5fa53a' : FACE_LO]]
    : [[8, 0, 3, 2, WOOL], [9, 1, 3, 3, FACE], [10, 2, 1, 1, blink ? FACE_LO : '#202020'], [11, 3, 1, 1, FACE_LO]];
  const legs: Rect[] = [1, 3, 6, 8].map((x, i): Rect => [x, 6, 1, step && i % 2 === 0 ? 2 : 3, FACE]);
  return [
    ...legs,
    [0, 1, 9, 5, WOOL], [0, 5, 9, 1, WOOL_LO], [1, 1, 2, 1, WOOL_HI], [5, 2, 2, 1, WOOL_HI],
    [2, 3, 1, 1, WOOL_LO], [6, 4, 1, 1, WOOL_LO],
    ...head,
  ];
}

function drawCreeper(a: Animal, frame: number): Rect[] {
  const lit = (a.mode === 'fuse' || a.mode === 'hiss') && frame % 4 < 2;
  const g = lit ? '#f4f4f4' : '#4fae46';
  const d = lit ? '#d8d8d8' : '#2f7d2b';
  const l = lit ? '#ffffff' : '#82d468';
  const face = lit ? '#9a9a9a' : '#101010';
  const step = a.mode !== 'fuse' && a.mode !== 'hiss' && frame % 2 === 0;
  const swell = a.mode === 'fuse' && a.t > 4 ? 1 : 0;
  return [
    [step ? 0 : 1, 8, 2, 2, g], [step ? 4 : 3, 8, 2, 2, g],
    [2, 4, 2, 4, g], [2, 5, 1, 1, d], [3, 7, 1, 1, l],
    [1 - swell, 0, 4 + 2 * swell, 4, g], [1, 0, 1, 1, l], [4, 3, 1, 1, d],
    [1, 1, 1, 1, face], [4, 1, 1, 1, face], [2, 2, 2, 2, face],
  ];
}

function drawCat(a: Animal, frame: number): Rect[] {
  const fur = '#e3a24a';
  const stripe = '#b8742a';
  const run = a.mode === 'chase' || a.mode === 'pursue' || a.mode === 'leave';
  const sit = a.mode === 'proud';
  const stride = run && frame % 2 === 0;
  if (sit) {
    return [[2, 2, 4, 4, fur], [3, 3, 1, 1, stripe], [0, 4, 2, 1, fur], [5, 0, 3, 3, fur], [5, 0, 1, 1, stripe],
      [7, 0, 1, 1, stripe], [6, 1, 1, 1, '#3fbf3f'], [3, 5, 1, 1, '#f0c890'], [5, 5, 1, 1, '#f0c890']];
  }
  return [
    [1, 2, 7, 3, fur], [3, 2, 1, 1, stripe], [5, 2, 1, 1, stripe], [2, 4, 5, 1, '#f0c890'],
    [7, 1, 3, 3, fur], [7, 0, 1, 1, fur], [9, 0, 1, 1, fur], [8, 2, 1, 1, '#3fbf3f'], [9, 3, 1, 1, '#e88a9a'],
    run ? [0, 1, 1, 1, fur] : [0, 0, 1, 3, fur],
    [stride ? 1 : 2, 5, 1, 1, fur], [stride ? 5 : 4, 5, 1, 1, fur], [stride ? 7 : 6, 5, 1, 1, fur],
  ];
}

const FX_COLORS: Record<FxKind, string[]> = {
  heart: ['#f2668b', '#f7b6c2'], smoke: ['#b8b8b8', '#8a8a8a', '#d8d8d8'], boom: ['#ffffff', '#ffe08a', '#ff9d3b', '#9a9a9a'],
  crumb: ['#5fa53a', '#86582f'], bonemeal: ['#9df07a', '#e6ffd9'], wool: ['#ffffff', '#e0e0e0'], alert: ['#ff5555', '#ffffff'],
};

function drawFx(f: Fx): Rect[] {
  const colors = FX_COLORS[f.kind];
  const pick = (k: number) => colors[k % colors.length] ?? '#ffffff';
  const x = Math.round(f.x);
  const y = Math.round(f.y);
  switch (f.kind) {
    case 'heart': {
      const yy = y - Math.floor(f.t / 2);
      const c = pick(f.t > f.life - 3 ? 1 : 0);
      return [[x - 1, yy, 1, 1, c], [x + 1, yy, 1, 1, c], [x - 1, yy + 1, 3, 1, c], [x, yy + 2, 1, 1, c]];
    }
    case 'smoke': return [[x, y - Math.floor(f.t / 2), f.t < f.life / 2 ? 2 : 1, f.t < f.life / 2 ? 2 : 1, pick(f.t)]];
    case 'boom': {
      const r = f.t * 1.6;
      const size = f.t < 3 ? 3 : f.t < 6 ? 2 : 1;
      return [[Math.round(f.x + Math.cos(f.dx) * r), Math.round(f.y + Math.sin(f.dx) * r * 0.6), size, size, pick(Math.floor(f.t / 2))]];
    }
    case 'crumb': return [[Math.round(f.x + f.dx * f.t * 2), y - 2 + Math.floor((f.t * f.t) / 6), 1, 1, pick(f.t)]];
    case 'bonemeal': {
      const c = pick(f.t % 3 === 0 ? 1 : 0);
      const yy = y - Math.floor(f.t / 3);
      return f.t % 4 < 2 ? [[x, yy, 1, 1, c], [x - 1, yy, 3, 1, c], [x, yy - 1, 1, 3, c]] : [[x, yy, 1, 1, c]];
    }
    case 'alert': {
      const c = pick(f.t % 4 < 2 ? 0 : 1);
      const yy = y - Math.min(2, f.t);
      return [[x, yy, 1, 3, c], [x, yy + 4, 1, 1, c]];
    }
    case 'wool': return [[Math.round(f.x + f.dx * f.t * 2), y - Math.floor(f.t / 2) + Math.floor(f.t * f.t / 30), 1, 1, pick(f.t)]];
  }
}

// Everything to paint, in lane pixels. The crater reaches down into the
// grass (groundPx is a grass block's height in lane pixels).
export function drawPasture(p: Pasture, groundPx: number): Rect[] {
  const out: Rect[] = [];
  if (p.crater) {
    const cx = Math.round(p.crater.x);
    const fade = p.crater.t > 55;
    const dark = fade ? '#5a3c22' : '#2a1d12';
    const g = Math.max(2, Math.round(groundPx * 0.6));
    out.push([cx - 5, LANE_H, 10, Math.round(g * 0.4), dark], [cx - 4, LANE_H, 8, Math.round(g * 0.75), dark], [cx - 2, LANE_H, 4, g, dark]);
  }
  // Grazers behind, the creeper and the cat in front.
  const order: Record<Kind, number> = { sheep: 0, lamb: 1, creeper: 2, cat: 3 };
  for (const a of [...p.animals].sort((u, v) => order[u.kind] - order[v.kind])) {
    const [w, h] = SIZE[a.kind];
    const rects = a.kind === 'sheep' ? drawSheep(a, p.frame + a.id * 7, false)
      : a.kind === 'lamb' ? drawSheep(a, p.frame + a.id * 7, true)
        : a.kind === 'creeper' ? drawCreeper(a, p.frame) : drawCat(a, p.frame);
    const lift = a.jump > 0 ? [0, 1, 2, 2, 1][a.jump] ?? 0 : 0;
    const bob = a.mode === 'knock' ? 1 : 0;
    for (const [x, y, rw, rh, c] of rects) {
      const fx = a.dir === 1 ? x : w - x - rw;
      out.push([Math.round(a.x) + fx, LANE_H - h + y - lift - bob, rw, rh, c]);
    }
  }
  for (const f of p.fx) out.push(...drawFx(f));
  return out;
}
