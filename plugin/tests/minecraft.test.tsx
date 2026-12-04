import { expect, mock, test } from 'claude-code/testing';
import { blockAt, blockCount, crackPixels, digState, halves, heartsBar, materialOf, mineBar, minePart } from '../hooks/bar-layout';
import type { Tile } from '../hooks/bar-layout';
import { drawMine, freshMine, LANE_H, pokeMine, stepMine } from '../hooks/mine-sim';
import type { Mine, MineInput } from '../hooks/mine-sim';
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

const lane = (over: Partial<MineInput> = {}): MineInput => ({
  width: 200, face: 120, cell: 6, blockPx: 6, mined: 10, chip: '#7f7f7f', drop: '#2e2e2e',
  level: 'ok', rested: false, working: false, mob: 'creeper', ...over,
});
const run = (m: Mine, input: MineInput, frames: number) => {
  let q = m;
  for (let i = 0; i < frames; i++) q = stepMine(q, input);
  return q;
};

test('a broken block bursts and its item flies to the miner; work throws chips off the face', () => {
  let m = freshMine(lane(), 3);
  m = stepMine(m, lane({ mined: 11, face: 114 }));
  const drop = m.fx.find(f => f.kind === 'drop')!;
  expect(drop.color).toBe('#2e2e2e');
  expect(drop.x).toBe(114 + 3);
  expect(m.fx.filter(f => f.kind === 'chip').length).toBeGreaterThanOrEqual(8);
  // It flies right, toward the miner, and is gone once picked up.
  const x0 = Math.min(...drawMine(run(m, lane({ mined: 11, face: 114 }), 16)).filter(r => r[4] === '#2e2e2e').map(r => r[0]));
  expect(x0).toBeGreaterThan(114);
  expect(run(m, lane({ mined: 11, face: 114 }), 60).fx.some(f => f.kind === 'drop')).toBe(false);
  // Chips fly while Claude works, not while it rests.
  expect(run(freshMine(lane(), 1), lane({ working: true }), 12).fx.some(f => f.kind === 'chip')).toBe(true);
  expect(run(freshMine(lane(), 1), lane(), 12).fx.some(f => f.kind === 'chip')).toBe(false);
});

test('near the limit a creeper comes for the miner; three hits beat it, at 100% it goes off', () => {
  let m = run(freshMine(lane(), 5), lane({ level: 'low' }), 20);
  expect(m.mob).toBeNull();
  m = run(m, lane({ level: 'critical', face: 40 }), 120);
  expect(m.mob?.kind).toBe('creeper');
  expect(m.mob?.mode).toBe('hiss');
  // It stops on the last block, short of the face.
  expect(m.mob!.x + 6).toBeLessThanOrEqual(40);
  // Hit it: knocked back, red; three hits and it's gone, leaving gunpowder.
  const at = (q: Mine) => [q.mob!.x + 3, LANE_H - 5] as const;
  let hit = pokeMine(m, ...at(m));
  expect(hit.hit).toBe('creeper');
  expect(hit.mine.mob!.x).toBeLessThan(m.mob!.x);
  expect(hit.mine.mob!.hp).toBe(2);
  hit = pokeMine(hit.mine, ...at(hit.mine));
  hit = pokeMine(hit.mine, ...at(hit.mine));
  expect(hit.mine.mob).toBeNull();
  expect(hit.mine.fx.some(f => f.kind === 'drop' && f.color === '#5c5c5c')).toBe(true);
  // A miss falls through to the bars.
  expect(pokeMine(m, 0, 0).hit).toBeNull();
  // It doesn't come straight back.
  expect(run(hit.mine, lane({ level: 'critical', face: 40 }), 100).mob).toBeNull();
  // Left alone, it goes off when the window runs out.
  const boom = stepMine(m, lane({ level: 'out', face: 40 }));
  expect(boom.mob).toBeNull();
  expect(boom.fx.filter(f => f.kind === 'boom').length).toBeGreaterThan(8);
  // Plenty left again: it slinks off.
  const calm = run(m, lane({ level: 'ok', face: 40 }), 80);
  expect(calm.mob).toBeNull();
});

test('for the creeper it is a zombie, and at dawn a zombie burns while the blocks grow back', () => {
  let m = run(freshMine(lane({ mob: 'zombie' }), 9), lane({ mob: 'zombie', level: 'critical', face: 50 }), 200);
  expect(m.mob?.kind).toBe('zombie');
  m = run(m, lane({ mob: 'zombie', level: 'out', face: 0, mined: 33 }), 5);
  expect(m.mob?.kind).toBe('zombie');
  // Reset: the blocks come back, experience orbs fly, the zombie catches fire.
  m = stepMine(m, lane({ mob: 'zombie', level: 'ok', rested: true, face: 198, mined: 0 }));
  expect(m.mob?.mode).toBe('burn');
  expect(m.fx.filter(f => f.kind === 'orb').length).toBe(6);
  expect(m.regrow).toBe(1);
  m = run(m, lane({ mob: 'zombie', level: 'ok', rested: true, face: 198, mined: 0 }), 12);
  expect(m.fx.some(f => f.kind === 'flame')).toBe(true);
  expect(m.fx.some(f => f.kind === 'sparkle')).toBe(true);
  m = run(m, lane({ mob: 'zombie', level: 'ok', rested: true, face: 198, mined: 0 }), 40);
  expect(m.mob).toBeNull();
});

