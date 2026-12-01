// Pure layout math for the Minecraft bar's grass-block tiles, kept free of
// JSX so it can be unit tested on its own (see tests/bar-layout.test.tsx)
// instead of only ever being exercised by eye inside the real composer.
// register.tsx just maps the returned tiles onto flat sibling Boxes: every
// absolute-positioned child here sits directly in the bar's one container,
// the same shape the smooth taper bar already uses — no Box nested inside
// another positioned Box, which is the layout this engine actually supports.

export type BarTile = { key: string; left: number; width: number; height: number; backgroundColor: string };

export type BlockyBarInput = {
  label: string;
  width: number;
  height: number;
  // Columns of width already used, and columns the forecast reaches by
  // reset; both 0..width, ahead 0 when there's no forecast to show.
  filled: number;
  ahead: number;
  fillColor: string;
  ghostColor: string;
  trackColor: string;
  crustColor?: string;
};

const DEFAULT_CRUST = '#8cc63f';

export function blockyBarTiles({
  label, width, height, filled, ahead, fillColor, ghostColor, trackColor, crustColor = DEFAULT_CRUST,
}: BlockyBarInput): BarTile[] {
  const gap = Math.min(0.08, height * 0.25);
  const tiles = Math.max(6, Math.round(width / 0.85));
  const cell = width / tiles;
  const tileWidth = cell - gap;
  const crust = Math.min(Math.max(0.03, height * 0.3), height);
  const out: BarTile[] = [];
  for (let index = 0; index < tiles; index++) {
    const left = index * cell;
    const lit = Math.max(0, Math.min(tileWidth, filled - left));
    const ghost = Math.max(0, Math.min(tileWidth, ahead - left) - lit);
    const trackWidth = Math.max(0, tileWidth - lit - ghost);
    if (lit > 0) {
      out.push({ key: `${label}-fill-${index}`, left, width: lit, height, backgroundColor: fillColor });
      out.push({ key: `${label}-crust-${index}`, left, width: lit, height: crust, backgroundColor: crustColor });
    }
    if (ghost > 0) {
      out.push({ key: `${label}-ghost-${index}`, left: left + lit, width: ghost, height, backgroundColor: ghostColor });
    }
    if (trackWidth > 0) {
      out.push({ key: `${label}-track-${index}`, left: left + lit + ghost, width: trackWidth, height, backgroundColor: trackColor });
    }
  }
  return out;
}
