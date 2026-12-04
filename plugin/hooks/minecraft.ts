import type { DrawContext, Rect } from './sprite';

// The Minecraft cast, drawn the way the game builds them: every head is an
// 8×8 face, and widths follow the models (Steve's head and body 8, arms 4;
// the enderman's limbs 2; the iron golem's body 18). They are drawn on a grid
// twice as fine as the other mascots (32 across, 22 down, ground under row
// 21; the engine scales it, see mascot(draw, { res: 2 })).
//
// What they do follows the game's own rules, mapped onto the 5-hour window:
//   working              Steve swings a pickaxe at the face; the enderman
//                        carries off a block, as endermen do
//   60%+ used (hungry)   low food: no sprinting, so no hops, and they eat:
//                        bread, a carrot, a porkchop, or the hunger icon shakes
//   85%+ (starving)      a red hurt flash now and then, as starvation damage;
//                        the creeper's fuse flashes white; the golem cracks
//   100% (out)           in bed until the reset, as you sleep through a night
//   reset                experience orbs fly in
// and a tamed wolf's tail sits lower as its health drops, so the wolf's tail
// is the window.
//
// No runtime imports: scripts/build-site.mjs ships this file to the website.

type Palette = Record<string, string>;

// Rows of characters, one per pixel ('.' is clear); runs become rectangles.
const art = (x0: number, y0: number, rows: readonly string[], pal: Palette): Rect[] => {
  const out: Rect[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x] ?? '.';
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      const color = pal[ch];
      if (ch !== '.' && color) out.push([x0 + x, y0 + y, end - x, 1, color]);
      x = end;
    }
  });
  return out;
};
const mirror = (rects: Rect[]): Rect[] => rects.map(([x, y, w, h, c]): Rect => [32 - x - w, y, w, h, c]);
const shift = (rects: Rect[], dx: number, dy: number): Rect[] => rects.map(([x, y, w, h, c]): Rect => [x + dx, y + dy, w, h, c]);

