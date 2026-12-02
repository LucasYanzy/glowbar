import { expect, mock, test } from 'claude-code/testing';
import { advance, fresh } from '../hooks/sprite';
import { palettes } from '../hooks/palette';
import { addSample, forecast, LOOKBACK } from '../hooks/forecast';
import { layout } from '../hooks/settings-card';
import { columnsOf } from '../hooks/usage-card';

const now = new Date('2026-11-25T15:00:00Z').getTime();
const later = '2026-11-25T17:25:00Z';
const week = '2026-11-28T01:00:00Z';
const prompt = {
  plugin: 'glowbar', surface: 'desktop', component: 'BesidePrompt',
  props: { isWorking: false, maxColumns: 12, floatColumns: 110, floatRows: 12, view: {} },
} as const;
const abovePrompt = {
  ...prompt, component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10,
    bodyColumns: 88, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const;
// The cell whose centre (cell + 0.5, as the cards read a pointer) lands inside a control.
const cellOf = (hit: { x: number; y: number; columns: number }): [number, number] =>
  [Math.floor(hit.x + hit.columns / 2), Math.floor(hit.y + 0.49)];
type Drawn = { props: Record<string, unknown> };
// Each bar is a container keyed bar-5h / bar-1w holding tapered fill and track segments.
const bar = (boxes: Drawn[], label: string) => boxes.find(box => box.props.key === `bar-${label}`)?.props;
const parts = (boxes: Drawn[], label: string, kind: 'fill' | 'track' | 'ghost') =>
  boxes.filter(box => String(box.props.key ?? '').startsWith(`${label}-${kind}-`));
const fillWidth = (boxes: Drawn[], label: string) =>
  Number(parts(boxes, label, 'fill').reduce((sum, box) => sum + Number(box.props.width), 0).toFixed(2));
const fillColor = (boxes: Drawn[], label: string) => parts(boxes, label, 'fill')[0]?.props.backgroundColor;
const trackColor = (boxes: Drawn[], label: string) => parts(boxes, label, 'track')[0]?.props.backgroundColor;

// The hover text is checked in Chinese; the language setting pins it whatever the test machine's locale.
test('the desktop adds two independently expiring fills at the composer edge', {
  options: { language: '中文' },
}, async ($, on) => {
  const clock = mock.clock(on, { now });
  const requests: string[] = [];
  let cachedWindows: { duration: number; used: number; reset: number }[] = [];
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.measure', (_host, e) => ({ changed: e.changed }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: false } }));
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 50 }, rateLimits: [] } }));
  on('process.run', (_host, e) => {
    expect(e.argv[e.argv.length - 1]).toContain('/server/mod-snapshot.cjs');
    requests.push(e.init?.stdin ?? '');
    return { value: {
      exitCode: 0, stderr: '', isStdoutTruncated: false, isStderrTruncated: false,
      stdout: JSON.stringify({ saved: true, claude: { state: 'ok', windows: cachedWindows } }),
    } };
  });
  await $.session.start({ cwd: '/', surface: null, isInteractive: false });
  // A hot reload has no new Desktop attach event.
  const ui = await $.ui.mount(prompt);
  await clock.advance(2);
  const waiting = await ui.findAll({ type: 'Box' });
  // Claude's default look is Orange.
  expect([trackColor(waiting, '5h'), trackColor(waiting, '1w')]).toEqual(['#6a625c', '#6a625c']);
  expect([fillWidth(waiting, '5h'), fillWidth(waiting, '1w')]).toEqual([0, 0]);

  await $.session.measure({ context: { window: 50 }, changed: ['rateLimits'], rateLimits: [
    { kind: 'five_hour', percentUsed: 41, resetsAt: later },
    { kind: 'seven_day', percentUsed: 91, resetsAt: week },
    { kind: 'spend_limit', percentUsed: 19 },
  ] });
  await clock.advance(1);
  const boxes = await ui.findAll({ type: 'Box' });
  const cell = boxes.find(box => box.props.width === 0 && box.props.height === 0);
  expect(Boolean(cell)).toBe(true);
  expect(['5h', '1w'].map(label => bar(boxes, label)).map(box => [box?.bottom, box?.right, box?.width, box?.height]))
    .toEqual([[-0.025, 2.8, 82.1, 0.09], [0.13, 2.8, 82.1, 0.12]]);
  // The ends taper over six steps: the outermost is an eighth of the bar's height.
  const fills5 = parts(boxes, '5h', 'fill').map(box => Number(box.props.height));
  expect(fills5.slice(0, 7).map(h => h.toFixed(4))).toEqual(
    [0.12, 0.24, 0.38, 0.54, 0.7, 0.86, 1].map(k => (0.09 * k).toFixed(4)));
  expect((await ui.find({ key: 'mascot' }))?.props).toMatchObject({
    width: 24 * 0.155 * 1.5, height: 13 * 0.09 * 1.5, module: expect.stringContaining('crab'),
    props: { pose: 'idle', scale: 1.5, motion: true, level: 'ok' },
  });
  expect([[fillColor(boxes, '5h'), fillWidth(boxes, '5h')], [fillColor(boxes, '1w'), fillWidth(boxes, '1w')]])
    .toEqual([['#dd895a', 33.66], ['#efb581', 74.71]]);
  await ui.pointer({ type: 'enter', x: 1, y: 0, in: 'usage-hover' });
  await clock.advance(120);
  expect(await ui.find({ key: 'usage-details' })).toBeUndefined();
  // It slides up into place over a few frames.
  await clock.advance(300);
  expect((await ui.find({ key: 'usage-details' }))?.props).toMatchObject({
    width: 50, height: 4.3, bottom: -0.1 + 0.8 - 0.15, right: 2.8 + 24 * 0.155 * 1.5 + 0.4,
    borderColor: '#533d31', backgroundColor: '#25211f',
  });
  const card = async () => (await ui.find({ key: 'usage-card' }))?.props.props as
    { rows: { usage: string; reset: string; color: string }[]; title: string } | undefined;
  expect((await card())?.title).toBe('Claude 用量');
  expect((await card())?.rows.map(row => row.usage)).toEqual(['已用 41%', '已用 91%']);
  expect((await card())?.rows[0].reset).toBe('2 小时 25 分后重置');
  // Beyond a day the local reset moment reads better than a long countdown.
  expect((await card())?.rows[1].reset).toMatch(/^\d+\/\d+ 周. \d\d:\d\d 重置$/);
  await ui.pointer({ type: 'leave', x: 1, y: 0, in: 'usage-hover' });
  await clock.advance(700);
  expect(await ui.find({ key: 'usage-details' })).toBeUndefined();
  // On the way from the bars to the card, the card waits for the pointer.
  await ui.pointer({ type: 'enter', x: 1, y: 0, in: 'usage-hover' });
  await clock.advance(400);
  await ui.pointer({ type: 'leave', x: 1, y: 0, in: 'usage-hover' });
  await clock.advance(250);
  await ui.pointer({ type: 'enter', x: 1, y: 0, in: 'usage-card' });
  await clock.advance(600);
  expect(await ui.find({ key: 'usage-details' })).toBeDefined();
  await ui.pointer({ type: 'leave', x: 1, y: 0, in: 'usage-card' });
  await clock.advance(700);
  expect(await ui.find({ key: 'usage-details' })).toBeUndefined();
  // A click keeps the card open after the pointer leaves; a second click closes it.
  await ui.pointer({ type: 'down', x: 1, y: 0, button: 'left', in: 'usage-hover' });
  await ui.pointer({ type: 'up', x: 1, y: 0, button: 'left', in: 'usage-hover' });
  await clock.advance(300);
  await ui.pointer({ type: 'leave', x: 1, y: 0, in: 'usage-hover' });
  await clock.advance(700);
  expect(await ui.find({ key: 'usage-details' })).toBeDefined();
  await ui.pointer({ type: 'down', x: 1, y: 0, button: 'left', in: 'usage-hover' });
  await ui.pointer({ type: 'up', x: 1, y: 0, button: 'left', in: 'usage-hover' });
  await clock.advance(300);
  expect(await ui.find({ key: 'usage-details' })).toBeUndefined();
  const band = await $.ui.mount(abovePrompt);
  expect(await band.findAll({ type: 'Box' })).toHaveLength(0);
  expect(await band.findAll({ type: 'Svg' })).toHaveLength(0);
  await band.unmount();
  expect(JSON.parse(requests[1] ?? 'null')).toEqual({ rate_limits: {
    five_hour: { used_percentage: 41, resets_at: Date.parse(later) / 1000 },
    seven_day: { used_percentage: 91, resets_at: Date.parse(week) / 1000 },
  } });

  for (const [used, color] of [[65, '#ed9a6a'], [91, '#ffab75']] as const) {
    await $.session.measure({ context: { window: 50 }, changed: ['rateLimits'], rateLimits: [
      { kind: 'five_hour', percentUsed: used, resetsAt: later },
      { kind: 'seven_day', percentUsed: 91, resetsAt: week },
    ] });
    await clock.advance(1);
    const decoration = await ui.findAll({ type: 'Box' });
    expect(fillColor(decoration, '5h')).toBe(color);
  }

  await clock.advance(Date.parse(later) - now);
  const expired = await ui.findAll({ type: 'Box' });
  expect([trackColor(expired, '5h'), trackColor(expired, '1w')]).toEqual(['#6a625c', '#50392e']);
  expect([fillColor(expired, '5h'), fillColor(expired, '1w')]).toEqual([undefined, '#efb581']);
  await ui.pointer({ type: 'enter', x: 1, y: 0, in: 'usage-hover' });
  await clock.advance(300);
  expect((await card())?.rows.map(row => [row.usage, row.reset])[0]).toEqual(['—', '等待新额度']);
  expect((await card())?.rows[1].usage).toBe('已用 91%');
  await ui.pointer({ type: 'leave', x: 1, y: 0, in: 'usage-hover' });
  await clock.advance(700);
  const nextWindow = Date.parse(later) / 1000 + 18_000;
  cachedWindows = [{ duration: 300, used: 0, reset: nextWindow }];
  await clock.advance(150_000);
  const afterReset = await ui.findAll({ type: 'Box' });
  expect([Boolean(bar(afterReset, '5h')), Boolean(bar(afterReset, '1w'))]).toEqual([true, true]);
  expect([fillColor(afterReset, '5h'), fillColor(afterReset, '1w')]).toEqual([undefined, '#efb581']);
  await ui.unmount();
});

