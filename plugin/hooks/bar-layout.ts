// The Minecraft bars, as plain rectangles.
//
// The 5-hour bar is a seam being mined: each block is a share of the window,
// what's left stands on the left, and the mascot tunnels in from the right,
// so the dug-out stretch behind it is what's used. The block it's working on
// shows the game's ten crack stages as that share runs down. What it mines
// depends on who's mining (Steve finds ores, the enderman end stone, the
// wolf snowy grass), see MATERIAL_OF.
//
// The weekly bar is the health bar: ten hearts, half hearts included.
//
// No JSX and no runtime imports: register.tsx maps the tiles onto flat sibling
// Boxes (the one layout the BesidePrompt engine supports), tests check the
// math, and scripts/build-site.mjs ships this same file to the website.

export type Tile = { key: string; left: number; top: number; width: number; height: number; color: string };
type Px = readonly [x: number, y: number, w: number, h: number, key: string];
type Palette = Readonly<Record<string, string>>;

// Rows of characters, one per texture pixel ('.' is the block's base colour).
const runs = (rows: readonly string[]): Px[] => rows.flatMap((row, y) => {
  const out: Px[] = [];
  let x = 0;
  while (x < row.length) {
    let end = x + 1;
    while (end < row.length && row[end] === row[x]) end++;
    if (row[x] !== '.') out.push([x, y, end - x, 1, row[x] ?? '.']);
    x = end;
  }
  return out;
});
// Variants of one texture, so a row of blocks doesn't read as one stamp.
const vary = (rows: readonly string[], k: number): string[] => {
  const turned = rows.map(row => row.slice((k * 3) % 8) + row.slice(0, (k * 3) % 8));
  return k % 2 ? [...turned].reverse() : turned;
};

// 8×8 textures after the game's 16×16 ones.
const SPECKLED = ['........', '..d.....', '.....L..', 'd.......', '...dd...', '......d.', '.L......', '....d...'];
const ORE = ['........', '.oo.....', '.oO..d..', '....oo..', 'd...oO..', '........', '..oo...L', '..O.....'];
const COBBLE = ['LL.kLLL.', 'L..kL..k', 'kkkk...k', '.L.kkkkk', '...kL...', 'kkkk....', 'L.k.kkkk', '..k.L...'];
const MOSSY = ['mm.kLLm.', 'm..kM..k', 'kkkk.m.k', '.L.kkkkk', '...kmM..', 'kkkk....', 'M.k.kkkk', '..k.L...'];
const GRASS = ['GGgGGGgG', 'gggggggg', 'g.gg..g.', '.....g..', '..d.....', '......D.', '.D......', '....d...'];
const SNOW = ['WWWWWWWW', 'WWwWWWWw', 'w.ww..w.', '......w.', '..d.....', '......D.', '.D......', '....d...'];

type Texture = { rows: readonly string[]; pal: Palette; drop: string };
const STONE: Palette = { '.': '#7f7f7f', d: '#6b6b6b', L: '#929292' };
const DIRT: Palette = { '.': '#86582f', d: '#6a4424', D: '#9c6c3e' };
const ORES = {
  coal: { o: '#2e2e2e', O: '#4a4a4a' },
  iron: { o: '#d8af93', O: '#a9876f' },
  gold: { o: '#fcee4b', O: '#d1a823' },
  redstone: { o: '#c41b1b', O: '#ff4a4a' },
  lapis: { o: '#1d47a6', O: '#3a6ad6' },
  diamond: { o: '#4aedd9', O: '#b2fbef' },
} as const;
type Ore = keyof typeof ORES;
// What turns up as Steve digs: mostly stone, coal and iron common, diamonds rare.
const VEIN: readonly (Ore | null)[] = [null, 'coal', null, null, 'iron', null, 'coal', null, 'gold', null, null, 'redstone',
  null, 'iron', null, 'lapis', null, null, 'coal', 'diamond', null, null, 'iron', null];

export type Material = 'grass' | 'stone' | 'cobblestone' | 'mossy' | 'endstone' | 'snow' | 'iron';
export const MATERIAL_OF: Readonly<Record<string, Material>> = {
  steve: 'stone', zombie: 'cobblestone', creeper: 'grass', pig: 'grass', spider: 'mossy',
  enderman: 'endstone', wolf: 'snow', golem: 'iron',
};
export const materialOf = (mascot: string): Material => MATERIAL_OF[mascot] ?? 'grass';

