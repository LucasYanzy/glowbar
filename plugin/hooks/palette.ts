// Colors for bars, cards and chips. 'auto' names theme colors, which the app
// resolves against the active theme, so everything follows light and dark mode
// and the person's own Claude theme. The others pin a fixed look.

export type ThemeChoice = 'auto' | 'orange' | 'blue' | 'mono';

export type Palette = {
  fill: [string, string, string];   // under 60%, 60–85%, 85% and over
  week: [string, string, string];
  track: string;
  empty: string;
  card: string;
  border: [string, string, string, string]; // card border while sliding in, frame 0–3
  text: string;
  dim: string;
  muted: string;
  chip: string;
  chipHover: string;
  chipActive: string;
  chipActiveText: string;
};

export const palettes: Record<ThemeChoice, Palette> = {
  auto: {
    fill: ['claude', 'warning', 'error'],
    week: ['claude', 'warning', 'error'],
    track: 'surface-3', empty: 'surface-2',
    card: 'surface-1', border: ['surface-1', 'surface-2', 'surface-3', 'surface-3'],
    text: 'text-primary', dim: 'text-secondary', muted: 'text-muted',
    chip: 'surface-2', chipHover: 'surface-3', chipActive: 'claude', chipActiveText: 'surface-0',
  },
  orange: {
    fill: ['#dd895a', '#ed9a6a', '#ffab75'],
    week: ['#bb8b63', '#dba374', '#efb581'],
    track: '#50392e', empty: '#6a625c',
    card: '#25211f', border: ['#2b2420', '#3a2d26', '#46352c', '#533d31'],
    text: '#f9eee6', dim: '#c8b6aa', muted: '#8a7f77',
    chip: '#352d29', chipHover: '#4a3f38', chipActive: '#dd895a', chipActiveText: '#25211f',
  },
  blue: {
    fill: ['#5b8def', '#e3a33b', '#e5534b'],
    week: ['#7fa3e6', '#e3a33b', '#e5534b'],
    track: '#2a3346', empty: '#4a5163',
    card: '#1d2230', border: ['#1f2533', '#262e40', '#2e384d', '#37435c'],
    text: '#e8eefb', dim: '#aab6cc', muted: '#7d879a',
    chip: '#283044', chipHover: '#323c54', chipActive: '#5b8def', chipActiveText: '#10131b',
  },
  mono: {
    fill: ['text-secondary', 'warning', 'error'],
    week: ['text-muted', 'warning', 'error'],
    track: 'surface-3', empty: 'surface-2',
    card: 'surface-1', border: ['surface-1', 'surface-2', 'surface-3', 'surface-3'],
    text: 'text-primary', dim: 'text-secondary', muted: 'text-muted',
    chip: 'surface-2', chipHover: 'surface-3', chipActive: 'text-primary', chipActiveText: 'surface-0',
  },
};

export const tone = (percent: number) => (percent >= 85 ? 2 : percent >= 60 ? 1 : 0);
