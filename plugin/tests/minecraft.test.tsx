import { expect, mock, test } from 'claude-code/testing';
import { blockAt, blockCount, crackPixels, digState, halves, heartsBar, materialOf, mineBar, minePart } from '../hooks/bar-layout';
import type { Tile } from '../hooks/bar-layout';
import { drawCreeper, drawEnderman, drawGolem, drawPig, drawSpider, drawSteve, drawWolf, drawZombie, blockGrid, standWidth } from '../hooks/minecraft';
import { advance, fresh } from '../hooks/sprite';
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

test('the 5-hour bar is a seam of blocks mined from the right: the blocks left are the quota left', () => {
  const blockWidth = 0.52 / 0.58;
  const input = { label: '5h', width: 60, height: 0.52, blockWidth, ahead: 0, material: 'grass' as const };
  const count = blockCount(60, blockWidth);
  const cell = 60 / count;
  // Square: the blocks divide the width evenly at close to the square width.
  expect(Math.abs(cell - blockWidth) / blockWidth).toBeLessThan(0.01);
  // A block is either standing or dug out; the one being mined cracks.
  expect(digState(count, 0)).toEqual({ mined: 0, stage: 0 });
  expect(digState(count, 100)).toEqual({ mined: count, stage: -1 });
  const { mined, stage } = digState(count, 41);
  expect(mined).toBe(Math.floor(0.41 * count));
  expect(stage).toBe(Math.floor((0.41 * count - mined) * 10));
  const tiles = mineBar({ ...input, percent: 41 });
  const standing = count - mined;
  const tunnel = tiles.find(tile => tile.key === '5h-tunnel')!;
  expect(near(tunnel.left, standing * cell) && near(right(tunnel), 60)).toBe(true);
  // Blocks stand only left of the tunnel.
  for (const tile of tiles.filter(t => /^5h-b\d+$/.test(t.key))) expect(right(tile) <= standing * cell + 1e-9).toBe(true);
  expect(tiles.filter(t => /^5h-b\d+$/.test(t.key))).toHaveLength(standing);
  // The game's ten crack stages: more cracks the further into the block.
  if (stage > 0) expect(tiles.filter(t => t.key.startsWith('5h-crack'))).toHaveLength(crackPixels(stage).length);
  expect(crackPixels(0).length).toBeLessThan(crackPixels(9).length);
  // Nothing spills outside the bar.
  for (const tile of tiles) expect(tile.left >= -1e-9 && right(tile) <= 60 + 1e-9 && tile.top + tile.height <= 0.52 + 1e-9).toBe(true);
  // Untouched: no tunnel. Used up: no blocks.
  expect(mineBar({ ...input, percent: 0 }).some(tile => tile.key === '5h-tunnel')).toBe(false);
  expect(mineBar({ ...input, percent: 100 }).some(tile => /^5h-b\d+$/.test(tile.key))).toBe(false);
  // Blocks this pace digs out by reset are darker, and the tooltip knows each part.
  const ahead = mineBar({ ...input, percent: 41, ahead: 70 });
  const doomedAt = count - digState(count, 70).mined;
  expect(ahead.find(t => t.key === `5h-b${doomedAt}`)!.color).not.toBe(tiles.find(t => t.key === `5h-b${doomedAt}`)!.color);
  expect(ahead.find(t => t.key === '5h-b0')!.color).toBe(tiles.find(t => t.key === '5h-b0')!.color);
  expect(minePart(59, 60, blockWidth, 41, 70)).toBe('tunnel');
  expect(minePart(doomedAt * cell + cell / 2, 60, blockWidth, 41, 70)).toBe('doomed');
  expect(minePart(1, 60, blockWidth, 41, 70)).toBe('block');
});

test('what is mined depends on who is mining', () => {
  expect(materialOf('steve')).toBe('stone');
  expect(materialOf('enderman')).toBe('endstone');
  expect(materialOf('wolf')).toBe('snow');
  expect(materialOf('golem')).toBe('iron');
  expect(materialOf('crab')).toBe('grass');
  // Steve's stone turns up ores, diamonds among them; each drops its own item.
  const drops = new Set(Array.from({ length: 24 }, (_, i) => blockAt('stone', i).drop));
  expect(drops.has('#4aedd9')).toBe(true);
  expect(drops.has('#2e2e2e')).toBe(true);
  expect(blockAt('endstone', 3).pal['.']).toBe('#dbdea0');
  expect(blockAt('snow', 0).rows[0]).toBe('WWWWWWWW');
  // Neighbouring blocks differ, so the row isn't one stamp.
  expect(new Set([0, 1, 2].map(i => blockAt('grass', i).rows.join())).size).toBeGreaterThan(1);
});

