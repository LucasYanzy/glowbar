import type { ClientSurface } from 'claude-code';
import type { MascotProps } from './mascot-types';

// Shared by every mascot: a frame clock, hover state, the click that opens
// settings, and a pixel helper that keeps sprite pixels square.

type SpriteState = { frame: number; hovered: boolean };
const latest = new WeakMap<object, MascotProps>();
export const TICK_MS = 140;

export function sprite(props: MascotProps, surface: ClientSurface<SpriteState>) {
  const { Box } = surface.elements;
  latest.set(surface, props);
  const state = surface.state ?? { frame: 0, hovered: false };
  if (surface.state === undefined) {
    surface.setState(state);
    surface.every(TICK_MS, () => {
      const now = latest.get(surface);
      const current = surface.state;
      // Rest while motion is off, reduced, or nobody is looking at the window.
      if (!now?.motion || !current || surface.isMotionReduced || !surface.isWindowFocused) return;
      surface.setState({ ...current, frame: current.frame + 1 });
    });
  }
  surface.onPointer(event => {
    if (event.type === 'enter' || event.type === 'leave') {
      const hovered = event.type === 'enter';
      if (hovered !== surface.state?.hovered) surface.setState({ ...(surface.state ?? state), hovered });
      surface.post(hovered ? 'glowbar:enter' : 'glowbar:leave');
    }
    if (event.type === 'up') surface.post('glowbar:settings');
  });
  const animated = props.motion && !surface.isMotionReduced;
  const column = 0.155 * props.scale;
  const row = 0.09 * props.scale;
  const pixel = (left: number, top: number, width: number, height: number, color: string) => Box({
    position: 'absolute', left: left * column, top: top * row, width: width * column,
    height: height * row, backgroundColor: color,
  });
  const frame = animated ? state.frame : 0;
  const hovered = animated && state.hovered;
  // A blinking "z z" rising on the right while asleep.
  const zzz = (color: string) => [0, 1].flatMap(k => {
    const phase = (frame + k * 6) % 12;
    const top = 3 - Math.floor(phase / 4) - k;
    const left = 12 + k * 2;
    return phase < 9 ? [pixel(left, top, 2, 1, color), pixel(left + 1, top + 1, 1, 1, color), pixel(left, top + 2, 2, 1, color)] : [];
  });
  // A drop of sweat beside the head when the 5-hour window is nearly spent.
  const sweat = (left: number, top: number) => (frame % 10 < 7
    ? [pixel(left, top + (frame % 10 < 4 ? 0 : 1), 1, 2, '#8ec5ff')] : []);
  const box = (children: unknown[]) => Box({ width: 16 * column, height: 12 * row, children: children as never });
  return { frame, hovered, animated, pixel, zzz, sweat, box };
}
