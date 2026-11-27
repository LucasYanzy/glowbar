import type { ClientModule } from 'claude-code';

const usageHover: ClientModule<{ width: number; height: number }> = ({ width, height }, surface) => {
  surface.onPointer(event => {
    if (event.type === 'enter') surface.post('xc-usage:enter');
    if (event.type === 'leave') surface.post('xc-usage:leave');
  });
  return surface.elements.Box({ width, height });
};

export default usageHover;
