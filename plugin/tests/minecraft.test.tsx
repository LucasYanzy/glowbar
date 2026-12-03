import { expect, mock, test } from 'claude-code/testing';
import { blockCount, GRASS_TONES, grassBar, grassPart, PATH, xpBar } from '../hooks/bar-layout';
import { drawPasture, freshPasture, LANE_H, petPasture, pokePasture, stepPasture } from '../hooks/pasture-sim';
import type { Pasture, PastureInput } from '../hooks/pasture-sim';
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

test('the 5-hour bar is a pasture: grass that sheep eat down to dirt, left to right', () => {
  const blockWidth = 0.52 / 0.58;
  const input = { label: '5h', width: 60, height: 0.52, blockWidth, ahead: 0, tone: 0 as const };
  const count = blockCount(60, blockWidth);
  const cell = 60 / count;
  // Square: the blocks divide the width evenly at close to the square width.
  expect(Math.abs(cell - blockWidth) / blockWidth).toBeLessThan(0.01);
  // 37.5% used: dirt runs exactly that far, the grass carries on from there.
  const tiles = grassBar({ ...input, filled: 22.5 });
  const find = (k: string) => tiles.find(tile => tile.key === k)!;
  expect(near(find('5h-top').left, 22.5) && near(right(find('5h-top')), 60)).toBe(true);
  expect(near(find('5h-dirt').width, 60)).toBe(true);
  // Grass details only on the grass; bare specks only on the dirt.
  for (const tile of tiles.filter(t => /-g\d$/.test(t.key))) expect(tile.left >= 22.5 - 1e-9).toBe(true);
  for (const tile of tiles.filter(t => /-d\d$/.test(t.key))) expect(right(tile) <= 22.5 + 1e-9).toBe(true);
  // The block the sheep is halfway through: dirt on the left, grass on the right.
  const half = Math.floor(22.5 / cell);
  if (22.5 % cell > cell * 0.2 && 22.5 % cell < cell * 0.8) {
    expect(tiles.some(t => t.key.startsWith(`5h-b${half}-g`)) || tiles.some(t => t.key.startsWith(`5h-b${half}-d`))).toBe(true);
  }
  // Blocks vary, so the row isn't one stamp: neighbouring grass blocks differ.
  const shape = (i: number) => tiles.filter(t => t.key.startsWith(`5h-b${i}-g`)).map(t => ((t.left - i * cell) / cell).toFixed(3)).join();
  expect(new Set([30, 31, 32].map(shape)).size).toBeGreaterThan(1);
  // What's left of the grass is lush under 60%, then dries out.
  expect(find('5h-top').color).toBe(GRASS_TONES[0].G);
  expect(grassBar({ ...input, filled: 40, tone: 1 }).find(tile => tile.key === '5h-top')?.color).toBe(GRASS_TONES[1].G);
  expect(grassBar({ ...input, filled: 55, tone: 2 }).find(tile => tile.key === '5h-grass')?.color).toBe(GRASS_TONES[2].g);
  // Nothing spills outside the bar.
  for (const tile of tiles) expect(tile.left >= -1e-9 && right(tile) <= 60 + 1e-9 && tile.top + tile.height <= 0.52 + 1e-9).toBe(true);
  // Untouched and eaten bare.
  expect(grassBar({ ...input, filled: 0 }).some(tile => /-d\d$/.test(tile.key))).toBe(false);
  expect(grassBar({ ...input, filled: 60 }).some(tile => tile.key === '5h-top')).toBe(false);
  expect(grassPart(10, 22.5, 30)).toBe('dirt');
  expect(grassPart(25, 22.5, 30)).toBe('path');
  expect(grassPart(40, 22.5, 30)).toBe('grass');
});

test('where this pace eats to by reset stays green, with footprints trampled in', () => {
  const tiles = grassBar({ label: '5h', width: 30, height: 0.52, blockWidth: 0.9, filled: 10, ahead: 18, tone: 0 });
  // Not eaten yet, so still grass from the edge on.
  expect(near(tiles.find(tile => tile.key === '5h-top')!.left, 10)).toBe(true);
  const steps = tiles.filter(tile => /-t\d$/.test(tile.key));
  expect(steps.length).toBeGreaterThan(5);
  for (const step of steps) expect(step.left >= 10 - 1e-9 && right(step) <= 18 + 1e-9).toBe(true);
  expect(steps.some(step => step.color === PATH.top)).toBe(true);
  // No forecast, no footprints.
  expect(grassBar({ label: '5h', width: 30, height: 0.52, blockWidth: 0.9, filled: 10, ahead: 10, tone: 0 }).some(tile => /-t\d$/.test(tile.key))).toBe(false);
});

const lane = (over: Partial<PastureInput> = {}): PastureInput => ({ width: 200, edge: 60, level: 'ok', rested: false, ...over });
const run = (p: Pasture, input: PastureInput, frames: number) => {
  let q = p;
  for (let i = 0; i < frames; i++) q = stepPasture(q, input);
  return q;
};
const kinds = (p: Pasture) => p.animals.map(a => a.kind).sort();

