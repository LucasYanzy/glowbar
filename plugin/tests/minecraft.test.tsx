import { expect, mock, test } from 'claude-code/testing';
import { blockCount, GRASS_TONES, grassBar, xpBar } from '../hooks/bar-layout';
import type { Tile } from '../hooks/bar-layout';
import { drawCreeper, drawEnderman, drawGolem, drawPig, drawSpider, drawSteve, drawWolf, drawZombie } from '../hooks/minecraft';
import type { DrawContext, Rect } from '../hooks/sprite';
import { layout, wrapRows } from '../hooks/settings-card';

const now = new Date('2026-11-25T15:00:00Z').getTime();
const later = '2026-11-25T17:25:00Z';
const week = '2026-11-28T01:00:00Z';
const prompt = {
  plugin: 'glowbar', surface: 'desktop', component: 'BesidePrompt',
  props: { isWorking: false, maxColumns: 12, floatColumns: 110, floatRows: 12, view: {} },
} as const;
const cellOf = (hit: { x: number; y: number; columns: number }): [number, number] =>
  [Math.floor(hit.x + hit.columns / 2), Math.floor(hit.y + 0.49)];
const right = (tile: Tile) => tile.left + tile.width;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

test('the 5-hour bar is a row of square grass blocks, cut off where the usage ends', () => {
  const blockWidth = 0.44 / 0.58;
  const input = { label: '5h', width: 60, height: 0.44, blockWidth, ahead: 0, tone: 0 as const };
  const count = blockCount(60, blockWidth);
  const cell = 60 / count;
  // Square: the blocks divide the width evenly at close to the square width.
  expect(Math.abs(cell - blockWidth) / blockWidth).toBeLessThan(0.01);
  // 37.5% used: the grass and dirt run exactly that far, and nothing placed goes beyond it.
  const tiles = grassBar({ ...input, filled: 22.5 });
  const placed = tiles.filter(tile => /-(dirt|grass|top|b\d+-\d+)$/.test(tile.key));
  expect(near(Math.max(...placed.map(right)), 22.5)).toBe(true);
  expect(near(tiles.find(tile => tile.key === '5h-dirt')!.width, 22.5)).toBe(true);
  // Every placed block has its grass edge and dirt specks: seven rectangles a block.
  const whole = Math.floor(22.5 / cell);
  expect(tiles.filter(tile => tile.key.startsWith(`5h-b${whole - 1}-`))).toHaveLength(7);
  // The grass top is the lush tone under 60%, then dries out.
  expect(tiles.find(tile => tile.key === '5h-top')?.color).toBe(GRASS_TONES[0].G);
  expect(grassBar({ ...input, filled: 40, tone: 1 }).find(tile => tile.key === '5h-top')?.color).toBe(GRASS_TONES[1].G);
  expect(grassBar({ ...input, filled: 55, tone: 2 }).find(tile => tile.key === '5h-grass')?.color).toBe(GRASS_TONES[2].g);
  // Empty slots fill the rest, with a seam between blocks.
  const slots = tiles.find(tile => tile.key === '5h-slots')!;
  expect([near(slots.left, 22.5), near(right(slots), 60)]).toEqual([true, true]);
  expect(tiles.filter(tile => tile.key.startsWith('5h-seam')).length).toBeGreaterThan(count / 2);
  // Nothing spills outside the bar.
  for (const tile of tiles) expect(tile.left >= -1e-9 && right(tile) <= 60 + 1e-9 && tile.top + tile.height <= 0.44 + 1e-9).toBe(true);
  // Empty and full.
  expect(grassBar({ ...input, filled: 0 }).some(tile => tile.key.startsWith('5h-b'))).toBe(false);
  expect(grassBar({ ...input, filled: 60 }).some(tile => tile.key === '5h-slots')).toBe(false);
});

test('the forecast shows as faint blocks still to come', () => {
  const tiles = grassBar({ label: '5h', width: 30, height: 0.44, blockWidth: 0.76, filled: 10, ahead: 18, tone: 0 });
  const ghost = tiles.find(tile => tile.key === '5h-ghost')!;
  expect([near(ghost.left, 10), near(right(ghost), 18)]).toEqual([true, true]);
  expect(near(tiles.find(tile => tile.key === '5h-slots')!.left, 18)).toBe(true);
});

