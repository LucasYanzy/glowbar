import type { ClientModule } from 'claude-code';

import type { MascotPose } from './mascot-types';
type CrabProps = { pose: MascotPose; scale: number; motion: boolean };

const crab: ClientModule<CrabProps, boolean> = ({ pose, scale, motion }, surface) => {
  const { Box } = surface.elements;
  const hovered = surface.state ?? false;
  const animated = motion && !surface.isMotionReduced;
  surface.onPointer(event => {
    if (event.type === 'enter' || event.type === 'leave') {
      if (animated) surface.setState(event.type === 'enter');
      surface.post(event.type === 'enter' ? 'glowbar:enter' : 'glowbar:leave');
    }
    // A click on the mascot opens and closes the settings card.
    if (event.type === 'up') surface.post('glowbar:settings');
  });
  const clawsUp = animated && (hovered || pose === 'send' || pose === 'done');
  const shellTop = animated && pose === 'typing' ? 4 : 3;
  const clawTop = clawsUp ? 0 : 3;
  const shell = clawsUp ? '#f8a274' : '#e28d65';
  // A column and a line have different pixel sizes. Keep the sprite's pixels square.
  const column = 0.155 * scale;
  const row = 0.09 * scale;
  const pixel = (left: number, top: number, width: number, height: number, color: string) => Box({
    position: 'absolute', left: left * column, top: top * row, width: width * column,
    height: height * row, backgroundColor: color,
  });

  return Box({ width: 16 * column, height: 12 * row, children: [
    pixel(2, clawTop + 3, 2, 2, '#c8734c'),
    pixel(12, clawTop + 3, 2, 2, '#c8734c'),
    ...[4, 6, 9, 11].map(left => pixel(left, 9, 1, 2, '#bc6843')),
    pixel(4, shellTop, 8, 1, '#f1a27a'),
    pixel(3, shellTop + 1, 10, 5, shell),
    pixel(4, shellTop + 5, 8, 1, '#c8734c'),
    ...[5, 10].map(left => pixel(left, shellTop + 2, 1, animated && pose === 'typing' ? 1 : 2, '#38251e')),
    pixel(0, clawTop + 1, 3, 3, '#f3a47d'),
    pixel(0, clawTop, 1, 1, '#f3a47d'),
    pixel(2, clawTop, 1, 1, '#f3a47d'),
    pixel(13, clawTop + 1, 3, 3, '#f3a47d'),
    pixel(13, clawTop, 1, 1, '#f3a47d'),
    pixel(15, clawTop, 1, 1, '#f3a47d'),
  ] });
};

export default crab;
