import { expect, mock, test } from 'claude-code/testing';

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
type Drawn = { props: Record<string, unknown> };
// Each bar is a container keyed bar-5h / bar-1w holding tapered fill and track segments.
const bar = (boxes: Drawn[], label: string) => boxes.find(box => box.props.key === `bar-${label}`)?.props;
const parts = (boxes: Drawn[], label: string, kind: 'fill' | 'track') =>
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
  // Default colors are theme names, so they follow the app's light and dark themes.
  expect([trackColor(waiting, '5h'), trackColor(waiting, '1w')]).toEqual(['surface-2', 'surface-2']);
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
  // The ends taper: the outermost segment is a third of the bar's height.
  const outer = parts(boxes, '5h', 'fill')[0]?.props;
  expect(Number(outer?.height).toFixed(4)).toBe((0.09 * 0.35).toFixed(4));
  expect((await ui.find({ key: 'mascot' }))?.props).toMatchObject({
    width: 2.48 * 1.5, height: 1.08 * 1.5, module: expect.stringContaining('crab'),
    props: { pose: 'idle', scale: 1.5, motion: true, level: 'ok' },
  });
  expect([[fillColor(boxes, '5h'), fillWidth(boxes, '5h')], [fillColor(boxes, '1w'), fillWidth(boxes, '1w')]])
    .toEqual([['claude', 33.66], ['error', 74.71]]);
  await ui.pointer({ type: 'enter', x: 1, y: 0, in: 'usage-hover' });
  await clock.advance(120);
  expect(await ui.find({ key: 'usage-details' })).toBeUndefined();
  // It slides up into place over a few frames.
  await clock.advance(300);
  expect((await ui.find({ key: 'usage-details' }))?.props).toMatchObject({
    width: 50, height: 3.3, bottom: 0.38 - 0.025 + 1.08 * 1.5, borderColor: 'surface-3', backgroundColor: 'surface-1',
  });
  const card = async () => (await ui.find({ key: 'usage-card' }))?.props.props as
    { rows: { usage: string; reset: string; color: string }[]; title: string } | undefined;
  expect((await card())?.title).toBe('Claude 用量');
  expect((await card())?.rows.map(row => row.usage)).toEqual(['已用 41%', '已用 91%']);
  expect((await card())?.rows[0].reset).toBe('2 小时 25 分后重置');
  // Beyond a day the local reset moment reads better than a long countdown.
  expect((await card())?.rows[1].reset).toMatch(/^\d+\/\d+ 周. \d\d:\d\d 重置$/);
  await ui.pointer({ type: 'leave', x: 1, y: 0, in: 'usage-hover' });
  await clock.advance(300);
  expect(await ui.find({ key: 'usage-details' })).toBeUndefined();
  // A click pins the card; it stays after the pointer leaves, and a second click unpins it.
  await ui.pointer({ type: 'down', x: 1, y: 0, button: 'left', in: 'usage-hover' });
  await ui.pointer({ type: 'up', x: 1, y: 0, button: 'left', in: 'usage-hover' });
  await clock.advance(300);
  await ui.pointer({ type: 'leave', x: 1, y: 0, in: 'usage-hover' });
  await clock.advance(300);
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

  for (const [used, color] of [[65, 'warning'], [91, 'error']] as const) {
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
  expect([trackColor(expired, '5h'), trackColor(expired, '1w')]).toEqual(['surface-2', 'surface-3']);
  expect([fillColor(expired, '5h'), fillColor(expired, '1w')]).toEqual([undefined, 'error']);
  await ui.pointer({ type: 'enter', x: 1, y: 0, in: 'usage-hover' });
  await clock.advance(300);
  expect((await card())?.rows.map(row => [row.usage, row.reset])[0]).toEqual(['—', '等待新额度']);
  expect((await card())?.rows[1].usage).toBe('已用 91%');
  await ui.pointer({ type: 'leave', x: 1, y: 0, in: 'usage-hover' });
  await clock.advance(300);
  const nextWindow = Date.parse(later) / 1000 + 18_000;
  cachedWindows = [{ duration: 300, used: 0, reset: nextWindow }];
  await clock.advance(150_000);
  const afterReset = await ui.findAll({ type: 'Box' });
  expect([Boolean(bar(afterReset, '5h')), Boolean(bar(afterReset, '1w'))]).toEqual([true, true]);
  expect([fillColor(afterReset, '5h'), fillColor(afterReset, '1w')]).toEqual([undefined, 'error']);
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

test('clicking the mascot opens settings that persist and apply', {
  options: { language: 'English' },
}, async ($, on) => {
  const clock = mock.clock(on, { now });
  // 2.8.0 stored the mascot as a boolean; it reads back as the crab.
  const stored = new Map<string, unknown>([['settings', { mascot: true, size: 'medium' }]]);
  on('store.get', (_host, e) => ({ value: stored.get(e.key) }));
  on('store.set', (_host, e) => { stored.set(e.key, e.value); return { value: undefined }; });
  on('session.start', (_host, e) => ({ cwd: e.cwd }));
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'macos', isHosted: false } }));
  on('session.usage', () => ({ value: { startedAt: now, context: { window: 50 }, rateLimits: [] } }));
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true });
  const ui = await $.ui.mount(prompt);
  const mascot = async () => (await ui.find({ key: 'mascot' }))?.props;
  expect(await mascot()).toMatchObject({ module: expect.stringContaining('crab') });
  expect(await ui.find({ key: 'settings' })).toBeUndefined();
  await ui.pointer({ type: 'down', x: 1, y: 0, button: 'left', in: 'mascot' });
  await ui.pointer({ type: 'up', x: 1, y: 0, button: 'left', in: 'mascot' });
  await clock.advance(200);
  expect(await ui.find({ key: 'settings' })).toBeDefined();
  expect((await ui.find({ key: 'settings-card' }))?.props).toMatchObject({
    props: { title: 'Glowbar · Settings' },
  });
  // Chips start at column 10; rows sit every 1.25 lines below the title.
  const click = async (x: number, y: number) => {
    await ui.pointer({ type: 'down', x, y, button: 'left', in: 'settings-card' });
    await ui.pointer({ type: 'up', x, y, button: 'left', in: 'settings-card' });
  };
  // Size row (2.5–3.5): Small 10–17, Medium 18–26, Large 27–34.
  await click(30, 2);
  expect(stored.get('settings')).toMatchObject({ size: 'large', mascot: 'crab' });
  expect(await mascot()).toMatchObject({ props: { scale: 2 } });
  // Colors row (5–6): Auto 10–16, Orange 17–25, Blue 26–32, Mono 33–39.
  await click(28, 5);
  expect(trackColor(await ui.findAll({ type: 'Box' }), '5h')).toBe('#4a5163');
  // Mascot row (1.25–2.25): Crab 10–16, Firefly 17–26, Robot 27–34, Hide 35–41.
  await click(20, 1);
  expect(await mascot()).toMatchObject({ module: expect.stringContaining('firefly') });
  await click(30, 1);
  expect(await mascot()).toMatchObject({ module: expect.stringContaining('bot') });
  // Bars row (6.25–7.25): Thin 10–16, Medium 17–25, Thick 26–33.
  await click(28, 6);
  expect(bar(await ui.findAll({ type: 'Box' }), '5h')).toMatchObject({ height: 0.13 });
  await click(37, 1);
  expect(await mascot()).toBeUndefined();
  // Language row (8.75–9.75): System 10–18, 中文 19–25.
  await click(21, 9);
  expect((await ui.find({ key: 'settings-card' }))?.props).toMatchObject({ props: { title: 'Glowbar · 设置' } });
  // ✕ at the title row's right end; the card slides away.
  await click(42, 0);
  await clock.advance(200);
  expect(await ui.find({ key: 'settings' })).toBeUndefined();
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
