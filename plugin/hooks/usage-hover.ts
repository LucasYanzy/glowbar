import type { ClientModule } from 'claude-code';

const usageHover: ClientModule<{ width: number; height: number }> = ({ width, height }, surface) => {
  surface.onPointer(event => {
    if (event.type === 'enter') surface.post('glowbar:enter');
    if (event.type === 'leave') surface.post('glowbar:leave');
  });
  return surface.elements.Box({ width, height });
};

export default usageHover;
