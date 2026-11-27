import type { ClientModule } from 'claude-code';

export type MascotPose = 'idle' | 'typing' | 'send' | 'working' | 'done';
// How much of the 5-hour window is left decides how brightly the tail glows.
export type GlowLevel = 'ok' | 'low' | 'critical' | 'unknown';
type MascotProps = { pose: MascotPose; scale: number; motion: boolean; level: GlowLevel };

const glow: Record<GlowLevel, { core: string; halo?: string }> = {
  ok: { core: '#ffd96b', halo: '#6e5a2c' },
  low: { core: '#eaa04c', halo: '#5a4129' },
  critical: { core: '#e0653f' },
  unknown: { core: '#6a625c' },
};

const firefly: ClientModule<MascotProps, boolean> = ({ pose, scale, motion, level }, surface) => {
  const { Box } = surface.elements;
  const hovered = surface.state ?? false;
  const animated = motion && !surface.isMotionReduced;
  surface.onPointer(event => {
    if (event.type === 'enter' || event.type === 'leave') {
      if (animated) surface.setState(event.type === 'enter');
      surface.post(event.type === 'enter' ? 'xc-usage:enter' : 'xc-usage:leave');
    }
    // A click on the firefly opens and closes the settings card.
    if (event.type === 'up') surface.post('xc-usage:settings');
  });
  // A column and a line have different pixel sizes. Keep the sprite's pixels square.
  const column = 0.155 * scale;
  const row = 0.09 * scale;
  const pixel = (left: number, top: number, width: number, height: number, color: string) => Box({
    position: 'absolute', left: left * column, top: top * row, width: width * column,
    height: height * row, backgroundColor: color,
  });

  const flash = animated && (pose === 'done' || hovered);
  const lift = animated && pose === 'send' ? -1 : 0;
  const wingsUp = animated && (pose === 'typing' || pose === 'working' || hovered);
  const { core, halo } = flash && level !== 'unknown' ? { core: '#fff1b3', halo: '#8a7440' } : glow[level];
  const y = (top: number) => top + 1 + lift;

  return Box({ width: 16 * column, height: 12 * row, children: [
    // Wings sit behind the body and flick up while you type or Claude works.
    pixel(6, y(wingsUp ? 0 : 1), 3, 2, '#bfb3aa'),
    pixel(8, y(wingsUp ? 0 : 1), 3, 2, '#9d928a'),
    // Glow halo first so the tail draws over it.
    ...(halo ? [pixel(11, y(3), 5, 6, halo)] : []),
    // Antennae, head, eye.
    pixel(2, y(0), 1, 1, '#4a3a33'),
    pixel(3, y(1), 1, 1, '#4a3a33'),
    pixel(5, y(0), 1, 1, '#4a3a33'),
    pixel(5, y(1), 1, 1, '#4a3a33'),
    pixel(2, y(2), 4, 3, '#3a2c26'),
    pixel(3, y(3), 1, 1, '#f3e6dc'),
    // Thorax and abdomen.
    pixel(6, y(3), 3, 3, '#5c4337'),
    pixel(9, y(4), 3, 3, '#6e4f3f'),
    // Glowing tail.
    pixel(12, y(4), 3, 3, core),
    // Legs.
    ...[6, 8, 10].map(left => pixel(left, y(6), 1, 2, '#3a2c26')),
  ] });
};

export default firefly;
