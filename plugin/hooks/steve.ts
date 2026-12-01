import type { GlowLevel } from './mascot-types';
import type { DrawContext, Rect } from './sprite';
import { mascot, sweat, zzz } from './sprite';

// The torch he holds shows how much of the 5-hour window is left, the same
// idea as the firefly's tail and the bot's antenna.
const torch: Record<GlowLevel, { flame: string; glow: string }> = {
  ok: { flame: '#ffd34d', glow: '#ff9d3b' },
  low: { flame: '#ff9d3b', glow: '#e0653f' },
  critical: { flame: '#e0453a', glow: '#8a2a20' },
  unknown: { flame: '#8a8a8a', glow: '#5a5a5a' },
};
const hair = '#5b3a24';
const skin = '#e3a97a';
const shirt = '#3e8e82';
const pants = '#39415c';

export const drawSteve = (ctx: DrawContext): Rect[] => {
  const { pose, level, frame, hovered, look, action, t, reaction, walking } = ctx;
  const asleep = pose === 'sleep';
  const working = pose === 'working';
  const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
  const breath = pose === 'idle' && !action && frame % 28 < 2 ? 1 : 0;
  const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
  const dance = action === 'dance';
  const danceLeft = dance && Math.floor(t / 2) % 2 === 0;
  const swing = working && Math.floor(frame / 2) % 2 === 0;
  const waveUp = action === 'wave' && Math.floor(t / 2) % 2 === 0;
  const jump = pose === 'done' && frame % 4 < 2 ? -1 : 0;
  const top = 2 + breath + jump + (asleep ? 1 : 0);
  const { flame, glow } = torch[level];
  const lit = !asleep && (working || frame % 16 < 10);
  const eyeY = top + 2;
  const eyes: Rect[] = blink
    ? [[6, eyeY, 1, 1, '#3a2a1f'], [9, eyeY, 1, 1, '#3a2a1f']]
    : [[6 + look, eyeY, 1, 1, '#3a2a1f'], [9 + look, eyeY, 1, 1, '#3a2a1f']];
  // The right arm swings the torch while working; both lift happy or dancing.
  const rightUp = waveUp || cheer || (dance && !danceLeft) || (working && swing);
  const leftUp = cheer || (dance && danceLeft);
  const legStep = walking && frame % 2 === 0 ? 1 : 0;
  return [
    [5, top, 6, 1, hair], [5, top + 1, 1, 3, hair], [10, top + 1, 1, 3, hair],
    [5, top + 1, 6, 3, skin], ...eyes,
    [6, top + 4, 4, 1, '#c98a5e'],
    [4, top + 5, 8, 5, shirt],
    [2, top + 5 + (leftUp ? 0 : 2), 2, 2, shirt], [2, top + 7 + (leftUp ? 0 : 2), 2, 1, skin],
    [12, top + 5 + (rightUp ? 0 : 2), 2, 2, shirt], [12, top + 7 + (rightUp ? 0 : 2), 2, 1, skin],
    [5 - legStep, top + 10, 2, 2, pants], [9 + legStep, top + 10, 2, 2, pants],
    ...(rightUp && lit ? [[14, top + 2, 1, 2, flame], [14, top + 1, 1, 1, glow]] as Rect[] : []),
    ...(rightUp ? [[14, top + 4, 1, 2, '#6b4328']] as Rect[] : []),
    ...(level === 'critical' && !asleep ? sweat(frame, 1, top) : []),
    ...(asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

export default mascot(drawSteve);
