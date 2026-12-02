// Colors for bars, cards and chips. 'auto' names theme colors, which the app
// resolves against the active theme, so everything follows light and dark mode
// and the person's own Claude theme. The others pin a fixed look.

export type ThemeChoice = 'auto' | 'orange' | 'blue' | 'mono' | 'minecraft';

export type Palette = {
  // Under 60%, 60–85%, 85% and over. Each theme stays in its own hue and gets
  // brighter as the window fills; past 85% the bar also thickens.
  fill: [string, string, string];
  week: [string, string, string];
  track: string;
  empty: string;
  ghost: string;   // where this pace will reach by reset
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
  // Only keys from Claude Code's theme list resolve here, in light and dark.
  // inverseText is the theme's own background tone (black in dark, white in
  // light), which makes an opaque card that follows the theme.
  auto: {
    fill: ['claude', 'claude', 'claude'],
    week: ['claude', 'claude', 'claude'],
    track: 'subtle', empty: 'inactive', ghost: 'inactive',
    card: 'inverseText', border: ['inverseText', 'inactive', 'subtle', 'promptBorder'],
    text: 'text', dim: 'inactive', muted: 'subtle',
    chip: 'inverseText', chipHover: 'subtle', chipActive: 'claude', chipActiveText: 'inverseText',
  },
  orange: {
    fill: ['#dd895a', '#ed9a6a', '#ffab75'],
    week: ['#bb8b63', '#dba374', '#efb581'],
    track: '#50392e', empty: '#6a625c', ghost: '#8a5a42',
    card: '#25211f', border: ['#2b2420', '#3a2d26', '#46352c', '#533d31'],
    text: '#f9eee6', dim: '#c8b6aa', muted: '#8a7f77',
    chip: '#352d29', chipHover: '#4a3f38', chipActive: '#dd895a', chipActiveText: '#25211f',
  },
  blue: {
    fill: ['#4f86ec', '#6b9cf5', '#93b8ff'],
    week: ['#6f8fcc', '#86a6e3', '#a9c3f2'],
    track: '#2a3346', empty: '#4a5163', ghost: '#3d5688',
    card: '#1d2230', border: ['#1f2533', '#262e40', '#2e384d', '#37435c'],
    text: '#e8eefb', dim: '#aab6cc', muted: '#7d879a',
    chip: '#283044', chipHover: '#323c54', chipActive: '#5b8def', chipActiveText: '#10131b',
  },
  mono: {
    fill: ['inactive', 'text', 'text'],
    week: ['subtle', 'inactive', 'text'],
    track: 'subtle', empty: 'inactive', ghost: 'inactive',
    card: 'inverseText', border: ['inverseText', 'inactive', 'subtle', 'promptBorder'],
    text: 'text', dim: 'inactive', muted: 'subtle',
    chip: 'inverseText', chipHover: 'subtle', chipActive: 'text', chipActiveText: 'inverseText',
  },
  // The game's own interface: stone-grey cards with bevelled borders and
  // grass greens. The bars themselves are drawn as grass blocks and an
  // experience bar (bar-layout.ts); these colors serve the card meters.
  minecraft: {
    fill: ['#5fa53a', '#8fa63f', '#ad8c44'],
    week: ['#7ed321', '#9fd83a', '#c2d84a'],
    track: '#3a3a3a', empty: '#4a4a4a', ghost: '#5b4a33',
    card: '#2b2b2b', border: ['#c6c6c6', '#8b8b8b', '#555555', '#2b2b2b'],
    text: '#f2f2f2', dim: '#b0ada6', muted: '#8b8b8b',
    chip: '#4b4b4b', chipHover: '#5e5e5e', chipActive: '#5fa53a', chipActiveText: '#111111',
  },
};

export const tone = (percent: number) => (percent >= 85 ? 2 : percent >= 60 ? 1 : 0);
