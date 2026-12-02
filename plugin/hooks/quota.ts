import type { PluginState } from 'claude-code';
import type { Strings } from './settings';

export type Display = PluginState['glowbar']['display'];
export type Provider = Display['claude'];
export type Quota = Provider['windows'][number];
type ClaudeLimit = { kind: string; percentUsed: number; resetsAt?: string };

export const waiting: Provider = { state: 'waiting', windows: [] };
const kinds = { five_hour: 300, seven_day: 10080 } as const;
export const composerWindows = Object.values(kinds);

export function claudeWindows(limits: readonly ClaudeLimit[]): Quota[] {
  return Object.entries(kinds).flatMap(([kind, duration]) => {
    const item = limits.find(limit => limit.kind === kind);
    if (!item || !Number.isFinite(item.percentUsed)) return [];
    const reset = Date.parse(item.resetsAt ?? '');
    return [{ duration, used: Math.min(100, Math.max(0, item.percentUsed)),
      reset: Number.isFinite(reset) && reset > 0 ? reset / 1000 : null }];
  });
}

export function toStatusLine(windows: Quota[]) {
  return { rate_limits: Object.fromEntries(windows.map(window => [
    window.duration === 300 ? 'five_hour' : 'seven_day',
    { used_percentage: window.used, resets_at: window.reset },
  ])) };
}

export function windowUsage(provider: Provider, duration: number, now: number) {
  const quota = provider.windows.find(window => window.duration === duration);
  return quota && (!quota.reset || quota.reset * 1000 > now) ? quota.used : null;
}

// One short line per window: used percent and when it resets.
// Under a day the countdown reads better; beyond that, the local reset moment does.
export function describeQuota(quota: Quota | undefined, now: number, t: Strings) {
  if (!quota) return { usage: '—', reset: t.waitingSync };
  if (quota.reset && quota.reset * 1000 <= now) return { usage: '—', reset: t.waitingWindow };
  const usage = t.used(Math.round(quota.used));
  if (!quota.reset) return { usage, reset: t.unknownReset };
  const at = quota.reset * 1000;
  const minutes = Math.max(1, Math.ceil((at - now) / 60_000));
  if (minutes < 60) return { usage, reset: t.inMinutes(minutes) };
  if (minutes < 1440) return { usage, reset: t.inHours(Math.floor(minutes / 60), minutes % 60) };
  const date = new Date(at);
  const day = new Intl.DateTimeFormat(t.locale, { month: 'numeric', day: 'numeric' }).format(date);
  const time = new Intl.DateTimeFormat(t.locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  return { usage, reset: t.at(day, t.weekdays[date.getDay()] ?? '', time) };
}
