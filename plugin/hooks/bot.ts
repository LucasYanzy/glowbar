import type { GlowLevel } from './mascot-types';
import type { DrawContext, Rect } from './sprite';
import { mascot, sweat, zzz } from './sprite';

// The antenna bulb shows how much of the 5-hour window is left.
const bulb: Record<GlowLevel, string> = { ok: '#7fd6a4', low: '#eaa04c', critical: '#e0653f', out: '#5a2a20', unknown: '#6a625c' };

export const drawBot = ({ pose, level, frame, hovered, look, action, t, reaction, walking }: DrawContext): Rect[] => {
  const asleep = pose === 'sleep';
  const lift = pose === 'send' || (pose === 'done' && frame % 4 < 2) ? -1 : 0;
  const y = (top: number) => top + lift + (asleep ? 1 : 0);
  const face = '#1d2733';
  const scan = pose === 'working' ? [0, 1, 0, -1][Math.floor(frame / 2) % 4] ?? 0 : look;
  const blink = pose === 'typing' || action === 'blink' || reaction === 'shy';
  // Past 60% of the 5-hour window: heavy lids, until you play with it.
  const drowsy = level === 'low' && !blink && !asleep && !hovered && reaction === null;
  const happy = hovered || pose === 'done' || reaction === 'hearts' || reaction === 'hop';
  const eyes: Rect[] = drowsy
    ? [[5, y(4), 2, 1, '#93a6be'], [9, y(4), 2, 1, '#93a6be'], [5, y(5), 2, 1, face], [9, y(5), 2, 1, face]]
    : asleep || blink
    ? [[5, y(5), 2, 1, face], [9, y(5), 2, 1, face]]
    : happy
      ? [[5, y(5), 1, 1, face], [6, y(4), 1, 1, face], [9, y(4), 1, 1, face], [10, y(5), 1, 1, face]]
      : [[5 + scan, y(4), 2, 2, face], [9 + scan, y(4), 2, 2, face]];
  const dance = action === 'dance';
  const light = asleep ? '#4a433e' : (pose === 'working' || dance) && frame % 2 === 0 ? '#ffffff'
    : frame % 20 < 3 ? '#ffffff' : bulb[level];
  // Ears double as arms: one waves, both pump in a dance.
  const leftArm = (action === 'wave' && Math.floor(t / 2) % 2 === 0) || (dance && Math.floor(t / 2) % 2 === 0) ? 2 : 4;
  const rightArm = dance && Math.floor(t / 2) % 2 === 1 ? 2 : 4;
  const step = walking && frame % 2 === 0 ? 1 : 0;
  return [
    [7, y(1), 2, 1, '#6f8299'], [7, y(0), 2, 1, light],
    [2, y(leftArm), 1, 2, '#6f8299'], [13, y(rightArm), 1, 2, '#6f8299'],
    [3, y(2), 10, 6, '#9bb0c9'], [4, y(3), 8, 4, '#b9cadd'], ...eyes,
    [6, y(7), 4, 1, '#6f8299'], [5, y(8), 6, 2, '#8296ad'],
    [5 - step, y(10), 2, 1, '#6f8299'], [9 + step, y(10), 2, 1, '#6f8299'],
    ...(level === 'critical' && !asleep ? sweat(frame, 1, 2) : []),
    ...(asleep ? zzz(frame, '#aab6cc') : []),
  ];
};

export default mascot(drawBot);
