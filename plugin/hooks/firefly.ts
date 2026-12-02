import type { GlowLevel } from './mascot-types';
import type { DrawContext, Rect } from './sprite';
import { mascot, sweat, zzz } from './sprite';

// The tail glows by how much of the 5-hour window is left.
const glow: Record<GlowLevel, { core: string; bright: string; halo?: string }> = {
  ok: { core: '#ffd96b', bright: '#fff1b3', halo: '#6e5a2c' },
  low: { core: '#eaa04c', bright: '#f6c27c', halo: '#5a4129' },
  critical: { core: '#e0653f', bright: '#f08a62' },
  out: { core: '#5a3a32', bright: '#6a4a40' },
  unknown: { core: '#6a625c', bright: '#7a726c' },
};

export const drawFirefly = ({ pose, level, frame, hovered, look, action, t, reaction, walking }: DrawContext): Rect[] => {
  const asleep = pose === 'sleep';
  const busy = pose === 'working' || pose === 'typing' || walking || action === 'dance';
  // Floats up and down; loops higher in a dance; rests on the bar asleep.
  const drift = asleep ? 1 : action === 'dance' ? [0, -1, -2, -1][Math.floor(t / 2) % 4] ?? 0 : [0, 0, -1, -1, 0, 0, 1, 1][Math.floor(frame / 3) % 8] ?? 0;
  const lift = pose === 'send' ? -1 : 0;
  const wingsUp = !asleep && (busy ? frame % 2 === 0 : hovered || action === 'wave' ? frame % 3 === 0 : frame % 12 < 2);
  const { core, bright, halo } = glow[level];
  const pulse = !asleep && (pose === 'done' || hovered || reaction !== null || frame % 16 < 4);
  const blink = asleep || action === 'blink' || reaction === 'shy';
  // Past 60% of the 5-hour window: a half-closed eye, until you play with it.
  const drowsy = level === 'low' && !blink && !hovered && reaction === null;
  const y = (top: number) => top + 1 + drift + lift;
  return [
    [6, y(wingsUp ? 0 : 1), 3, 2, '#bfb3aa'], [8, y(wingsUp ? 0 : 1), 3, 2, '#9d928a'],
    ...(halo && !asleep ? [[11, y(3), 5, 6, pulse ? halo : '#3f3524'] as Rect] : []),
    [2 + look, y(0), 1, 1, '#4a3a33'], [3 + look, y(1), 1, 1, '#4a3a33'], [5 + look, y(0), 1, 1, '#4a3a33'], [5, y(1), 1, 1, '#4a3a33'],
    [2, y(2), 4, 3, '#3a2c26'], [3 + Math.max(0, look), y(3) + (drowsy ? 0.5 : 0), 1, blink || drowsy ? 0.5 : 1, '#f3e6dc'],
    [6, y(3), 3, 3, '#5c4337'], [9, y(4), 3, 3, '#6e4f3f'],
    [12, y(4), 3, 3, asleep ? '#4a433e' : pulse ? bright : core],
    ...[6, 8, 10].map((left): Rect => [left, y(6), 1, 2, '#3a2c26']),
    ...(level === 'critical' && !asleep ? sweat(frame, 0, 1) : []),
    ...(asleep ? zzz(frame, '#c8b6aa') : []),
  ];
};

export default mascot(drawFirefly);
