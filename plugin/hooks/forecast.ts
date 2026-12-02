// Pace forecasting: from the usage samples seen in the current window, how
// fast is it filling, when would it run out, and where will it be at reset.

export type Sample = [t: number, used: number]; // engine-clock ms, percent used
export type History = { reset: number | null; samples: Sample[] };
export type Forecast = {
  rate: number;              // percent per minute
  runoutAt: number | null;   // ms; null when it won't reach 100% at this pace
  atReset: number | null;    // projected percent at reset, capped at 100
  beforeReset: boolean;      // runs out before the window resets
};

const MAX_SAMPLES = 120;

// Keep one history per window; a new reset time means a new window.
export function addSample(history: History | undefined, t: number, used: number, reset: number | null): History {
  const sameWindow = history && (history.reset === reset ||
    (history.reset !== null && reset !== null && Math.abs(history.reset - reset) < 120_000));
  const samples = sameWindow ? [...history.samples] : [];
  const last = samples[samples.length - 1];
  // A drop in usage inside one window is a correction; start over from it.
  if (last && used < last[1] - 0.5) samples.length = 0;
  if (last && last[1] === used && t - last[0] < 60_000) return { reset, samples };
  samples.push([t, used]);
  return { reset, samples: samples.slice(-MAX_SAMPLES) };
}

// Least-squares slope over the recent samples. Needs enough time and some
// growth before it says anything.
export function forecast(history: History | undefined, now: number, opts: { lookbackMs: number; minSpanMs: number }): Forecast | null {
  if (!history) return null;
  const recent = history.samples.filter(([t]) => now - t <= opts.lookbackMs);
  if (recent.length < 2) return null;
  const first = recent[0]!;
  const latest = recent[recent.length - 1]!;
  const span = latest[0] - first[0];
  if (span < opts.minSpanMs) return null;
  const n = recent.length;
  const mt = recent.reduce((s, [t]) => s + t, 0) / n;
  const mu = recent.reduce((s, [, u]) => s + u, 0) / n;
  let num = 0;
  let den = 0;
  for (const [t, u] of recent) { num += (t - mt) * (u - mu); den += (t - mt) ** 2; }
  const perMs = den === 0 ? 0 : num / den;
  const used = latest[1];
  const rate = perMs * 60_000;
  if (perMs <= 0) return { rate: 0, runoutAt: null, atReset: used, beforeReset: false };
  const runoutAt = now + (100 - used) / perMs;
  const reset = history.reset;
  const atReset = reset === null ? null : Math.min(100, used + perMs * Math.max(0, reset - now));
  return { rate, runoutAt, atReset, beforeReset: reset !== null && runoutAt < reset };
}

export const LOOKBACK = {
  300: { lookbackMs: 90 * 60_000, minSpanMs: 6 * 60_000 },
  10080: { lookbackMs: 3 * 24 * 60 * 60_000, minSpanMs: 2 * 60 * 60_000 },
} as const;