test('the user can hide the mascot and adjust both tracks', {
  options: { mascot: 'Off', edgeInset: 2, edgeOffset: 0.1 },
}, async ($, on) => {
  mock.clock(on, { now });
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: false } }));
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 50 }, rateLimits: [] } }));
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true });
  const ui = await $.ui.mount(prompt);
  expect(await ui.find({ key: 'mascot' })).toBeUndefined();
  expect(await ui.find({ key: 'usage-hover' })).toBeDefined();
  const boxes = await ui.findAll({ type: 'Box' });
  // edgeInset 2 seeds the medium end inset (1.95 columns).
  expect(['5h', '1w'].map(label => bar(boxes, label)).map(box => [box?.bottom, box?.right, box?.width]))
    .toEqual([[0.1, 2.8, 82.1], [0.255, 2.8, 82.1]]);
  await ui.unmount();
});

test('one click on the mascot opens settings at once; ‹ shows usage; ✕ or another click closes', {
  options: { language: 'English' },
}, async ($, on) => {
  const clock = mock.clock(on, { now });
  // 2.8.0 stored the mascot as a boolean; it reads back as the crab.
  const stored = new Map<string, unknown>([['settings', { mascot: true, size: 'medium' }], ['onboarded', true]]);
  on('store.get', (_host, e) => ({ value: stored.get(e.key) }));
  on('store.set', (_host, e) => { stored.set(e.key, e.value); return { value: undefined }; });
  const toasts: string[] = [];
  on('ui.toast', (_host, e) => { toasts.push(e.text); return { value: undefined }; });
  const opened: string[] = [];
  on('ui.open', (_host, e) => { opened.push(e.id); return { value: { isPlaced: true } }; });
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: false } }));
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 50 }, rateLimits: [] } }));
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true });
  const ui = await $.ui.mount(prompt);
  const mascot = async () => (await ui.find({ key: 'mascot' }))?.props;
  expect(await mascot()).toMatchObject({ module: expect.stringContaining('crab') });
  // People who learned the old double click hear the new way once.
  expect(toasts).toEqual([expect.stringContaining('click the mascot for settings')]);
  expect(stored.get('onboarded-2.18')).toBe(true);
  const click = async (where: string, x = 1, y = 0) => {
    await ui.pointer({ type: 'down', x, y, button: 'left', in: where });
    await ui.pointer({ type: 'up', x, y, button: 'left', in: where });
    await clock.advance(200);
  };
  const usageCard = async () => (await ui.find({ key: 'usage-card' }))?.props.props as
    { open: boolean; width: number; hint: string } | undefined;

  // One click on the mascot: settings, right there; no pane, no second step.
  await click('mascot');
  expect(await ui.find({ key: 'settings' })).toBeDefined();
  expect((stored.get('diag') as string[]).some(line => line.endsWith('click mascot → glowbar:mascot'))).toBe(true);
  expect(opened).toHaveLength(0);
  // Another click closes them.
  await click('mascot');
  expect(await ui.find({ key: 'settings' })).toBeUndefined();
  // The bars keep the usage card open, and its ⚙ also leads to settings.
  await click('usage-hover');
  expect(await usageCard()).toMatchObject({ open: true });
  const { width } = (await usageCard())!;
  await click('usage-card', width - 6, 0);
  expect(await ui.find({ key: 'settings' })).toBeDefined();
  // Every click is logged with where it landed.
  expect((stored.get('diag') as string[]).some(line => line.includes('click usage ') && line.endsWith('→ glowbar:settings:gear'))).toBe(true);
  // A chip applies and persists.
  const card = async () => (await ui.find({ key: 'settings-card' }))?.props.props as
    { rows: { id: string; choices: { label: string; value: string }[] }[]; width: number; pitch: number; page: number; pages: number };
  const chip = async (message: string) => {
    const props = await card();
    const hit = layout(props).find(h => h.message === message)!;
    expect(hit).toBeDefined();
    await click('settings-card', ...cellOf(hit));
  };
  await chip('glowbar:set:size:large');
  expect(stored.get('settings')).toMatchObject({ size: 'large', mascot: 'crab' });
  expect(await mascot()).toMatchObject({ props: { scale: 2 } });
  await chip('glowbar:set:mascot:bot');
  expect(await mascot()).toMatchObject({ module: expect.stringContaining('bot') });
  // ‹ Usage goes back to the usage card, still open.
  await chip('glowbar:back');
  expect(await ui.find({ key: 'settings' })).toBeUndefined();
  expect(await usageCard()).toMatchObject({ open: true });
  // ✕ closes everything.
  await click('usage-card', (await usageCard())!.width - 1, 0);
  expect(await ui.find({ key: 'usage-details' })).toBeUndefined();

  // /glowbar opens the very same card, not a pane.
  const reply = await $.command.run({ command: 'glowbar', args: '' } as never);
  await clock.advance(200);
  expect(reply.text).toContain('2.18.0');
  expect(reply.text).toContain('above the prompt');
  expect(opened).toHaveLength(0);
  expect(await ui.find({ key: 'settings' })).toBeDefined();
  // The log of requests is kept where it can be read.
  expect((stored.get('diag') as string[]).some(line => line.includes('settings requested from mascot'))).toBe(true);
  expect((stored.get('diag') as string[]).some(line => line.includes('click settings ') && line.endsWith('→ glowbar:set:size:large'))).toBe(true);
  await ui.unmount();
});