// Starvation damage: the game tints a hurt mob red for a moment.
const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const redden = (c: string) => {
  if (!/^#[0-9a-f]{6}$/i.test(c)) return c;
  const [r = 0, g = 0, b = 0] = hex(c);
  return `#${[r + (255 - r) * 0.55, g * 0.45, b * 0.45].map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
};
const hurt = (rects: Rect[]): Rect[] => rects.map(([x, y, w, h, c]): Rect => [x, y, w, h, redden(c)]);

type Mood = {
  asleep: boolean; out: boolean; working: boolean; cheer: boolean; blink: boolean;
  hungry: boolean; eating: boolean; starving: boolean; hurtNow: boolean;
  bob: number; step: number; armUp: boolean; danceLeft: boolean;
};
const mood = (ctx: DrawContext): Mood => {
  const { pose, level, frame, hovered, action, t, reaction, walking } = ctx;
  const out = level === 'out';
  const asleep = pose === 'sleep' || out;
  const working = pose === 'working';
  const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
  const hungry = level === 'low' && !asleep;
  const starving = level === 'critical' && !asleep;
  const dance = action === 'dance';
  return {
    asleep, out, working, cheer, hungry, starving,
    // Hungry and idle: a bite every few seconds.
    eating: hungry && !cheer && !working && reaction === null && frame % 44 < 12,
    hurtNow: starving && frame % 22 < 2,
    blink: asleep || pose === 'typing' || action === 'blink' || reaction === 'shy',
    bob: pose === 'done' && frame % 4 < 2 ? -2 : 0,
    step: (walking || working || dance) && frame % 2 === 0 ? 1 : 0,
    armUp: action === 'wave' && Math.floor(t / 2) % 2 === 0,
    danceLeft: dance && Math.floor(t / 2) % 2 === 0,
  };
};

const zzz = (frame: number): Rect[] => [0, 1].flatMap(k => {
  const phase = (frame + k * 6) % 12;
  const top = 4 - Math.floor(phase / 2) - k * 3;
  const left = 22 + k * 4;
  return phase < 9 ? art(left, top, ['ZZZ', '..Z', '.Z.', 'Z..', 'ZZZ'], { Z: '#e8e8e8' }) : [];
});

// Items and effects, all from the game.
const BREAD = ['..bBBb', '.bBBBBb', 'bBBBBBb', '.bbbbb.'];
const BREAD_PAL = { B: '#c8913f', b: '#8e5f25' };
const CARROT = ['....gg', '...gg.', '..OO..', '.OO...', 'OO....'];
const CARROT_PAL = { O: '#ef8a1f', g: '#4f9a2a' };
const PORKCHOP = ['.PPPw', 'PPPPw', 'PpPPw', '.PPw.'];
const PORKCHOP_PAL = { P: '#e3787a', p: '#c75a5f', w: '#f4e7e1' };
// The hunger bar's icon, shaking as it does in the game when you're hungry.
const SHANK = ['...MMm', '..MMMMm', '..MMMMm', '.bMMMm.', 'b.bm...', '.b.....'];
const SHANK_PAL = { M: '#b8662d', m: '#7d4219', b: '#efe4cc' };
const crumbs = (frame: number, x: number, y: number): Rect[] => [0, 1, 2].flatMap(k => {
  const phase = (frame + k * 3) % 9;
  return phase < 6 ? [[x + k * 2 - 1, y + phase, 1, 1, k === 1 ? '#8e5f25' : '#d9a85a'] as Rect] : [];
});
const shank = (frame: number, x: number): Rect[] => art(x + (frame % 2 ? 1 : 0), -6 + (frame % 4 < 2 ? 0 : 1), SHANK, SHANK_PAL);
// Experience orbs fly in from all sides after a reset.
const ORB_STARTS: readonly (readonly [number, number])[] = [[2, -4], [28, -2], [1, 12], [30, 14], [16, -5]];
const orbs = (frame: number): Rect[] => ORB_STARTS.flatMap(([sx, sy], k): Rect[] => {
  const p = ((frame + k * 3) % 12) / 12;
  const x = Math.round(sx + (16 - sx) * p) - 1;
  const y = Math.round(sy + (8 - sy) * p) - 1;
  const glow = (frame + k) % 4 < 2;
  return [[x, y + 1, 3, 1, '#7fd81f'], [x + 1, y, 1, 3, '#7fd81f'], [x + 1, y + 1, 1, 1, glow ? '#fffb9a' : '#d6ff52']];
});
// A red bed, side on: pillow left, blanket right. The head lies on the pillow.
const bed = (frame: number, face: Rect[]): Rect[] => [
  [3, 19, 3, 3, '#5e4426'], [26, 19, 3, 3, '#5e4426'],
  [2, 17, 28, 2, '#8b6a3e'], [2, 17, 28, 1, '#a07c4a'],
  [11, 13, 19, 4, '#a12a2a'], [11, 13, 19, 1, '#c43a3a'], [11, 16, 19, 1, '#7e1f1f'],
  [2, 13, 9, 4, '#e6e6e6'], [2, 13, 9, 1, '#ffffff'],
  ...shift(face, 3 - 12, 6),
  ...zzz(frame),
];

// ---- Faces, 8×8, placed at x 12–19 like the game's head on a 32-wide model.
type Face = (open: boolean, look: -1 | 0 | 1) => Rect[];

const steveFace: Face = (open, look) => art(12, 0, [
  'HHhHHHhH',
  'HHHHHhHH',
  'HSSSSSSH',
  'SSSSSSSS',
  !open ? 'SssSSssS' : look < 0 ? 'SBWSSBWS' : look > 0 ? 'SWBSSWBS' : 'SWBSSBWS',
  'SSSNNSSS',
  'SSMMMMSS',
  'sSSSSSSs',
], { H: '#3a2715', h: '#4c331d', S: '#c48b68', s: '#a87355', W: '#ffffff', B: '#4b3c8f', N: '#94593a', M: '#6a3f2a' });

const zombieFace: Face = open => art(12, 0, [
  'DDDDDDDD',
  'DgDDDgDD',
  'GGGGGGGG',
  'GGgGGGGG',
  open ? 'GEEGGEEG' : 'GggGGggG',
  'GGGnnGGG',
  'GgGGGGgG',
  'GGgggGGG',
], { D: '#2c4f22', G: '#4f8a3a', g: '#3e7030', E: '#0e0e0e', n: '#33602a' });

const CREEPER_PAL = { A: '#5cb546', B: '#4a9a3a', C: '#7bcb6b', D: '#3b7d2f', K: '#0f0f0f', k: '#222222' };
const creeperFace: Face = open => art(12, 0, [
  'ACAABAAC',
  'BAACAABA',
  open ? 'AKKAAKKA' : 'ADDAADDA',
  open ? 'CKKBAKKC' : 'CAABAAAC',
  'ABAkkACA',
  'AAkkkkBA',
  'BAkkkkAA',
  'AAkCAkAB',
], CREEPER_PAL);

const endermanFace: Face = (open, look) => art(12, 0, [
  'KkKKKKkK',
  'KKKjKKKK',
  'KKKKKKkK',
  'kKKKKKKK',
  open ? (look < 0 ? 'LPKKKLPK' : look > 0 ? 'KPLKKKPL' : 'PLPKKPLP') : 'KjjKKjjK',
  'KKKKKKKK',
  'KjKKKKjK',
  'KKKKKKKK',
], { K: '#141414', k: '#1e1e1e', j: '#0a0a0a', P: '#cc00fa', L: '#e58cfb' });

const SPIDER_PAL = { F: '#3d332e', f: '#2f2723', R: '#c8102e', r: '#8e0b20', H: '#ff4a4a', x: '#4a1414' };
const spiderFace: Face = open => art(12, 10, [
  'FFfFFfFF',
  'FfFFFFfF',
  open ? 'FrFFFFrF' : 'FxFFFFxF',
  open ? 'FRHFFHRF' : 'FxxFFxxF',
  open ? 'FfrFFrfF' : 'FfxFFxfF',
  'FFFFFFFF',
  'FfFffFfF',
  'FFFFFFFF',
], SPIDER_PAL);

const pigFace: Face = (open, look) => [
  ...art(12, 8, [
    'PPPPPPPP',
    'PpPPPPpP',
    'PPPPPPPP',
    open ? (look < 0 ? 'KWPPPPKW' : look > 0 ? 'WKPPPPWK' : 'WKPPPPKW') : 'ppPPPPpp',
    'PPPPPPPP',
    'PPPPPPPP',
    'PpPPPPpP',
    'pPPPPPPp',
  ], { P: '#f0a5a2', p: '#e08b8d', W: '#ffffff', K: '#1a1a1a' }),
  ...art(14, 12, ['SSSS', 'NSSN', 'SSSS'], { S: '#f7bab6', N: '#a4505e' }),
];

const golemFace = (open: boolean, look: -1 | 0 | 1, cracks: number): Rect[] => [
  ...art(12, 0, [
    'IIiIIIII',
    'IIIIIiII',
    'bbbbbbbb',
    'IbIIIIbI',
    open ? `I${look < 0 ? 'R' : 'r'}IIII${look > 0 ? 'R' : 'r'}I` : 'IiIIIIiI',
    'IIIIIIII',
    'IiIIIIII',
    'IIIIIIiI',
  ], { I: '#dcd6cc', i: '#c4bdb2', b: '#8e877c', R: '#d01e1e', r: '#a61f1f' }),
  [15, 4, 2, 5, '#c4bdb2'], [15, 8, 2, 1, '#a39c90'],
  ...(cracks > 0 ? art(12, 0, ['......c.', '.....c..', '........', 'c.......'], { c: '#5e5850' }) : []),
];

// ---- Steve and the zombie: the player model.
type Body = { shirt: string; shirtShade: string; skin: string; skinShade: string; pants: string; pantsShade: string; shoes: string };
const STEVE: Body = { shirt: '#00a3a3', shirtShade: '#008585', skin: '#c48b68', skinShade: '#a87355', pants: '#3f3fa8', pantsShade: '#2f2f86', shoes: '#4a4a4a' };
const ZOMBIE: Body = { shirt: '#00a3a3', shirtShade: '#008585', skin: '#4f8a3a', skinShade: '#3e7030', pants: '#463aa5', pantsShade: '#352b84', shoes: '#3a3a3a' };

const playerModel = (ctx: DrawContext, m: Mood, face: Face, b: Body, zombie: boolean): Rect[] => {
  const { frame, look } = ctx;
  const swing = m.working && Math.floor(frame / 2) % 2 === 0;
  // The pickaxe is in the right hand (the viewer's left), toward the face being mined.
  const rightUp = m.cheer || m.armUp || (m.danceLeft === false && ctx.action === 'dance');
  const leftUp = m.cheer || m.danceLeft || (!zombie && m.working && swing);
  // Arms: 4 wide, sleeve then hand. A zombie holds them out in front of it,
  // so from the front only the fists show.
  const arm = (x: number, up: boolean): Rect[] => zombie && !up
    ? [[x, 8, 4, 4, b.skin], [x, 11, 4, 1, b.skinShade]]
    : up
      ? [[x, 1, 4, 4, b.skin], [x, 1, 4, 1, b.skinShade], [x, 5, 4, 3, b.shirt], [x, 7, 4, 1, b.shirtShade]]
      : [[x, 8, 4, 3, b.shirt], [x, 10, 4, 1, b.shirtShade], [x, 11, 4, 4, b.skin], [x, 14, 4, 1, b.skinShade]];
  const legs: Rect[] = [
    [12 - m.step, 15, 4, 6, b.pants], [12 - m.step, 15, 1, 6, b.pantsShade], [12 - m.step, 21, 4, 1, b.shoes],
    [16 + m.step, 15, 4, 6, b.pants], [19 + m.step, 15, 1, 6, b.pantsShade], [16 + m.step, 21, 4, 1, b.shoes],
  ];
  // While hungry Steve eats bread; the zombie, rotten flesh. The hand comes up to the mouth.
  const eating: Rect[] = m.eating
    ? [[20, 4, 4, 4, b.skin], [20, 8, 4, 3, b.shirt],
      ...(zombie ? art(15, 5, ['.rRR', 'rRRr', 'RRr.'], { R: '#9a5a3a', r: '#6e3a24' }) : art(14, 5, BREAD, BREAD_PAL)),
      ...crumbs(frame, 16, 8)]
    : [];
  const pick: Rect[] = zombie || !m.working ? [] : mirror(swing
    ? [[25, 0, 1, 7, '#6b4a2a'], [22, 0, 7, 1, '#5ce1e6'], [21, 1, 2, 1, '#5ce1e6'], [27, 1, 2, 1, '#5ce1e6'], [24, 0, 3, 1, '#9ff5f7']]
    : [[24, 10, 1, 7, '#6b4a2a'], [21, 16, 7, 1, '#5ce1e6'], [20, 15, 2, 1, '#5ce1e6'], [27, 15, 2, 1, '#5ce1e6']]);
  return [
    ...legs,
    [12, 8, 8, 7, b.shirt], [12, 14, 8, 1, b.shirtShade], [15, 8, 2, 1, b.skin],
    ...arm(8, leftUp), ...(m.eating ? [] : arm(20, rightUp)),
    ...face(!m.blink, look),
    ...eating,
    ...pick,
  ];
};

// Everything shared: the bed when out, orbs after a reset, the red flash
// when starving, the shaking hunger icon for mobs that don't eat, a hop.
const finish = (ctx: DrawContext, m: Mood, body: Rect[], face: Rect[], shankFor: boolean): Rect[] => {
  if (m.out) return bed(ctx.frame, face);
  let rects = shift(body, 0, m.bob);
  if (m.hungry && shankFor && ctx.frame % 44 < 12) rects = [...rects, ...shank(ctx.frame, 13)];
  if (m.asleep) rects = [...rects, ...zzz(ctx.frame)];
  if (ctx.rested) rects = [...rects, ...orbs(ctx.frame)];
  return m.hurtNow ? hurt(rects) : rects;
};

export const drawSteve = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  return finish(ctx, m, playerModel(ctx, m, steveFace, STEVE, false), steveFace(false, 0), false);
};

export const drawZombie = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  return finish(ctx, m, playerModel(ctx, m, zombieFace, ZOMBIE, true), zombieFace(false, 0), false);
};

// Creeper: no arms, four stubby feet. Near the limit its fuse is lit: it
// swells and flashes white, as it does before it goes off.
export const drawCreeper = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const fuse = m.starving && ctx.frame % 6 < 3;
  const pal = fuse ? { A: '#f2f2f2', B: '#e0e0e0', C: '#ffffff', D: '#cfcfcf', K: '#8a8a8a', k: '#9a9a9a' } : CREEPER_PAL;
  const swell = fuse ? 1 : 0;
  const body: Rect[] = [
    ...art(12 - m.step, 16, ['AABA', 'BACA', 'AAAB', 'CABA', 'AABA', 'DDDD'], pal),
    ...art(16 + m.step, 16, ['ABAA', 'ACAB', 'BAAA', 'ABAC', 'ABAA', 'DDDD'], pal),
    ...art(12 - swell, 8, (swell ? ['AABACAABAA', 'BACAABAACA', 'AAABAACAAB', 'CAABAABACA', 'AACAABAAAB', 'BAABACAACA', 'AACAABAAAB', 'ABAACAABAA']
      : ['AABACAAB', 'BACAABAA', 'AAABAACA', 'CAABAABA', 'AACAABAA', 'BAABACAA', 'AACAABAA', 'ABAACAAB']), pal),
    ...art(12, 0, ['ACAABAAC', 'BAACAABA', !m.blink ? 'AKKAAKKA' : 'ADDAADDA', !m.blink ? 'CKKBAKKC' : 'CAABAAAC',
      'ABAkkACA', 'AAkkkkBA', 'BAkkkkAA', 'AAkCAkAB'], pal),
  ];
  return finish(ctx, m, body, creeperFace(false, 0), true);
};

// Enderman: tall and thin, 2-pixel limbs, purple eyes and portal particles.
// While Claude works it carries a block, as endermen pick blocks up.
const END_STONE = ['EeEEEeEE', 'EEEdEEEe', 'eEEEEEdE', 'EEdEeEEE', 'EEEEEEeE', 'dEeEEdEE', 'EEEEEEEE', 'EeEdEEeE'];
const END_STONE_PAL = { E: '#dbdea0', e: '#c7ca8a', d: '#eceeb8' };
export const drawEnderman = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const { frame, look } = ctx;
  const limb = '#0e0e0e';
  const carry = m.working;
  const up = m.cheer || m.armUp;
  const particles: Rect[] = m.asleep ? [] : [0, 1, 2, 3].flatMap((k): Rect[] => {
    const phase = (frame + k * 4) % 16;
    if (phase > 11) return [];
    const x = [5, 26, 8, 24][k] ?? 5;
    return [[x + (phase % 3) - 1, 18 - phase, 1, 1, ['#b337e6', '#e58cfb', '#6a1b8a', '#cc00fa'][k] ?? '#b337e6']];
  });
  const body: Rect[] = [
    ...particles,
    [13 - m.step, 13, 2, 9, limb], [17 + m.step, 13, 2, 9, limb],
    [12, 8, 8, 5, '#161616'], [12, 12, 8, 1, '#0b0b0b'],
    ...(carry
      ? [[10, 8, 2, 4, limb], [20, 8, 2, 4, limb], ...art(12, 9, END_STONE, END_STONE_PAL)] as Rect[]
      : [[10, up ? 1 : 8, 2, 12, limb], [20, up ? 1 : 8, 2, 12, limb]] as Rect[]),
    ...endermanFace(!m.blink, look),
  ];
  return finish(ctx, m, body, endermanFace(false, 0), true);
};

// Spider: a round abdomen behind the head, eight red eyes, and legs that
// rise to a knee above the body and come down wide.
export const drawSpider = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const leg = '#352c27';
  const legs = [0, 1, 2, 3].flatMap((k): Rect[] => {
    const lift = (m.step || m.cheer) && (k + ctx.frame) % 2 === 0 ? 1 : 0;
    const knee = 9 + k * 2;
    const foot = 1 + k * 2;
    return [[foot + 1, knee - 1, 11 - foot, 1, leg], [foot, knee, 1, 21 - knee - lift, leg], [foot + 1, knee - 1, 1, 1, '#463a33']];
  });
  const body: Rect[] = [
    ...legs, ...mirror(legs),
    ...art(9, 5, [
      '..ffffffffff..', '.fFfffFffffFf.', 'fffFfffffFffff', 'ffFfffFffFffFf', 'fffffFfffffFff', '.ffFffffFfffF.',
    ], { f: '#2f2723', F: '#3f342e' }),
    ...spiderFace(!m.blink, 0).map(([x, y, w, h, c]): Rect => [x + ctx.look, y, w, h, c]),
  ];
  return finish(ctx, m, body, spiderFace(false, 0).map(([x, y, w, h, c]): Rect => [x, y - 10, w, h, c]), true);
};

// Pig: the cube head with the flat snout in front of its body, four short legs.
export const drawPig = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const munch = (m.eating || m.working) && ctx.frame % 4 < 2 ? 1 : 0;
  const body: Rect[] = [
    [11 - m.step, 16, 4, 6, '#e08b8d'], [11 - m.step, 21, 4, 1, '#c97577'],
    [17 + m.step, 16, 4, 6, '#e08b8d'], [17 + m.step, 21, 4, 1, '#c97577'],
    [10, 6, 12, 10, '#e7999a'], [10, 15, 12, 1, '#d48384'],
    ...pigFace(!m.blink, ctx.look).map(([x, y, w, h, c]): Rect => [x, y + (y >= 12 && w <= 4 ? munch : 0), w, h, c]),
    ...(m.eating || m.working ? art(17, 13 + munch, CARROT, CARROT_PAL) : []),
  ];
  return finish(ctx, m, body, pigFace(false, 0).map(([x, y, w, h, c]): Rect => [x, y - 8, w, h, c]), false);
};

// Wolf, side on and tamed (red collar). Its tail is the window: up while
// there's plenty, level when hungry, low near the limit.
export const drawWolf = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const { frame, level } = ctx;
  const W = '#e3e1dd';
  const w = '#cdc9c2';
  const g = '#a8a198';
  const wag = (m.cheer || level === 'ok') && frame % 4 < 2 ? 1 : 0;
  const tail: Rect[] = level === 'critical'
    ? [[28, 9, 2, 2, w], [29, 11, 2, 5, w]]
    : level === 'low' && !m.cheer
      ? [[28, 8, 4, 2, w]]
      : [[28, 7, 2, 2, w], [29 + wag, 2, 2, 5, w]];
  const step = m.step;
  const head = m.hungry && !m.cheer ? 1 : 0;
  const body: Rect[] = [
    [11 - step, 13, 2, 9, w], [15 + step, 13, 2, 9, w], [21 + step, 13, 2, 9, w], [25 - step, 13, 2, 9, w],
    [18, 7, 10, 6, W], [18, 12, 10, 1, g], [18, 7, 10, 1, w],
    [10, 5, 8, 8, W], [10, 12, 8, 1, g],
    ...tail,
    [10, 6 + head, 2, 6, '#b02e26'], [10, 11 + head, 2, 1, '#8e2420'],
    ...art(3, 4 + head, ['.ww..ww.', '.WW..WW.', 'WWWWWWWW', !m.blink ? 'WEWWWWWW' : 'WgWWWWWW', 'WWWWWWWW', 'WWWWWWWW', 'wwwwwwww'],
      { W, w, g, E: '#1f1f1f' }),
    ...art(0, 8 + head, ['NSSS', 'SSSS', 'ssss'], { N: '#2e2e2e', S: '#d9d4cc', s: '#bdb7ad' }),
    ...(m.eating ? art(0, 11 + head, PORKCHOP, PORKCHOP_PAL) : []),
  ];
  const face = art(12, 0, ['.ww..ww.', 'WWWWWWWW', 'WgWWWWgW', 'WWWWWWWW', 'WWSSSSWW', 'WWSNNSWW', 'wwSSSSww', 'wwwwwwww'],
    { W, w, g, S: '#d9d4cc', N: '#2e2e2e' });
  return finish(ctx, m, body, face, false);
};

// Iron golem: a heavy guard, body 18 wide, long arms, vines. As it loses
// health in the game it cracks; here it cracks as the window runs low. It
// offers a poppy when you play with it.
export const drawGolem = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const { frame, level, look } = ctx;
  const I = '#dcd6cc';
  const i = '#c4bdb2';
  const v = '#4e7f2e';
  const V = '#6a9a3a';
  const cracks = level === 'critical' ? 2 : level === 'low' ? 1 : 0;
  const swing = m.working || m.step ? (frame % 4 < 2 ? 1 : -1) : 0;
  const body: Rect[] = [
    [9 - m.step, 16, 6, 6, i], [17 + m.step, 16, 6, 6, i], [9 - m.step, 21, 6, 1, '#a39c90'], [17 + m.step, 21, 6, 1, '#a39c90'],
    [7, 8, 18, 8, I], [7, 15, 18, 1, i], [8, 8, 2, 4, v], [9, 10, 1, 3, V], [21, 9, 2, 5, v], [22, 12, 1, 2, V], [15, 13, 3, 1, v],
    ...(cracks > 0 ? [[11, 9, 1, 3, '#5e5850'], [12, 11, 2, 1, '#5e5850']] as Rect[] : []),
    ...(cracks > 1 ? [[18, 10, 1, 4, '#5e5850'], [19, 13, 2, 1, '#5e5850'], [24, 9, 1, 2, '#5e5850']] as Rect[] : []),
    [3, 8 + swing, 4, 12, I], [3, 19 + swing, 4, 1, i], [3, 10 + swing, 1, 4, v],
    [25, 8 - swing, 4, 12, I], [25, 19 - swing, 4, 1, i], [28, 13 - swing, 1, 3, v],
    ...(m.cheer ? art(0, 2 - swing, ['.RR.', 'RYRR', '.RR.', '..g.', '..g.'], { R: '#d8262a', Y: '#2b2b2b', g: '#3f7a2a' }) : []),
    ...golemFace(!m.blink, look, cracks),
  ];
  return finish(ctx, m, body, golemFace(false, 0, cracks), false);
};
