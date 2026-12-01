import { atom, read, update } from 'claude-code';
import type { EngineInterface, Register, SessionRateLimit, Timer } from 'claude-code';
import { claudeWindows, composerWindows, describeQuota, toStatusLine, waiting, windowUsage } from './quota';
import type { Display, Provider, Quota } from './quota';
import type { GlowLevel, MascotPose } from './mascot-types';
import { insets, resolveLanguage, restore, seed, sizes, strings, thickness } from './settings';
import { palettes, tone } from './palette';
import type { UsageRow } from './usage-card';
import { GRID_H, GRID_W } from './sprite';
import type { SettingsRow } from './settings-card';
import { TWO_COLUMNS_FROM } from './settings-card';
import { addSample, forecast, LOOKBACK } from './forecast';
import type { Forecast, History } from './forecast';
import type { PaceLine } from './usage-card';
import type { Settings } from './settings';

const display = atom({ plugin: 'glowbar', key: 'display' } as const, {
  now: 0, claude: waiting,
} satisfies Display);
const shell = 'PATH="$PATH:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin"; export PATH; exec node "$1"';

function bounded(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
}

type Session = {
  active: boolean;
  starting: boolean;
  closed: boolean;
  hosted?: boolean;
  pending: boolean;
  lastRefresh?: number;
  live?: Provider;
  capture?: Quota[];
  startTimer?: Timer;
  syncTimer?: Timer;
  clockTimer?: Timer;
  poseTimer?: Timer;
  pose?: MascotPose;
  settings: Settings;
  hoverTimer?: Timer;
  hovering?: boolean;
  // 0 hidden, 1–3 the frames of a card sliding in or out.
  cardStep: number;
  // A click on the mascot, the bars or a peeking card keeps the card open until ✕ or another click.
  open?: boolean;
  // When you or Claude last did something; the mascot dozes off after a while.
  lastActive: number;
  // Usage samples per window (300, 10080), for the pace forecast.
  history: Record<number, History>;
  historyTimer?: Timer;
  alertedReset?: number | null;
  demoStart?: number;
  demoTimer?: Timer;
  onboarded?: boolean;
  // The open card shows settings instead of usage.
  inlineSettings?: boolean;
  settingsPage: number;
  // Whether the last frame had room for the card beside the composer.
  canInline?: boolean;
  diag: string[];
  cardTimer?: Timer;
};

// What a chip on the settings card sets.
const patches: Record<string, Partial<Settings>> = {
  'mascot:crab': { mascot: 'crab' }, 'mascot:firefly': { mascot: 'firefly' },
  'mascot:bot': { mascot: 'bot' }, 'mascot:none': { mascot: 'none' },
  'character:steve': { mascot: 'steve' }, 'character:spider': { mascot: 'spider' },
  'character:enderman': { mascot: 'enderman' }, 'character:zombie': { mascot: 'zombie' },
  'character:wolf': { mascot: 'wolf' }, 'character:pig': { mascot: 'pig' }, 'character:golem': { mascot: 'golem' },
  'size:small': { size: 'small' }, 'size:medium': { size: 'medium' }, 'size:large': { size: 'large' },
  'bar:thin': { bar: 'thin' }, 'bar:medium': { bar: 'medium' }, 'bar:thick': { bar: 'thick' },
  'inset:small': { inset: 'small' }, 'inset:medium': { inset: 'medium' }, 'inset:large': { inset: 'large' },
  'theme:auto': { theme: 'auto' }, 'theme:orange': { theme: 'orange' }, 'theme:blue': { theme: 'blue' },
  'theme:mono': { theme: 'mono' }, 'theme:minecraft': { theme: 'minecraft' },
  // One-tap presets that set a mascot and a palette together. Claude Code,
  // Codex, a mono firefly, or the Minecraft cast on grass-block bars.
  'style:claude': { mascot: 'crab', theme: 'orange' }, 'style:codex': { mascot: 'bot', theme: 'blue' },
  'style:fireflyMono': { mascot: 'firefly', theme: 'mono' }, 'style:minecraft': { mascot: 'steve', theme: 'minecraft' },
  'alerts:on': { alerts: true }, 'alerts:off': { alerts: false },
  'motion:on': { motion: true }, 'motion:off': { motion: false },
  'language:auto': { language: 'auto' }, 'language:zh': { language: 'zh' }, 'language:en': { language: 'en' },
};

// Which style preset (if any) matches the current mascot + palette, so its
// chip shows active; a hand-picked combo simply leaves none highlighted.
function styleOf(settings: Settings): 'claude' | 'codex' | 'fireflyMono' | 'minecraft' | null {
  if (settings.theme === 'minecraft') return 'minecraft';
  if (settings.mascot === 'bot' && settings.theme === 'blue') return 'codex';
  if (settings.mascot === 'firefly' && settings.theme === 'mono') return 'fireflyMono';
  if (settings.mascot === 'crab' && settings.theme === 'orange') return 'claude';
  return null;
}
const MINECRAFT_CAST = ['steve', 'spider', 'enderman', 'zombie', 'wolf', 'pig', 'golem'] as const;

async function change($: EngineInterface, session: Session, patch: Partial<Settings>) {
  session.settings = { ...session.settings, ...patch };
  await $.store.set('settings', session.settings);
  $.ui.invalidate('ui.render');
}

// Settings open in the desktop app's own pane: never clipped by the space
// beside the composer, and with native buttons.
const SETTINGS_PANE = 'glowbar-settings';
export const VERSION = '2.16.0';