test('the pane still works for a window too small for the card, with native buttons', {
  options: { language: 'English' },
}, async ($, on) => {
  const clock = mock.clock(on, { now });
  const stored = new Map<string, unknown>([['onboarded-2.18', true]]);
  on('store.get', (_host, e) => ({ value: stored.get(e.key) }));
  on('store.set', (_host, e) => { stored.set(e.key, e.value); return { value: undefined }; });
  const opened: string[] = [];
  on('ui.open', (_host, e) => { opened.push(e.id); return { value: { isPlaced: true } }; });
  on('ui.toast', () => ({ value: undefined }));
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: false } }));
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 50 }, rateLimits: [] } }));
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true });
  // Too short for the card above the composer.
  const ui = await $.ui.mount({ ...prompt, props: { ...prompt.props, floatRows: 3 } });
  await clock.advance(10);
  const reply = await $.command.run({ command: 'glowbar', args: '' } as never);
  expect(opened).toEqual(['glowbar-settings']);
  expect(reply.text).toContain('side pane');
  const pane = await $.ui.mount({ plugin: 'glowbar', surface: 'desktop', component: 'Pane', requestId: 'glowbar-settings',
    props: { placement: 'dock' } } as never);
  const press = (key: string) => $.ui.press({ plugin: 'glowbar', key });
  expect(await pane.findAll({ type: 'Button' })).toHaveLength(4 + 4 + 3 + 2 + 5 + 3 + 3 + 2 + 3);
  await press('theme-blue');
  expect(trackColor(await ui.findAll({ type: 'Box' }), '5h')).toBe('#4a5163');
  await press('mascot-none');
  expect((await pane.find({ key: 'mascot-none' }))?.props).toMatchObject({ variant: 'primary' });
  await press('language-zh');
  expect(await pane.find({ type: 'Text', text: /吉祥物/ })).toBeDefined();
  await pane.unmount();
  await ui.unmount();
});

