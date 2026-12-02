// Settings the person changes from the card the mascot opens. Kept in $.store,
// so they survive restarts and reloads; userConfig only seeds the first values.

export type Language = 'auto' | 'zh' | 'en';
import type { MascotKind } from './mascot-types';
import type { ThemeChoice } from './palette';

export type Settings = {
  mascot: MascotKind | 'none';
  size: 'small' | 'medium' | 'large';
  motion: boolean;
  bar: 'thin' | 'medium' | 'thick';
  inset: 'small' | 'medium' | 'large';
  theme: ThemeChoice;
  // Toast when the pace says the 5-hour window will run out within the hour.
  alerts: boolean;
  language: Language;
};

// Mascot scale; 1 is a 16×12-pixel sprite about 20 px tall.
export const sizes = { small: 1.1, medium: 1.5, large: 2 } as const;
// Bar height in rows; the bar thickens a little more past 85%.
export const thickness = { thin: 0.065, medium: 0.09, thick: 0.13 } as const;
// How tall a grass block is in the Minecraft style, in rows, for each bar setting.
export const blockHeights = { thin: 0.4, medium: 0.52, thick: 0.68 } as const;
// Columns left free at each end of the bars, where the composer's corner curves.
export const insets = { small: 1.2, medium: 1.95, large: 2.8 } as const;
const mascots = ['crab', 'firefly', 'bot', 'steve', 'creeper', 'zombie', 'enderman', 'spider', 'pig', 'wolf', 'golem', 'none'] as const;
const themes = ['auto', 'orange', 'blue', 'mono', 'minecraft'] as const;

// userConfig used Chinese option values before 2.8; read both spellings.
const legacySize: Record<string, Settings['size'] | 'off'> = {
  关闭: 'off', 小: 'small', 中: 'medium', 大: 'large',
  Off: 'off', Small: 'small', Medium: 'medium', Large: 'large',
};

function nearestInset(value: unknown): Settings['inset'] {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'medium';
  return value < 1.6 ? 'small' : value > 2.4 ? 'large' : 'medium';
}

export function seed(options: Record<string, unknown>): Settings {
  const size = legacySize[String(options.mascot ?? '')] ?? 'medium';
  const language = options.language === 'English' ? 'en' : options.language === '中文' ? 'zh' : 'auto';
  return {
    mascot: size === 'off' ? 'none' : 'crab', size: size === 'off' ? 'medium' : size,
    motion: options.motion !== false, bar: 'medium', inset: nearestInset(options.edgeInset), theme: 'orange', alerts: true, language,
  };
}

export function restore(stored: unknown, fallback: Settings): Settings {
  if (!stored || typeof stored !== 'object') return fallback;
  const value = stored as Partial<Omit<Settings, 'mascot'>> & { mascot?: unknown };
  // 2.8.0 stored the mascot as a boolean.
  const mascot = value.mascot === true ? 'crab' : value.mascot === false ? 'none'
    : mascots.includes(value.mascot as Settings['mascot']) ? value.mascot as Settings['mascot'] : fallback.mascot;
  return {
    mascot,
    bar: value.bar && value.bar in thickness ? value.bar : fallback.bar,
    inset: value.inset && value.inset in insets ? value.inset : fallback.inset,
    theme: value.theme && (themes as readonly string[]).includes(value.theme) ? value.theme as Settings['theme'] : fallback.theme,
    alerts: typeof value.alerts === 'boolean' ? value.alerts : fallback.alerts,
    size: value.size && value.size in sizes ? value.size : fallback.size,
    motion: typeof value.motion === 'boolean' ? value.motion : fallback.motion,
    language: value.language === 'zh' || value.language === 'en' || value.language === 'auto' ? value.language : fallback.language,
  };
}

export function resolveLanguage(language: Language): 'zh' | 'en' {
  if (language !== 'auto') return language;
  try {
    return new Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  } catch {
    return 'en';
  }
}