// The texture of block i, and the colour of the item it drops when mined.
export function blockAt(material: Material, i: number): Texture {
  const k = [0, 2, 1, 1, 0, 2, 2, 0, 1][i % 9] ?? 0;
  switch (material) {
    case 'stone': {
      const ore = VEIN[i % VEIN.length] ?? null;
      return ore
        ? { rows: vary(ORE, k), pal: { ...STONE, ...ORES[ore] }, drop: ORES[ore].o }
        : { rows: vary(SPECKLED, k), pal: STONE, drop: '#7b7b7b' };
    }
    case 'iron': return { rows: vary(ORE, k), pal: { ...STONE, ...ORES.iron }, drop: ORES.iron.o };
    case 'cobblestone': return { rows: vary(COBBLE, k % 2 ? 2 : 0), pal: { '.': '#7b7b7b', k: '#585858', L: '#9b9b9b' }, drop: '#7b7b7b' };
    case 'mossy': return { rows: vary(MOSSY, k % 2 ? 2 : 0), pal: { '.': '#767a6e', k: '#545650', L: '#959890', m: '#5f8a3a', M: '#466b2a' }, drop: '#5f8a3a' };
    case 'endstone': return { rows: vary(SPECKLED, k), pal: { '.': '#dbdea0', d: '#c5c88a', L: '#eef0bb' }, drop: '#dbdea0' };
    case 'snow': return { rows: [...SNOW.slice(0, 3), ...vary(SNOW.slice(3), k)], pal: { ...DIRT, W: '#f4fbfb', w: '#d6e3e6' }, drop: '#86582f' };
    default: return { rows: [...GRASS.slice(0, 3), ...vary(GRASS.slice(3), k)], pal: { ...DIRT, G: '#79c05a', g: '#5c9e3b' }, drop: '#86582f' };
  }
}

// The game's ten stages of a block breaking, as cracks spreading from the middle.
const CRACK: readonly (readonly [number, number])[] = [
  [3, 3], [4, 4], [4, 3], [2, 2], [5, 5], [1, 2], [5, 2], [6, 1], [2, 5], [1, 6],
  [6, 6], [0, 1], [3, 6], [6, 4], [7, 0], [0, 7], [4, 1], [7, 5], [2, 0], [5, 7],
];
export const crackPixels = (stage: number) => CRACK.slice(0, 2 * (Math.max(0, Math.min(9, stage)) + 1));

const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
export const shade = (c: string, f: number) => `#${hex(c).map(v => Math.round(v * f).toString(16).padStart(2, '0')).join('')}`;

// Blocks across, square when they divide the width evenly, never fewer than 6.
export const blockCount = (width: number, blockWidth: number) => Math.max(6, Math.round(width / blockWidth));

// How far the digging has got: blocks gone, and the crack stage of the next.
export function digState(count: number, percent: number) {
  const exact = Math.max(0, Math.min(100, percent)) / 100 * count;
  const mined = Math.min(count, Math.floor(exact + 1e-9));
  const stage = mined >= count ? -1 : Math.floor((exact - mined) * 10);
  return { mined, stage };
}

export type MineInput = {
  label: string;
  width: number;      // columns
  height: number;     // rows; a block is this tall
  blockWidth: number; // columns a square block takes at this height
  percent: number;    // used, 0..100
  ahead: number;      // used by reset at this pace, 0..100
  material: Material;
};

// How much light the tunnel's back wall gets.
const WALL = 0.34;

export function mineBar({ label, width, height, blockWidth, percent, ahead, material }: MineInput): Tile[] {
  const count = blockCount(width, blockWidth);
  const cell = width / count;
  const px = cell / 8;
  const py = height / 8;
  const { mined, stage } = digState(count, percent);
  // Blocks this pace will have dug out by the reset are a shade darker.
  const doomed = digState(count, Math.max(percent, ahead)).mined;
  const out: Tile[] = [];
  const standing = count - mined;
  // The dug-out stretch: the tunnel's back wall, the same blocks in shadow,
  // so the bar still runs the whole width and reads as used, not as a gap.
  if (mined > 0) {
    const wall = (c: string) => shade(c, WALL);
    out.push({ key: `${label}-tunnel`, left: standing * cell, top: 0, width: mined * cell, height,
      color: wall(blockAt(material, standing).pal['.'] ?? '#7f7f7f') });
    for (let i = standing; i < count; i++) {
      const left = i * cell;
      const { rows, pal } = blockAt(material, i);
      const base = pal['.'] ?? '#7f7f7f';
      runs(rows).forEach(([x, y, w, h, k], n) => {
        out.push({ key: `${label}-b${i}-w${n}`, left: left + x * px, top: y * py, width: w * px, height: h * py, color: wall(pal[k] ?? base) });
      });
      out.push({ key: `${label}-b${i}-wseam`, left: left + 7.5 * px, top: 0, width: px / 2, height, color: wall(shade(base, 0.8)) });
    }
  }
  for (let i = 0; i < standing; i++) {
    const left = i * cell;
    const { rows, pal } = blockAt(material, i);
    const dim = i >= count - doomed ? 0.72 : 1;
    const color = (c: string) => (dim === 1 ? c : shade(c, dim));
    const base = pal['.'] ?? '#7f7f7f';
    out.push({ key: `${label}-b${i}`, left, top: 0, width: cell, height, color: color(base) });
    runs(rows).forEach(([x, y, w, h, k], n) => {
      out.push({ key: `${label}-b${i}-p${n}`, left: left + x * px, top: y * py, width: w * px, height: h * py, color: color(pal[k] ?? base) });
    });
    // A faint seam marks each block off, so the blocks can be counted.
    if (i < standing - 1) out.push({ key: `${label}-b${i}-seam`, left: left + 7.5 * px, top: 0, width: px / 2, height, color: color(shade(base, 0.8)) });
    if (i === standing - 1 && stage > 0) {
      crackPixels(stage).forEach(([x, y], n) => {
        out.push({ key: `${label}-crack${n}`, left: left + x * px, top: y * py, width: px, height: py, color: '#141414' });
      });
    }
  }
  return out;
}