test('settings that do not fit go on a second page of the same card, and labels are never cut', {
  options: { language: '中文' },
}, async ($, on) => {
  const clock = mock.clock(on, { now });
  on('ui.open', () => ({ value: { isPlaced: false } }));
  on('ui.toast', () => ({ value: undefined }));
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: false } }));
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 50 }, rateLimits: [] } }));
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true });
  for (const [floatRows, floatColumns] of [[8, 110], [12, 110], [20, 110], [12, 70], [12, 160], [9, 160]] as const) {
    const ui = await $.ui.mount({ ...prompt, props: { ...prompt.props, floatRows, floatColumns } });
    await $.command.run({ command: 'glowbar', args: '' } as never);
    await clock.advance(200);
    const seen = new Set<string>();
    for (let guard = 0; guard < 4; guard++) {
      const box = (await ui.find({ key: 'settings' }))?.props as { bottom: number; height: number };
      expect(box).toBeDefined();
      // The whole card sits inside the space the desktop gives the plugin.
      expect(box.bottom + box.height).toBeLessThanOrEqual(floatRows);
      const props = (await ui.find({ key: 'settings-card' }))?.props.props as Parameters<typeof layout>[0] & { page: number; pages: number };
      props.rows.forEach(row => seen.add(row.id.split("~")[0] ?? row.id));
      // Every choice gets room for its whole label.
      for (const hit of layout(props).filter(h => h.message.startsWith('glowbar:set:'))) {
        expect(hit.columns).toBeGreaterThanOrEqual(columnsOf(hit.label));
      }
      if (props.page + 1 >= props.pages) break;
      const next = layout(props).find(h => h.message.startsWith('glowbar:page:'))!;
      const [px, py] = cellOf(next);
      await ui.pointer({ type: 'down', x: px, y: py, button: 'left', in: 'settings-card' });
      await ui.pointer({ type: 'up', x: px, y: py, button: 'left', in: 'settings-card' });
      await clock.advance(50);
    }
    // Nothing is out of reach: every setting is on some page.
    expect(seen.size).toBe(9);
    // A wide window shows them side by side, all on one page.
    if (floatColumns >= 160) {
      const wide = (await ui.find({ key: 'settings-card' }))?.props.props as { columns: number; pages: number; width: number };
      expect(wide.columns).toBe(2);
      if (floatRows >= 9) expect(wide.pages).toBe(1);
    }
    // ✕ closes the card.
    const props = (await ui.find({ key: 'settings-card' }))?.props.props as { width: number };
    await ui.pointer({ type: 'down', x: props.width - 2, y: 0, button: 'left', in: 'settings-card' });
    await ui.pointer({ type: 'up', x: props.width - 2, y: 0, button: 'left', in: 'settings-card' });
    await clock.advance(200);
    expect(await ui.find({ key: 'settings' })).toBeUndefined();
    await ui.unmount();
  }
});

