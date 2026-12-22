import type { DrawContext, Rect } from './sprite';

// The Minecraft cast, drawn from the game's models one model pixel at a time,
// at the models' own proportions: Steve and the zombie are 16 wide and 32
// tall (head 8, body 8×12, arms and legs 4×12), the creeper 8 by 26, the
// enderman 46 tall on 2-pixel limbs, the iron golem 26 by 43; the pig and
// the wolf stand side on, facing the face being mined, and the spider
// splays its legs. Each model is drawn in its own pixels and then fitted,
// uniformly, into the mascot's grid (16 across, ground under row 11): small
// mobs get bigger pixels, tall ones are shrunk to fit. The engine draws the
// cast 1.4× bigger (MINECRAFT_ZOOM), so a player stands about two rows tall.
//
// What they do follows the game, mapped onto the 5-hour window:
//   working              Steve swings a pickaxe at the face on his left; the
//                        enderman carries off a block, as endermen do
//   60%+ used (hungry)   no sprinting, so no hops (the engine), and the ones
//                        that eat in the game eat: bread, rotten flesh, a
//                        carrot, a porkchop; the others' eyes droop
//   85%+ (starving)      a red hurt flash now and then, as starvation damage;
//                        the creeper's fuse flashes white; the golem cracks
//   100% (out)           in bed until the reset, as you sleep through a night
// and a tamed wolf's tail sits lower as its health drops, so the wolf's tail
// is the window.
//
// No runtime imports: scripts/build-site.mjs ships this file to the website.

type Palette = Record<string, string>;
type Model = { w: number; h: number };

// Rows of characters, one per model pixel ('.' is clear); runs become rectangles.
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
const box = (x: number, y: number, w: number, h: number, c: string): Rect => [x, y, w, h, c];

// Model pixels to the mascot grid: one scale for the whole model, centred,
// standing on row 11. No model pixel is bigger than half a grid pixel.
export const scaleOf = (m: Model) => Math.min(0.5, 11 / m.h, 20 / m.w);
const bedLength = (m: Model) => 2 * 16 * scaleOf(m);
const fit = (rects: Rect[], m: Model): Rect[] => {
  const k = scaleOf(m);
  return rects.map(([x, y, w, h, c]): Rect => [8 + (x - m.w / 2) * k, 11 - (m.h - y) * k, w * k, h * k, c]);
};

