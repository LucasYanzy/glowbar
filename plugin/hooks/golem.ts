import type { GlowLevel } from './mascot-types';
import type { DrawContext, Rect } from './sprite';
import { mascot, sweat, zzz } from './sprite';

const iron = '#9fa3a6';
const seam = '#6d7174';
const mark = '#c2501f';

// The flower it holds shows how much of the 5-hour window is left: fresh
// and bright while there's plenty, wilted once it's running low.
const flower: Record<GlowLevel, string> = { ok: '#e23b3b', low: '#e2a23b', critical: '#8a7a5a', unknown: '#8b8b8b' };

export const drawGolem = (ctx: DrawContext): Rect[] => {
  const { pose, level, frame, hovered, look, action, t, reaction, walking } = ctx;
  const asleep = pose === 'sleep';
  const working = pose === 'working';
  const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
  // A heavy creature: it breathes and idles slower than the others.
  const breath = pose === 'idle' && !action && frame % 40 < 2 ? 1 : 0;
  const blink = asleep || action === 'blink' || reaction === 'shy';
  const dance = action === 'dance';
  const danceLeft = dance && Math.floor(t / 3) % 2 === 0;
  const swing = working && Math.floor(frame / 3) % 2 === 0;
  const waveUp = action === 'wave' && Math.floor(t / 3) % 2 === 0;
  const top = 1 + breath + (asleep ? 1 : 0);
  const eyeY = top + 1;
  const eyes: Rect[] = blink
    ? [[6, eyeY, 4, 1, seam]]
    : [[6 + look, eyeY, 1, 2, mark], [9 + look, eyeY, 1, 2, mark]];
  const rightUp = waveUp || cheer || (dance && !danceLeft) || (working && swing);
  const leftUp = cheer || (dance && danceLeft) || (working && !swing);
  const legStep = walking && frame % 3 === 0 ? 1 : 0;
  return [
    [4, top, 8, 4, iron], ...eyes, [7, top + 3, 2, 1, mark],
    [2, top + 4, 12, 6, iron],
    [2, top + 4, 1, 6, seam], [13, top + 4, 1, 6, seam],
    [7, top + 5, 2, 4, seam],
    [0, top + 4 + (leftUp ? -2 : 0), 2, 4, iron],
    [14, top + 4 + (rightUp ? -2 : 0), 2, 4, iron],
    ...(rightUp ? (() => {
      const armTop = top + 4 - 2;
      return [[16, armTop + 1, 1, 1, '#4a8f3e'], [16, armTop, 1, 1, flower[level]]] as Rect[];
    })() : []),
    [3 - legStep, top + 10, 3, 2, iron], [10 + legStep, top + 10, 3, 2, iron],
    ...(level === 'critical' && !asleep ? sweat(frame, 2, top) : []),
    ...(asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

export default mascot(drawGolem);