test('the week is ten hearts, in half hearts; hearts this pace loses get a white outline', () => {
  expect(halves(0)).toBe(20);
  expect(halves(70)).toBe(6);
  expect(halves(100)).toBe(0);
  const tiles = heartsBar({ label: '1w', height: 0.4, percent: 70, ahead: 70 });
  expect(new Set(tiles.map(t => t.heart)).size).toBe(10);
  const red = (h: number) => tiles.some(t => t.heart === h && t.color === '#e01b1b');
  expect([0, 1, 2].every(red)).toBe(true);
  expect(red(3)).toBe(false);
  expect(tiles.some(t => t.color === '#f2f2f2')).toBe(false);
  // At this pace the week ends at 90%: hearts 2..3 (halves 2..5) are at risk.
  const risky = heartsBar({ label: '1w', height: 0.4, percent: 70, ahead: 90 });
  expect(risky.some(t => t.heart === 2 && t.color === '#f2f2f2')).toBe(true);
  expect(risky.some(t => t.heart === 0 && t.color === '#f2f2f2')).toBe(false);
});

const cast = { steve: drawSteve, creeper: drawCreeper, zombie: drawZombie, enderman: drawEnderman,
  spider: drawSpider, pig: drawPig, wolf: drawWolf, golem: drawGolem };
const ctx = (over: Partial<DrawContext> = {}): DrawContext => ({
  pose: 'idle', level: 'ok', frame: 0, hovered: false, look: 0, action: null, t: 0, reaction: null, walking: false, rested: false, ...over,
});
const key = (rects: Rect[]) => JSON.stringify(rects);
const colors = (rects: Rect[]) => new Set(rects.map(rect => rect[4]));

// One test per character: together they are tens of thousands of drawings,
// too many for one test's time limit on a busy machine.
for (const [name, draw] of Object.entries(cast)) test(`the ${name} stays on its grid in every pose, level and action`, () => {
  const poses = ['idle', 'typing', 'send', 'working', 'done', 'sleep'] as const;
  const levels = ['ok', 'low', 'critical', 'out', 'unknown'] as const;
  const actions = [null, 'blink', 'look-left', 'look-right', 'wave', 'walk', 'dance'] as const;
  for (const pose of poses) for (const level of levels) for (const action of actions) for (const frame of [0, 1, 2, 3, 5, 8, 13]) {
    for (const look of [-1, 0, 1] as const) {
      const rects = draw(ctx({ pose, level, action, frame, look, t: frame, walking: action === 'walk' }));
      if (rects.length <= 5) throw new Error(`${name} ${pose}/${level}/${action} frame ${frame}: only ${rects.length} rects`);
      for (const [x, y, w, h] of rects) {
        // The sprite grid: the region runs 4 either side of the 16 sprite
        // columns, the engine's spare row is above, and the ground is under row 11.
        const inside = x >= -4 - 1e-9 && x + w <= 20 + 1e-9 && y >= -1.6 && y + h <= 11 + 1e-9 && w > 0 && h > 0;
        if (!inside) throw new Error(`${name} ${pose}/${level}/${action} frame ${frame}: ${[x, y, w, h]}`);
      }
    }
  }
});