test('a sheep grazes at the edge of what has been eaten, and keeps up as usage grows', () => {
  let p = freshPasture(lane(), 7);
  const grazer = () => p.animals.find(a => a.kind === 'sheep')!;
  // Its head is over the first uneaten column.
  expect(Math.abs(grazer().x + 10 - 60)).toBeLessThanOrEqual(1);
  expect(kinds(p)).toEqual(['sheep', 'sheep']);
  p = run(p, lane({ edge: 90 }), 40);
  expect(Math.abs(grazer().x + 10 - 90)).toBeLessThanOrEqual(1);
  expect(grazer().mode).toBe('graze');
  // Eating throws up grass bits at the edge.
  p = stepPasture(p, lane({ edge: 92 }));
  expect(p.fx.some(f => f.kind === 'crumb')).toBe(true);
  // Everything stays inside the lane.
  for (const [x, , w] of drawPasture(p, 6)) expect(x >= -16 && x + w <= 216).toBe(true);
});

test('near the limit a creeper sneaks in; once safe again the cat chases it off', () => {
  let p = run(freshPasture(lane({ edge: 175 }), 3), lane({ edge: 175, level: 'critical' }), 2);
  expect(kinds(p)).toContain('creeper');
  p = run(p, lane({ edge: 175, level: 'critical' }), 40);
  // Safe again: the cat runs in from the right, and the creeper flees in smoke.
  p = run(p, lane({ edge: 60, level: 'ok' }), 1);
  expect(kinds(p)).toContain('cat');
  let fled = false;
  let smoke = false;
  for (let i = 0; i < 120 && !fled; i++) {
    p = stepPasture(p, lane({ edge: 60, level: 'ok' }));
    smoke ||= p.fx.some(f => f.kind === 'smoke');
    fled = p.animals.some(a => a.kind === 'creeper' && a.mode === 'flee');
  }
  expect(fled).toBe(true);
  expect(smoke).toBe(true);
  // Both are gone in time: the creeper off the left, the cat back off the right.
  p = run(p, lane({ edge: 60, level: 'ok' }), 200);
  expect(kinds(p).filter(k => k === 'creeper' || k === 'cat')).toEqual([]);
  // The window reset: bone meal over the grass growing back.
  expect(stepPasture(freshPasture(lane({ edge: 180 }), 1), lane({ edge: 10 })).fx.some(f => f.kind === 'bonemeal')).toBe(true);
});

test('a click on the creeper calls the cat at once; a click elsewhere falls through to the bar', () => {
  let p = run(freshPasture(lane({ edge: 175 }), 5), lane({ edge: 175, level: 'critical' }), 30);
  const creeper = p.animals.find(a => a.kind === 'creeper')!;
  const poked = pokePasture(p, creeper.x + 3, 10);
  expect(poked.hit).toBe('creeper');
  expect(kinds(poked.pasture)).toContain('cat');
  expect(pokePasture(p, 199, 0).hit).toBe(null);
});

test('at 100% the creeper reaches a sheep and goes off: a crater, the sheep knocked back, wool flying', () => {
  let p = run(freshPasture(lane({ edge: 200 }), 9), lane({ edge: 200, level: 'out' }), 1);
  let boom = false;
  let wool = false;
  for (let i = 0; i < 400 && !boom; i++) {
    p = stepPasture(p, lane({ edge: 200, level: 'out' }));
    boom = p.crater !== null;
    wool ||= p.fx.some(f => f.kind === 'wool');
  }
  expect(boom).toBe(true);
  expect(wool || p.fx.some(f => f.kind === 'wool')).toBe(true);
  expect(p.fx.some(f => f.kind === 'boom')).toBe(true);
  expect(p.animals.some(a => a.kind === 'sheep' && a.mode === 'knock')).toBe(true);
  expect(kinds(p)).not.toContain('creeper');
  // The crater dips into the grass.
  expect(drawPasture(p, 6).some(([, y]) => y >= LANE_H)).toBe(true);
  // No creeper for a while after.
  p = run(p, lane({ edge: 200, level: 'out' }), 100);
  expect(kinds(p)).not.toContain('creeper');
});