const cast = { steve: drawSteve, creeper: drawCreeper, zombie: drawZombie, enderman: drawEnderman,
  spider: drawSpider, pig: drawPig, wolf: drawWolf, golem: drawGolem };
const ctx = (over: Partial<DrawContext> = {}): DrawContext => ({
  pose: 'idle', level: 'ok', frame: 0, hovered: false, look: 0, action: null, t: 0, reaction: null, walking: false, rested: false, ...over,
});
const key = (rects: Rect[]) => JSON.stringify(rects);
const colors = (rects: Rect[]) => new Set(rects.map(rect => rect[4]));

test('every Minecraft character stays on its grid in every pose, level and action', () => {
  const poses = ['idle', 'typing', 'send', 'working', 'done', 'sleep'] as const;
  const levels = ['ok', 'low', 'critical', 'out', 'unknown'] as const;
  const actions = [null, 'blink', 'look-left', 'look-right', 'wave', 'walk', 'dance'] as const;
  for (const [name, draw] of Object.entries(cast)) {
    for (const pose of poses) for (const level of levels) for (const action of actions) for (const frame of [0, 1, 2, 3, 5, 8, 13]) {
      for (const look of [-1, 0, 1] as const) for (const rested of [false, true]) {
        const rects = draw(ctx({ pose, level, action, frame, look, t: frame, walking: action === 'walk', rested }));
        expect(rects.length).toBeGreaterThan(5);
        for (const [x, y, w, h] of rects) {
          // The fine grid: 32 across, ground under row 21; things float up to 6 above.
          const inside = x >= 0 && x + w <= 32 && y >= -6 && y + h <= 22 && w > 0 && h > 0;
          if (!inside) throw new Error(`${name} ${pose}/${level}/${action} frame ${frame}: ${[x, y, w, h]}`);
        }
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
    // Out: in bed until the reset. Reset: experience orbs.
    if (!colors(draw(ctx({ level: 'out', pose: 'sleep' }))).has('#a12a2a')) throw new Error(`${name} is not in bed`);
    if (!colors(draw(ctx({ pose: 'done', rested: true, frame: 2 }))).has('#7fd81f')) throw new Error(`${name} gets no orbs`);
  }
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
    .filter(([x, , , , c]) => x >= 28 && c === '#cdc9c2').map(([, y]) => y));
  expect(tailTop('ok')).toBeLessThan(tailTop('low'));
  expect(tailTop('low')).toBeLessThan(tailTop('critical'));
  // Steve swings a pickaxe at the face (on his right, the viewer's left); the enderman carries end stone.
  const pick = drawSteve(ctx({ pose: 'working', frame: 0 })).filter(r => r[4] === '#5ce1e6');
  expect(pick.length).toBeGreaterThan(0);
  expect(Math.max(...pick.map(([x, , w]) => x + w))).toBeLessThanOrEqual(16);
  expect(colors(drawEnderman(ctx({ pose: 'working' }))).has('#dbdea0')).toBe(true);
});

test('a row of choices too long for one line continues on the next', () => {
  const choices = ['史蒂夫', '苦力怕', '僵尸', '末影人', '蜘蛛', '猪', '狼', '铁傀儡'].map(label => ({ label, value: label, active: false }));
  const rows = wrapRows([{ id: 'character', title: '角色', choices }], 30);
  expect(rows.length).toBe(2);
  expect(rows.map(row => [row.id, row.title])).toEqual([['character', '角色'], ['character~2', '']]);
  expect(rows.flatMap(row => row.choices)).toHaveLength(8);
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
  expect(mine?.props).toMatchObject({ level: 'ok', rested: false, motion: true, material: 'stone', mob: 'creeper', percent: 41, weekly: 70 });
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
  // Steve stands in his tunnel, against the face, below the top of the blocks.
  const zone = keyed('mascot-zone')!;
  const base = keyed('bar-5h')!.right;
  expect(zone.bottom).toBeLessThan(blocks.bottom);
  expect(zone.right).toBeGreaterThan(base);
  expect(zone.right + zone.width).toBeGreaterThan(base + blocks.width - tunnel.left - 0.01);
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
  // The wolf digs snowy grass; for the creeper, the mob is a zombie.
  expect(((await ui.find({ key: 'mine' }))?.props as { props: Record<string, unknown> }).props.material).toBe('snow');
  await chip(`glowbar:set:${creeperRow.id}:creeper`);
  expect(((await ui.find({ key: 'mine' }))?.props as { props: Record<string, unknown> }).props.mob).toBe('zombie');
  // Back to Claude: the smooth bars return and the row goes away.
  await chip('glowbar:set:style:claude');
  const after = await ui.findAll({ type: 'Box' });
  expect(after.some(box => box.props.key === '5h-tunnel')).toBe(false);
  expect((await card()).rows.some(row => row.id === 'character')).toBe(false);
  await ui.unmount();
});
