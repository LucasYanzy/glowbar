import type { DrawContext, Rect } from './sprite';
import { mascot, sweat, zzz } from './sprite';

const body = '#1c1a1a';
const shade = '#2e2a2a';
const eye = '#e0342f';

export const drawSpider = (ctx: DrawContext): Rect[] => {
  const { pose, level, frame, hovered, look, action, reaction, walking } = ctx;
  const asleep = pose === 'sleep';
  const working = pose === 'working';
  const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
  const breath = pose === 'idle' && !action && frame % 28 < 2 ? 1 : 0;
  const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
  const dance = action === 'dance';
  const top = 3 + breath + (asleep ? 1 : 0);
  const eyeY = top + 1;
  const glow = cheer ? '#ff6a5e' : eye;
  const eyes: Rect[] = blink
    ? [[6, eyeY, 1, 1, eye], [9, eyeY, 1, 1, eye]]
    : [[6 + look, eyeY, 1, 1, glow], [9 + look, eyeY, 1, 1, glow],
      [5 + look, eyeY + 1, 1, 1, eye], [10 + look, eyeY + 1, 1, 1, eye]];
  const step = (walking || working || dance) && frame % 2 === 0 ? 1 : 0;
  const legY = top + 3;
  const legs: Rect[] = [
    [1, legY, 2, 1, shade], [13, legY, 2, 1, shade],
    [0, legY + 1 - step, 2, 1, shade], [14, legY + 1 - step, 2, 1, shade],
    [1, legY + 2, 2, 1, shade], [13, legY + 2, 2, 1, shade],
    [2, legY + 3 + step, 2, 1, shade], [12, legY + 3 + step, 2, 1, shade],
  ];
  return [
    [4, top, 8, 4, body], [3, top + 1, 1, 2, shade], [12, top + 1, 1, 2, shade],
    [5, top - 1, 6, 1, body],
    ...eyes,
    [6, top + 4, 4, 4, body],
    ...legs,
    ...(dance ? [[7, top - 2, 2, 1, shade]] as Rect[] : []),
    ...(level === 'critical' && !asleep ? sweat(frame, 1, top) : []),
    ...(asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

export default mascot(drawSpider);