// A short log of what happened when settings were asked for, in a file anyone
// can read when something doesn't open.
function diag($: EngineInterface, session: Session, line: string) {
  session.diag = [...session.diag, `${new Date().toISOString()} ${line}`].slice(-60);
  void $.store.set('diag', session.diag).catch(() => undefined);
  void $.fs.write('/tmp/glowbar-debug.log', session.diag.join('\n') + '\n').catch(() => undefined);
}

function showInlineSettings($: EngineInterface, session: Session) {
  session.open = true;
  session.inlineSettings = true;
  session.settingsPage = 0;
  slide($, session, true);
  $.ui.invalidate('ui.render');
}

function closeCard($: EngineInterface, session: Session) {
  session.open = false;
  session.hovering = false;
  session.inlineSettings = false;
  slide($, session, false);
}

// Settings always open in the same card beside the composer, wherever they are
// asked for. Only when the window has no room for it does /glowbar or the menu
// fall back to the desktop's pane.
async function openSettings($: EngineInterface, session: Session, source: string) {
  diag($, session, `settings requested from ${source}`);
  if (session.canInline !== false) {
    showInlineSettings($, session);
    return false;
  }
  // From a command or a menu row the desktop may place a pane. An unplaced
  // open can wait without answering, so give it a moment and fall back.
  const zh = resolveLanguage(session.settings.language) === 'zh';
  const opening = $.ui.open({ id: SETTINGS_PANE, title: zh ? 'Glowbar 设置' : 'Glowbar settings' })
    .then(result => result.isPlaced, (error: unknown) => { diag($, session, `pane error: ${String(error)}`); return false; });
  const placed = await Promise.race([opening, new Promise<boolean>(resolve => { $.clock.after(800, () => resolve(false)); })]);
  diag($, session, `pane placed=${placed}`);
  if (placed) {
    session.inlineSettings = false;
    slide($, session, false);
  } else {
    showInlineSettings($, session);
  }
  return placed;
}

function animates(session: Session) {
  return session.settings.mascot !== 'none' && session.settings.motion;
}

// Slide a card in (or out) over three short frames instead of popping it.
function slide($: EngineInterface, session: Session, show: boolean) {
  session.cardTimer?.cancel();
  const target = show ? 3 : 0;
  const step = () => {
    if (session.cardStep === target) {
      session.cardTimer = undefined;
      return;
    }
    session.cardStep += show ? 1 : -1;
    $.ui.invalidate('ui.render');
    session.cardTimer = $.clock.after(40, step);
  };
  step();
}

type Segment = { left: number; width: number; scale: number };

// A bar's body plus tapered caps, so its ends thin out toward the composer's
// rounded corners instead of stopping square.
const TAPER = [0.12, 0.24, 0.38, 0.54, 0.7, 0.86];

function segments(width: number): Segment[] {
  const n = TAPER.length;
  const cap = Math.min(3, width / 8) / n;
  const left = TAPER.map((scale, i) => ({ left: i * cap, width: cap, scale }));
  const right = [...TAPER].reverse().map((scale, i) => ({ left: width - (n - i) * cap, width: cap, scale }));
  return [...left, { left: n * cap, width: width - 2 * n * cap, scale: 1 }, ...right];
}

// /glowbar demo: sixteen seconds that walk through everything Glowbar shows.
const DEMO_MS = 16_000;
function demoFrame(elapsed: number) {
  const s = elapsed / 1000;
  const ramp = Math.min(1, s / 6);
  const used5 = Math.round(100 * ramp);
  const used1 = Math.round(48 * ramp);
  const pose: MascotPose = s < 5 ? 'working' : s < 6.5 ? 'done' : s >= 11 && s < 14 ? 'sleep' : 'idle';
  const card = s >= 6.5 && s < 11;
  return { used5, used1, pose, card };
}

const SLEEP_AFTER_MS = 5 * 60_000;

function react($: EngineInterface, session: Session, pose: MascotPose, duration: number) {
  // The engine clock, the same one the render compares against.
  void $.clock.now().then(now => { session.lastActive = now; });
  if (!session.active || !animates(session) || session.pose === pose) return;
  session.poseTimer?.cancel();
  session.pose = pose;
  session.poseTimer = $.clock.after(duration, () => {
    session.pose = undefined;
    session.poseTimer = undefined;
    $.ui.invalidate('ui.render');
  });
  $.ui.invalidate('ui.render');
}