test('the weekly bar is an experience bar with eighteen segments', () => {
  const tiles = xpBar({ label: '1w', width: 40, height: 0.13, filled: 10, ahead: 0 });
  expect(tiles.filter(tile => tile.key.startsWith('1w-tick'))).toHaveLength(17);
  const fill = tiles.find(tile => tile.key === '1w-fill')!;
  expect(Math.abs(right(fill) - 10)).toBeLessThan(0.01);
  expect(xpBar({ label: '1w', width: 40, height: 0.13, filled: 0, ahead: 0 }).some(tile => tile.key === '1w-fill')).toBe(false);
});

const cast = { steve: drawSteve, creeper: drawCreeper, zombie: drawZombie, enderman: drawEnderman,
  spider: drawSpider, pig: drawPig, wolf: drawWolf, golem: drawGolem };
const ctx = (over: Partial<DrawContext> = {}): DrawContext => ({
  pose: 'idle', level: 'ok', frame: 0, hovered: false, look: 0, action: null, t: 0, reaction: null, walking: false, ...over,
});
const key = (rects: Rect[]) => JSON.stringify(rects);

test('every Minecraft character stays on its grid in every pose, level and action', () => {
  const poses = ['idle', 'typing', 'send', 'working', 'done', 'sleep'] as const;
  const levels = ['ok', 'low', 'critical', 'unknown'] as const;
  const actions = [null, 'blink', 'look-left', 'look-right', 'wave', 'walk', 'dance'] as const;
  for (const [name, draw] of Object.entries(cast)) {
    for (const pose of poses) for (const level of levels) for (const action of actions) for (const frame of [0, 1, 2, 3, 5, 8, 13]) {
      for (const look of [-1, 0, 1] as const) {
        const rects = draw(ctx({ pose, level, action, frame, look, t: frame, walking: action === 'walk' }));
        expect(rects.length).toBeGreaterThan(5);
        for (const [x, y, w, h] of rects) {
          // 16 pixels wide, rows -3..11 (the engine adds a row on top and hops lift it).
          const inside = x >= 0 && x + w <= 16 && y >= -3 && y + h <= 12 && w > 0 && h > 0;
          if (!inside) throw new Error(`${name} ${pose}/${level}/${action} frame ${frame}: ${[x, y, w, h]}`);
        }
      }
    }
  }
});

test('each character shows its energy: drowsy past 60%, and its own sign near the limit', () => {
  for (const [name, draw] of Object.entries(cast)) {
    // Drowsy looks different from lively even standing still.
    if (key(draw(ctx({ level: 'low', frame: 3 }))) === key(draw(ctx({ level: 'ok', frame: 3 })))) throw new Error(`${name} is not drowsy`);
  }
  // The creeper flashes white near the limit, like a lit fuse.
  const colors = (rects: Rect[]) => new Set(rects.map(rect => rect[4]));
  expect(colors(drawCreeper(ctx({ level: 'critical', frame: 0 }))).has('#f4f4f4')).toBe(true);
  expect(colors(drawCreeper(ctx({ level: 'critical', frame: 4 }))).has('#f4f4f4')).toBe(false);
  // The wolf's tail drops as the window fills, the way a tamed wolf's shows its health.
  const tailTop = (level: DrawContext['level']) => Math.min(...drawWolf(ctx({ level, frame: 3 }))
    .filter(([x, , , , c]) => x >= 14 && c === '#c9c6c0').map(([, y]) => y));
  expect(tailTop('ok')).toBeLessThan(tailTop('low'));
  expect(tailTop('low')).toBeLessThan(tailTop('critical'));
  // Steve swings a pickaxe while Claude works; the enderman carries a grass block.
  expect(colors(drawSteve(ctx({ pose: 'working', frame: 0 }))).has('#5ce1e6')).toBe(true);
  expect(colors(drawEnderman(ctx({ pose: 'working' }))).has('#6fb542')).toBe(true);
});

test('a row of choices too long for one line continues on the next', () => {
  const choices = ['史蒂夫', '苦力怕', '僵尸', '末影人', '蜘蛛', '猪', '狼', '铁傀儡'].map(label => ({ label, value: label, active: false }));
  const rows = wrapRows([{ id: 'character', title: '角色', choices }], 30);
  expect(rows.length).toBe(2);
  expect(rows.map(row => [row.id, row.title])).toEqual([['character', '角色'], ['character~2', '']]);
  expect(rows.flatMap(row => row.choices)).toHaveLength(8);
});

