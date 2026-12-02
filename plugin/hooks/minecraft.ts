import type { DrawContext, Rect } from './sprite';

// The Minecraft cast: eight blocky mobs drawn on the same 16-pixel grid as the
// crab, with the same energy rules (lively under 60% of the 5-hour window,
// drowsy past it, nervous near the limit, flat out at 100%), each in its own
// way: the wolf's tail drops the way a tamed wolf's tail shows its health, and
// the creeper starts to flash white near the limit, as if its fuse were lit.
//
// This file has no runtime imports on purpose: scripts/build-site.mjs strips
// the types and ships it to the website as docs/minecraft.js, so the site and
// the plugin always draw the same pixels.

type Mood = {
  asleep: boolean; working: boolean; cheer: boolean; tired: boolean; blink: boolean;
  bob: number; sag: number; step: number; waveUp: boolean; danceLeft: boolean; dance: boolean;
};

const mood = (ctx: DrawContext): Mood => {
  const { pose, level, frame, hovered, action, t, reaction, walking } = ctx;
  const asleep = pose === 'sleep';
  const working = pose === 'working';
  const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
  // Past 60% of the 5-hour window: heavy lids and a slouch, until you play with it.
  const tired = level === 'low' && !asleep && !cheer && reaction === null;
  const dance = action === 'dance';
  return {
    asleep, working, cheer, tired, dance,
    blink: asleep || pose === 'typing' || action === 'blink' || reaction === 'shy',
    bob: (pose === 'idle' && !action && frame % 28 < 2 ? 1 : 0) + (pose === 'done' && frame % 4 < 2 ? -1 : 0),
    sag: asleep || tired ? 1 : 0,
    step: (walking || working || dance) && frame % 2 === 0 ? 1 : 0,
    waveUp: action === 'wave' && Math.floor(t / 2) % 2 === 0,
    danceLeft: dance && Math.floor(t / 2) % 2 === 0,
  };
};

const zzz = (frame: number, color: string): Rect[] => [0, 1].flatMap(k => {
  const phase = (frame + k * 6) % 12;
  const top = 2 - Math.floor(phase / 4) - k;
  const left = 12 + k * 2;
  return phase < 9 ? [[left, top, 2, 1, color], [left + 1, top + 1, 1, 1, color], [left, top + 2, 2, 1, color]] as Rect[] : [];
});
const sweat = (frame: number, left: number, top: number): Rect[] =>
  (frame % 10 < 7 ? [[left, top + (frame % 10 < 4 ? 0 : 1), 1, 2, '#8ec5ff']] : []);
const nervous = (ctx: DrawContext, m: Mood) => ctx.level === 'critical' && !m.asleep;
// Legs that start at row y and reach the ground (row 10), squashed when sagging,
// lifted off it during a jump.
const reach = (y: number, full: number) => Math.max(1, Math.min(full, 11 - y));