// Which part of the bar a column falls in, for the hover tooltip.
export function minePart(x: number, width: number, blockWidth: number, percent: number, ahead: number): 'block' | 'cracking' | 'doomed' | 'tunnel' {
  const count = blockCount(width, blockWidth);
  const i = Math.floor(x / (width / count));
  const { mined, stage } = digState(count, percent);
  const standing = count - mined;
  if (i >= standing) return 'tunnel';
  if (i === standing - 1 && stage > 0) return 'cracking';
  return i >= count - digState(count, Math.max(percent, ahead)).mined ? 'doomed' : 'block';
}

// The health bar's heart, 9×8 with its black outline. A heart this pace
// loses by the weekly reset has a white outline, as hearts flash when hurt.
const HEART = ['.KK...KK.', 'KRRK.KRRK', 'KWRRKRRRK', 'KRRRRRRRK', '.KrRRRrK.', '..KrRrK..', '...KrK...', '....K....'];
const HEART_FULL: Palette = { K: '#1a0505', R: '#e01b1b', r: '#a30e0e', W: '#ffd0d0' };
const HEART_EMPTY: Palette = { K: '#1a0505', R: '#3b1010', r: '#2e0b0b', W: '#3b1010' };
export const HEART_PX = { w: 9, h: 8, step: 8 };

export type HeartsInput = { label: string; height: number; percent: number; ahead: number };
// Half hearts left (0..20), now and at the reset.
export const halves = (percent: number) => Math.max(0, Math.min(20, Math.round((100 - percent) / 5)));

// Ten hearts, left to right; tiles carry the heart index so the client can
// shake them, as the game does when health is down to two hearts.
export function heartsBar({ label, height, percent, ahead }: HeartsInput): (Tile & { heart: number })[] {
  const py = height / HEART_PX.h;
  const px = py / 0.58;
  const now = halves(percent);
  const later = halves(Math.max(percent, ahead));
  const out: (Tile & { heart: number })[] = [];
  for (let h = 0; h < 10; h++) {
    const left = h * HEART_PX.step * px;
    // Each half of the heart: full, or empty; outlined white if this pace loses it.
    const half = (side: 0 | 1) => {
      const n = 2 * h + side;
      const full = n < now;
      return { pal: full ? HEART_FULL : HEART_EMPTY, lost: full && n >= later };
    };
    runs(HEART.map(row => row.slice(0, 5))).forEach(([x, y, w, hh, k], n) => {
      const { pal, lost } = half(0);
      out.push({ key: `${label}-h${h}-l${n}`, heart: h, left: left + x * px, top: y * py, width: w * px, height: hh * py, color: k === 'K' && lost ? '#f2f2f2' : pal[k] ?? '#000000' });
    });
    runs(HEART.map(row => '.....' + row.slice(5))).forEach(([x, y, w, hh, k], n) => {
      const { pal, lost } = half(1);
      out.push({ key: `${label}-h${h}-r${n}`, heart: h, left: left + x * px, top: y * py, width: w * px, height: hh * py, color: k === 'K' && lost ? '#f2f2f2' : pal[k] ?? '#000000' });
    });
  }
  return out;
}
export const heartsWidth = (height: number) => (9 * HEART_PX.step + HEART_PX.w) * (height / HEART_PX.h) / 0.58;