test('a pane open that never answers does not hang /glowbar', async ($, on) => {
  const clock = mock.clock(on, { now });
  on('ui.open', () => new Promise(() => {}) as never);
  on('ui.toast', () => ({ value: undefined }));
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: false } }));
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 50 }, rateLimits: [] } }));
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true });
  const ui = await $.ui.mount({ ...prompt, props: { ...prompt.props, floatRows: 3 } });
  await clock.advance(10);
  const running = $.command.run({ command: 'glowbar', args: '' } as never);
  await clock.advance(900);
  expect((await running).text).toContain('Glowbar');
  await ui.unmount();
});

test('the mascot dozes off after five quiet minutes and wakes when you type', async ($, on) => {
  const clock = mock.clock(on, { now });
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: false } }));
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 50 }, rateLimits: [] } }));
  on('prompt.edit', (_host, e) => ({ text: e.text, inputText: e.inputText, cursor: 1, start: 1, end: 1 }));
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true });
  const ui = await $.ui.mount(prompt);
  const pose = async () => ((await ui.find({ key: 'mascot' }))?.props.props as { pose: string } | undefined)?.pose;
  expect(await pose()).toBe('idle');
  await clock.advance(6 * 60_000);
  expect(await pose()).toBe('sleep');
  await $.prompt.edit({ text: 'h', inputText: 'h', cursor: 1, start: 1, end: 1 });
  expect(await pose()).toBe('typing');
  await clock.advance(400);
  expect(await pose()).toBe('idle');
  await ui.unmount();
});

