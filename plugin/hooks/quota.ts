import type { PluginState } from 'claude-code';

export type Display = PluginState['xc-usage']['display'];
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

const resetFormat = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function describeQuota(quota: Quota | undefined, now: number) {
  if (!quota) return { usage: '等待同步', reset: '收到额度后显示重置时间' };
  if (quota.reset && quota.reset * 1000 <= now) {
    return { usage: '已到重置时间', reset: '等待新一轮额度' };
  }
  const percent = (value: number) => Number(value.toFixed(2)) + '%';
  const usage = `剩余 ${percent(100 - quota.used)} · 已用 ${percent(quota.used)}`;
  if (!quota.reset) return { usage, reset: '重置时间未提供' };
  const minutes = Math.ceil((quota.reset * 1000 - now) / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes % 1440 / 60);
  const countdown = days ? `${days} 天 ${hours} 小时`
    : hours ? `${hours} 小时 ${minutes % 60} 分` : `${minutes} 分钟`;
  return { usage, reset: `${countdown}后重置 · ${resetFormat.format(quota.reset * 1000)}` };
}
