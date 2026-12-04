import { atom, read, update } from 'claude-code';
import type { EngineInterface, Register, SessionRateLimit, Timer } from 'claude-code';
import { claudeWindows, composerWindows, describeQuota, toStatusLine, waiting, windowUsage } from './quota';
import type { Display, Provider, Quota } from './quota';
import type { GlowLevel, MascotKind, MascotPose } from './mascot-types';
import { MINECRAFT_MASCOTS } from './mascot-types';
import { blockHeights, insets, resolveLanguage, restore, seed, sizes, strings, thickness } from './settings';
import { palettes, tone } from './palette';
import type { UsageRow } from './usage-card';
import { GRID_H, GRID_W } from './sprite';
import type { SettingsRow } from './settings-card';
import { COLUMN_GAP, LABEL_COLUMNS, TWO_COLUMNS_FROM, wrapRows } from './settings-card';
import { addSample, forecast, LOOKBACK } from './forecast';
import type { Forecast, History } from './forecast';
import type { PaceLine } from './usage-card';
import type { Settings } from './settings';
import { blockCount, digState, heartsBar, heartsWidth, materialOf, mineBar } from './bar-layout';
import type { Material } from './bar-layout';
import type { MineProps } from './mine';
import { LANE_H } from './mine-sim';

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
  'size:small': { size: 'small' }, 'size:medium': { size: 'medium' }, 'size:large': { size: 'large' },
  'bar:thin': { bar: 'thin' }, 'bar:medium': { bar: 'medium' }, 'bar:thick': { bar: 'thick' },
  'inset:small': { inset: 'small' }, 'inset:medium': { inset: 'medium' }, 'inset:large': { inset: 'large' },
  'theme:auto': { theme: 'auto' }, 'theme:orange': { theme: 'orange' }, 'theme:blue': { theme: 'blue' },
  'theme:mono': { theme: 'mono' }, 'theme:minecraft': { theme: 'minecraft' },
  // One-tap presets that set a mascot and a palette together. Minecraft also
  // turns the bars into grass blocks and an experience bar.
  'style:claude': { mascot: 'crab', theme: 'orange' }, 'style:codex': { mascot: 'bot', theme: 'blue' },
  'style:firefly': { mascot: 'firefly', theme: 'mono' }, 'style:minecraft': { mascot: 'steve', theme: 'minecraft' },
  ...Object.fromEntries(MINECRAFT_MASCOTS.flatMap(kind => [[`character:${kind}`, { mascot: kind }], [`mascot:${kind}`, { mascot: kind }]])),
  'alerts:on': { alerts: true }, 'alerts:off': { alerts: false },
  'motion:on': { motion: true }, 'motion:off': { motion: false },
  'language:auto': { language: 'auto' }, 'language:zh': { language: 'zh' }, 'language:en': { language: 'en' },
};

// Which style preset (if any) matches the current mascot + palette, so its
// chip shows active; a hand-picked combo simply leaves none highlighted.
function styleOf(settings: Settings): 'claude' | 'codex' | 'firefly' | 'minecraft' | null {
  if (settings.theme === 'minecraft') return 'minecraft';
  if (settings.mascot === 'bot' && settings.theme === 'blue') return 'codex';
  if (settings.mascot === 'firefly' && settings.theme === 'mono') return 'firefly';
  if (settings.mascot === 'crab' && settings.theme === 'orange') return 'claude';
  return null;
}

async function change($: EngineInterface, session: Session, patch: Partial<Settings>) {
  session.settings = { ...session.settings, ...patch };
  await $.store.set('settings', session.settings);
  $.ui.invalidate('ui.render');
}

