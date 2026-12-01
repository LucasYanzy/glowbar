import type { DrawContext, Rect } from './sprite';
import { mascot, sweat, zzz } from './sprite';

const hide = '#e8a0ac';
const shade = '#d98a97';
const snout = '#c97b89';
const carrot = '#e8822c';
const leaf = '#4a8f3e';

export const drawPig = (ctx: DrawContext): Rect[] => {
  const { pose, level, frame, hovered, look, action, t, reaction, walking } = ctx;
  const asleep = pose === 'sleep';
  const working = pose === 'working';
  const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
  const breath = pose === 'idle' && !action && frame % 28 < 2 ? 1 : 0;
  const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
  const dance = action === 'dance';
  const top = 4 + breath + (asleep ? 1 : 0);
  const chew = !asleep && (working || cheer || frame % 16 < 4);
  const eyeY = top;
  const eyes: Rect[] = blink
    ? [[2, eyeY, 1, 1, '#5a2a30']]
    : [[2 + Math.max(-1, Math.min(1, look)), eyeY, 1, 1, '#5a2a30']];
  const legStep = (walking || working || dance) && frame % 2 === 0 ? 1 : 0;
  const tailWag = asleep ? 0 : [0, 1, 0, -1][Math.floor(frame / 4) % 4];
  return [
    [0, top, 1, 1, shade], [3, top, 1, 1, shade],
    [0, top + 1, 4, 3, hide], ...eyes,
    [0, top + 2, 2, 2, snout], [0, top + 3, 1, 1, '#8a4a52'],
    ...(chew ? [[0, top + 4, 1, 1, carrot], [0, top + 3, 1, 1, leaf]] as Rect[] : []),
    [3, top + 1, 10, 4, hide], [3, top + 5, 10, 1, shade],
    [1 - legStep, top + 5, 1, 2, shade], [4 + legStep, top + 5, 1, 2, shade],
    [8 - legStep, top + 5, 1, 2, shade], [11 + legStep, top + 5, 1, 2, shade],
    [13, top + 1 + tailWag, 1, 1, shade],
    ...(level === 'critical' && !asleep ? sweat(frame, 2, top) : []),
    ...(asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

export default mascot(drawPig);