test('the Minecraft style lays grass blocks under the mascot and an experience bar above', {
  options: { language: '中文' },
}, async ($, on) => {
  const clock = mock.clock(on, { now });
  const stored = new Map<string, unknown>([['onboarded-2.18', true]]);
  on('store.get', (_host, e) => ({ value: stored.get(e.key) }));
  on('store.set', (_host, e) => { stored.set(e.key, e.value); return { value: undefined }; });
  on('ui.toast', () => ({ value: undefined }));
  on('ui.open', () => ({ value: { isPlaced: true } }));
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.measure', (_host, e) => ({ changed: e.changed }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: false } }));
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 50 }, rateLimits: [] } }));
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true });
  const ui = await $.ui.mount(prompt);
  await $.session.measure({ context: { window: 50 }, changed: ['rateLimits'], rateLimits: [
    { kind: 'five_hour', percentUsed: 41, resetsAt: later },
    { kind: 'seven_day', percentUsed: 70, resetsAt: week },
  ] });
  await clock.advance(5);
  const click = async (where: string, x = 1, y = 0) => {
    await ui.pointer({ type: 'down', x, y, button: 'left', in: where });
    await ui.pointer({ type: 'up', x, y, button: 'left', in: where });
    await clock.advance(200);
  };
  const card = async () => (await ui.find({ key: 'settings-card' }))?.props.props as Parameters<typeof layout>[0];
  const chip = async (message: string) => {
    const hit = layout(await card()).find(h => h.message === message)!;
    expect(hit).toBeDefined();
    await click('settings-card', ...cellOf(hit));
  };
  await click('mascot');
  await chip('glowbar:set:style:minecraft');
  expect(stored.get('settings')).toMatchObject({ mascot: 'steve', theme: 'minecraft' });
  const boxes = await ui.findAll({ type: 'Box' });
  const keyed = (k: string) => boxes.find(box => box.props.key === k)?.props as Record<string, number> | undefined;
  // Grass blocks along the composer's edge, 41% of them placed.
  const grass = keyed('bar-5h')!;
  const dirt = keyed('5h-dirt')!;
  expect(grass.height).toBe(0.52);
  expect(Math.abs(dirt.width - grass.width * 0.41)).toBeLessThan(0.01);
  expect(boxes.filter(box => /^5h-b\d+-/.test(String(box.props.key))).length).toBeGreaterThan(100);
  // The experience bar sits above them and stops short of the mascot.
  const xp = keyed('bar-1w')!;
  expect(xp.bottom).toBeGreaterThan(grass.bottom + grass.height);
  expect(xp.right).toBeGreaterThan(grass.right);
  expect(keyed('1w-fill')).toBeDefined();
  // Steve stands on the blocks.
  const zone = keyed('mascot-zone')!;
  expect(zone.bottom).toBeLessThan(grass.bottom + grass.height);
  expect((await ui.find({ key: 'mascot' }))?.props).toMatchObject({ module: expect.stringContaining('steve.ts') });
  // The Character row picks any of the eight; a long row continues on a second line.
  const ids = (await card()).rows.map(row => row.id);
  expect(ids).toContain('character');
  const labels = (await card()).rows.filter(row => row.id.startsWith('character')).flatMap(row => row.choices.map(c => c.label));
  expect(labels).toEqual(['史蒂夫', '苦力怕', '僵尸', '末影人', '蜘蛛', '猪', '狼', '铁傀儡']);
  const creeperRow = (await card()).rows.find(row => row.choices.some(c => c.value === 'creeper'))!;
  await chip(`glowbar:set:${creeperRow.id}:creeper`);
  expect((await ui.find({ key: 'mascot' }))?.props).toMatchObject({ module: expect.stringContaining('creeper.ts') });
  const wolfRow = (await card()).rows.find(row => row.choices.some(c => c.value === 'wolf'))!;
  await chip(`glowbar:set:${wolfRow.id}:wolf`);
  expect((await ui.find({ key: 'mascot' }))?.props).toMatchObject({ module: expect.stringContaining('wolf.ts') });
  // Back to Claude: the smooth bars return and the row goes away.
  await chip('glowbar:set:style:claude');
  const after = await ui.findAll({ type: 'Box' });
  expect(after.some(box => box.props.key === '5h-dirt')).toBe(false);
  expect((await card()).rows.some(row => row.id === 'character')).toBe(false);
  await ui.unmount();
});