test('/glowbar demo walks through usage, colors and mascot moods, then hands back', {
  options: { language: 'English' },
}, async ($, on) => {
  const clock = mock.clock(on, { now });
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: false } }));
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 50 }, rateLimits: [] } }));
  on('ui.toast', () => ({ value: undefined }));
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true });
  const ui = await $.ui.mount(prompt);
  const result = await $.command.run({ command: 'glowbar', args: 'demo' });
  expect(result.text).toContain('demo');
  const pose = async () => ((await ui.find({ key: 'mascot' }))?.props.props as { pose: string } | undefined)?.pose;
  await clock.advance(3000);
  let boxes = await ui.findAll({ type: 'Box' });
  expect(fillWidth(boxes, '5h')).toBeGreaterThan(30);
  expect(await pose()).toBe('working');
  await clock.advance(5000);
  boxes = await ui.findAll({ type: 'Box' });
  expect(fillColor(boxes, '5h')).toBe('#ffab75');
  expect(await ui.find({ key: 'usage-details' })).toBeDefined();
  // Past 85%: sweating and pacing; at 100%: flat out until the reset.
  const level = async () => ((await ui.find({ key: 'mascot' }))?.props.props as { level: string } | undefined)?.level;
  expect(await level()).toBe('critical');
  await clock.advance(3000);
  expect(await level()).toBe('out');
  // The window resets: the mascot perks up, and the bar starts over.
  await clock.advance(2000);
  expect(await pose()).toBe('rested');
  expect(await level()).toBe('ok');
  await clock.advance(5000);
  boxes = await ui.findAll({ type: 'Box' });
  expect(fillWidth(boxes, '5h')).toBe(0);
  expect(await ui.find({ key: 'usage-details' })).toBeUndefined();
  await ui.unmount();
});

test('idle mascots pick varied behaviour at random and wander', () => {
  let state = { ...fresh(), seed: 42 };
  const props = { pose: 'idle', scale: 1, motion: true, level: 'ok' } as const;
  const seen = new Set<string>();
  const xs = new Set<number>();
  for (let i = 0; i < 2000; i++) {
    state = advance(state, props);
    if (state.action) seen.add(state.action);
    xs.add(state.x);
  }
  expect(seen.size).toBeGreaterThanOrEqual(6);
  expect(xs.size).toBeGreaterThan(3);
  // Different seeds give different timelines.
  const run = (seed: number) => {
    let st = { ...fresh(), seed };
    const actions: (string | null)[] = [];
    for (let i = 0; i < 300; i++) { st = advance(st, props); actions.push(st.action); }
    return actions.join();
  };
  expect(run(1)).not.toBe(run(2));
  // Asleep, it stays put and keeps its eyes shut.
  let asleep = { ...fresh(), seed: 7 };
  for (let i = 0; i < 300; i++) asleep = advance(asleep, { ...props, pose: 'sleep' });
  expect(asleep.action).toBeNull();
});

test('a chosen color theme stays in its hue at every usage level', () => {
  const hue = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  for (const name of ['orange', 'blue'] as const) {
    const all = [...palettes[name].fill, ...palettes[name].week].map(hue);
    expect(Math.max(...all) - Math.min(...all)).toBeLessThan(25);
  }
  expect(palettes.blue.fill.map(hue).every(h => h > 200 && h < 230)).toBe(true);
});

test('the right-click menu opens Glowbar settings', { options: { language: 'English' } }, async ($, on) => {
  const clock = mock.clock(on, { now });
  const opened: string[] = [];
  on('ui.open', (_host, e) => { opened.push(e.id); return { value: { isPlaced: true } }; });
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: false } }));
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 50 }, rateLimits: [] } }));
  on('ui.toast', () => ({ value: undefined }));
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true });
  const ui = await $.ui.mount(prompt);
  const menu = await $.ui.mount({ plugin: 'glowbar', surface: 'desktop', component: 'ContextMenu', props: {} });
  expect(await menu.find({ type: 'Text', text: /Mascot, colors, bars/ })).toBeDefined();
  await $.ui.press({ plugin: 'glowbar', key: 'glowbar-settings' });
  await clock.advance(200);
  // The same card as everywhere else, not a separate pane.
  expect(opened).toEqual([]);
  expect(await ui.find({ key: 'settings' })).toBeDefined();
  await menu.unmount();
  await ui.unmount();
});

