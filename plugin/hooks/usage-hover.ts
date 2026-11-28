import type { ClientModule } from 'claude-code';

// The strip over the bars: hovering shows the usage card, a click keeps it open or closes it.
const usageHover: ClientModule<{ width: number; height: number }> = ({ width, height }, surface) => {
  surface.onPointer(event => {
    if (event.type === 'enter') surface.post('glowbar:enter');
    if (event.type === 'leave') surface.post('glowbar:leave');
    if (event.type === 'up') surface.post('glowbar:toggle@bars');
  });
  return surface.elements.Box({ width, height });
};

export default usageHover;
