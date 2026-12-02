// The Minecraft bars, as plain rectangles. The 5-hour bar is a row of grass
// blocks, one placed for every bit of the window used; the weekly bar is an
// experience bar, the green bar that sits above the hotbar in the game.
//
// No JSX and no runtime imports: register.tsx maps the tiles onto flat sibling
// Boxes (the one layout the BesidePrompt engine supports), tests check the
// math, and scripts/build-site.mjs ships this same file to the website.

export type Tile = { key: string; left: number; top: number; width: number; height: number; color: string };

// A grass block's face below the grass line, in 8×8 texture pixels: x, y,
// width, height, and which color: g grass, d dirt shade, D dirt light, e the
// block's edge. The two grass rows on top run unbroken along the whole row,
// so each block adds only these seven rectangles.
const GRASS_FACE: readonly (readonly [number, number, number, number, string])[] = [
  [0, 2, 2, 1, 'g'], [4, 2, 3, 1, 'g'], [5, 3, 1, 1, 'g'],
  [3, 4, 1, 1, 'd'], [6, 5, 1, 1, 'D'], [1, 6, 1, 1, 'd'],
  [7, 2, 1, 6, 'e'],
];

// The grass dries out as the window fills: lush, then savanna, then badlands,
// the same steps the other themes take from calm to warm to hot.
export const GRASS_TONES = [
  { G: '#8ccf5c', g: '#5fa53a' },
  { G: '#b5c95a', g: '#8fa63f' },
  { G: '#d1b062', g: '#ad8c44' },
] as const;
const DIRT = { base: '#86582f', d: '#6a4424', D: '#9c6c3e', e: '#73492a' };
const SLOT = { base: '#3a3a3a', seam: '#262626' };
const GHOST = { base: '#5b4a33', seam: '#47392a' };

export type GrassInput = {
  label: string;
  width: number;      // columns
  height: number;     // rows; a block is this tall
  blockWidth: number; // columns a square block takes at this height
  filled: number;     // columns used, 0..width
  ahead: number;      // columns this pace reaches by reset, 0..width
  tone: 0 | 1 | 2;
};

// Blocks across, square when they divide the width evenly, never fewer than 6.
export const blockCount = (width: number, blockWidth: number) => Math.max(6, Math.round(width / blockWidth));

export function grassBar({ label, width, height, blockWidth, filled, ahead, tone }: GrassInput): Tile[] {
  const count = blockCount(width, blockWidth);
  const cell = width / count;
  const px = cell / 8;
  const py = height / 8;
  const colors: Record<string, string> = { ...GRASS_TONES[tone], d: DIRT.d, D: DIRT.D, e: DIRT.e };
  const out: Tile[] = [];
  const add = (key: string, left: number, top: number, w: number, h: number, color: string, from: number, to: number) => {
    const a = Math.max(left, from);
    const b = Math.min(left + w, to);
    if (b - a > 1e-6) out.push({ key, left: a, top, width: b - a, height: h, color });
  };
  const lit = Math.max(0, Math.min(width, filled));
  const reach = Math.max(lit, Math.min(width, ahead));
  // Placed blocks: one dirt run under them all, then each block's face.
  // A partly used block is cut off where the usage ends.
  add(`${label}-dirt`, 0, 0, width, height, DIRT.base, 0, lit);
  add(`${label}-grass`, 0, py, width, py, colors.g ?? DIRT.base, 0, lit);
  add(`${label}-top`, 0, 0, width, py, colors.G ?? DIRT.base, 0, lit);
  for (let i = 0; i * cell < lit; i++) {
    GRASS_FACE.forEach(([x, y, w, h, c], k) =>
      add(`${label}-b${i}-${k}`, i * cell + x * px, y * py, w * px, h * py, colors[c] ?? DIRT.base, 0, lit));
  }
  // Where this pace reaches by reset: faint blocks still to come.
  add(`${label}-ghost`, 0, 0, width, height, GHOST.base, lit, reach);
  // The rest are empty slots, with a seam between each.
  add(`${label}-slots`, 0, 0, width, height, SLOT.base, reach, width);
  for (let i = 1; i < count; i++) {
    const left = i * cell - px * 0.5;
    if (left >= lit) add(`${label}-seam${i}`, left, 0, px, height, left < reach ? GHOST.seam : SLOT.seam, lit, width);
  }
  return out;
}

export type XpInput = { label: string; width: number; height: number; filled: number; ahead: number };

const XP = { border: '#1b1b1b', empty: '#2c3a1c', fill: '#7ed321', hi: '#b6f25a', low: '#5a9e12', ghost: '#4f6a2a', tick: '#141a0c' };

// The experience bar: a dark frame, a lime fill with a highlight along the
// top, and 18 segments marked off.
export function xpBar({ label, width, height, filled, ahead }: XpInput): Tile[] {
  const out: Tile[] = [];
  const frameX = Math.min(0.12, width * 0.01);
  const frameY = height / 5;
  const innerW = width - 2 * frameX;
  const innerH = height - 2 * frameY;
  const lit = Math.max(0, Math.min(innerW, filled - frameX));
  const reach = Math.max(lit, Math.min(innerW, ahead - frameX));
  out.push({ key: `${label}-frame`, left: 0, top: 0, width, height, color: XP.border });
  out.push({ key: `${label}-empty`, left: frameX, top: frameY, width: innerW, height: innerH, color: XP.empty });
  if (reach > lit) out.push({ key: `${label}-ghost`, left: frameX + lit, top: frameY, width: reach - lit, height: innerH, color: XP.ghost });
  if (lit > 0) {
    out.push({ key: `${label}-fill`, left: frameX, top: frameY, width: lit, height: innerH, color: XP.fill });
    out.push({ key: `${label}-hi`, left: frameX, top: frameY, width: lit, height: innerH / 3, color: XP.hi });
    out.push({ key: `${label}-low`, left: frameX, top: frameY + innerH * 2 / 3, width: lit, height: innerH / 3, color: XP.low });
  }
  for (let i = 1; i < 18; i++) {
    out.push({ key: `${label}-tick${i}`, left: frameX + innerW * i / 18 - frameX / 2, top: frameY, width: frameX, height: innerH, color: XP.tick });
  }
  return out;
}