export const strings = {
  zh: {
    used: (percent: number) => `已用 ${percent}%`,
    waitingSync: '等待同步',
    waitingWindow: '等待新额度',
    unknownReset: '重置时间未知',
    inMinutes: (m: number) => `${m} 分钟后重置`,
    inHours: (h: number, m: number) => `${h} 小时 ${m} 分后重置`,
    at: (date: string, weekday: string, time: string) => `${date} ${weekday} ${time} 重置`,
    weekdays: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
    locale: 'zh-CN',
    settings: '设置',
    close: '关闭',
    mascot: '吉祥物',
    crab: '螃蟹', firefly: '萤火虫', bot: '机器人', none: '隐藏',
    steve: '史蒂夫', creeper: '苦力怕', zombie: '僵尸', enderman: '末影人', spider: '蜘蛛', pig: '猪', wolf: '狼', golem: '铁傀儡',
    style: '风格',
    styleClaude: 'Claude', styleCodex: 'Codex', styleFirefly: '萤火', styleMinecraft: 'Minecraft',
    character: '角色',
    bar: '用量条',
    thin: '细', thick: '粗',
    inset: '两端留白',
    less: '少', more: '多',
    size: '大小',
    small: '小', medium: '中', large: '大',
    motion: '动作',
    on: '开', off: '关',
    language: '语言',
    theme: '配色',
    themeAuto: '自动', orange: '橙', blue: '蓝', mono: '单色', minecraft: 'Minecraft',
    usageTitle: 'Claude 用量',
    alertsTitle: '预测提醒',
    paceLearning: '再用一会儿就能预测节奏',
    paceSafe: (w: string) => `${w} · 照这个速度，撑得到重置 ✓`,
    paceRunout: (w: string, at: string, early: string) => `${w} · 预计 ${at} 用完，比重置早 ${early}`,
    paceToast: (at: string, early: string) => `Glowbar：照这个速度，5 小时额度约 ${at} 用完，比重置早 ${early}。`,
    minutesShort: (m: number) => `${m} 分`, hoursShort: (h: number) => `${h} 小时`, daysShort: (d: number) => `${d} 天`,
    auto: '跟随系统',
    hint: '点击固定',
    back: '‹ 用量',
  },
  en: {
    used: (percent: number) => `${percent}% used`,
    waitingSync: 'Waiting for sync',
    waitingWindow: 'Waiting for new window',
    unknownReset: 'Reset time unknown',
    inMinutes: (m: number) => `resets in ${m} min`,
    inHours: (h: number, m: number) => `resets in ${h}h ${m}m`,
    at: (date: string, weekday: string, time: string) => `resets ${weekday} ${date} ${time}`,
    weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    locale: 'en-US',
    settings: 'Settings',
    close: 'Close',
    mascot: 'Mascot',
    crab: 'Crab', firefly: 'Firefly', bot: 'Robot', none: 'Hide',
    steve: 'Steve', creeper: 'Creeper', zombie: 'Zombie', enderman: 'Enderman', spider: 'Spider', pig: 'Pig', wolf: 'Wolf', golem: 'Iron Golem',
    style: 'Style',
    styleClaude: 'Claude', styleCodex: 'Codex', styleFirefly: 'Firefly', styleMinecraft: 'Minecraft',
    character: 'Character',
    bar: 'Bars',
    thin: 'Thin', thick: 'Thick',
    inset: 'Ends',
    less: 'Less', more: 'More',
    size: 'Size',
    small: 'Small', medium: 'Medium', large: 'Large',
    motion: 'Motion',
    on: 'On', off: 'Off',
    language: 'Language',
    theme: 'Colors',
    themeAuto: 'Auto', orange: 'Orange', blue: 'Blue', mono: 'Mono', minecraft: 'Minecraft',
    usageTitle: 'Claude usage',
    alertsTitle: 'Pace alert',
    paceLearning: 'Pace forecast after a bit more use',
    paceSafe: (w: string) => `${w} · on pace to last until reset ✓`,
    paceRunout: (w: string, at: string, early: string) => `${w} · runs out ~${at}, ${early} early`,
    paceToast: (at: string, early: string) => `Glowbar: at this pace your 5-hour limit runs out around ${at}, ${early} before it resets.`,
    minutesShort: (m: number) => `${m}m`, hoursShort: (h: number) => `${h}h`, daysShort: (d: number) => `${d}d`,
    auto: 'System',
    hint: 'click to keep open',
    back: '‹ Usage',
  },
} as const;

export type Strings = (typeof strings)['zh'] | (typeof strings)['en'];
