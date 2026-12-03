// The Minecraft bars, as plain rectangles. The 5-hour bar is a pasture: a
// row of grass blocks that sheep eat down to dirt, left to right, as the
// window is used (in the game a sheep eating grass turns the block to dirt).
// The weekly bar is the experience bar.
//
// No JSX and no runtime imports: register.tsx maps the tiles onto flat sibling
// Boxes (the one layout the BesidePrompt engine supports), tests check the
// math, and scripts/build-site.mjs ships this same file to the website.

export type Tile = { key: string; left: number; top: number; width: number; height: number; color: string };
type Px = readonly [x: number, y: number, w: number, h: number, color: string];

// Grass blocks come in three variants so the row doesn't read as one stamp.
// In 8×8 texture pixels: g grass, G grass highlight, d / D dirt shade / light.
// The two grass rows run unbroken along the row; these are the details.
const GRASS_VARIANTS: readonly (readonly Px[])[] = [
  [[0, 2, 2, 1, 'g'], [4, 2, 3, 1, 'g'], [5, 3, 1, 1, 'g'], [2, 0, 1, 1, 'g'], [5, 1, 1, 1, 'G']],
  [[1, 2, 2, 1, 'g'], [5, 2, 2, 1, 'g'], [1, 3, 1, 1, 'g'], [5, 0, 1, 1, 'g'], [1, 1, 1, 1, 'G']],
  [[0, 2, 1, 1, 'g'], [3, 2, 3, 1, 'g'], [3, 3, 1, 1, 'g'], [6, 0, 1, 1, 'g'], [3, 1, 1, 1, 'G']],
];
const SPECKS: readonly (readonly Px[])[] = [
  [[3, 4, 1, 1, 'd'], [6, 5, 1, 1, 'D'], [1, 6, 1, 1, 'd']],
  [[5, 4, 1, 1, 'D'], [2, 5, 1, 1, 'd'], [6, 7, 1, 1, 'd']],
  [[1, 4, 1, 1, 'D'], [4, 6, 1, 1, 'd'], [6, 3, 1, 1, 'd']],
];
// Eaten blocks show the specks higher up too, where the grass used to be.
const BARE_SPECKS: readonly Px[] = [[2, 1, 1, 1, 'd'], [5, 0, 1, 1, 'D']];
const variant = (i: number) => [0, 2, 1, 1, 0, 2, 2, 0, 1][i % 9] ?? 0;

// What's left of the grass dries out as the window fills: lush, then
// savanna, then badlands, the steps the other themes take from calm to hot.
export const GRASS_TONES = [
  { G: '#8ccf5c', g: '#5fa53a' },
  { G: '#b5c95a', g: '#8fa63f' },
  { G: '#d1b062', g: '#ad8c44' },
] as const;
export const DIRT = { base: '#86582f', d: '#6a4424', D: '#9c6c3e', e: '#6f4627' };
// Where this pace eats to by reset: grass still, but trampled, with tan
// footprints worn into it. It stays green, because it hasn't been eaten yet.
export const PATH = { top: '#c8a865', under: '#9c7d45' };
const TRAMPLE: readonly (readonly Px[])[] = [
  [[1, 0, 2, 1, 'p'], [5, 0, 1, 1, 'p'], [2, 1, 1, 1, 'P']],
  [[0, 0, 1, 1, 'p'], [3, 0, 2, 1, 'p'], [4, 1, 1, 1, 'P']],
  [[2, 0, 1, 1, 'p'], [5, 0, 2, 1, 'p'], [6, 1, 1, 1, 'P']],
];

export type GrassInput = {
  label: string;
  width: number;      // columns
  height: number;     // rows; a block is this tall
  blockWidth: number; // columns a square block takes at this height
  filled: number;     // columns used (eaten), 0..width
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
  const colors: Record<string, string> = { ...GRASS_TONES[tone], d: DIRT.d, D: DIRT.D, p: PATH.top, P: PATH.under };
  const out: Tile[] = [];
  // Every rectangle is clipped to the stretch it belongs to, so a block the
  // sheep is halfway through is dirt on the left and grass on the right.
  const add = (key: string, left: number, top: number, w: number, h: number, color: string, from: number, to: number) => {
    const a = Math.max(left, from);
    const b = Math.min(left + w, to);
    if (b - a > 1e-6) out.push({ key, left: a, top, width: b - a, height: h, color });
  };
  const lit = Math.max(0, Math.min(width, filled));
  const reach = Math.max(lit, Math.min(width, ahead));
  add(`${label}-dirt`, 0, 0, width, height, DIRT.base, 0, width);
  add(`${label}-top`, 0, 0, width, py, colors.G ?? DIRT.base, lit, width);
  add(`${label}-grass`, 0, py, width, py, colors.g ?? DIRT.base, lit, width);
  for (let i = 0; i < count; i++) {
    const left = i * cell;
    const v = variant(i);
    const pixel = (k: string, [x, y, w, h, c]: Px, from: number, to: number) =>
      add(`${label}-b${i}-${k}`, left + x * px, y * py, w * px, h * py, colors[c] ?? DIRT.base, from, to);
    (SPECKS[v] ?? []).forEach((p, k) => pixel(`s${k}`, p, 0, width));
    (GRASS_VARIANTS[v] ?? []).forEach((p, k) => pixel(`g${k}`, p, lit, width));
    (TRAMPLE[v] ?? []).forEach((p, k) => pixel(`t${k}`, p, lit, reach));
    BARE_SPECKS.forEach((p, k) => pixel(`d${k}`, p, 0, lit));
    // A darker edge marks each block off; on grass it starts below the grass line.
    if (i < count - 1) {
      add(`${label}-b${i}-edge`, left + 7 * px, 2 * py, px, 6 * py, DIRT.e, 0, width);
      add(`${label}-b${i}-edge-top`, left + 7 * px, 0, px, 2 * py, DIRT.e, 0, lit);
    }
  }
  return out;
}

// Which part of the bar a column falls in, for the hover tooltip.
export const grassPart = (x: number, filled: number, ahead: number): 'dirt' | 'path' | 'grass' =>
  x < filled ? 'dirt' : x < Math.max(filled, ahead) ? 'path' : 'grass';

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
