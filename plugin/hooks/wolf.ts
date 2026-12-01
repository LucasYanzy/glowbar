import type { DrawContext, Rect } from './sprite';
import { mascot, sweat, zzz } from './sprite';

const fur = '#9a9a9a';
const furDark = '#7a7a7a';
const belly = '#d8d8d8';
const collar = '#c23b3b';

export const drawWolf = (ctx: DrawContext): Rect[] => {
  const { pose, level, frame, hovered, look, action, t, reaction, walking } = ctx;
  const asleep = pose === 'sleep';
  const working = pose === 'working';
  const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
  const breath = pose === 'idle' && !action && frame % 28 < 2 ? 1 : 0;
  const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
  const dance = action === 'dance';
  const top = 4 + breath + (asleep ? 1 : 0);
  const eyeY = top;
  const eyes: Rect[] = blink
    ? [[3, eyeY, 1, 1, '#3a3a3a']]
    : [[3 + Math.max(-1, Math.min(1, look)), eyeY, 1, 1, '#3a3a3a']];
  const wag = asleep ? 0 : [0, -1, -2, -1][Math.floor(frame / (cheer || dance ? 2 : 4)) % 4];
  const earDown = asleep ? 1 : 0;
  const legStep = (walking || working || dance) && frame % 2 === 0 ? 1 : 0;
  const pant = cheer && frame % 6 < 4;
  return [
    [1, top - earDown, 1, 1, furDark], [4, top - earDown, 1, 1, furDark],
    [1, top + 1, 5, 3, fur], [1, top + 3, 2, 1, belly],
    [3, top + 2, 1, 2, collar],
    ...eyes,
    ...(pant ? [[1, top + 4, 1, 2, '#e08a9a']] as Rect[] : []),
    [5, top + 2, 8, 4, fur], [5, top + 5, 8, 1, belly],
    [2 - legStep, top + 6, 1, 2, furDark], [5 + legStep, top + 6, 1, 2, furDark],
    [9 - legStep, top + 6, 1, 2, furDark], [12 + legStep, top + 6, 1, 2, furDark],
    [13, top + 2 + wag, 2, 2, fur],
    ...(level === 'critical' && !asleep ? sweat(frame, 2, top) : []),
    ...(asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

export default mascot(drawWolf);
