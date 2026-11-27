import type { ClientModule } from 'claude-code';
import type { GlowLevel, MascotProps } from './mascot-types';
import { sprite } from './sprite';

// The antenna bulb shows how much of the 5-hour window is left.
const bulb: Record<GlowLevel, string> = {
  ok: '#7fd6a4', low: '#eaa04c', critical: '#e0653f', unknown: '#6a625c',
};

const bot: ClientModule<MascotProps, { frame: number; hovered: boolean }> = (props, surface) => {
  const { frame, hovered, animated, pixel, zzz, sweat, box } = sprite(props, surface);
  const pose = animated ? props.pose : props.pose === 'sleep' ? 'sleep' : 'idle';
  const asleep = pose === 'sleep';
  const lift = pose === 'send' || (pose === 'done' && frame % 4 < 2) ? -1 : 0;
  const y = (top: number) => top + lift + (asleep ? 1 : 0);
  const face = '#1d2733';
  // Eyes scan left and right while working, blink now and then, smile ^ ^ on
  // hover or when a reply lands, and close to a line asleep.
  const scan = pose === 'working' ? [0, 1, 0, -1][Math.floor(frame / 2) % 4] : 0;
  const blink = pose === 'typing' || frame % 36 === 0;
  const eyes = asleep || blink
    ? [pixel(5, y(5), 2, 1, face), pixel(9, y(5), 2, 1, face)]
    : hovered || pose === 'done'
      ? [pixel(5, y(5), 1, 1, face), pixel(6, y(4), 1, 1, face), pixel(9, y(4), 1, 1, face), pixel(10, y(5), 1, 1, face)]
      : [pixel(5 + scan, y(4), 2, 2, face), pixel(9 + scan, y(4), 2, 2, face)];
  // The bulb blinks; it flashes white while working.
  const light = asleep ? '#4a433e' : pose === 'working' && frame % 2 === 0 ? '#ffffff'
    : frame % 20 < 3 ? '#ffffff' : bulb[props.level];
  const wave = pose === 'idle' && frame % 80 >= 72;
  return box([
    pixel(7, y(1), 2, 1, '#6f8299'),
    pixel(7, y(0), 2, 1, light),
    pixel(2, y(wave ? 3 : 4), 1, 2, '#6f8299'),
    pixel(13, y(4), 1, 2, '#6f8299'),
    pixel(3, y(2), 10, 6, '#9bb0c9'),
    pixel(4, y(3), 8, 4, '#b9cadd'),
    ...eyes,
    pixel(6, y(7), 4, 1, '#6f8299'),
    pixel(5, y(8), 6, 2, '#8296ad'),
    pixel(5, y(10), 2, 1, '#6f8299'),
    pixel(9, y(10), 2, 1, '#6f8299'),
    ...(props.level === 'critical' && !asleep ? sweat(1, 2) : []),
    ...(asleep ? zzz('#aab6cc') : []),
  ]);
};

export default bot;