// A humanoid: Steve and the zombie share the body and differ in colors, face and arms.
type Humanoid = { hair: string; skin: string; shade: string; shirt: string; pants: string; eyeWhite: string; eye: string; mouth: string };
const humanoid = (ctx: DrawContext, c: Humanoid, arms: 'normal' | 'forward', tool: boolean): Rect[] => {
  const m = mood(ctx);
  const { frame, look } = ctx;
  const top = Math.min(1, m.bob + m.sag);
  const swing = m.working && Math.floor(frame / 2) % 2 === 0;
  const rightUp = m.cheer || m.waveUp || (m.dance && !m.danceLeft) || (tool && swing);
  const leftUp = m.cheer || (m.dance && m.danceLeft);
  // Eyes: white then pupil; the pupils move to follow the pointer.
  const pupilLeft = look === 1 ? 6 : 5;
  const pupilRight = look === -1 ? 9 : 10;
  const eyeY = top + 2;
  const eyes: Rect[] = m.blink
    ? [[5, eyeY, 2, 1, c.shade], [9, eyeY, 2, 1, c.shade]]
    : m.tired
      ? [[5, eyeY, 2, 1, c.shade], [9, eyeY, 2, 1, c.shade], [pupilLeft, eyeY, 1, 1, c.eye], [pupilRight, eyeY, 1, 1, c.eye]]
      : [[5, eyeY, 2, 1, c.eyeWhite], [9, eyeY, 2, 1, c.eyeWhite],
        [look === 0 ? 6 : pupilLeft, eyeY, 1, 1, c.eye], [look === 0 ? 9 : pupilRight, eyeY, 1, 1, c.eye]];
  const arm = (left: number, up: boolean): Rect[] => arms === 'forward' && !up
    // Arms held out in front, the way zombies walk.
    ? [[left, top + 6, 2, 1, c.shirt], [left, top + 7, 2, 1, c.skin]]
    : up
      ? [[left, top + 3, 2, 2, c.skin], [left, top + 5, 2, 2, c.shirt]]
      : [[left, top + 6, 2, 1, c.shirt], [left, top + 7, 2, 2, c.skin]];
  const legs: Rect[] = [[5 - m.step, top + 9, 3, reach(top + 9, 2), c.pants], [8 + m.step, top + 9, 3, reach(top + 9, 2), c.pants]];
  const pick: Rect[] = !tool || !m.working ? [] : rightUp
    ? [[13, top + 0, 1, 4, '#6b4a2a'], [11, top + 0, 5, 1, '#5ce1e6'], [11, top + 1, 1, 1, '#5ce1e6'], [15, top + 1, 1, 1, '#5ce1e6']]
    : [[13, top + 7, 1, 3, '#6b4a2a'], [12, top + 9, 3, 1, '#5ce1e6']];
  return [
    ...legs,
    [5, top + 6, 6, 3, c.shirt], [7, top + 6, 2, 1, c.skin],
    ...arm(3, leftUp), ...arm(11, rightUp),
    [5, top, 6, 6, c.skin], [5, top, 6, 1, c.hair], [5, top + 1, 1, 1, c.hair], [10, top + 1, 1, 1, c.hair],
    ...eyes,
    [7, top + 3, 2, 1, c.shade], [6, top + 4, 4, 1, c.mouth],
    ...pick,
    ...(nervous(ctx, m) ? sweat(frame, 1, top + 1) : []),
    ...(m.asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

export const drawSteve = (ctx: DrawContext): Rect[] => humanoid(ctx, {
  hair: '#3b2a1a', skin: '#c99068', shade: '#9c6a4a', shirt: '#2fa8a8', pants: '#3b3b9a',
  eyeWhite: '#ffffff', eye: '#4a3fb8', mouth: '#7a4a32',
}, 'normal', true);

export const drawZombie = (ctx: DrawContext): Rect[] => humanoid(ctx, {
  hair: '#2f5a26', skin: '#5f9e4a', shade: '#3f7034', shirt: '#2a9a9a', pants: '#463aa5',
  eyeWhite: '#203a1c', eye: '#0d0d0d', mouth: '#2f5a26',
}, 'forward', false);

// Creeper: the face is the whole character. Near the limit it flashes white,
// the way a creeper does right before it goes off.
const CREEPER_SPOTS: readonly (readonly [number, number, 0 | 1])[] = [
  [4, 0, 1], [7, 0, 0], [10, 1, 1], [4, 3, 0], [11, 4, 1], [5, 5, 1], [10, 5, 0],
  [6, 6, 0], [9, 7, 1], [5, 8, 1], [8, 8, 0], [4, 9, 0], [10, 10, 1],
];
export const drawCreeper = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const { frame, look } = ctx;
  const fuse = nervous(ctx, m) && frame % 6 < 3;
  const base = fuse ? '#f4f4f4' : '#4fae46';
  const light = fuse ? '#ffffff' : '#82d468';
  const dark = fuse ? '#d8d8d8' : '#2f7d2b';
  const face = fuse ? '#9a9a9a' : '#101010';
  const top = Math.min(1, m.bob + m.sag);
  const f = 4 + look;
  const eyes: Rect[] = m.blink
    ? [[f + 1, top + 2, 2, 1, dark], [f + 5, top + 2, 2, 1, dark]]
    : m.tired
      ? [[f + 1, top + 2, 2, 1, face], [f + 5, top + 2, 2, 1, face]]
      : [[f + 1, top + 1, 2, 2, face], [f + 5, top + 1, 2, 2, face]];
  return [
    [4 - m.step, top + 9, 4, reach(top + 9, 2), base], [8 + m.step, top + 9, 4, reach(top + 9, 2), base],
    [5, top + 6, 6, 3, base],
    [4, top, 8, 6, base],
    ...CREEPER_SPOTS.filter(([, y]) => top + y <= 10).map(([x, y, k]): Rect => [x, top + y, 1, 1, k ? light : dark]),
    ...eyes,
    [f + 3, top + 3, 2, 1, face], [f + 2, top + 4, 4, 1, face], [f + 2, top + 5, 1, 1, face], [f + 5, top + 5, 1, 1, face],
    ...(m.asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

// Enderman: tall and thin, purple eyes and drifting purple specks. While
// Claude works it carries a grass block about, as endermen do.
export const drawEnderman = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const { frame, look } = ctx;
  const top = Math.min(1, m.bob + m.sag);
  const body = '#161616';
  const limb = '#0e0e0e';
  const eyeHi = m.tired || m.asleep ? '#7a3f8a' : '#e27af7';
  const eyeLo = m.tired || m.asleep ? '#4a2456' : '#c22ce6';
  const carry = m.working;
  const eyes: Rect[] = m.blink
    ? [[5 + look, top + 2, 2, 1, '#3a1f40'], [9 + look, top + 2, 2, 1, '#3a1f40']]
    : [[5 + look, top + 2, 1, 1, eyeLo], [6 + look, top + 2, 1, 1, eyeHi], [9 + look, top + 2, 1, 1, eyeHi], [10 + look, top + 2, 1, 1, eyeLo]];
  const specks: Rect[] = m.asleep ? [] : [0, 1, 2].flatMap((k): Rect[] => {
    const phase = (frame + k * 5) % 15;
    if (phase > 9) return [];
    return [[[2, 13, 14][k] ?? 2, 9 - Math.floor(phase / (nervous(ctx, m) ? 1 : 2)) % 10, 1, 1, phase % 3 === 0 ? '#e27af7' : '#a03fc0']];
  });
  const armUp = m.cheer || m.waveUp;
  return [
    ...specks,
    [6 - m.step, top + 7, 1, reach(top + 7, 4), limb], [9 + m.step, top + 7, 1, reach(top + 7, 4), limb],
    [6, top + 4, 4, 3, body],
    ...(carry
      ? [[5, top + 5, 1, 2, limb], [10, top + 5, 1, 2, limb],
        [6, top + 4, 4, 1, '#6fb542'], [6, top + 5, 4, 2, '#8b5a2b'], [7, top + 5, 1, 1, '#6fb542']] as Rect[]
      : [[5, top + (armUp ? 1 : 4), 1, 6, limb], [10, top + (armUp ? 1 : 4), 1, 6, limb]] as Rect[]),
    [4, top, 8, 4, body],
    ...eyes,
    ...(nervous(ctx, m) ? sweat(frame, 2, top) : []),
    ...(m.asleep ? zzz(frame, '#b08ac0') : []),
  ];
};

// Spider: a dark body, eight red eyes and three bent legs a side that scuttle.
export const drawSpider = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const { frame, look } = ctx;
  const top = Math.min(1, m.bob + m.sag);
  const leg = '#3d332c';
  const eye = m.asleep ? '#4a1414' : m.tired ? '#8a2020' : '#e02a2a';
  const small = m.asleep ? '#3a1010' : '#b81e1e';
  const legs = (side: 'l' | 'r'): Rect[] => [0, 1, 2].flatMap((k): Rect[] => {
    const lift = (m.step + k) % 2 === 0 && (m.step || m.cheer) ? -1 : 0;
    const y = top + 4 + k * 2 + lift;
    const rects: Rect[] = [[1 + (k === 0 ? 0 : 1), y, 3 - (k === 0 ? 0 : 1), 1, leg], [k === 0 ? 0 : 1, y + 1, 1, reach(y + 1, 2), leg]];
    return side === 'l' ? rects : rects.map(([x, ry, w, h, c]): Rect => [16 - x - w, ry, w, h, c]);
  });
  const eyes: Rect[] = m.blink
    ? [[5 + look, top + 6, 2, 1, '#3a1010'], [9 + look, top + 6, 2, 1, '#3a1010']]
    : [[5 + look, top + 6, 2, 1, eye], [9 + look, top + 6, 2, 1, eye], [7 + look, top + 7, 2, 1, small],
      [4 + look, top + 7, 1, 1, small], [11 + look, top + 7, 1, 1, small]];
  return [
    [3, top + 3, 10, 3, '#43382f'], [5, top + 3, 2, 1, '#57493d'], [9, top + 4, 2, 1, '#57493d'],
    ...legs('l'), ...legs('r'),
    [4, top + 5, 8, 4, '#544639'], [4, top + 8, 8, 1, '#3d332c'],
    ...eyes,
    ...(nervous(ctx, m) ? sweat(frame, 13, top + 1) : []),
    ...(m.asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

// Pig: a pink cube head with the flat snout, trotting on four short legs.
export const drawPig = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const { frame, look } = ctx;
  const top = Math.min(1, m.bob + m.sag);
  const pink = '#f0a5a2';
  const shade = '#d98a8c';
  const eyes: Rect[] = m.blink
    ? [[4, top + 3, 2, 1, shade], [10, top + 3, 2, 1, shade]]
    : m.tired
      ? [[4, top + 3, 2, 1, shade], [look === 1 ? 5 : 4, top + 3, 1, 1, '#1a1a1a'], [10, top + 3, 2, 1, shade], [look === -1 ? 10 : 11, top + 3, 1, 1, '#1a1a1a']]
      : [[4, top + 3, 2, 1, '#ffffff'], [look === -1 ? 4 : 5, top + 3, 1, 1, '#1a1a1a'],
        [10, top + 3, 2, 1, '#ffffff'], [look === 1 ? 11 : 10, top + 3, 1, 1, '#1a1a1a']];
  const munch = m.working && frame % 4 < 2;
  return [
    [4 - m.step, top + 9, 2, reach(top + 9, 2), shade], [10 + m.step, top + 9, 2, reach(top + 9, 2), shade],
    [3, top + 7, 10, 2, shade],
    [3, top + 1, 10, 7, pink], [3, top + 7, 10, 1, shade],
    ...eyes,
    [6, top + 5 + (munch ? 1 : 0), 4, 2, '#f6c0bd'], [6, top + 5 + (munch ? 1 : 0), 1, 1, '#9b4f5e'], [9, top + 5 + (munch ? 1 : 0), 1, 1, '#9b4f5e'],
    ...(m.working ? [[11, top + 6, 3, 1, '#e8822c'], [14, top + 5, 1, 2, '#4a8f3e']] as Rect[] : []),
    ...(nervous(ctx, m) ? sweat(frame, 1, top + 1) : []),
    ...(m.asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

// Wolf, side on, with a red collar. A tamed wolf's tail shows its health; this
// one's shows the 5-hour window: up and wagging, level, then drooping.
export const drawWolf = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const { frame, level } = ctx;
  const top = m.bob;
  const fur = '#e4e2de';
  const back = '#c9c6c0';
  const head = top + m.sag;
  const wag = m.cheer || (!m.asleep && level === 'ok' && frame % 6 < 3) ? 1 : 0;
  const tail: Rect[] = m.asleep || level === 'critical' || level === 'out'
    ? [[14, top + 5, 1, 3, back]]
    : level === 'low' && !m.cheer
      ? [[14, top + 4, 2, 1, back], [15, top + 5, 1, 1, back]]
      : [[14, top + 3, 1, 2, back], [14 + wag, top + 1, 1, 2, back]];
  const eye: Rect[] = m.blink || m.tired ? [[3, head + 4, 1, 1, '#7a7670']] : [[3, head + 4, 1, 1, '#1d1d1d']];
  return [
    ...[7, 9, 11, 13].map((x, i): Rect => [x + (i % 2 ? m.step : -m.step), top + 8, 1, reach(top + 8, 3), back]),
    [6, top + 4, 8, 4, fur], [7, top + 4, 7, 1, back],
    ...tail,
    [1, head + 3, 5, 4, fur], [2, head + 2, 1, 1, back], [4, head + 2, 1, 1, back],
    [0, head + 5, 2, 2, '#cfc6b8'], [0, head + 5, 1, 1, '#2b2b2b'],
    ...(m.cheer && !m.asleep ? [[1, head + 7, 1, 1, '#e66a7a']] as Rect[] : []),
    ...eye,
    [6, head + 4, 1, 3, '#b02e26'],
    ...(nervous(ctx, m) ? sweat(frame, 5, head) : []),
    ...(m.asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

// Iron golem: a tall, heavy guard with vines and a long nose. It offers a
// poppy when you play with it.
export const drawGolem = (ctx: DrawContext): Rect[] => {
  const m = mood(ctx);
  const { frame, look } = ctx;
  const top = Math.min(1, m.bob + m.sag);
  const iron = '#d9d3c3';
  const shade = '#b4ad9c';
  const vine = '#4f7f2f';
  const swing = m.working || m.step ? (frame % 4 < 2 ? 1 : -1) : 0;
  const eye = m.asleep || m.blink ? shade : m.tired ? '#6a2a24' : '#b3261e';
  return [
    [5 - m.step, top + 8, 2, reach(top + 8, 3), shade], [9 + m.step, top + 8, 2, reach(top + 8, 3), shade],
    [4, top + 4, 8, 4, iron], [4, top + 7, 8, 1, shade], [4, top + 4, 1, 2, vine], [11, top + 5, 1, 2, vine], [8, top + 7, 1, 1, vine],
    [1, top + 4 + swing, 2, 6, iron], [13, top + 4 - swing, 2, 6, iron], [1, top + 6 + swing, 1, 1, vine],
    ...(m.cheer ? [[0, top + 3 - swing, 1, 1, '#d8262a'], [0, top + 4 - swing, 1, 1, '#3f7a2a']] as Rect[] : []),
    [6, top, 4, 4, iron], [6, top + 1, 4, 1, '#8f8a7e'],
    [6 + Math.max(0, look), top + 2, 1, 1, eye], [9 + Math.min(0, look), top + 2, 1, 1, eye],
    [7, top + 2, 2, 3, shade],
    ...(nervous(ctx, m) ? sweat(frame, 11, top) : []),
    ...(m.asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};
