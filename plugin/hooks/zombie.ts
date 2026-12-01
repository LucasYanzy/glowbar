import type { DrawContext, Rect } from './sprite';
import { mascot, sweat, zzz } from './sprite';

const skin = '#4f7a3d';
const shirt = '#2e5c57';
const pants = '#2a3a52';
const dark = '#1f2b1a';

export const drawZombie = (ctx: DrawContext): Rect[] => {
  const { pose, level, frame, hovered, look, action, t, reaction, walking } = ctx;
  const asleep = pose === 'sleep';
  const working = pose === 'working';
  const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
  const breath = pose === 'idle' && !action && frame % 28 < 2 ? 1 : 0;
  const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
  const dance = action === 'dance';
  const danceLeft = dance && Math.floor(t / 2) % 2 === 0;
  const lurch = !asleep && !cheer && !working && !dance ? [0, 1, 0, -1][Math.floor(frame / 6) % 4] : 0;
  const top = 2 + breath + (asleep ? 1 : 0);
  const eyeY = top + 2;
  const eyes: Rect[] = blink
    ? [[6, eyeY, 1, 1, dark], [9, eyeY, 1, 1, dark]]
    : [[6 + look, eyeY, 1, 1, dark], [9 + look, eyeY, 1, 1, dark]];
  const groan = cheer || working || frame % 30 < 6;
  const swing = working && Math.floor(frame / 2) % 2 === 0;
  // Arms always reach forward, the iconic zombie stagger; a dance pumps them.
  const leftY = top + 4 + (dance && danceLeft ? -2 : working && swing ? -1 : 0);
  const rightY = top + 4 + (dance && !danceLeft ? -2 : working && !swing ? -1 : 0);
  const legStep = walking && frame % 2 === 0 ? 1 : 0;
  return [
    [5, top, 6, 4, skin], ...eyes,
    [6, top + 3, 4, groan ? 2 : 1, dark],
    [4, top + 4, 8, 5, shirt], [4, top + 7, 8, 1, '#24493f'],
    [1 + lurch, leftY, 3, 2, skin], [12 + lurch, rightY, 3, 2, skin],
    [5 - legStep, top + 9, 2, 2, pants], [9 + legStep, top + 9, 2, 2, pants],
    ...(level === 'critical' && !asleep ? sweat(frame, 1, top) : []),
    ...(asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

export default mascot(drawZombie);