test('the pace forecast fits a slope and says when a window runs out', () => {
  const t0 = 1_000_000_000_000;
  const reset = t0 + 120 * 60_000;
  let h = addSample(undefined, t0, 20, reset);
  // 1% a minute for 20 minutes.
  for (let m = 2; m <= 20; m += 2) h = addSample(h, t0 + m * 60_000, 20 + m, reset);
  const now = t0 + 20 * 60_000;
  const f = forecast(h, now, LOOKBACK[300])!;
  expect(Math.abs(f.rate - 1)).toBeLessThan(1e-6);
  // 40% used, 60% to go at 1%/min: 60 minutes from now, well before the reset in 100.
  expect(Math.round((f.runoutAt! - now) / 60_000)).toBe(60);
  expect(f.beforeReset).toBe(true);
  expect(f.atReset).toBe(100);
  // Too little time observed says nothing yet.
  expect(forecast(addSample(addSample(undefined, t0, 5, reset), t0 + 60_000, 6, reset), t0 + 60_000, LOOKBACK[300])).toBeNull();
  // A slow pace lasts until reset.
  let slow = addSample(undefined, t0, 10, reset);
  for (let m = 10; m <= 40; m += 10) slow = addSample(slow, t0 + m * 60_000, 10 + m / 20, reset);
  const s2 = forecast(slow, t0 + 40 * 60_000, LOOKBACK[300])!;
  expect(s2.beforeReset).toBe(false);
  expect(s2.atReset!).toBeLessThan(20);
  // A new reset time starts a new history.
  expect(addSample(h, now, 3, reset + 5 * 3600_000).samples).toEqual([[now, 3]]);
});

test('the card forecasts the pace, the bar shows a ghost, and one toast warns', {
  options: { language: '中文' },
}, async ($, on) => {
  const clock = mock.clock(on, { now });
  const toasts: string[] = [];
  const stored = new Map<string, unknown>([['onboarded-2.18', true]]);
  on('store.get', (_host, e) => ({ value: stored.get(e.key) }));
  on('store.set', (_host, e) => { stored.set(e.key, e.value); return { value: undefined }; });
  on('ui.toast', (_host, e) => { toasts.push(e.text); return { value: undefined }; });
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.measure', (_host, e) => ({ changed: e.changed }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: false } }));
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 50 }, rateLimits: [] } }));
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }));
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true });
  const ui = await $.ui.mount(prompt);
  const resetsAt = new Date(now + 3 * 3600_000).toISOString();
  // Usage climbs 1.5% a minute from 30%.
  for (let m = 0; m <= 20; m += 4) {
    await $.session.measure({ context: { window: 50 }, changed: ['rateLimits'], rateLimits: [
      { kind: 'five_hour', percentUsed: 30 + 1.5 * m, resetsAt },
      { kind: 'seven_day', percentUsed: 12, resetsAt: week },
    ] });
    await clock.advance(4 * 60_000);
  }
  const boxes = await ui.findAll({ type: 'Box' });
  expect(parts(boxes, '5h', 'ghost').length).toBeGreaterThan(0);
  await ui.pointer({ type: 'enter', x: 1, y: 0, in: 'usage-hover' });
  await clock.advance(400);
  const card = (await ui.find({ key: 'usage-card' }))?.props.props as { pace: { tone: string; text: string } };
  expect(card.pace.tone).toBe('warn');
  expect(card.pace.text).toMatch(/^5h · 预计 \d\d:\d\d 用完，比重置早/);
  // 60% used, 40% to go at 1.5%/min is under an hour: one toast, once per window.
  expect(toasts.filter(text => text.includes('5 小时额度'))).toHaveLength(1);
  await $.session.measure({ context: { window: 50 }, changed: ['rateLimits'], rateLimits: [
    { kind: 'five_hour', percentUsed: 64, resetsAt }, { kind: 'seven_day', percentUsed: 12, resetsAt: week },
  ] });
  expect(toasts.filter(text => text.includes('5 小时额度'))).toHaveLength(1);
  // The history persists for the next session.
  await clock.advance(6_000);
  expect((stored.get('history') as Record<string, { samples: unknown[] }>)['300'].samples.length).toBeGreaterThan(4);
  await ui.unmount();
});