// Settings open in the desktop app's own pane: never clipped by the space
// beside the composer, and with native buttons.
const SETTINGS_PANE = 'glowbar-settings';
export const VERSION = '2.20.0';
const MATERIAL_NAMES_ZH: Record<Material, string> = {
  grass: '草方块', stone: '石头和矿石', cobblestone: '圆石', mossy: '苔石', endstone: '末地石', snow: '雪地草方块', iron: '铁矿石',
};
const MATERIAL_NAMES_EN: Record<Material, string> = {
  grass: 'Grass block', stone: 'Stone and ore', cobblestone: 'Cobblestone', mossy: 'Mossy cobblestone', endstone: 'End stone', snow: 'Snowy grass block', iron: 'Iron ore',
};
const isMinecraft = (kind: MascotKind | 'none'): boolean => (MINECRAFT_MASCOTS as readonly string[]).includes(kind);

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

// /glowbar demo: sixteen seconds through one 5-hour window. Claude works while
// usage climbs; the mascot gets drowsy past 60%, sweats and paces past 85%,
// is flat out at 100%, and cheers when the window resets.
const DEMO_MS = 16_000;
function demoFrame(elapsed: number) {
  const s = elapsed / 1000;
  const used5 = s < 4 ? Math.round(55 * s / 4) : s < 7 ? 55 + Math.round(25 * (s - 4) / 3)
    : s < 10 ? 80 + Math.round(20 * (s - 7) / 3) : s < 12.5 ? 100 : 3;
  const used1 = Math.round(48 * Math.min(1, s / 10));
  const pose: MascotPose = s < 4 ? 'working' : s >= 12.5 && s < 14.5 ? 'rested' : 'idle';
  const card = s >= 5 && s < 10;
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
    // A fresh 5-hour window after heavy use: the mascot perks up.
    const last = before?.samples[before.samples.length - 1];
    if (window.duration === 300 && last && last[1] >= 60 && window.used < 20 && after.samples.length === 1) {
      react($, session, 'rested', 4_000);
    }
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
    // Say once how Glowbar works. The key changes when what to know changes
    // (2.20: the Minecraft style's mine), so everyone hears it once.
    if (!(await $.store.get('onboarded-2.20').catch(() => true))) {
      const zh = resolveLanguage(session.settings.language) === 'zh';
      $.ui.toast(zh ? 'Glowbar：悬停用量条看用量，点吉祥物打开设置。吉祥物越困，5 小时额度用得越多。设置里的"风格"可以换成 Minecraft：角色挖方块，剩下的方块就是剩下的额度，每周用量是 10 颗心。'
        : 'Glowbar: hover the bars for usage; click the mascot for settings. The sleepier it looks, the more of your 5-hour window is used. Pick the Minecraft style in settings and your character mines through blocks: the blocks left are the quota left, and the week is ten hearts.');
      await $.store.set('onboarded-2.20', true).catch(() => undefined);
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
      return { text: zh ? 'Glowbar 演示（16 秒）：一个 5 小时周期。用量涨到 60% 吉祥物开始犯困，85% 冒汗踱步，100% 趴下，重置后满血欢呼。'
        : 'Glowbar demo (16 s): one 5-hour window. Past 60% the mascot gets drowsy, past 85% it sweats and paces, at 100% it is flat out, and it cheers when the window resets.' };
    }
    if (e.args.trim() === 'tutorial' || e.args.trim() === 'help') {
      return { text: zh
        ? [
          '**Glowbar 教程**',
          '1. **用量条**：两条细线贴在输入框上沿，下面是 5 小时额度，上面是每周额度。悬停看已用多少、几点重置；点一下用量条让卡片一直开着。',
          '2. **吉祥物就是你的 5 小时额度**：用得少时活蹦乱跳；过 60% 开始犯困、慢慢眨眼；过 85% 冒汗、来回踱步；用完了趴下，头顶亮一个空电池；额度重置时满血欢呼。',
          '3. **设置**：点一下吉祥物。第一行"风格"一键换吉祥物和配色（Claude、Codex、萤火、Minecraft），也可以在下面单独选。',
          '4. **Minecraft 风格**：5 小时用量条是一排方块，剩下的方块就是剩下的额度。角色从右往左挖，Claude 干活时它挥镐，正在挖的那块按游戏里的 10 级裂纹碎开，挖掉的方块掉出物品飞到它手里；颜色变暗的方块是照这个速度重置前会挖到的。挖什么看角色：史蒂夫挖石头和矿石，末影人挖末地石，狼在雪地，铁傀儡挖铁矿，苦力怕和猪挖草方块。用到 60% 角色饿了，不再蹦跳，停下来吃东西；85% 开始掉血闪红，天黑了，苦力怕摸过来（角色是苦力怕时来的是僵尸），点它三下打退它，角色会欢呼；100% 苦力怕会炸，角色上床睡到重置。重置就是天亮：方块从左到右长回来，经验球飞来，没走的僵尸在阳光下烧掉。每周用量是下面的 10 颗心，按半颗算，只剩两颗时会抖。"角色"一行可以换史蒂夫、苦力怕、僵尸、末影人、蜘蛛、猪、狼、铁傀儡。',
          '5. **演示**：输入 `/glowbar demo`，16 秒看完整个周期。',
        ].join('\n')
        : [
          '**Glowbar tutorial**',
          "1. **Bars**: two thin lines on the composer's top edge, the 5-hour window below and the week above. Hover for how much is used and when it resets; click the bars to keep the card open.",
          '2. **The mascot is your 5-hour window**: lively while there is plenty left; drowsy with slow blinks past 60%; sweating and pacing past 85%; flat out with an empty battery at 100%; and cheering when the window resets.',
          '3. **Settings**: click the mascot. The first row, Style, sets the mascot and colors in one tap (Claude, Codex, Firefly, Minecraft); the rows below pick them separately.',
          '4. **Minecraft style**: the 5-hour bar is a row of blocks, and the blocks left are the quota left. Your character mines in from the right: it swings a pickaxe while Claude works, the block it’s on cracks through the game’s ten stages, and each broken block drops an item that flies to it. Darker blocks are where this pace digs to by reset. What it mines depends on who: Steve finds stone and ore, the enderman end stone, the wolf snowy grass, the iron golem iron ore, the creeper and the pig grass. At 60% it gets hungry: no more hopping, and it stops to eat. At 85% it flashes red as it takes damage, night falls and a creeper creeps up (a zombie, if your character is the creeper); click it three times to beat it off and your character cheers. At 100% the creeper goes off and your character sleeps in a bed until the reset. The reset is dawn: the blocks grow back left to right, experience orbs fly in, and a zombie still about burns in the sun. The week is the ten hearts below, in half hearts; they shake when you’re down to two. The Character row picks Steve, a creeper, a zombie, an enderman, a spider, a pig, a wolf or an iron golem.',
          '5. **Demo**: run `/glowbar demo` to watch a whole window in 16 seconds.',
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
    // A mob hit at the mine: the mascot cheers.
    if (typeof e.data === 'string' && e.data.startsWith('glowbar:hit:')) {
      if (session.active) react($, session, 'done', 1500);
      return {};
    }
    // A row continued on another line has an id like character~2.
    const patch = typeof e.data === 'string' && e.data.startsWith('glowbar:set:')
      ? patches[e.data.slice('glowbar:set:'.length).replace(/~\d+:/, ':')] : undefined;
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
        ['firefly', t.styleFirefly], ['minecraft', t.styleMinecraft]] as const)
        .map(([value, label]) => ({ label, value, active: style === value })) },
      ...(settings.theme === 'minecraft' || isMinecraft(settings.mascot) ? [{ id: 'character', title: t.character,
        choices: MINECRAFT_MASCOTS.map(kind => ({ label: t[kind], value: kind, active: settings.mascot === kind })) }] : []),
      { id: 'mascot', title: t.mascot, choices: (['crab', 'firefly', 'bot', 'none'] as const).map(kind => (
        { label: t[kind], value: kind, active: settings.mascot === kind })) },
      { id: 'size', title: t.size, choices: (['small', 'medium', 'large'] as const).map(size => (
        { label: t[size], value: size, active: settings.size === size })) },
      { id: 'motion', title: t.motion, choices: [
        { label: t.on, value: 'on', active: settings.motion }, { label: t.off, value: 'off', active: !settings.motion }] },
      { id: 'theme', title: t.theme, choices: ([['orange', t.orange], ['auto', t.themeAuto], ['blue', t.blue], ['mono', t.mono], ['minecraft', t.minecraft]] as const)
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
    // Either window used up means no Claude until a reset: flat out.
    const exhausted = (short ?? 0) >= 100 || (weekly ?? 0) >= 100;
    const level: GlowLevel = exhausted ? 'out' : short === null ? 'unknown'
      : short >= 85 || soon ? 'critical' : short >= 60 ? 'low' : 'ok';
    const resetOf = (duration: number, f: Forecast | null) => (demo
      ? data.now + (duration === 300 ? 75 * 60_000 : 4 * 86_400_000)
      : session.history[duration]?.reset ?? (f?.runoutAt ?? data.now));
    const paceLine: PaceLine = (() => {
      const risky = ([['5h', 300, pace5], ['1w', 10080, pace1]] as const)
        .filter(([, , f]) => f?.beforeReset && f.runoutAt !== null)
        .sort((a, b) => (a[2]!.runoutAt! - b[2]!.runoutAt!));
      if (risky[0]) {
        const [label, duration, f] = risky[0];
        return { tone: 'warn', text: t.paceRunout(label, clockText(f!.runoutAt!, data.now, t), spanText(resetOf(duration, f) - f!.runoutAt!, t)) };
      }
      if (pace5) return { tone: 'ok', text: t.paceSafe('5h') };
      return { tone: 'muted', text: t.paceLearning };
    })();
    const projected: Record<string, number | null> = { '5h': pace5?.atReset ?? null, '1w': pace1?.atReset ?? null };
    // The Minecraft style mines a seam of blocks for the 5-hour window and
    // shows the week as hearts; a block is square, so its width in columns
    // follows from its height in rows (a column is 0.58 of a row).
    const blocky = settings.theme === 'minecraft';
    const blockHeight = blockHeights[settings.bar];
    const heartsHeight = Math.max(0.36, blockHeight * 0.8);
    const barHeight = blocky ? blockHeight : thickness[settings.bar];
    // Minecraft: the hearts hug the composer and the blocks sit on top.
    const blocksBottom = heartsHeight + 0.08;
    const bars = blocky ? [
      { duration: 300, label: '5h', used: short, bottom: blocksBottom, colors: palette.fill },
      { duration: 10080, label: '1w', used: weekly, bottom: 0, colors: palette.week },
    ] : [
      { duration: 300, label: '5h', used: short, bottom: 0, colors: palette.fill },
      { duration: 10080, label: '1w', used: weekly, bottom: barHeight + 0.065, colors: palette.week },
    ];
    const stackHeight = blocky ? blocksBottom + blockHeight : 2 * barHeight + 0.065;
    const hoverBottom = Math.max(0, edgeOffset) - 0.1;
    // Mobs are a little smaller than the mascot; their lane sits on the blocks.
    const animalScale = (scale > 0 ? scale : sizes.medium) * 0.8;
    const laneHeight = LANE_H * 0.09 * animalScale;
    const stackTop = edgeOffset + stackHeight - hoverBottom;
    // The hover zone covers both bars and a little above them (the mine's
    // lane too), so it is easy to hit.
    const zoneHeight = blocky ? stackTop + laneHeight + 0.3 : Math.max(0.8, stackHeight + 0.4);
    // The mascot's region is wider than the sprite so it can walk about.
    const mascotWidth = GRID_W * 0.155 * scale;
    const mascotHeight = GRID_H * 0.09 * scale;
    // Minecraft: the mascot mines its way in from the right, so it stands in
    // the tunnel against the face, on top of the blocks until the tunnel is
    // wide enough. A sprite's feet are one pixel above its region's bottom,
    // and the sprite is 16 of its region's 24 pixels, centred.
    const material: Material = materialOf(settings.mascot);
    const blockCells = blockCount(width, blockHeight / 0.58);
    const tunnel = blocky ? digState(blockCells, short ?? 0).mined * (width / blockCells) : 0;
    const inTunnel = blocky && tunnel >= 16 * 0.155 * scale + 0.2;
    const mascotRight = inTunnel ? right + tunnel - 20 * 0.155 * scale : right;
    const mascotBottom = !blocky ? 0.30 : (inTunnel ? blocksBottom : stackHeight) - 0.09 * scale + 0.01;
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
    const zhTips = resolveLanguage(settings.language) === 'zh';
    const used5 = Math.round(short ?? 0);
    const used1 = Math.round(weekly ?? 0);
    const blockName = (zhTips ? MATERIAL_NAMES_ZH : MATERIAL_NAMES_EN)[material];
    const hearts = Math.max(0, Math.min(20, Math.round((100 - used1) / 5))) / 2;
    const mineProps: MineProps = {
      width: width - mascotWidth - 0.3, height: zoneHeight, barWidth: width,
      blocksTop: zoneHeight - stackTop, blockHeight,
      heartsTop: zoneHeight - (edgeOffset + heartsHeight - hoverBottom), heartsHeight,
      percent: short ?? 0,
      ahead: short === null || projected['5h'] === null ? 0 : projected['5h']!,
      weekly: weekly ?? 0,
      weeklyAhead: weekly === null || projected['1w'] === null ? 0 : projected['1w']!,
      material, mob: settings.mascot === 'creeper' ? 'zombie' : 'creeper',
      level, rested: pose === 'rested', working: pose === 'working', motion, scale: animalScale,
      tips: zhTips ? {
        block: `${blockName} · 5 小时还剩 ${100 - used5}%`, cracking: `正在挖的${blockName} · 裂得越厉害，越快挖穿`,
        doomed: '照这个速度，重置前会被挖到这里', tunnel: `挖空的矿道 · 5 小时已用 ${used5}%`,
        hearts: `生命值 · 本周还剩 ${100 - used1}%（${hearts} 颗心）`,
      } : {
        block: `${blockName} · ${100 - used5}% of 5h left`, cracking: `${blockName}, being mined · the more cracks, the sooner it breaks`,
        doomed: 'Mined out by reset at this pace', tunnel: `Mined out · ${used5}% of 5h used`,
        hearts: `Health · ${100 - used1}% of the week left (${hearts} hearts)`,
      },
    };
    const style = styleOf(settings);
    // Settings beside the composer: the most used rows first, as many as fit.
    const settingsRows: SettingsRow[] = [
      { id: 'style', title: t.style, choices: ([['claude', t.styleClaude], ['codex', t.styleCodex],
        ['firefly', t.styleFirefly], ['minecraft', t.styleMinecraft]] as const)
        .map(([value, label]) => ({ label, value, active: style === value })) },
      ...(settings.theme === 'minecraft' || isMinecraft(settings.mascot) ? [{ id: 'character', title: t.character,
        choices: MINECRAFT_MASCOTS.map(kind => ({ label: t[kind], value: kind, active: settings.mascot === kind })) }] : []),
      { id: 'mascot', title: t.mascot, choices: (['crab', 'firefly', 'bot', 'none'] as const).map(kind => (
        { label: t[kind], value: kind, active: settings.mascot === kind })) },
      { id: 'theme', title: t.theme, choices: ([['orange', t.orange], ['auto', t.themeAuto], ['blue', t.blue], ['mono', t.mono], ['minecraft', t.minecraft]] as const)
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
    // A row whose labels don't fit on one line (the eight Minecraft characters)
    // continues on the next, so no label is ever cut short.
    const chipSpan = (inlineWidth - 2 - COLUMN_GAP * (settingsColumns - 1)) / settingsColumns - LABEL_COLUMNS;
    const allRows = wrapRows(settingsRows, chipSpan);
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
        {blocky && bars.map(({ label, used, bottom }) => {
          const percent = used ?? 0;
          const projection = used === null || projected[label] === null ? 0 : projected[label]!;
          const blocks = label === '5h';
          // With the mine's strip showing, it draws the hearts itself (they shake).
          if (!blocks && canShowUsage) return null;
          const span = blocks ? width : Math.min(width, heartsWidth(heartsHeight));
          const tiles = blocks
            ? mineBar({ label, width: span, height: blockHeight, blockWidth: blockHeight / 0.58,
              percent, ahead: projection, material })
            : heartsBar({ label, height: heartsHeight, percent, ahead: projection });
          return (
            <Box key={`bar-${label}`} position="absolute" anchor="above" bottom={bottom + edgeOffset}
              right={blocks ? right : right + width - span}
              width={span} height={blocks ? blockHeight : heartsHeight} padding={0}>
              {tiles.map(tile => (
                <Box key={tile.key} position="absolute" top={tile.top} left={tile.left}
                  width={tile.width} height={tile.height} padding={0} backgroundColor={tile.color} />
              ))}
            </Box>
          );
        })}
        {!blocky && bars.map(({ label, used, bottom, colors }) => {
          const percent = used ?? 0;
          const filled = width * percent / 100;
          const color = colors[tone(percent)];
          const height = percent >= 85 ? barHeight + 0.03 : barHeight;
          const empty = used === null ? palette.empty : palette.track;
          // A ghost from today's fill to where this pace reaches by reset.
          const ahead = used === null || projected[label] === null ? 0 : width * projected[label]! / 100;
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
        {canShowUsage && blocky && (
          <Box key="usage-hover-zone" position="absolute" anchor="above" bottom={hoverBottom}
            right={right + mascotWidth + 0.3} width={width - mascotWidth - 0.3} height={zoneHeight} padding={0}>
            <Client key="mine" module="./mine.ts" width={width - mascotWidth - 0.3} height={zoneHeight}
              props={mineProps} />
          </Box>
        )}
        {canShowUsage && !blocky && (
          <Box key="usage-hover-zone" position="absolute" anchor="above" bottom={hoverBottom}
            right={right + mascotWidth + 0.3} width={width - mascotWidth - 0.3} height={zoneHeight} padding={0}>
            <Client key="usage-hover" module="./usage-hover.ts" width={width - mascotWidth - 0.3}
              height={zoneHeight} props={{ width: width - mascotWidth - 0.3, height: zoneHeight }} />
          </Box>
        )}
        {scale > 0 && (
          <Box key="mascot-zone" position="absolute" anchor="above" bottom={mascotBottom + edgeOffset}
            right={mascotRight} width={mascotWidth} height={mascotHeight} padding={0}>
            {settings.mascot === 'crab' && <Client key="mascot" module="./crab.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'firefly' && <Client key="mascot" module="./firefly.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'bot' && <Client key="mascot" module="./bot.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'steve' && <Client key="mascot" module="./steve.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'creeper' && <Client key="mascot" module="./creeper.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'zombie' && <Client key="mascot" module="./zombie.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'enderman' && <Client key="mascot" module="./enderman.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'spider' && <Client key="mascot" module="./spider.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'pig' && <Client key="mascot" module="./pig.ts" width={mascotWidth}
              height={mascotHeight} props={mascotProps} />}
            {settings.mascot === 'wolf' && <Client key="mascot" module="./wolf.ts" width={mascotWidth}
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