test('near the limit the hissing draws the cat, which chases the creeper right out of the pasture', () => {
  const near = lane({ edge: 190, level: 'critical' });
  let p = freshPasture(near, 7);
  let startled = false;
  let alert = false;
  let cat = false;
  let pursued = false;
  let proud = false;
  for (let i = 0; i < 500 && !proud; i++) {
    p = stepPasture(p, near);
    // The sheep it hisses at jumps, "!", and bolts.
    startled ||= p.animals.some(a => a.kind === 'sheep' && a.mode === 'startle');
    alert ||= p.fx.some(f => f.kind === 'alert');
    cat ||= p.animals.some(a => a.kind === 'cat');
    // Hard on its heels: the cat just behind the fleeing creeper, bounding.
    const c = p.animals.find(a => a.kind === 'creeper' && a.mode === 'flee');
    const k = p.animals.find(a => a.kind === 'cat' && a.mode === 'pursue');
    if (c && k && c.x > 20) pursued ||= k.x > c.x && k.x - c.x <= 10;
    proud = p.animals.some(a => a.kind === 'cat' && a.mode === 'proud');
  }
  expect({ startled, alert, cat, pursued, proud }).toEqual({ startled: true, alert: true, cat: true, pursued: true, proud: true });
  expect(p.animals.some(a => a.kind === 'creeper')).toBe(false);
  // A while before the next creeper, even though it's still near the limit.
  expect(run(p, near, 100).animals.some(a => a.kind === 'creeper')).toBe(false);
  expect(drawPasture(p, 6).length).toBeGreaterThan(20);
});

test('the cat and a lamb play when they meet; sheep hop out of the cat’s way', () => {
  const field = lane({ edge: 20 });
  let p = freshPasture(field, 4);
  p.animals.push({ id: 90, kind: 'lamb', x: 100, dir: 1, mode: 'stand', t: 0, target: 100, jump: 0, love: 0, age: 0, calm: 0 });
  p.animals.push({ id: 91, kind: 'cat', x: 80, dir: 1, mode: 'leave', t: 0, target: 80, jump: 0, love: 0, age: 0, calm: 0 });
  let played = false;
  for (let i = 0; i < 30 && !played; i++) {
    p = stepPasture(p, field);
    played = p.fx.some(f => f.kind === 'heart') && p.animals.some(a => a.kind === 'lamb' && a.jump > 0);
  }
  expect(played).toBe(true);
  let q = freshPasture(field, 4);
  const s = q.animals[0]!;
  q.animals.push({ id: 92, kind: 'cat', x: s.x - 12, dir: 1, mode: 'leave', t: 0, target: 0, jump: 0, love: 0, age: 0, calm: 0 });
  let hopped = false;
  for (let i = 0; i < 12 && !hopped; i++) {
    q = stepPasture(q, field);
    hopped = q.animals.some(a => a.kind === 'sheep' && a.jump > 0);
  }
  expect(hopped).toBe(true);
});

test('two sheep in love meet and a lamb is born, with hearts', () => {
  let p = freshPasture(lane({ edge: 40 }), 11);
  const [a, b] = p.animals;
  p = pokePasture(p, a!.x + 6, 10).pasture;
  p = pokePasture(p, b!.x + 6, 10).pasture;
  expect(p.fx.filter(f => f.kind === 'heart').length).toBeGreaterThanOrEqual(2);
  let lamb = false;
  for (let i = 0; i < 200 && !lamb; i++) {
    p = stepPasture(p, lane({ edge: 40 }));
    lamb = p.animals.some(x => x.kind === 'lamb');
  }
  expect(lamb).toBe(true);
  // Petting works too: strokes over a sheep put it in love.
  const q = petPasture(freshPasture(lane(), 2), freshPasture(lane(), 2).animals[0]!.x + 4);
  expect(q.animals[0]!.love).toBeGreaterThan(0);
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
  const stored = new Map<string, unknown>([['onboarded-2.19', true]]);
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
  // Grass blocks along the composer, 41% of them eaten down to dirt.
  const grass = keyed('bar-5h')!;
  const top = keyed('5h-top')!;
  expect(grass.height).toBe(0.52);
  expect(Math.abs(top.left - grass.width * 0.41)).toBeLessThan(0.01);
  expect(boxes.filter(box => /^5h-b\d+-/.test(String(box.props.key))).length).toBeGreaterThan(300);
  // The experience bar hugs the composer under them.
  const xp = keyed('bar-1w')!;
  expect(xp.bottom + xp.height).toBeLessThan(grass.bottom);
  expect(keyed('1w-fill')).toBeDefined();
  // The pasture sits over the bars, and its animals stand on the grass.
  const pasture = (await ui.find({ key: 'pasture' }))?.props as { module: string; props: Record<string, unknown> } | undefined;
  expect(pasture?.module).toContain('pasture.ts');
  expect(pasture?.props).toMatchObject({ level: 'ok', rested: false, motion: true });
  expect(String((pasture?.props.tips as { grass: string }).grass)).toBe('草方块 · 5 小时还剩 59%');
  expect(await ui.find({ key: 'usage-hover' })).toBeUndefined();
  // With settings closed, hovering the pasture opens the usage card as the plain bars do.
  await click('mascot');
  await ui.pointer({ type: 'enter', x: 2, y: 1, in: 'pasture' });
  await clock.advance(800);
  expect(await ui.find({ key: 'usage-details' })).toBeDefined();
  await ui.pointer({ type: 'leave', x: 2, y: 1, in: 'pasture' });
  await clock.advance(800);
  await click('mascot');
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