// Clock time as the person reads it: today's HH:MM, or a weekday beyond that.
function clockText(at: number, now: number, t: (typeof strings)['zh'] | (typeof strings)['en']) {
  const date = new Date(at);
  const time = new Intl.DateTimeFormat(t.locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  return new Date(now).toDateString() === date.toDateString() ? time : `${t.weekdays[date.getDay()]} ${time}`;
}

function spanText(ms: number, t: (typeof strings)['zh'] | (typeof strings)['en']) {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return t.minutesShort(minutes);
  if (minutes < 1440) return t.hoursShort(Math.round(minutes / 60));
  return t.daysShort(Math.round(minutes / 1440));
}

// Record what each window reads now; persist a few seconds later; and toast
// once per window when the pace says the 5-hour limit runs out within the hour.
function sample($: EngineInterface, session: Session, windows: Quota[], now: number) {
  let changed = false;
  for (const window of windows) {
    const before = session.history[window.duration];
    const after = addSample(before, now, window.used, window.reset ? window.reset * 1000 : null);
    if (!before || after.reset !== before.reset || after.samples.length !== before.samples.length) {
      session.history[window.duration] = after;
      changed = true;
    }
  }
  if (changed && !session.historyTimer) {
    session.historyTimer = $.clock.after(5_000, async () => {
      session.historyTimer = undefined;
      await $.store.set('history', session.history).catch(() => undefined);
    });
  }
  const pace = forecast(session.history[300], now, LOOKBACK[300]);
  const reset = session.history[300]?.reset ?? null;
  if (session.settings.alerts && pace?.beforeReset && pace.runoutAt !== null && pace.runoutAt - now <= 60 * 60_000
    && reset !== null && session.alertedReset !== reset) {
    session.alertedReset = reset;
    void $.store.set('alerted', reset).catch(() => undefined);
    const t = strings[resolveLanguage(session.settings.language)];
    $.ui.toast(t.paceToast(clockText(pace.runoutAt, now, t), spanText(reset - pace.runoutAt, t)));
  }
}

async function refresh($: EngineInterface, session: Session) {
  if (!session.active || session.pending) return;
  session.pending = true;
  const snapshot = session.capture;
  try {
    session.lastRefresh = await $.clock.now();
    const response = await $.process.run([
      '/bin/sh', '-c', shell, 'glowbar', `${$.plugin.root}/server/mod-snapshot.cjs`,
    ], { stdin: JSON.stringify(toStatusLine(snapshot ?? [])), timeoutMs: 15_000 });
    if (response.exitCode !== 0) throw new Error('Glowbar quota helper failed');
    const received = JSON.parse(response.stdout) as Pick<Display, 'claude'> & { saved: boolean };
    if (received.saved && session.capture === snapshot) session.capture = undefined;
    if (!session.active) return;
    const now = await $.clock.now();
    const live = session.live;
    const claude = live ? { ...live, windows: composerWindows.flatMap(duration => {
      const measured = live.windows.find(window => window.duration === duration);
      const cached = received.claude.windows.find(window => window.duration === duration);
      // Other sessions may have already observed the next window.
      if (cached && (!measured || (cached.reset ?? 0) > (measured.reset ?? 0))) return [cached];
      return measured ? [measured] : [];
    }) } : received.claude;
    sample($, session, claude.windows, now);
    await update($, display, () => ({ now, claude }));
  } catch {
    // A failed cache read or write does not affect live session measurements.
  } finally {
    session.pending = false;
    if (session.capture && snapshot !== session.capture) schedule($, session);
  }
}

function schedule($: EngineInterface, session: Session) {
  if (!session.active || session.syncTimer || session.pending) return;
  session.syncTimer = $.clock.after(1, async () => {
    session.syncTimer = undefined;
    await refresh($, session);
  });
}

async function record($: EngineInterface, session: Session, limits: readonly SessionRateLimit[], save: boolean) {
  const windows = claudeWindows(limits);
  if (windows.length === 0 && !save) return;
  session.live = windows.length ? { state: 'ok', windows } : waiting;
  if (save) session.capture = windows.length ? windows : undefined;
  const now = await $.clock.now();
  if (windows.length) sample($, session, windows, now);
  await update($, display, current => ({ ...current, now, claude: session.live ?? current.claude }));
  if (save && session.capture) schedule($, session);
}

async function start($: EngineInterface, session: Session) {
  if (session.active || session.starting || session.closed || session.hosted) return;
  session.starting = true;
  try {
    const info = await $.session.info();
    session.hosted = info.isHosted;
    if (info.isHosted || session.closed) return;
    session.active = true;
    session.settings = restore(await $.store.get('settings').catch(() => undefined), session.settings);
    const saved = await $.store.get('history').catch(() => undefined);
    if (saved && typeof saved === 'object') {
      for (const duration of composerWindows) {
        const h = (saved as Record<string, History>)[duration];
        if (h && Array.isArray(h.samples)) session.history[duration] = { reset: h.reset ?? null, samples: h.samples.slice(-120) };
      }
    }
    const alerted = await $.store.get('alerted').catch(() => undefined);
    if (typeof alerted === 'number') session.alertedReset = alerted;
    // A resumed session may already know its quotas. Only a new measurement
    // refreshes the local Claude cache.
    const usage = await $.session.usage().catch(() => undefined);
    if (!session.active) return;
    if (usage && !session.live) await record($, session, usage.rateLimits, false);
    const now = await $.clock.now();
    if (!session.active) return;
    session.lastActive = now;
    diag($, session, `Glowbar ${VERSION} started`);
    await update($, display, current => ({ ...current, now }));
    schedule($, session);
    // Say once how Glowbar works. The key changes when the clicks change
    // (2.15: the mascot opens settings), so people who learned the old way hear it too.
    if (!(await $.store.get('onboarded-2.15').catch(() => true))) {
      const zh = resolveLanguage(session.settings.language) === 'zh';
      $.ui.toast(zh ? 'Glowbar：鼠标放在用量条上看用量，点一下吉祥物直接打开设置。'
        : 'Glowbar: hover the bars for your usage; click the mascot for settings.');
      await $.store.set('onboarded-2.15', true).catch(() => undefined);
    }
    // 2.16: a one-time note, on first install and once after updating, about
    // the new Style row and the Minecraft cast — a short tutorial either way.
    if (!(await $.store.get('onboarded-2.16').catch(() => true))) {
      const zh = resolveLanguage(session.settings.language) === 'zh';
      $.ui.toast(zh
        ? 'Glowbar 2.16：设置里新增"风格"，一键切换 Claude／Codex／萤火虫 Mono／Minecraft；Minecraft 风格下还能换史蒂夫等 7 个角色。点吉祥物打开设置，或输入 /glowbar demo 看效果。'
        : 'Glowbar 2.16: a new Style row in settings — one tap for Claude, Codex, Firefly Mono or Minecraft (7 characters to pick from). Click the mascot to open settings, or run /glowbar demo to preview.');
      await $.store.set('onboarded-2.16', true).catch(() => undefined);
    }
    session.clockTimer = $.clock.every(30_000, async () => {
      const now = await $.clock.now();
      const current = await read($, display);
      await update($, display, current => ({ ...current, now }));
      const missingWindow = composerWindows.some(duration => windowUsage(current.claude, duration, now) === null);
      if (session.capture || (missingWindow && now - (session.lastRefresh ?? 0) >= 120_000)) schedule($, session);
    });
  } finally {
    session.starting = false;
  }
}

export const register: Register = (on, options) => {
  const edgeOffset = bounded(options.edgeOffset, -0.025, -0.05, 0.25);
  const session: Session = {
    active: false, starting: false, closed: false, pending: false, settings: seed(options), cardStep: 0, settingsPage: 0, lastActive: 0, history: {}, diag: [],
  };

  on('session.start', async ($, e, next) => {
    const result = await next(e);
    await $.command.register({ name: 'glowbar', description: 'Glowbar settings · 设置' }).catch(() => undefined);
    if (e.surface === 'desktop') await start($, session);
    return result;
  });

  on('session.attach', { surface: 'desktop' }, async ($, e, next) => {
    const result = await next(e);
    await start($, session);
    return result;
  });

  on('session.measure', async ($, e, next) => {
    if (session.active && e.changed.includes('rateLimits')) await record($, session, e.rateLimits, true);
    return next(e);
  });

  on('prompt.edit', ($, e, next) => {
    if (!session.pose) react($, session, 'typing', 300);
    return next(e);
  });

  on('turn.start', ($, e, next) => {
    if (!e.agentId) react($, session, 'send', 460);
    return next(e);
  });

  on('turn.complete', ($, e, next) => {
    if (!e.agentId && e.reason === 'answer') react($, session, 'done', 680);
    return next(e);
  });

  on('session.end', ($, e, next) => {
    session.active = false;
    session.closed = true;
    session.startTimer?.cancel();
    session.syncTimer?.cancel();
    session.clockTimer?.cancel();
    session.poseTimer?.cancel();
    session.hoverTimer?.cancel();
    session.cardTimer?.cancel();
    session.demoTimer?.cancel();
    session.historyTimer?.cancel();
    return next(e);
  });

  on('command.run', { command: 'glowbar' }, async ($, e, next) => {
    const zh = resolveLanguage(session.settings.language) === 'zh';
    if (e.args.trim() === 'demo') {
      session.demoStart = await $.clock.now();
      session.open = false;
      session.inlineSettings = false;
      session.demoTimer?.cancel();
      session.demoTimer = $.clock.every(150, async () => {
        const now = await $.clock.now();
        if (session.demoStart === undefined || now - session.demoStart > DEMO_MS) {
          session.demoStart = undefined;
          session.demoTimer?.cancel();
          session.demoTimer = undefined;
          session.cardStep = 0;
        }
        await update($, display, current => ({ ...current, now }));
      });
      return { text: zh ? 'Glowbar 演示开始（16 秒）：用量从 0 涨到 100%，变色、工作、完成、冒汗、睡觉。'
        : 'Glowbar demo (16 s): usage climbs to 100%, colors change, the mascot works, cheers, sweats and naps.' };
    }
    if (e.args.trim() === 'tutorial' || e.args.trim() === 'help') {
      return { text: zh
        ? [
          '**Glowbar 教程**',
          '1. 两条细线贴在输入框上沿：下面是 5 小时额度，上面是每周额度。悬停看精确用量和重置时间；点一下用量条让卡片一直开着。',
          '2. 点一下吉祥物，直接打开设置——全部设置都在一页里，点哪个立即生效。',
          '3. 设置里第一行是**风格**：Claude、Codex、萤火虫 Mono、Minecraft，一键换好吉祥物和配色；Minecraft 风格下用量条会变成一格格草方块，还能在"角色"里换史蒂夫、蜘蛛、末影人、僵尸、狼、猪、铁傀儡。',
          '4. 想看全部效果不用等真实用量变化：输入 `/glowbar demo`。',
          '随时输入 `/glowbar tutorial` 再看一遍。',
        ].join('\n')
        : [
          '**Glowbar tutorial**',
          "1. Two thin bars sit along the composer's top edge: the 5-hour window below, the weekly one above. Hover for exact usage and reset times; click the bars to keep the card open.",
          '2. Click the mascot to open settings right away — everything on one page, each choice applies at once.',
          '3. The first row is **Style**: Claude, Codex, Firefly Mono or Minecraft, one tap for a mascot and a palette together; the Minecraft style turns the bars into chunky grass-block tiles, and its own Character row lets you pick Steve, a spider, an enderman, a zombie, a wolf, a pig or an iron golem.',
          '4. See it all without waiting for real usage: run `/glowbar demo`.',
          'Run `/glowbar tutorial` any time to see this again.',
        ].join('\n') };
    }
    const placed = await openSettings($, session, 'command');
    return { text: zh
      ? `Glowbar ${VERSION}：${placed ? '窗口太小，已在侧边面板打开设置。' : '已在输入框右上方打开设置。'} 第一次用？输入 /glowbar tutorial。`
      : `Glowbar ${VERSION}: ${placed ? 'the window is small, so settings opened in a side pane.' : 'opened settings above the prompt, on the right.'} New here? Run /glowbar tutorial.` };
  });

  // A row in the desktop app's right-click menu, wherever the person right-clicks.
  on('ui.render', { component: 'ContextMenu' }, async ($, e, next) => {
    if (!session.active) return next(e);
    const { Button, Text } = $.ui.resolve(e);
    const zh = resolveLanguage(session.settings.language) === 'zh';
    return (
      <Button key="glowbar-settings" onPress={() => openSettings($, session, 'menu')}>
        {zh ? 'Glowbar 设置' : 'Glowbar settings'} <Text dimColor>{zh ? '吉祥物、配色、用量条' : 'Mascot, colors, bars'}</Text>
      </Button>
    );
  });

  on('ui.message', async ($, received, next) => {
    // A click arrives as one message, `action@where`; log where, act on the action.
    let e = received;
    if (typeof e.data === 'string' && e.data.includes('@')) {
      const [action, where] = e.data.split('@');
      if (session.active) diag($, session, `click ${where} → ${action}`);
      e = { ...e, data: action };
    }
    if (e.data === 'glowbar:miss') return {};
    const patch = typeof e.data === 'string' && e.data.startsWith('glowbar:set:')
      ? patches[e.data.slice('glowbar:set:'.length)] : undefined;
    if (session.active && e.surface === 'desktop' && patch) {
      await change($, session, patch);
      return {};
    }
    // One click on the mascot: settings, at once. Another closes them.
    if (session.active && e.surface === 'desktop' && e.data === 'glowbar:mascot') {
      if (session.open && session.inlineSettings) closeCard($, session);
      else await openSettings($, session, 'mascot');
      return {};
    }
    // One click on the bars or a peeking card: keep the usage card open, or close it.
    if (session.active && e.surface === 'desktop' && (e.data === 'glowbar:toggle' || e.data === 'glowbar:pin')) {
      if (session.open) {
        closeCard($, session);
      } else {
        session.open = true;
        session.inlineSettings = false;
        slide($, session, true);
        $.ui.invalidate('ui.render');
      }
      return {};
    }
    if (session.active && e.surface === 'desktop' && e.data === 'glowbar:back') {
      session.inlineSettings = false;
      $.ui.invalidate('ui.render');
      return {};
    }
    if (session.active && e.surface === 'desktop' && typeof e.data === 'string' && e.data.startsWith('glowbar:page:')) {
      session.settingsPage = Math.max(0, Number(e.data.slice('glowbar:page:'.length)) || 0);
      $.ui.invalidate('ui.render');
      return {};
    }
    if (session.active && e.surface === 'desktop' && typeof e.data === 'string' && e.data.startsWith('glowbar:settings:')) {
      await openSettings($, session, e.data.slice('glowbar:settings:'.length));
      return {};
    }
    if (typeof e.data === 'string' && e.data.startsWith('glowbar:click:')) {
      diag($, session, `click ${e.data.slice('glowbar:click:'.length)}`);
      return {};
    }
    if (session.active && e.surface === 'desktop' && (e.data === 'glowbar:settings-close' || e.data === 'glowbar:close')) {
      closeCard($, session);
      return {};
    }
    const entered = e.data === 'glowbar:enter';
    if (!session.active || e.surface !== 'desktop' || (!entered && e.data !== 'glowbar:leave')) {
      return next(e);
    }
    session.hoverTimer?.cancel();
    session.hoverTimer = undefined;
    if (Boolean(session.hovering) === entered) return {};
    // Leaving waits a little, so the pointer can travel from the bars onto the card.
    session.hoverTimer = $.clock.after(entered ? 200 : 450, () => {
      session.hoverTimer = undefined;
      session.hovering = entered;
      if (!session.open) slide($, session, entered);
    });
    return {};
  });

  on('ui.render', { component: 'Pane', requestId: SETTINGS_PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e);
    const { settings } = session;
    const t = strings[resolveLanguage(settings.language)];
    type Row = { id: string; title: string; choices: { label: string; value: string; active: boolean }[] };
    const style = styleOf(settings);
    const rows: Row[] = [
      { id: 'style', title: t.style, choices: ([['claude', t.styleClaude], ['codex', t.styleCodex],
        ['fireflyMono', t.styleFireflyMono], ['minecraft', t.styleMinecraft]] as const)
        .map(([value, label]) => ({ label, value, active: style === value })) },
      { id: 'mascot', title: t.mascot, choices: (['crab', 'firefly', 'bot', 'none'] as const).map(kind => (
        { label: t[kind], value: kind, active: settings.mascot === kind })) },
      ...(settings.theme === 'minecraft' ? [{ id: 'character', title: t.character, choices: MINECRAFT_CAST.map(kind => (
        { label: t[kind], value: kind, active: settings.mascot === kind })) }] : []),
      { id: 'size', title: t.size, choices: (['small', 'medium', 'large'] as const).map(size => (
        { label: t[size], value: size, active: settings.size === size })) },
      { id: 'motion', title: t.motion, choices: [
        { label: t.on, value: 'on', active: settings.motion }, { label: t.off, value: 'off', active: !settings.motion }] },
      { id: 'theme', title: t.theme, choices: ([['orange', t.orange], ['auto', t.themeAuto], ['blue', t.blue],
        ['mono', t.mono], ['minecraft', t.minecraft]] as const)
        .map(([value, label]) => ({ label, value, active: settings.theme === value })) },
      { id: 'bar', title: t.bar, choices: ([['thin', t.thin], ['medium', t.medium], ['thick', t.thick]] as const)
        .map(([value, label]) => ({ label, value, active: settings.bar === value })) },
      { id: 'inset', title: t.inset, choices: ([['small', t.less], ['medium', t.medium], ['large', t.more]] as const)
        .map(([value, label]) => ({ label, value, active: settings.inset === value })) },
      { id: 'alerts', title: t.alertsTitle, choices: [
        { label: t.on, value: 'on', active: settings.alerts }, { label: t.off, value: 'off', active: !settings.alerts }] },
      { id: 'language', title: t.language, choices: [
        { label: t.auto, value: 'auto', active: settings.language === 'auto' },
        { label: '中文', value: 'zh', active: settings.language === 'zh' },
        { label: 'English', value: 'en', active: settings.language === 'en' }] },
    ];
    const zh = resolveLanguage(settings.language) === 'zh';
    return (
      <Box flexDirection="column" gap={1}>
        {rows.map(row => (
          <Box key={row.id} flexDirection="column">
            <Text bold>{row.title}</Text>
            <Box flexDirection="row" gap={1}>
              {row.choices.map(choice => (
                <Button key={`${row.id}-${choice.value}`} label={choice.label}
                  variant={choice.active ? 'primary' : undefined}
                  onPress={() => change($, session, patches[`${row.id}:${choice.value}`] ?? {})} />
              ))}
            </Box>
          </Box>
        ))}
        <Text dimColor>{zh ? '改动立即生效并自动保存。输入 /glowbar demo 看 16 秒演示。'
          : 'Changes apply at once and are saved. Run /glowbar demo for a 16-second tour.'}</Text>
      </Box>
    );
  });

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e);
    const { maxColumns, floatColumns, floatRows } = e.props;
    // The desktop masks out the composer rectangle below its top edge.
    // The zero-width cell starts in the gutter, just beyond the card.
    const inset = insets[session.settings.inset];
    const right = inset + 0.85;
    const width = Math.min(99, floatColumns - 2 * maxColumns) - 2 * inset;
    if (floatRows < 1 || width < 8) return next(e);
    const data = await read($, display);
    // Reloading an active Desktop session does not raise another attach event.
    if (!session.active && !session.startTimer && !session.closed && !session.hosted) {
      session.startTimer = $.clock.after(1, async () => {
        session.startTimer = undefined;
        await start($, session);
      });
    }
    if (!session.active) return next(e);
    const demo = session.demoStart !== undefined ? demoFrame(data.now - session.demoStart) : undefined;
    const short = demo ? demo.used5 : windowUsage(data.claude, 300, data.now);
    const weekly = demo ? demo.used1 : windowUsage(data.claude, 10080, data.now);
    const { Box, Client } = $.ui.resolve(e);
    const { settings } = session;
    const t = strings[resolveLanguage(settings.language)];
    const palette = palettes[settings.theme];
    const scale = settings.mascot !== 'none' ? sizes[settings.size] : 0;
    const motion = animates(session);
    const dozing = !e.props.isWorking && data.now - session.lastActive > SLEEP_AFTER_MS;
    const pose: MascotPose = demo?.pose ?? session.pose ?? (e.props.isWorking ? 'working' : dozing ? 'sleep' : 'idle');
    // Pace forecasts; the demo shows a 5-hour window on course to run out early.
    const pace5: Forecast | null = demo
      ? { rate: 2, runoutAt: data.now + 35 * 60_000, atReset: 100, beforeReset: (short ?? 0) >= 40 }
      : short === null ? null : forecast(session.history[300], data.now, LOOKBACK[300]);
    const pace1: Forecast | null = demo || weekly === null ? null : forecast(session.history[10080], data.now, LOOKBACK[10080]);
    const soon = pace5?.beforeReset && pace5.runoutAt !== null && pace5.runoutAt - data.now <= 30 * 60_000;
    const level: GlowLevel = short === null ? 'unknown' : short >= 85 || soon ? 'critical' : short >= 60 ? 'low' : 'ok';
    const resetOf = (duration: number, f: Forecast | null) => (demo
      ? data.now + (duration === 300 ? 75 * 60_000 : 4 * 86_400_000)
      : session.history[duration]?.reset ?? (f?.runoutAt ?? data.now));
    const paceLine: PaceLine = (() => {
      const risky = ([['5h', 300, pace5], ['1w', 10080, pace1]] as const)
        .filter(([, , f]) => f?.beforeReset && f.runoutAt !== null)
        .sort((a, b) => (a[2]!.runoutAt! - b[2]!.runoutAt!));
      if (risky.length) {
        const [label, duration, f] = risky[0];
        return { tone: 'warn', text: t.paceRunout(label, clockText(f!.runoutAt!, data.now, t), spanText(resetOf(duration, f) - f!.runoutAt!, t)) };
      }
      if (pace5) return { tone: 'ok', text: t.paceSafe('5h') };
      return { tone: 'muted', text: t.paceLearning };
    })();
    const projected: Record<string, number | null> = { '5h': pace5?.atReset ?? null, '1w': pace1?.atReset ?? null };
    const barHeight = thickness[settings.bar];
    // The Minecraft theme trades the smooth taper for a row of chunky
    // grass-block tiles, filled left to right like an in-game meter.
    const blocky = settings.theme === 'minecraft';
    const bars = [
      { duration: 300, label: '5h', used: short, bottom: 0, colors: palette.fill },
      { duration: 10080, label: '1w', used: weekly, bottom: barHeight + 0.065, colors: palette.week },
    ];
    // The hover zone covers both bars and a little above them, so it is easy to hit.
    const zoneHeight = Math.max(0.8, 2 * barHeight + 0.5);
    const hoverBottom = Math.max(0, edgeOffset) - 0.1;
    // The mascot's region is wider than the sprite so it can walk about.
    const mascotWidth = GRID_W * 0.155 * scale;
    const mascotHeight = GRID_H * 0.09 * scale;
    const cardBottom = Math.max(0.6, 0.38 + edgeOffset + mascotHeight);
    // While a card slides in it rises the last third of a row into place.
    const rise = (3 - session.cardStep) * 0.12;
    const cardBorder = palette.border[session.cardStep];
    const cardShown = session.cardStep > 0 || Boolean(demo?.card);
    // Title plus one row per window. CJK text is two columns per glyph:
    // label 3 + meter 10 + usage 9 + gap 2 + reset up to 21 = 45, plus padding.
    // The usage card sits just left of the mascot, right on top of the hover
    // strip, so there is no gap to cross on the way to its ⚙.
    const usageRight = right + mascotWidth + 0.4;
    const usageWidth = Math.min(50, width - mascotWidth - 0.4);
    const usageHeight = 4.3;
    const usageBottom = hoverBottom + zoneHeight - 0.15;
    const canShowUsage = usageWidth >= 30 && floatRows >= usageBottom + usageHeight;
    const usageRows: UsageRow[] = bars.map(({ duration, label, used, colors }) => {
      const real = data.claude.windows.find(window => window.duration === duration);
      const quota = demo ? { duration, used: used ?? 0, reset: data.now / 1000 + (duration === 300 ? 2900 : 400_000) } : real;
      const details = describeQuota(quota, data.now, t);
      return { label, percent: used, color: colors[tone(used ?? 0)], usage: details.usage, reset: details.reset };
    });
    const mascotProps = { pose, scale, motion, level };
    const style = styleOf(settings);
    // Settings beside the composer: the most used rows first, as many as fit.
    const allRows: SettingsRow[] = [
      { id: 'style', title: t.style, choices: ([['claude', t.styleClaude], ['codex', t.styleCodex],
        ['fireflyMono', t.styleFireflyMono], ['minecraft', t.styleMinecraft]] as const)
        .map(([value, label]) => ({ label, value, active: style === value })) },
      { id: 'mascot', title: t.mascot, choices: (['crab', 'firefly', 'bot', 'none'] as const).map(kind => (
        { label: t[kind], value: kind, active: settings.mascot === kind })) },
      ...(settings.theme === 'minecraft' ? [{ id: 'character', title: t.character, choices: MINECRAFT_CAST.map(kind => (
        { label: t[kind], value: kind, active: settings.mascot === kind })) }] : []),
      { id: 'theme', title: t.theme, choices: ([['orange', t.orange], ['auto', t.themeAuto], ['blue', t.blue],
        ['mono', t.mono], ['minecraft', t.minecraft]] as const)
        .map(([value, label]) => ({ label, value, active: settings.theme === value })) },
      { id: 'size', title: t.size, choices: (['small', 'medium', 'large'] as const).map(size => (
        { label: t[size], value: size, active: settings.size === size })) },
      { id: 'bar', title: t.bar, choices: ([['thin', t.thin], ['medium', t.medium], ['thick', t.thick]] as const)
        .map(([value, label]) => ({ label, value, active: settings.bar === value })) },
      { id: 'alerts', title: t.alertsTitle, choices: [
        { label: t.on, value: 'on', active: settings.alerts }, { label: t.off, value: 'off', active: !settings.alerts }] },
      { id: 'motion', title: t.motion, choices: [
        { label: t.on, value: 'on', active: settings.motion }, { label: t.off, value: 'off', active: !settings.motion }] },
      { id: 'inset', title: t.inset, choices: ([['small', t.less], ['medium', t.medium], ['large', t.more]] as const)
        .map(([value, label]) => ({ label, value, active: settings.inset === value })) },
      { id: 'language', title: t.language, choices: [
        { label: t.auto, value: 'auto', active: settings.language === 'auto' },
        { label: '中文', value: 'zh', active: settings.language === 'zh' },
        { label: 'English', value: 'en', active: settings.language === 'en' }] },
    ];
    const inlineBottom = usageBottom;
    // A wide window puts the settings side by side, so all of them fit on one page.
    const spare = width - mascotWidth - 0.4;
    const settingsColumns = spare >= TWO_COLUMNS_FROM + 2 ? 2 : 1;
    const inlineWidth = Math.min(settingsColumns === 2 ? 96 : 48, spare);
    const room = floatRows - inlineBottom - 0.6;
    // Lines that don't fit go on a second page of the same card, never out of reach.
    const fitLines = Math.max(2, Math.min(Math.ceil(allRows.length / settingsColumns), Math.floor((room - 0.4) / 1.0) - 1));
    const perPage = fitLines * settingsColumns;
    const pages = Math.ceil(allRows.length / perPage);
    const page = Math.min(session.settingsPage, pages - 1);
    const inlineRows = allRows.slice(page * perPage, (page + 1) * perPage);
    // Every page keeps the height of the first, so the card doesn't jump.
    const pageRows = fitLines;
    const inlinePitch = Math.max(1, Math.min(1.25, (room - 0.4) / (pageRows + 1)));
    const inlineHeight = (pageRows + 1) * inlinePitch + 0.4;
    const inlineTitle = `Glowbar ${t.settings}`;
    session.canInline = canShowUsage && inlineWidth >= 30;

    return (
      <Box width={0} height={0}>
        {bars.map(({ label, used, bottom, colors }) => {
          const percent = used ?? 0;
          const filled = width * percent / 100;
          const color = colors[tone(percent)];
          const height = percent >= 85 ? barHeight + 0.03 : barHeight;
          const empty = used === null ? palette.empty : palette.track;
          // A ghost from today's fill to where this pace reaches by reset.
          const ahead = used === null || projected[label] === null ? 0 : width * projected[label]! / 100;
          if (blocky) {
            const gap = Math.min(0.08, height * 0.25);
            const tiles = Math.max(6, Math.round(width / 0.85));
            const cell = width / tiles;
            const tileWidth = cell - gap;
            const crust = Math.max(0.03, height * 0.3);
            return (
              <Box key={`bar-${label}`} position="absolute" anchor="above" bottom={bottom + edgeOffset}
                right={right} width={width} height={height} padding={0}>
                {Array.from({ length: tiles }, (_, i) => i).flatMap(index => {
                  const left = index * cell;
                  const lit = Math.max(0, Math.min(tileWidth, filled - left));
                  const ghost = Math.max(0, Math.min(tileWidth, ahead - left) - lit);
                  const trackWidth = Math.max(0, tileWidth - lit - ghost);
                  return [
                    ...(lit > 0 ? [
                      <Box key={`${label}-fill-${index}`} position="absolute" top={0} left={left}
                        width={lit} height={height} padding={0} backgroundColor={color} />,
                      <Box key={`${label}-crust-${index}`} position="absolute" top={0} left={left}
                        width={lit} height={Math.min(crust, height)} padding={0} backgroundColor="#8cc63f" />,
                    ] : []),
                    ...(ghost > 0 ? [<Box key={`${label}-ghost-${index}`} position="absolute" top={0} left={left + lit}
                      width={ghost} height={height} padding={0} backgroundColor={palette.ghost} />] : []),
                    ...(trackWidth > 0 ? [<Box key={`${label}-track-${index}`} position="absolute" top={0}
                      left={left + lit + ghost} width={trackWidth} height={height} padding={0} backgroundColor={empty} />] : []),
                  ];
                })}
              </Box>
            );
          }
          return (
            <Box key={`bar-${label}`} position="absolute" anchor="above" bottom={bottom + edgeOffset}
              right={right} width={width} height={height} padding={0}>
              {segments(width).flatMap(({ left, width: span, scale: taper }, index) => {
                const thick = height * taper;
                const top = (height - thick) / 2;
                const lit = Math.max(0, Math.min(span, filled - left));
                const ghost = Math.max(0, Math.min(span, ahead - left) - lit);
                return [
                  ...(lit > 0 ? [<Box key={`${label}-fill-${index}`} position="absolute" top={top} left={left}
                    width={lit} height={thick} padding={0} backgroundColor={color} />] : []),
                  ...(ghost > 0 ? [<Box key={`${label}-ghost-${index}`} position="absolute" top={top} left={left + lit}
                    width={ghost} height={thick} padding={0} backgroundColor={palette.ghost} />] : []),
                  ...(lit + ghost < span ? [<Box key={`${label}-track-${index}`} position="absolute" top={top}
                    left={left + lit + ghost} width={span - lit - ghost} height={thick} padding={0} backgroundColor={empty} />] : []),
                ];
              })}
            </Box>
          );
        })}
        {canShowUsage && (
          <Box key="usage-hover-zone" position="absolute" anchor="above" bottom={hoverBottom}
            right={right + mascotWidth + 0.3} width={width - mascotWidth - 0.3} height={zoneHeight} padding={0}>
            <Client key="usage-hover" module="./usage-hover.ts" width={width - mascotWidth - 0.3}
              height={zoneHeight} props={{ width: width - mascotWidth - 0.3, height: zoneHeight }} />
          </Box>
        )}
        {scale > 0 && (
          <Box key="mascot-zone" position="absolute" anchor="above" bottom={0.30 + edgeOffset}
            right={right} width={mascotWidth} height={mascotHeight} padding={0}>
            {settings.mascot === 'crab' && <Client key="mascot" module="./crab.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'firefly' && <Client key="mascot" module="./firefly.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'bot' && <Client key="mascot" module="./bot.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'steve' && <Client key="mascot" module="./steve.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'spider' && <Client key="mascot" module="./spider.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'enderman' && <Client key="mascot" module="./enderman.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'zombie' && <Client key="mascot" module="./zombie.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'wolf' && <Client key="mascot" module="./wolf.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'pig' && <Client key="mascot" module="./pig.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'golem' && <Client key="mascot" module="./golem.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
          </Box>
        )}
        {cardShown && !session.inlineSettings && canShowUsage && (
          <Box key="usage-details" position="absolute" anchor="above" bottom={usageBottom - (demo?.card ? 0 : rise)}
            right={usageRight} width={usageWidth} height={usageHeight} backgroundColor={palette.card}
            borderStyle="round" borderColor={demo?.card || session.open ? palette.border[3] : cardBorder} paddingX={1} paddingY={0.15}>
            <Client key="usage-card" module="./usage-card.ts" width={usageWidth - 2} height={4}
              props={{ rows: usageRows, palette, width: usageWidth - 2, open: Boolean(session.open), title: t.usageTitle, pace: paceLine, settingsLabel: t.settings, hint: t.hint }} />
          </Box>
        )}
        {session.inlineSettings && cardShown && inlineWidth >= 30 && (
          <Box key="settings" position="absolute" anchor="above" bottom={inlineBottom - rise}
            right={usageRight} width={inlineWidth} height={inlineHeight} backgroundColor={palette.card}
            borderStyle="round" borderColor={cardBorder} paddingX={1} paddingY={0.2}>
            <Client key="settings-card" module="./settings-card.ts" width={inlineWidth - 2} height={inlineHeight - 0.4}
              props={{ title: inlineTitle, rows: inlineRows, pitch: inlinePitch, width: inlineWidth - 2, palette, back: t.back, page, pages, columns: settingsColumns }} />
          </Box>
        )}
      </Box>
    );
  });
};
