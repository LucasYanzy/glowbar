import type { ClientModule } from 'claude-code';
import type { GlowLevel, MascotProps } from './mascot-types';
import { sprite } from './sprite';

// The tail glows by how much of the 5-hour window is left.
const glow: Record<GlowLevel, { core: string; bright: string; halo?: string }> = {
  ok: { core: '#ffd96b', bright: '#fff1b3', halo: '#6e5a2c' },
  low: { core: '#eaa04c', bright: '#f6c27c', halo: '#5a4129' },
  critical: { core: '#e0653f', bright: '#f08a62' },
  unknown: { core: '#6a625c', bright: '#7a726c' },
};

const firefly: ClientModule<MascotProps, { frame: number; hovered: boolean }> = (props, surface) => {
  const { frame, hovered, animated, pixel, zzz, sweat, box } = sprite(props, surface);
  const pose = animated ? props.pose : props.pose === 'sleep' ? 'sleep' : 'idle';
  const asleep = pose === 'sleep';
  const busy = pose === 'working' || pose === 'typing';
  // Hovering drifts up and down; asleep it rests on the bar.
  const drift = asleep ? 1 : [0, 0, -1, -1, 0, 0, 1, 1][Math.floor(frame / 3) % 8];
  const lift = pose === 'send' ? -1 : 0;
  // Wings flutter while busy, beat slowly otherwise.
  const wingsUp = !asleep && (busy ? frame % 2 === 0 : hovered || frame % 12 < 2);
  // The tail pulses, and flashes when a reply lands.
  const { core, bright, halo } = glow[props.level];
  const pulse = asleep ? false : pose === 'done' || hovered || frame % 16 < 4;
  const y = (top: number) => top + 1 + drift + lift;
  return box([
    pixel(6, y(wingsUp ? 0 : 1), 3, 2, '#bfb3aa'),
    pixel(8, y(wingsUp ? 0 : 1), 3, 2, '#9d928a'),
    ...(halo && !asleep ? [pixel(11, y(3), 5, 6, pulse ? halo : '#3f3524')] : []),
    pixel(2, y(0), 1, 1, '#4a3a33'),
    pixel(3, y(1), 1, 1, '#4a3a33'),
    pixel(5, y(0), 1, 1, '#4a3a33'),
    pixel(5, y(1), 1, 1, '#4a3a33'),
    pixel(2, y(2), 4, 3, '#3a2c26'),
    pixel(3, y(3), 1, asleep ? 0.5 : 1, '#f3e6dc'),
    pixel(6, y(3), 3, 3, '#5c4337'),
    pixel(9, y(4), 3, 3, '#6e4f3f'),
    pixel(12, y(4), 3, 3, asleep ? '#4a433e' : pulse ? bright : core),
    ...[6, 8, 10].map(left => pixel(left, y(6), 1, 2, '#3a2c26')),
    ...(props.level === 'critical' && !asleep ? sweat(0, 1) : []),
    ...(asleep ? zzz('#c8b6aa') : []),
  ]);
};

export default firefly;