// Starvation damage: the game tints a hurt mob red for a moment.
const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const redden = (c: string) => {
  if (!/^#[0-9a-f]{6}$/i.test(c)) return c;
  const [r = 0, g = 0, b = 0] = hex(c);
  return `#${[r + (255 - r) * 0.55, g * 0.45, b * 0.45].map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
};

type Mood = {
  out: boolean; asleep: boolean; working: boolean; cheer: boolean; blink: boolean;
  hungry: boolean; eating: boolean; starving: boolean; hurtNow: boolean;
  step: number; swing: boolean; armUp: boolean; danceLeft: boolean;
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
    out, asleep, working, cheer, hungry, starving,
    // Hungry and idle: a bite every few seconds.
    eating: hungry && !cheer && !working && reaction === null && frame % 44 < 12,
    hurtNow: starving && frame % 22 < 2,
    blink: asleep || pose === 'typing' || action === 'blink' || reaction === 'shy',
    step: walking || dance ? (frame % 2 === 0 ? 1 : -1) : 0,
    swing: working && Math.floor(frame / 2) % 2 === 0,
    armUp: action === 'wave' && Math.floor(t / 2) % 2 === 0,
    danceLeft: dance && Math.floor(t / 2) % 2 === 0,
  };
};

// How wide each model stands in the mascot grid, so register.tsx can put
// it right against the face being mined.
const MODELS: Record<string, Model> = {
  steve: { w: 16, h: 32 }, zombie: { w: 16, h: 32 }, creeper: { w: 10, h: 26 }, enderman: { w: 14, h: 46 },
  golem: { w: 30, h: 43 }, spider: { w: 34, h: 14 }, pig: { w: 25, h: 15 }, wolf: { w: 31, h: 17 },
};
export const standWidth = (kind: string, inBed = false): number => {
  const m = MODELS[kind];
  return m ? (inBed ? bedLength(m) : m.w * scaleOf(m)) : 16;
};
// Grid pixels one block spans for this model. Models are drawn in the game's
// own pixels, 16 to a block, so drawing one block this many grid pixels tall
// puts every creature at its true size beside the blocks it mines.
export const blockGrid = (kind: string): number => {
  const m = MODELS[kind];
  return 16 * (m ? scaleOf(m) : 0.5);
};

// ---- Overlays, in the mascot grid ------------------------------------------

const Z = '#e8e8e8';
const zzz = (frame: number, left: number, top: number): Rect[] => [0, 1].flatMap(k => {
  const phase = (frame + k * 6) % 12;
  const y = top - Math.floor(phase / 4) * 0.5 - k * 1.5;
  const x = left + k * 2;
  return phase < 9 ? [box(x, y, 1.5, 0.5, Z), box(x + 1, y + 0.5, 0.5, 0.5, Z), box(x + 0.5, y + 1, 0.5, 0.5, Z), box(x, y + 1.5, 1.5, 0.5, Z)] : [];
});

// A red bed, side on (two blocks long): pillow on the left, where the face lies.
// The bed is two blocks long, as in the game, whatever scale the sleeper is
// drawn at. It is laid out 14 grid pixels long, then scaled about its feet.
const bed = (frame: number, face: Rect[], model: Model): Rect[] => {
  const f = bedLength(model) / 14;
  const rects = [
    box(1.5, 10, 1, 1, '#5e4426'), box(13.5, 10, 1, 1, '#5e4426'),
    box(1, 9, 14, 1, '#8b6a3e'), box(1, 9, 14, 0.5, '#a07c4a'),
    box(5, 7.5, 10, 1.5, '#a12a2a'), box(5, 7.5, 10, 0.5, '#c43a3a'),
    box(1, 7.5, 4, 1.5, '#e6e6e6'), box(1, 7.5, 4, 0.5, '#ffffff'),
    // The face: 8×8 model pixels at half a grid pixel each, on the pillow.
    ...face.map(([x, y, w, h, c]): Rect => [1 + x / 2, 3.5 + y / 2, w / 2, h / 2, c]),
    ...zzz(frame, 7, 3.5),
  ];
  return rects.map(([x, y, w, h, c]): Rect => [8 + (x - 8) * f, 11 - (11 - y) * f, w * f, h * f, c]);
};

// Everything shared: bed when out, dozing z's, the red flash when starving.
const finish = (ctx: DrawContext, m: Mood, model: Model, body: Rect[], face: Rect[]): Rect[] => {
  if (m.out) return bed(ctx.frame, face, model);
  let rects = fit(body, model);
  if (m.hurtNow) rects = rects.map(([x, y, w, h, c]): Rect => [x, y, w, h, redden(c)]);
  if (m.asleep) rects = [...rects, ...zzz(ctx.frame, 12, 3)];
  return rects;
};

// Food, from the game.
const BREAD = ['.bBBBb', 'bBBBBBb', 'bBBBBBb', '.bbbbb.'];
const BREAD_PAL = { B: '#c8913f', b: '#8e5f25' };
const FLESH = ['.rRRr', 'rRRRr', 'RRrr.'];
const FLESH_PAL = { R: '#9a5a3a', r: '#6e3a24' };
const CARROT = ['OOOOgg.', '.OOOOggg', '..OO.g..'];
const CARROT_PAL = { O: '#ef8a1f', g: '#4f9a2a' };
const PORKCHOP = ['.PPPw', 'PPpPw', 'PPPPw', '.PPw.'];
const PORKCHOP_PAL = { P: '#e3787a', p: '#c75a5f', w: '#f4e7e1' };

// ---- Faces, 8×8 ------------------------------------------------------------

type Look = -1 | 0 | 1;
const STEVE_SKIN = { S: '#c4916c', s: '#a97758' };
const steveFace = (open: boolean, look: Look, x = 0, y = 0) => art(x, y, [
  'HHHHHHHH',
  'HHHhHHHH',
  'HSSSSSSH',
  'SSSSSSSS',
  !open ? 'SssSSssS' : look < 0 ? 'SBWSSBWS' : look > 0 ? 'SWBSSWBS' : 'SWBSSBWS',
  'SSSNNSSS',
  'SSMMMMSS',
  'SSMSSMSS',
], { H: '#3b2a1a', h: '#4e3722', ...STEVE_SKIN, W: '#ffffff', B: '#523d89', N: '#8b5a3c', M: '#6e4330' });

const ZOMBIE_SKIN = { S: '#4e8a3a', s: '#3b6e2c' };
const zombieFace = (open: boolean, _look: Look, x = 0, y = 0) => art(x, y, [
  'DDDDDDDD',
  'DDSDDDSD',
  'SSSSSSSS',
  'SsSSSSsS',
  open ? 'SKKSSKKS' : 'SssSSssS',
  'SSSnnSSS',
  'SSsssSSS',
  'SsSSSSsS',
], { D: '#2f5524', ...ZOMBIE_SKIN, K: '#0f0f0f', n: '#365f29' });

const CREEPER = { A: '#4fae3e', B: '#3e9431', C: '#7ccc63', D: '#2d6e26', K: '#0e0e0e' };
const CREEPER_LIT = { A: '#f2f2f2', B: '#e0e0e0', C: '#ffffff', D: '#cfcfcf', K: '#8a8a8a' };
const creeperFace = (open: boolean, tired: boolean, pal: Palette, x = 0, y = 0) => art(x, y, [
  'ACAABACA',
  'BAACAABA',
  open ? (tired ? 'ADDAADDA' : 'AKKAAKKA') : 'ABAACABA',
  open ? 'AKKBAKKA' : 'ADDBADDA',
  'CAAKKABA',
  'ABKKKKAA',
  'AAKKKKCA',
  'BAKACKAB',
], pal);

const enderFace = (open: boolean, look: Look, tired: boolean, x = 0, y = 0) => art(x, y, [
  'KkKKKKkK',
  'KKKKKKKK',
  'KKKKKKKK',
  'KKKKKKKK',
  !open ? 'KjjKKjjK' : tired ? 'KPPKKPPK' : look < 0 ? 'LPKKLPKK' : look > 0 ? 'KKPLKKPL' : 'PLPKKPLP',
  'KKKKKKKK',
  'KKKKKKKK',
  'KKKKKKKK',
], { K: '#141414', k: '#1d1d1d', j: '#2a2a2a', P: '#cc00fa', L: '#f0a6ff' });

const golemFace = (open: boolean, look: Look, tired: boolean, x = 0, y = 0) => [
  ...art(x, y, [
    'IIiIIIII',
    'IIIIIiII',
    'IIIIIIII',
    'bbbbbbbb',
    open && !tired ? `I${look < 0 ? 'R' : 'r'}IIII${look > 0 ? 'R' : 'r'}I` : 'IbIIIIbI',
    'IIIIIIII',
    'IiIIIIiI',
    'IIIIIIII',
    'IIiIIIII',
    'iIIIIIIi',
  ], { I: '#d9d3c7', i: '#c2baac', b: '#7d766b', R: '#d01e1e', r: '#a61f1f' }),
  box(x + 3, y + 5, 1, 5, '#e6e0d4'), box(x + 4, y + 5, 1, 5, '#b3ab9d'),
];

const SPIDER = { F: '#7b6858', f: '#5a4a3f', R: '#c8102e', H: '#ff5a5a', r: '#7a0b1b' };
const spiderFace = (open: boolean, tired: boolean, x = 0, y = 0) => art(x, y, [
  'FFfFFfFF',
  'FfFFFFfF',
  open ? 'RfRFFRfR' : 'FfFFFFfF',
  'FFFFFFFF',
  open ? (tired ? 'FrrFFrrF' : 'FRHFFHRF') : 'FffFFffF',
  open && !tired ? 'FRRFFRRF' : 'FFFFFFFF',
  'FFFFFFFF',
  'FfFffFfF',
], SPIDER);

const PIG = { P: '#f0a5a2', p: '#e18d8c', d: '#d47b7c', S: '#f7bdb9', K: '#1a1a1a', W: '#ffffff' };
const pigFace = (open: boolean, x = 0, y = 0) => [
  ...art(x, y, ['PPPPPPPP', 'PPPPPPPP', 'PPPPPPPP', open ? 'WKPPPPKW' : 'pdPPPPdp', 'PPPPPPPP', 'PPPPPPPP', 'PpPPPPpP', 'PPPPPPPP'], PIG),
  ...art(x + 2, y + 4, ['SSSS', 'dSSd', 'SSSS'], PIG),
];

const WOLF = { W: '#dfddd8', w: '#c9c5bd', g: '#a7a097', N: '#2e2e2e', K: '#1c1c1c' };
const wolfFace = (x = 0, y = 0) => art(x, y, [
  '.ww..ww.', 'WWWWWWWW', 'WKWWWWKW', 'WWWWWWWW', 'WWwwwwWW', 'WWwNNwWW', 'wwwwwwww', 'wwwwwwww',
], WOLF);

// ---- Steve and the zombie: the player model, front on ----------------------

type Body = { S: string; s: string; C: string; c: string; P: string; p: string; G: string };
const STEVE_BODY: Body = { ...STEVE_SKIN, C: '#00a8a8', c: '#008888', P: '#3c3ca4', p: '#2b2b82', G: '#5a5a5a' };
const ZOMBIE_BODY: Body = { ...ZOMBIE_SKIN, C: '#00a8a8', c: '#008888', P: '#463aa5', p: '#352b84', G: '#3c3c3c' };
const PLAYER: Model = { w: 16, h: 32 };

// An arm hanging at x: sleeve 4, then skin.
const arm = (x: number, b: Body, lift = 0): Rect[] => [
  box(x, 8 + lift, 4, 4, b.C), box(x, 11 + lift, 4, 1, b.c), box(x, 12 + lift, 4, 8, b.S), box(x, 19 + lift, 4, 1, b.s),
];
// Raised straight up (cheering): hand at the top.
const armUp = (x: number, b: Body): Rect[] => [box(x, -3, 4, 8, b.S), box(x, -3, 4, 1, b.s), box(x, 5, 4, 4, b.C)];

function player(ctx: DrawContext, m: Mood, b: Body, face: typeof steveFace, zombie: boolean): Rect[] {
  const legL = m.step > 0 ? 1 : 0;
  const legR = m.step < 0 ? 1 : 0;
  const legs: Rect[] = [
    box(4, 20, 4, 10 - legL, b.P), box(4, 20, 1, 10 - legL, b.p), box(4, 30 - legL, 4, 2, b.G),
    box(8, 20, 4, 10 - legR, b.P), box(11, 20, 1, 10 - legR, b.p), box(8, 30 - legR, 4, 2, b.G),
  ];
  const torso: Rect[] = [box(4, 8, 8, 12, b.C), box(4, 19, 8, 1, b.c), box(4, 8, 1, 12, b.c)];
  // The pickaxe arm is his right (the viewer's left), toward the face being mined.
  let left: Rect[];
  let right: Rect[];
  if (zombie) {
    // A zombie holds its arms out in front, so from the front only the fists show.
    left = m.cheer || m.danceLeft ? armUp(0, b) : [box(0, 8, 4, 4, b.S), box(0, 11, 4, 1, b.s)];
    right = m.cheer || m.armUp ? armUp(12, b) : [box(12, 8, 4, 4, b.S), box(12, 11, 4, 1, b.s)];
  } else {
    left = m.cheer || m.danceLeft ? armUp(0, b) : arm(0, b, m.step > 0 ? -1 : 0);
    right = m.cheer || m.armUp ? armUp(12, b) : arm(12, b, m.step < 0 ? -1 : 0);
  }
  let tool: Rect[] = [];
  if (m.working && !zombie) {
    const wood = '#6b4a2a';
    const gem = '#5ce1e6';
    // Raised out to the left, then down on the block.
    left = m.swing
      ? [box(-8, 8, 4, 4, b.S), box(-8, 8, 4, 1, b.s), box(-4, 8, 4, 4, b.C), box(0, 8, 4, 4, b.C), box(0, 11, 4, 1, b.c)]
      : arm(0, b);
    tool = m.swing
      ? [box(-7, -1, 1, 9, wood), box(-11, -2, 9, 1, gem), box(-12, -1, 2, 1, gem), box(-3, -1, 2, 1, gem), box(-8, -2, 3, 1, '#a8f6f8')]
      : [box(-8, 18, 9, 1, wood), box(-9, 14, 1, 9, gem), box(-10, 13, 1, 2, gem), box(-10, 22, 1, 2, gem)];
  }
  let food: Rect[] = [];
  if (m.eating) {
    // The hand comes up to the mouth with the food.
    right = [box(12, 8, 4, 4, b.C), box(10, 4, 4, 4, b.S)];
    food = zombie ? art(5, 4, FLESH, FLESH_PAL) : art(4, 4, BREAD, BREAD_PAL);
  }
  return [...legs, ...torso, ...left, ...right, ...face(!m.blink, ctx.look, 4, 0), ...tool, ...food];
}

export const drawSteve = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  return finish(ctx, m, PLAYER, player(ctx, m, STEVE_BODY, steveFace, false), steveFace(false, 0));
};

export const drawZombie = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  return finish(ctx, m, PLAYER, player(ctx, m, ZOMBIE_BODY, zombieFace, true), zombieFace(false, 0));
};

// ---- Creeper: head 8, body 8×12, four 4×6 feet. Near the limit its fuse is
// lit: it swells and flashes white, as it does before it goes off.

const CREEPER_MODEL: Model = { w: 10, h: 26 };
const MOTTLE = ['AABACAAB', 'BACAABAA', 'AAABAACA', 'CAABAABA', 'AACAABAA', 'BAABACAA'];
export const drawCreeper = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const fuse = m.starving && ctx.frame % 6 < 3;
  const pal = fuse ? CREEPER_LIT : CREEPER;
  const swell = fuse ? 1 : 0;
  const a = m.step > 0 ? 1 : 0;
  const b = m.step < 0 ? 1 : 0;
  const body: Rect[] = [
    ...art(1, 20 + a, ['AABA', 'BACA', 'AAAB', 'CABA', 'AABA', 'DDDD'].slice(a), pal),
    ...art(5, 20 + b, ['ABAA', 'ACAB', 'BAAA', 'ABAC', 'ABAA', 'DDDD'].slice(b), pal),
    ...art(1 - swell, 8, [...MOTTLE, ...MOTTLE].map(row => (swell ? `A${row}B` : row)), pal),
    ...(swell ? [box(0, -1, 10, 9, pal.B)] : []),
    ...creeperFace(!m.blink, m.hungry, pal, 1, 0),
  ];
  return finish(ctx, m, CREEPER_MODEL, body, creeperFace(false, false, CREEPER));
};

// ---- Enderman: 46 tall, 2-pixel arms and legs, purple eyes. While Claude
// works it carries a block in front of it, as endermen pick blocks up.

const ENDER_MODEL: Model = { w: 14, h: 46 };
const END_STONE = ['EeEEEeEE', 'EEEdEEEe', 'eEEEEEdE', 'EEdEeEEE', 'EEEEEEeE', 'dEeEEdEE', 'EEEEEEEE', 'EeEdEEeE'];
const END_STONE_PAL = { E: '#dbdea0', e: '#c5c88a', d: '#eceeb8' };
export const drawEnderman = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const limb = '#101010';
  const legA = m.step > 0 ? 1 : 0;
  const legB = m.step < 0 ? 1 : 0;
  const up = m.cheer || m.armUp;
  const body: Rect[] = [
    box(4, 20 + legA, 2, 26 - legA, limb), box(8, 20 + legB, 2, 26 - legB, limb),
    box(3, 8, 8, 12, '#171717'), box(3, 19, 8, 1, '#0c0c0c'),
    ...(m.working
      ? [box(1, 8, 2, 4, limb), box(11, 8, 2, 4, limb), ...art(3, 10, END_STONE, END_STONE_PAL)]
      : up ? [box(1, -4, 2, 12, limb), box(11, -4, 2, 12, limb)] : [box(1, 8, 2, 30, limb), box(11, 8, 2, 30, limb)]),
    ...enderFace(!m.blink, ctx.look, m.hungry, 3, 0),
  ];
  // Two portal particles drift up beside it.
  const particles: Rect[] = m.asleep ? [] : [0, 1].flatMap((k): Rect[] => {
    const phase = (ctx.frame + k * 7) % 14;
    return phase < 10 ? [box(k ? 13 : 0, 40 - phase * 3, 1, 1, k ? '#cc00fa' : '#e58cfb')] : [];
  });
  return finish(ctx, m, ENDER_MODEL, [...particles, ...body], enderFace(false, 0, false));
};

// ---- Iron golem: 26 wide, 43 tall, arms to its knees, vines. It cracks as
// it loses health in the game; here, as the window runs low. It holds out a
// poppy when you play with it.

const GOLEM_MODEL: Model = { w: 30, h: 43 };
export const drawGolem = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const { frame, level, look } = ctx;
  const I = '#d9d3c7';
  const i = '#b9b1a3';
  const v = '#4e7f2e';
  const crack = '#5e5850';
  const cracks = level === 'critical' ? 2 : level === 'low' ? 1 : 0;
  const swing = m.working || m.step ? (frame % 4 < 2 ? 1 : -1) : 0;
  const x0 = 2;
  const body: Rect[] = [
    // Legs and waist.
    box(x0 + 6, 26 + (m.step > 0 ? 1 : 0), 6, 17 - (m.step > 0 ? 1 : 0), i), box(x0 + 14, 26 + (m.step < 0 ? 1 : 0), 6, 17 - (m.step < 0 ? 1 : 0), i),
    box(x0 + 7, 32, 1, 6, v),
    box(x0 + 8, 21, 10, 5, I), box(x0 + 8, 25, 10, 1, i),
    // Chest, with vines.
    box(x0 + 4, 9, 18, 12, I), box(x0 + 4, 20, 18, 1, i), box(x0 + 5, 10, 2, 6, v), box(x0 + 6, 13, 1, 4, '#6a9a3a'),
    box(x0 + 18, 11, 2, 7, v), box(x0 + 12, 18, 4, 1, v),
    ...(cracks > 0 ? [box(x0 + 9, 11, 1, 4, crack), box(x0 + 10, 14, 2, 1, crack), box(x0 + 16, 20, 1, 4, crack)] : []),
    ...(cracks > 1 ? [box(x0 + 15, 12, 1, 5, crack), box(x0 + 16, 16, 3, 1, crack), box(x0 + 7, 29, 1, 4, crack), box(x0 + 17, 33, 2, 1, crack)] : []),
    // Arms, swinging as it walks.
    box(x0, 9 + swing, 4, 30, I), box(x0 + 3, 9 + swing, 1, 30, i), box(x0, 38 + swing, 4, 1, i), box(x0 + 1, 14 + swing, 1, 6, v),
    box(x0 + 22, 9 - swing, 4, 30, I), box(x0 + 22, 9 - swing, 1, 30, i), box(x0 + 22, 38 - swing, 4, 1, i), box(x0 + 24, 22 - swing, 1, 5, v),
    ...golemFace(!m.blink, look, m.hungry, x0 + 9, 0),
    ...(cracks > 1 ? [box(x0 + 10, 1, 1, 2, crack), box(x0 + 11, 2, 1, 1, crack)] : []),
    ...(m.cheer ? art(x0 - 3, 33 + swing, ['.RR.', 'RKRR', '.RR.', '..g.', '..g.'], { R: '#d8262a', K: '#2b2b2b', g: '#3f7a2a' }) : []),
  ];
  return finish(ctx, m, GOLEM_MODEL, body, golemFace(false, 0, false));
};

// ---- Spider, front on: the round abdomen behind its head, eight red eyes,
// and eight straight legs splayed out to the ground.

const SPIDER_MODEL: Model = { w: 34, h: 14 };
export const drawSpider = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  // Lighter than the game's near-black, or it is lost against the tunnel wall.
  const leg = '#6a594c';
  const legs = [0, 1, 2, 3].flatMap((k): Rect[] => {
    const lift = (m.step || m.working) && (k + ctx.frame) % 2 === 0 ? 1 : 0;
    const startX = 12;
    const startY = 5 + k;
    const endX = [0, 2, 4, 6][k] ?? 0;
    const out: Rect[] = [];
    // A straight leg from the body down to its foot, two pixels thick.
    const steps = startX - endX;
    for (let s = 0; s <= steps; s++) {
      const y = Math.round(startY + (13 - lift - startY) * (s / steps));
      out.push(box(startX - s, y - 1, 1, 2, leg));
    }
    return out;
  });
  const mirror = (rects: Rect[]) => rects.map(([x, y, w, h, c]): Rect => [34 - x - w, y, w, h, c]);
  const body: Rect[] = [
    ...legs, ...mirror(legs),
    ...art(12, 0, ['.ffffffff.', 'fFfffFffff', 'ffffFfffFf', 'fFfffffFff', 'ffffFfffff', 'fffFffffFf', 'fFffffFfff', '.ffffffff.'], { f: '#54463c', F: '#6e5d50' }),
    ...spiderFace(!m.blink, m.hungry, 13 + ctx.look, 4),
  ];
  return finish(ctx, m, SPIDER_MODEL, body, spiderFace(false, false));
};

// ---- Pig, side on, facing the face being mined: the cube head with its
// snout, a long body, four short legs. It eats a carrot.

const PIG_MODEL: Model = { w: 25, h: 15 };
export const drawPig = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const munch = (m.eating || m.working) && ctx.frame % 4 < 2 ? 1 : 0;
  const a = m.step > 0 ? 1 : 0;
  const b = m.step < 0 ? 1 : 0;
  const body: Rect[] = [
    // Far legs, a shade darker, then the near ones.
    box(12, 9 + b, 3, 6 - b, PIG.d), box(21, 9 + a, 3, 6 - a, PIG.d),
    box(9, 9 + a, 4, 6 - a, PIG.p), box(18, 9 + b, 4, 6 - b, PIG.p),
    box(8, 1, 16, 8, PIG.P), box(8, 8, 16, 1, PIG.p), box(23, 2, 1, 6, PIG.p),
    box(13, 3, 1, 1, PIG.p), box(18, 5, 1, 1, PIG.p), box(20, 2, 1, 1, PIG.p),
    // Head and snout.
    box(1, munch, 8, 8, PIG.P), box(1, 7 + munch, 8, 1, PIG.p),
    box(0, 4 + munch, 1, 3, PIG.S), box(0, 5 + munch, 1, 1, PIG.d),
    ...(m.blink ? [box(3, 3 + munch, 2, 1, PIG.d)] : [box(3, 3 + munch, 1, 1, PIG.K), box(4, 3 + munch, 1, 1, PIG.W)]),
    ...(m.eating || m.working ? art(-6, 6 + munch, CARROT, CARROT_PAL) : []),
  ];
  return finish(ctx, m, PIG_MODEL, body, pigFace(false));
};

// ---- Wolf, side on and tamed (red collar), facing the face. Its tail is the
// window: up while there's plenty, level when hungry, low near the limit.

const WOLF_MODEL: Model = { w: 31, h: 17 };
export const drawWolf = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const { frame, level } = ctx;
  const head = m.hungry && !m.cheer ? 1 : 0;
  const wag = (m.cheer || level === 'ok') && frame % 4 < 2 ? 1 : 0;
  const tail: Rect[] = level === 'critical'
    ? [box(24, 6, 2, 2, WOLF.w), box(25, 8, 2, 6, WOLF.w)]
    : level === 'low' && !m.cheer
      ? [box(24, 5, 7, 2, WOLF.w)]
      : [box(24, 4, 2, 2, WOLF.w), box(25 + wag, 0, 2, 5, WOLF.w)];
  const a = m.step > 0 ? 1 : 0;
  const b = m.step < 0 ? 1 : 0;
  const body: Rect[] = [
    box(12, 9 + b, 2, 8 - b, WOLF.g), box(22, 9 + a, 2, 8 - a, WOLF.g),
    box(10, 9 + a, 2, 8 - a, WOLF.w), box(20, 9 + b, 2, 8 - b, WOLF.w),
    ...tail,
    box(15, 4, 9, 6, WOLF.W), box(15, 9, 9, 1, WOLF.w),
    box(8, 3, 8, 7, WOLF.W), box(8, 9, 8, 1, WOLF.w), box(9, 3, 6, 1, WOLF.w),
    box(8, 3 + head, 1, 6, '#b02e26'), box(8, 8 + head, 1, 1, '#8e2420'),
    // Head, ears and snout.
    box(4, 2 + head, 5, 6, WOLF.W), box(4, 7 + head, 5, 1, WOLF.w),
    box(5, head, 2, 2, WOLF.w), box(8, head, 1, 2, WOLF.g),
    box(0, 4 + head, 4, 3, WOLF.W), box(0, 6 + head, 4, 1, WOLF.w), box(0, 4 + head, 1, 1, WOLF.N),
    box(5, 4 + head, 1, 1, m.blink ? WOLF.w : WOLF.K),
    ...(m.eating ? art(-4, 5 + head, PORKCHOP, PORKCHOP_PAL) : []),
  ];
  return finish(ctx, m, WOLF_MODEL, body, wolfFace());
};