test('each character lives the window the way the game would', () => {
  for (const [name, draw] of Object.entries(cast)) {
    // Hungry past 60%: it eats (or its hunger icon shakes), so it looks different.
    if (key(draw(ctx({ level: 'low', frame: 3 }))) === key(draw(ctx({ level: 'ok', frame: 3 })))) throw new Error(`${name} is not hungry`);
    // Starving past 85%: a red hurt flash now and then.
    const hurt = draw(ctx({ level: 'critical', frame: 0 }));
    const reddened = ([, , , , c]: Rect) => parseInt(c.slice(1, 3), 16) >= 140 && parseInt(c.slice(3, 5), 16) <= 115 && parseInt(c.slice(5, 7), 16) <= 115;
    if (!hurt.every(reddened)) throw new Error(`${name} has no hurt flash`);
    if (draw(ctx({ level: 'critical', frame: 5 })).every(reddened)) throw new Error(`${name} is always red`);
    // Out: in bed until the reset.
    const bed = draw(ctx({ level: 'out', pose: 'sleep' }));
    if (!colors(bed).has('#a12a2a')) throw new Error(`${name} is not in bed`);
    // The bed is two blocks long, and register.tsx is told so.
    const bedLeft = Math.min(...bed.map(([x]) => x));
    const bedRight = Math.max(...bed.map(([x, , w]) => x + w));
    if (!near(bedRight - bedLeft, 2 * blockGrid(name)) || !near(standWidth(name, true), 2 * blockGrid(name))) throw new Error(`${name}'s bed is ${bedRight - bedLeft} long`);
    // Standing on the ground, at the game's proportions.
    const feet = Math.max(...draw(ctx({ frame: 1 })).map(([, y, , h]) => y + h));
    if (Math.abs(feet - 11) > 1e-9) throw new Error(`${name} is not on the ground`);
  }
  // Steve is the player model: twice as tall as he is wide.
  const steve = drawSteve(ctx({ frame: 1 }));
  const width = Math.max(...steve.map(([x, , w]) => x + w)) - Math.min(...steve.map(([x]) => x));
  const height = 11 - Math.min(...steve.map(([, y]) => y));
  expect(Math.abs(height / width - 2)).toBeLessThan(0.01);
  // Steve eats bread; the pig a carrot; the wolf a porkchop.
  expect(colors(drawSteve(ctx({ level: 'low', frame: 3 }))).has('#c8913f')).toBe(true);
  expect(colors(drawPig(ctx({ level: 'low', frame: 3 }))).has('#ef8a1f')).toBe(true);
  expect(colors(drawWolf(ctx({ level: 'low', frame: 3 }))).has('#e3787a')).toBe(true);
  // The creeper's fuse flashes white near the limit.
  expect(colors(drawCreeper(ctx({ level: 'critical', frame: 2 }))).has('#f2f2f2')).toBe(true);
  // The iron golem cracks as it runs low, as it does losing health in the game.
  const cracks = (level: DrawContext['level']) => drawGolem(ctx({ level, frame: 5 })).filter(r => r[4] === '#5e5850').length;
  expect(cracks('ok')).toBe(0);
  expect(cracks('low')).toBeGreaterThan(0);
  expect(cracks('critical')).toBeGreaterThan(cracks('low'));
  // The wolf's tail drops as the window fills, the way a tamed wolf's shows its health.
  const tailTop = (level: DrawContext['level']) => Math.min(...drawWolf(ctx({ level, frame: 5 }))
    .filter(([x, , , , c]) => x >= 12.2 && c === '#c9c5bd').map(([, y]) => y));
  expect(tailTop('ok')).toBeLessThan(tailTop('low'));
  expect(tailTop('low')).toBeLessThan(tailTop('critical'));
  // Steve swings a pickaxe at the face (on his right, the viewer's left); the enderman carries end stone.
  const pick = drawSteve(ctx({ pose: 'working', frame: 0 })).filter(r => r[4] === '#5ce1e6');
  expect(pick.length).toBeGreaterThan(0);
  expect(Math.max(...pick.map(([x, , w]) => x + w))).toBeLessThanOrEqual(8);
  expect(colors(drawEnderman(ctx({ pose: 'working' }))).has('#dbdea0')).toBe(true);
});

test('a row of choices too long for one line continues on the next', () => {
  const choices = ['史蒂夫', '苦力怕', '僵尸', '末影人', '蜘蛛', '猪', '狼', '铁傀儡'].map(label => ({ label, value: label, active: false }));
  const rows = wrapRows([{ id: 'character', title: '角色', choices }], 30);
  expect(rows.length).toBe(2);
  expect(rows.map(row => [row.id, row.title])).toEqual([['character', '角色'], ['character~2', '']]);
  expect(rows.flatMap(row => row.choices)).toHaveLength(8);
});

test('a creature in the tunnel never walks into the block it is mining', () => {
  const props = { pose: 'idle', scale: 1, motion: true, level: 'critical' } as const;
  const leftmost = (wall: boolean) => {
    let state = { ...fresh(), seed: 7 };
    let min = state.x;
    for (let i = 0; i < 3000; i++) {
      state = advance(state, { ...props, wall });
      min = Math.min(min, state.x);
    }
    return min;
  };
  expect(leftmost(false)).toBe(0);
  expect(leftmost(true)).toBe(4);
});

