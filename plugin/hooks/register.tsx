import { atom, read, update } from 'claude-code';
import type { EngineInterface, Register, SessionRateLimit, Timer } from 'claude-code';
import { claudeWindows, composerWindows, describeQuota, toStatusLine, waiting, windowUsage } from './quota';
import type { Display, Provider, Quota } from './quota';
import type { GlowLevel, MascotPose } from './mascot';
import { resolveLanguage, restore, seed, sizes, strings } from './settings';
import type { Settings } from './settings';
import type { SettingsRow } from './settings-card';

const display = atom({ plugin: 'xc-usage', key: 'display' } as const, {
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
};

// What a chip on the settings card sets.
const patches: Record<string, Partial<Settings>> = {
  'mascot:show': { mascot: true }, 'mascot:hide': { mascot: false },
  'size:small': { size: 'small', mascot: true }, 'size:medium': { size: 'medium', mascot: true },
  'size:large': { size: 'large', mascot: true },
  'motion:on': { motion: true }, 'motion:off': { motion: false },
  'language:auto': { language: 'auto' }, 'language:zh': { language: 'zh' }, 'language:en': { language: 'en' },
};

async function change($: EngineInterface, session: Session, patch: Partial<Settings>) {
  session.settings = { ...session.settings, ...patch };
  await $.store.set('settings', session.settings);
  $.ui.invalidate('ui.render');
}

function animates(session: Session) {
  return session.settings.mascot && session.settings.motion;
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
      '/bin/sh', '-c', shell, 'xc-usage', `${$.plugin.root}/server/mod-snapshot.cjs`,
    ], { stdin: JSON.stringify(toStatusLine(snapshot ?? [])), timeoutMs: 15_000 });
    if (response.exitCode !== 0) throw new Error('XC Usage quota helper failed');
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
  const inset = bounded(options.edgeInset, 1.95, 0.75, 3.5);
  const session: Session = {
    active: false, starting: false, closed: false, pending: false, settings: seed(options),
  };

  on('session.start', async ($, e, next) => {
    const result = await next(e);
    await $.command.register({ name: 'xc-usage', description: 'XC Usage settings · 设置' }).catch(() => undefined);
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
    return next(e);
  });

  on('command.run', { command: 'xc-usage' }, async ($, e, next) => {
    session.settingsOpen = true;
    session.hovering = false;
    $.ui.invalidate('ui.render');
    return { text: resolveLanguage(session.settings.language) === 'zh'
      ? '已打开 XC Usage 设置（输入框右上角）。' : 'Opened XC Usage settings above the prompt.' };
  });

  on('ui.message', async ($, e, next) => {
    const patch = typeof e.data === 'string' && e.data.startsWith('xc-usage:set:')
      ? patches[e.data.slice('xc-usage:set:'.length)] : undefined;
    if (session.active && e.surface === 'desktop' && patch) {
      await change($, session, patch);
      return {};
    }
    if (session.active && e.surface === 'desktop' && e.data === 'xc-usage:settings') {
      session.settingsOpen = !session.settingsOpen;
      session.hovering = false;
      $.ui.invalidate('ui.render');
      return {};
    }
    const entered = e.data === 'xc-usage:enter';
    if (!session.active || e.surface !== 'desktop' || (!entered && e.data !== 'xc-usage:leave')) {
      return next(e);
    }
    session.hoverTimer?.cancel();
    session.hoverTimer = undefined;
    if (Boolean(session.hovering) === entered) return {};
    session.hoverTimer = $.clock.after(entered ? 220 : 100, () => {
      session.hoverTimer = undefined;
      session.hovering = entered;
      $.ui.invalidate('ui.render');
    });
    return {};
  });

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e);
    const { maxColumns, floatColumns, floatRows } = e.props;
    // The desktop masks out the composer rectangle below its top edge.
    // The zero-width cell starts in the gutter, just beyond the card.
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
    const scale = settings.mascot ? sizes[settings.size] : 0;
    const motion = animates(session);
    const pose: MascotPose = motion ? session.pose ?? (e.props.isWorking ? 'working' : 'idle') : 'idle';
    const level: GlowLevel = short === null ? 'unknown' : short >= 85 ? 'critical' : short >= 60 ? 'low' : 'ok';
    const bars = [
      { duration: 300, label: '5h', used: short, bottom: 0, track: '#50392e', colors: ['#dd895a', '#ed9a6a', '#ffab75'] },
      { duration: 10080, label: '1w', used: weekly, bottom: 0.155, track: '#473a2f', colors: ['#bb8b63', '#dba374', '#efb581'] },
    ];
    const hoverBottom = Math.max(0, edgeOffset);
    const tooltipBottom = Math.max(0.48, 0.38 + edgeOffset + 1.08 * scale);
    // Two one-line rows. The desktop draws the border outside these cells, so the
    // height is just the rows plus padding. CJK text is two columns per glyph:
    // label 3 + meter 10 + usage 10 + gap 2 + reset up to 21 + padding 2 = 48.
    const tooltipHeight = 2.5;
    const tooltipWidth = Math.min(50, width);
    const meter = 10;
    const canShowDetails = tooltipWidth >= 50 && floatRows >= tooltipBottom + tooltipHeight;
    const settingsPitch = 1.3;
    const settingsWidth = Math.min(44, width);
    const settingsHeight = 5 * settingsPitch + 0.4;
    const rows: SettingsRow[] = [
      { id: 'mascot', title: t.mascot, choices: [
        { label: t.show, value: 'show', active: settings.mascot },
        { label: t.hide, value: 'hide', active: !settings.mascot },
      ] },
      { id: 'size', title: t.size, choices: (['small', 'medium', 'large'] as const).map(size => (
        { label: t[size], value: size, active: settings.size === size })) },
      { id: 'motion', title: t.motion, choices: [
        { label: t.on, value: 'on', active: settings.motion },
        { label: t.off, value: 'off', active: !settings.motion },
      ] },
      { id: 'language', title: t.language, choices: [
        { label: t.auto, value: 'auto', active: settings.language === 'auto' },
        { label: '中文', value: 'zh', active: settings.language === 'zh' },
        { label: 'English', value: 'en', active: settings.language === 'en' },
      ] },
    ];

    return (
      <Box width={0} height={0}>
        {bars.map(({ label, used, bottom, track, colors }) => {
          const percent = used ?? 0;
          const filled = width * percent / 100;
          const color = colors[percent >= 85 ? 2 : percent >= 60 ? 1 : 0];
          const height = percent >= 85 ? 0.12 : 0.09;
          return (
            <Box key={label} position="absolute" anchor="above" bottom={bottom + edgeOffset} right={right}
              width={width} height={height} padding={0} backgroundColor={used === null ? '#6a625c' : track}>
              {filled > 0 && (
                <Box position="absolute" top={0} left={0} width={filled} height={height}
                  padding={0} backgroundColor={color} />
              )}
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
            <Client key="mascot" module="./mascot.ts" width={2.48 * scale} height={1.08 * scale}
              props={{ pose, scale, motion, level }} />
          </Box>
        )}
        {session.hovering && !session.settingsOpen && canShowDetails && (
          <Box key="usage-details" position="absolute" anchor="above" bottom={tooltipBottom}
            right={right} width={tooltipWidth} height={tooltipHeight} backgroundColor="#25211f"
            borderStyle="round" borderColor="#533d31" paddingX={1} paddingY={0.15}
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
                  <Box width={10} flexShrink={0} justifyContent="flex-end">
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
        {session.settingsOpen && (
          <Box key="settings" position="absolute" anchor="above" bottom={tooltipBottom}
            right={right} width={settingsWidth} height={settingsHeight} backgroundColor="#25211f"
            borderStyle="round" borderColor="#533d31" paddingX={1} paddingY={0.2}>
            <Client key="settings-card" module="./settings-card.ts" width={settingsWidth - 2}
              height={settingsHeight - 0.4}
              props={{ title: `XC Usage · ${t.settings}`, rows, pitch: settingsPitch, width: settingsWidth - 2 }} />
          </Box>
        )}
      </Box>
    );
  });
};
