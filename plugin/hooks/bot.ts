import type { ClientModule } from 'claude-code';
import type { GlowLevel, MascotPose } from './mascot-types';

type BotProps = { pose: MascotPose; scale: number; motion: boolean; level: GlowLevel };

// The antenna bulb shows how much of the 5-hour window is left.
const bulb: Record<GlowLevel, string> = {
  ok: '#7fd6a4', low: '#eaa04c', critical: '#e0653f', unknown: '#6a625c',
};

const bot: ClientModule<BotProps, boolean> = ({ pose, scale, motion, level }, surface) => {
  const { Box } = surface.elements;
  const hovered = surface.state ?? false;
  const animated = motion && !surface.isMotionReduced;
  surface.onPointer(event => {
    if (event.type === 'enter' || event.type === 'leave') {
      if (animated) surface.setState(event.type === 'enter');
      surface.post(event.type === 'enter' ? 'glowbar:enter' : 'glowbar:leave');
    }
    if (event.type === 'up') surface.post('glowbar:settings');
  });
  // A column and a line have different pixel sizes. Keep the sprite's pixels square.
  const column = 0.155 * scale;
  const row = 0.09 * scale;
  const pixel = (left: number, top: number, width: number, height: number, color: string) => Box({
    position: 'absolute', left: left * column, top: top * row, width: width * column,
    height: height * row, backgroundColor: color,
  });

  const lift = animated && pose === 'send' ? -1 : 0;
  const happy = animated && (pose === 'done' || hovered);
  const blink = animated && pose === 'typing';
  const y = (top: number) => top + lift;
  const face = '#1d2733';
  const eyes = happy
    // ^ ^ when it finishes or you hover.
    ? [pixel(5, y(5), 1, 1, face), pixel(6, y(4), 1, 1, face), pixel(9, y(4), 1, 1, face), pixel(10, y(5), 1, 1, face)]
    : blink
      ? [pixel(5, y(5), 2, 1, face), pixel(9, y(5), 2, 1, face)]
      : [pixel(5, y(4), 2, 2, face), pixel(9, y(4), 2, 2, face)];

  return Box({ width: 16 * column, height: 12 * row, children: [
    // Antenna and its bulb.
    pixel(7, y(1), 2, 1, '#6f8299'),
    pixel(7, y(0), 2, 1, animated && pose === 'working' ? '#ffffff' : bulb[level]),
    // Ears.
    pixel(2, y(4), 1, 2, '#6f8299'),
    pixel(13, y(4), 1, 2, '#6f8299'),
    // Head.
    pixel(3, y(2), 10, 6, '#9bb0c9'),
    pixel(4, y(3), 8, 4, '#b9cadd'),
    ...eyes,
    pixel(6, y(7), 4, 1, '#6f8299'),
    // Body and feet.
    pixel(5, y(8), 6, 2, '#8296ad'),
    pixel(5, y(10), 2, 1, '#6f8299'),
    pixel(9, y(10), 2, 1, '#6f8299'),
  ] });
};

export default bot;
