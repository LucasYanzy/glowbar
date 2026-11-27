import { atom, read, update } from 'claude-code';
import type { EngineInterface, Register, SessionRateLimit, Timer } from 'claude-code';
import { claudeWindows, composerWindows, describeQuota, toStatusLine, waiting, windowUsage } from './quota';
import type { Display, Provider, Quota } from './quota';
import type { GlowLevel, MascotPose } from './mascot-types';
import { insets, resolveLanguage, restore, seed, sizes, strings, thickness } from './settings';
import type { Settings } from './settings';
import type { SettingsRow } from './settings-card';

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
  settingsOpen?: boolean;
  hoverTimer?: Timer;
  hovering?: boolean;
  // 0 hidden, 1–3 the frames of a card sliding in or out.
  cardStep: number;
  cardTimer?: Timer;
};

// What a chip on the settings card sets.
const patches: Record<string, Partial<Settings>> = {
  'mascot:crab': { mascot: 'crab' }, 'mascot:firefly': { mascot: 'firefly' },
  'mascot:bot': { mascot: 'bot' }, 'mascot:none': { mascot: 'none' },
  'size:small': { size: 'small' }, 'size:medium': { size: 'medium' }, 'size:large': { size: 'large' },
  'bar:thin': { bar: 'thin' }, 'bar:medium': { bar: 'medium' }, 'bar:thick': { bar: 'thick' },
  'inset:small': { inset: 'small' }, 'inset:medium': { inset: 'medium' }, 'inset:large': { inset: 'large' },
  'motion:on': { motion: true }, 'motion:off': { motion: false },
  'language:auto': { language: 'auto' }, 'language:zh': { language: 'zh' }, 'language:en': { language: 'en' },
};