test('the Minecraft style mines blocks with the mascot in the tunnel, and shows the week as hearts', {
  options: { language: '中文' },
}, async ($, on) => {
  const clock = mock.clock(on, { now });
  const stored = new Map<string, unknown>([['onboarded-2.20', true]]);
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
  type Placed = Record<'width' | 'height' | 'left' | 'right' | 'bottom' | 'top', number>;
  const keyed = (k: string) => boxes.find(box => box.props.key === k)?.props as Placed | undefined;
  // Blocks along the composer; 41% of them dug out from the right.
  const blocks = keyed('bar-5h')!;
  const tunnel = keyed('5h-tunnel')!;
  expect(blocks.height).toBe(0.52);
  const count = blockCount(blocks.width, 0.52 / 0.58);
  const cell = blocks.width / count;
  expect(Math.abs(tunnel.left - (count - digState(count, 41).mined) * cell)).toBeLessThan(0.01);
  expect(boxes.filter(box => /^5h-b\d+/.test(String(box.props.key))).length).toBeGreaterThan(150);
  // Steve mines stone, so his blocks are grey.
  expect(keyed('5h-b0')).toMatchObject({ backgroundColor: '#7f7f7f' });
  // The mine's strip sits over the bars and draws the hearts itself.
  const mine = (await ui.find({ key: 'mine' }))?.props as { module: string; props: Record<string, unknown> } | undefined;
  expect(mine?.module).toContain('mine.ts');
  expect(mine?.props).toMatchObject({ motion: true, percent: 41, weekly: 70 });
  const tips = mine?.props.tips as Record<string, string>;
  expect(tips.block).toBe('石头和矿石 · 5 小时还剩 59%');
  expect(tips.hearts).toBe('生命值 · 本周还剩 30%（3 颗心）');
  expect(keyed('bar-1w')).toBeUndefined();
  expect(await ui.find({ key: 'usage-hover' })).toBeUndefined();
  // With settings closed, hovering the mine opens the usage card as the plain bars do.
  await click('mascot');
  await ui.pointer({ type: 'enter', x: 2, y: 1, in: 'mine' });
  await clock.advance(800);
  expect(await ui.find({ key: 'usage-details' })).toBeDefined();
  await ui.pointer({ type: 'leave', x: 2, y: 1, in: 'mine' });
  await clock.advance(800);
  await click('mascot');
  // Steve stands in his tunnel, below the top of the blocks, his model's
  // left edge at the face; he is drawn to the blocks' scale, two blocks tall.
  const zone = keyed('mascot-zone')!;
  const base = keyed('bar-5h')!.right;
  expect(zone.bottom).toBeLessThan(blocks.bottom);
  const unit = zone.width / 24;
  const leftEdge = zone.right + 12 * unit + standWidth('steve') * unit / 2;
  expect(Math.abs(leftEdge - (base + blocks.width - tunnel.left))).toBeLessThan(0.01);
  expect(Math.abs(blockGrid('steve') * 2 * zone.height / 13 - 2 * blocks.height)).toBeLessThan(0.01);
  expect((await ui.find({ key: 'mascot' }))?.props).toMatchObject({ module: expect.stringContaining('steve.ts') });
  // Barely used: the tunnel is too narrow, so he stands on the blocks still
  // there, not over the hole. Used up: his bed starts at the bar's left end.
  const measure = async (percentUsed: number) => {
    await $.session.measure({ context: { window: 50 }, changed: ['rateLimits'], rateLimits: [
      { kind: 'five_hour', percentUsed, resetsAt: later }, { kind: 'seven_day', percentUsed: 70, resetsAt: week }] });
    await clock.advance(5);
    const found = await ui.findAll({ type: 'Box' });
    const at = (k: string) => found.find(box => box.props.key === k)?.props as Placed;
    return { bar: at('bar-5h'), hole: at('5h-tunnel'), zone: at('mascot-zone') };
  };
  const early = await measure(1.5);
  expect(early.zone.bottom).toBeGreaterThan(early.bar.bottom);
  expect(Math.abs(early.zone.right - (early.bar.right + early.hole.width))).toBeLessThan(0.01);
  const spent = await measure(100);
  const px = spent.zone.width / 24;
  expect(Math.abs(spent.zone.right + 12 * px + standWidth('steve', true) * px / 2 - (spent.bar.right + spent.bar.width))).toBeLessThan(0.01);
  await measure(41);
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
  // The wolf digs snowy grass.
  const snow = (await ui.findAll({ type: 'Box' })).find(box => box.props.key === '5h-b0-p0')?.props as { backgroundColor: string } | undefined;
  expect(snow?.backgroundColor).toBe('#f4fbfb');
  // Back to Claude: the smooth bars return and the row goes away.
  await chip('glowbar:set:style:claude');
  const after = await ui.findAll({ type: 'Box' });
  expect(after.some(box => box.props.key === '5h-tunnel')).toBe(false);
  expect((await card()).rows.some(row => row.id === 'character')).toBe(false);
  await ui.unmount();
});