test("the mascot's energy follows the 5-hour window", () => {
  const run = (level: 'ok' | 'low' | 'critical' | 'out') => {
    let state = { ...fresh(), seed: 7 };
    const props = { pose: 'idle', scale: 1, motion: true, level } as const;
    const seen: Record<string, number> = {};
    let moves = 0;
    for (let i = 0; i < 3000; i++) {
      const before = state.x;
      state = advance(state, props);
      if (state.action) seen[state.action] = (seen[state.action] ?? 0) + 1;
      if (state.x !== before) moves += 1;
    }
    return { seen, moves };
  };
  const ok = run('ok');
  const low = run('low');
  const critical = run('critical');
  const out = run('out');
  // Lively: hops and dances. Drowsy past 60%: dozes off, never hops or dances.
  expect(ok.seen.dance).toBeGreaterThan(0);
  expect(low.seen.doze).toBeGreaterThan(0);
  expect(low.seen.dance ?? 0).toBe(0);
  expect(low.seen.hop ?? 0).toBe(0);
  // Nervous near the limit: paces far more than when there is plenty left.
  expect(critical.moves).toBeGreaterThan(ok.moves * 1.5);
  expect(critical.seen.dance ?? 0).toBe(0);
  // Out of quota: stays put until the reset.
  expect(out.moves).toBe(0);
  expect(Object.keys(out.seen)).toEqual([]);
});

test('the mascot perks up when the 5-hour window resets after heavy use', async ($, on) => {
  const clock = mock.clock(on, { now });
  const stored = new Map<string, unknown>([['onboarded-2.18', true]]);
  on('store.get', (_host, e) => ({ value: stored.get(e.key) }));
  on('store.set', (_host, e) => { stored.set(e.key, e.value); return { value: undefined }; });
  on('ui.toast', () => ({ value: undefined }));
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.measure', (_host, e) => ({ changed: e.changed }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: false } }));
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 50 }, rateLimits: [] } }));
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }));
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true });
  const ui = await $.ui.mount(prompt);
  const mascot = async () => (await ui.find({ key: 'mascot' }))?.props.props as { pose: string; level: string };
  const measure = (percentUsed: number, resetsAt: string) => $.session.measure({ context: { window: 50 }, changed: ['rateLimits'],
    rateLimits: [{ kind: 'five_hour', percentUsed, resetsAt }, { kind: 'seven_day', percentUsed: 12, resetsAt: week }] });
  await measure(100, new Date(now + 600_000).toISOString());
  expect((await mascot()).level).toBe('out');
  await clock.advance(11 * 60_000);
  await measure(2, new Date(now + 5 * 3600_000).toISOString());
  expect(await mascot()).toMatchObject({ pose: 'rested', level: 'ok' });
  await clock.advance(5_000);
  expect((await mascot()).pose).toBe('idle');
  // A used-up week also means no Claude until it resets.
  await $.session.measure({ context: { window: 50 }, changed: ['rateLimits'], rateLimits: [
    { kind: 'five_hour', percentUsed: 10, resetsAt: new Date(now + 5 * 3600_000).toISOString() },
    { kind: 'seven_day', percentUsed: 100, resetsAt: week }] });
  expect((await mascot()).level).toBe('out');
  // A reset after light use is not worth a celebration.
  await measure(30, new Date(now + 5 * 3600_000).toISOString());
  await clock.advance(5 * 3600_000);
  await measure(1, new Date(now + 10 * 3600_000).toISOString());
  expect((await mascot()).pose).not.toBe('rested');
  await ui.unmount();
});

test('hosted sessions never draw the composer fill or even start the quota helper', async ($, on) => {
  let calls = 0;
  const clock = mock.clock(on, { now });
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: true } }));
  on('process.run', (_host, e, next) => { calls += 1; return next(e); });
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true });
  await clock.advance(121_000);
  const ui = await $.ui.mount(prompt);
  expect(await ui.findAll({ type: 'Box' })).toHaveLength(0);
  expect(calls).toBe(0);
  await ui.unmount();
});