async function change($: EngineInterface, session: Session, patch: Partial<Settings>) {
  session.settings = { ...session.settings, ...patch };
  await $.store.set('settings', session.settings);
  $.ui.invalidate('ui.render');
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
function segments(width: number): Segment[] {
  const cap = Math.min(1.2, width / 6) / 3;
  const taper = [0.35, 0.6, 0.85];
  const left = taper.map((scale, i) => ({ left: i * cap, width: cap, scale }));
  const right = [...taper].reverse().map((scale, i) => ({ left: width - (3 - i) * cap, width: cap, scale }));
  return [...left, { left: 3 * cap, width: width - 6 * cap, scale: 1 }, ...right];
}

function react($: EngineInterface, session: Session, pose: MascotPose, duration: number) {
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
    await update($, display, () => ({
      now, claude: live ? { ...live, windows: composerWindows.flatMap(duration => {
        const measured = live.windows.find(window => window.duration === duration);
        const cached = received.claude.windows.find(window => window.duration === duration);
        // Other sessions may have already observed the next window.
        if (cached && (!measured || (cached.reset ?? 0) > (measured.reset ?? 0))) return [cached];
        return measured ? [measured] : [];
      }) } : received.claude,
    }));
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
    // A resumed session may already know its quotas. Only a new measurement
    // refreshes the local Claude cache.
    const usage = await $.session.usage().catch(() => undefined);
    if (!session.active) return;
    if (usage && !session.live) await record($, session, usage.rateLimits, false);
    const now = await $.clock.now();
    if (!session.active) return;
    await update($, display, current => ({ ...current, now }));
    schedule($, session);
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
    active: false, starting: false, closed: false, pending: false, settings: seed(options), cardStep: 0,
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
    return next(e);
  });

  on('command.run', { command: 'glowbar' }, async ($, e, next) => {
    session.settingsOpen = true;
    session.hovering = false;
    slide($, session, true);
    return { text: resolveLanguage(session.settings.language) === 'zh'
      ? '已打开 Glowbar 设置（输入框右上角）。' : 'Opened Glowbar settings above the prompt.' };
  });

  on('ui.message', async ($, e, next) => {
    const patch = typeof e.data === 'string' && e.data.startsWith('glowbar:set:')
      ? patches[e.data.slice('glowbar:set:'.length)] : undefined;
    if (session.active && e.surface === 'desktop' && patch) {
      await change($, session, patch);
      return {};
    }
    if (session.active && e.surface === 'desktop' && e.data === 'glowbar:settings') {
      session.settingsOpen = !session.settingsOpen;
      session.hovering = false;
      slide($, session, session.settingsOpen);
      return {};
    }
    const entered = e.data === 'glowbar:enter';
    if (!session.active || e.surface !== 'desktop' || (!entered && e.data !== 'glowbar:leave')) {
      return next(e);
    }
    session.hoverTimer?.cancel();
    session.hoverTimer = undefined;
    if (Boolean(session.hovering) === entered) return {};
    session.hoverTimer = $.clock.after(entered ? 220 : 100, () => {
      session.hoverTimer = undefined;
      session.hovering = entered;
      if (!session.settingsOpen) slide($, session, entered);
    });
    return {};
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
    const short = windowUsage(data.claude, 300, data.now);
    const weekly = windowUsage(data.claude, 10080, data.now);
    const { Box, Client, Text } = $.ui.resolve(e);
    const { settings } = session;
    const t = strings[resolveLanguage(settings.language)];
    const scale = settings.mascot !== 'none' ? sizes[settings.size] : 0;
    const motion = animates(session);
    const pose: MascotPose = motion ? session.pose ?? (e.props.isWorking ? 'working' : 'idle') : 'idle';
    const level: GlowLevel = short === null ? 'unknown' : short >= 85 ? 'critical' : short >= 60 ? 'low' : 'ok';
    const barHeight = thickness[settings.bar];
    const bars = [
      { duration: 300, label: '5h', used: short, bottom: 0, track: '#50392e', colors: ['#dd895a', '#ed9a6a', '#ffab75'] },
      { duration: 10080, label: '1w', used: weekly, bottom: barHeight + 0.065, track: '#473a2f', colors: ['#bb8b63', '#dba374', '#efb581'] },
    ];
    const hoverBottom = Math.max(0, edgeOffset);
    const tooltipBottom = Math.max(0.48, 0.38 + edgeOffset + 1.08 * scale);
    // While a card slides in it rises the last third of a row into place.
    const rise = (3 - session.cardStep) * 0.12;
    const cardBorder = ['#2b2420', '#3a2d26', '#46352c', '#533d31'][session.cardStep];
    // Two one-line rows. The desktop draws the border outside these cells, so the
    // height is just the rows plus padding. CJK text is two columns per glyph:
    // label 3 + meter 10 + usage 9 + gap 2 + reset up to 21 + padding 2 = 47.
    // Narrower composers keep the card with a shorter meter and truncate the reset.
    const tooltipHeight = 2.5;
    const tooltipWidth = Math.min(50, width);
    const meter = tooltipWidth >= 44 ? 10 : 6;
    const canShowDetails = tooltipWidth >= 30 && floatRows >= tooltipBottom + tooltipHeight;
    const settingsPitch = 1.25;
    const settingsWidth = Math.min(44, width);
    const rows: SettingsRow[] = [
      { id: 'mascot', title: t.mascot, choices: (['crab', 'firefly', 'bot', 'none'] as const).map(kind => (
        { label: t[kind], value: kind, active: settings.mascot === kind })) },
      { id: 'size', title: t.size, choices: (['small', 'medium', 'large'] as const).map(size => (
        { label: t[size], value: size, active: settings.size === size })) },
      { id: 'motion', title: t.motion, choices: [
        { label: t.on, value: 'on', active: settings.motion },
        { label: t.off, value: 'off', active: !settings.motion },
      ] },
      { id: 'bar', title: t.bar, choices: ([['thin', t.thin], ['medium', t.medium], ['thick', t.thick]] as const).map(
        ([value, label]) => ({ label, value, active: settings.bar === value })) },
      { id: 'inset', title: t.inset, choices: ([['small', t.less], ['medium', t.medium], ['large', t.more]] as const).map(
        ([value, label]) => ({ label, value, active: settings.inset === value })) },
      { id: 'language', title: t.language, choices: [
        { label: t.auto, value: 'auto', active: settings.language === 'auto' },
        { label: '中文', value: 'zh', active: settings.language === 'zh' },
        { label: 'English', value: 'en', active: settings.language === 'en' },
      ] },
    ];
    const settingsHeight = (rows.length + 1) * settingsPitch + 0.4;
    const cardShown = session.cardStep > 0;

    return (
      <Box width={0} height={0}>
        {bars.map(({ label, used, bottom, track, colors }) => {
          const percent = used ?? 0;
          const filled = width * percent / 100;
          const color = colors[percent >= 85 ? 2 : percent >= 60 ? 1 : 0];
          const height = percent >= 85 ? barHeight + 0.03 : barHeight;
          const empty = used === null ? '#6a625c' : track;
          return (
            <Box key={`bar-${label}`} position="absolute" anchor="above" bottom={bottom + edgeOffset}
              right={right} width={width} height={height} padding={0}>
              {segments(width).flatMap(({ left, width: span, scale: taper }, index) => {
                const thick = height * taper;
                const top = (height - thick) / 2;
                const lit = Math.max(0, Math.min(span, filled - left));
                return [
                  ...(lit > 0 ? [<Box key={`${label}-fill-${index}`} position="absolute" top={top} left={left} width={lit}
                    height={thick} padding={0} backgroundColor={color} />] : []),
                  ...(lit < span ? [<Box key={`${label}-track-${index}`} position="absolute" top={top} left={left + lit}
                    width={span - lit} height={thick} padding={0} backgroundColor={empty} />] : []),
                ];
              })}
            </Box>
          );
        })}
        {canShowDetails && (
          <Box key="usage-hover-zone" position="absolute" anchor="above" bottom={hoverBottom}
            right={right} width={width} height={0.44} padding={0}>
            <Client key="usage-hover" module="./usage-hover.ts" width={width} height={0.44}
              props={{ width, height: 0.44 }} />
          </Box>
        )}
        {scale > 0 && (
          <Box key="mascot-zone" position="absolute" anchor="above" bottom={0.30 + edgeOffset}
            right={right} width={2.48 * scale} height={1.08 * scale} padding={0}>
            {settings.mascot === 'crab' && <Client key="mascot" module="./crab.ts" width={2.48 * scale}
              height={1.08 * scale} props={{ pose, scale, motion }} />}
            {settings.mascot === 'firefly' && <Client key="mascot" module="./firefly.ts" width={2.48 * scale}
              height={1.08 * scale} props={{ pose, scale, motion, level }} />}
            {settings.mascot === 'bot' && <Client key="mascot" module="./bot.ts" width={2.48 * scale}
              height={1.08 * scale} props={{ pose, scale, motion, level }} />}
          </Box>
        )}
        {cardShown && !session.settingsOpen && canShowDetails && (
          <Box key="usage-details" position="absolute" anchor="above" bottom={tooltipBottom - rise}
            right={right} width={tooltipWidth} height={tooltipHeight} backgroundColor="#25211f"
            borderStyle="round" borderColor={cardBorder} paddingX={1} paddingY={0.15}
            flexDirection="column">
            {bars.map(({ duration, label, used, track, colors }) => {
              const quota = data.claude.windows.find(window => window.duration === duration);
              const details = describeQuota(quota, data.now, t);
              const percent = used ?? 0;
              const color = colors[percent >= 85 ? 2 : percent >= 60 ? 1 : 0];
              return (
                <Box key={label} flexDirection="row" height={1}>
                  <Box width={3} flexShrink={0}>
                    <Text color="#f9eee6" bold>{label}</Text>
                  </Box>
                  <Box key="meter" width={meter} height={1} flexShrink={0}>
                    <Box position="absolute" top={0.36} left={0} width={meter} height={0.28} padding={0}
                      backgroundColor={used === null ? '#4a433e' : track} />
                    {percent > 0 && (
                      <Box position="absolute" top={0.36} left={0} width={meter * percent / 100} height={0.28}
                        padding={0} backgroundColor={color} />
                    )}
                  </Box>
                  <Box width={9} flexShrink={0} justifyContent="flex-end">
                    <Text color={used === null ? '#8a7f77' : colors[2]}>{details.usage}</Text>
                  </Box>
                  <Box marginLeft={2} flexGrow={1}>
                    <Text color="#c8b6aa" wrap="truncate">{details.reset}</Text>
                  </Box>
                </Box>
              );
            })}
          </Box>
        )}
        {session.settingsOpen && cardShown && (
          <Box key="settings" position="absolute" anchor="above" bottom={tooltipBottom - rise}
            right={right} width={settingsWidth} height={settingsHeight} backgroundColor="#25211f"
            borderStyle="round" borderColor={cardBorder} paddingX={1} paddingY={0.2}>
            <Client key="settings-card" module="./settings-card.ts" width={settingsWidth - 2}
              height={settingsHeight - 0.4}
              props={{ title: `Glowbar · ${t.settings}`, rows, pitch: settingsPitch, width: settingsWidth - 2 }} />
          </Box>
        )}
      </Box>
    );
  });
};
