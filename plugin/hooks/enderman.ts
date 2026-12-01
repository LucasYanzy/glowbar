import type { DrawContext, Rect } from './sprite';
import { mascot, sweat, zzz } from './sprite';

const body = '#15121a';
const sleeve = '#241f2c';
const purple = '#b857e6';

// A stray teleport particle now and then, purely for flavor.
const particle = (frame: number): Rect[] => {
  const phase = frame % 20;
  if (phase >= 6) return [];
  const left = 3 + ((frame * 7) % 10);
  const top = 2 + (phase % 3);
  return [[left, top, 1, 1, phase < 3 ? purple : '#7a3aa8']];
};

export const drawEnderman = (ctx: DrawContext): Rect[] => {
  const { pose, level, frame, hovered, look, action, t, reaction, walking } = ctx;
  const asleep = pose === 'sleep';
  const working = pose === 'working';
  const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
  const breath = pose === 'idle' && !action && frame % 28 < 2 ? 1 : 0;
  const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
  const dance = action === 'dance';
  const danceLeft = dance && Math.floor(t / 2) % 2 === 0;
  const waveUp = action === 'wave' && Math.floor(t / 2) % 2 === 0;
  const reach = working && Math.floor(frame / 2) % 2 === 0;
  const top = 1 + breath + (asleep ? 1 : 0);
  const eyeY = top + 2;
  // No pupils, no mouth: the eyes are two glowing bars, Enderman's one tell.
  const eyes: Rect[] = blink
    ? [[6, eyeY, 3, 1, '#4a2a66']]
    : [[6 + look, eyeY, 1, 1, purple], [8 + look, eyeY, 1, 1, purple]];
  const leftUp = waveUp || cheer || (dance && danceLeft) || (working && reach);
  const rightUp = cheer || (dance && !danceLeft) || (working && !reach);
  const legStep = walking && frame % 2 === 0 ? 1 : 0;
  return [
    [5, top, 6, 4, body], ...eyes,
    [4, top + 4, 8, 5, body],
    // Long thin arms, the signature Enderman silhouette.
    [2, top + 4 + (leftUp ? -2 : 0), 1, 6, sleeve],
    [13, top + 4 + (rightUp ? -2 : 0), 1, 6, sleeve],
    [4 - legStep, top + 9, 2, 3, body], [10 + legStep, top + 9, 2, 3, body],
    ...(asleep ? [] : particle(frame)),
    ...(level === 'critical' && !asleep ? sweat(frame, 1, top) : []),
    ...(asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

export default mascot(drawEnderman);
