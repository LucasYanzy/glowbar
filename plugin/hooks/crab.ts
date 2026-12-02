import type { DrawContext, Rect } from './sprite';
import { mascot, sweat, zzz } from './sprite';

export const drawCrab = (ctx: DrawContext): Rect[] => {
  const { pose, level, frame, hovered, look, action, t, reaction, walking } = ctx;
  const asleep = pose === 'sleep';
  const working = pose === 'working';
  const cheer = hovered || pose === 'send' || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
  const breath = pose === 'idle' && !action && frame % 24 < 2 ? 1 : 0;
  const blink = asleep || pose === 'typing' || action === 'blink' || reaction === 'shy';
  // Claws: snap in turn while working, one waves, both bounce in a dance.
  const snap = working && Math.floor(frame / 2) % 2 === 0;
  const waveUp = action === 'wave' && Math.floor(t / 2) % 2 === 0;
  const dance = action === 'dance';
  const danceLeft = dance && Math.floor(t / 2) % 2 === 0;
  const leftUp = cheer || (working && snap) || danceLeft;
  const rightUp = cheer || waveUp || (working && !snap) || (dance && !danceLeft);
  const jump = pose === 'done' && frame % 4 < 2 ? -1 : 0;
  const lean = dance ? (danceLeft ? -1 : 1) : 0;
  // Past 60% of the 5-hour window it slouches with heavy lids, until you play with it.
  const tired = level === 'low' && !asleep && !cheer && reaction === null;
  const shellTop = 3 + breath + (pose === 'typing' ? 1 : 0) + (asleep || tired ? 1 : 0) + jump;
  const shell = cheer ? '#f8a274' : '#e28d65';
  const step = (walking || working) && frame % 2 === 0 ? 1 : 0;
  const claw = (left: number, up: boolean): Rect[] => {
    const top = (up ? 0 : 3) + jump + (asleep ? 1 : 0);
    return [[left, top + 1, 3, 3, '#f3a47d'], [left, top, 1, 1, '#f3a47d'], [left + 2, top, 1, 1, '#f3a47d'],
      [left === 0 ? 2 : 12, top + 3, 2, 2, '#c8734c']];
  };
  const eyeTop = shellTop + (blink ? 3 : 2);
  const drowsy = tired && !blink;
  return [
    ...[4, 6, 9, 11].map((left, i): Rect => [left + (i % 2 ? step : -step), 9, 1, 2, '#bc6843']),
    [4 + lean, shellTop, 8, 1, '#f1a27a'], [3 + lean, shellTop + 1, 10, 5, shell], [4 + lean, shellTop + 5, 8, 1, '#c8734c'],
    ...[5, 10].flatMap((left): Rect[] => drowsy
      ? [[left + lean + look, eyeTop, 1, 1, '#9a5132'], [left + lean + look, eyeTop + 1, 1, 1, '#38251e']]
      : [[left + lean + look, eyeTop, 1, blink ? 1 : 2, '#38251e']]),
    ...claw(0, leftUp), ...claw(13, rightUp),
    ...(level === 'critical' && !asleep ? sweat(frame, 1, 1) : []),
    ...(asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

export default mascot(drawCrab);
