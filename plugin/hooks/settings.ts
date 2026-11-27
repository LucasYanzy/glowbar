// Settings the person changes from the card the mascot opens. Kept in $.store,
// so they survive restarts and reloads; userConfig only seeds the first values.

export type Language = 'auto' | 'zh' | 'en';
export type Settings = {
  mascot: boolean;
  size: 'small' | 'medium' | 'large';
  motion: boolean;
  language: Language;
};

export const sizes = { small: 0.78, medium: 1, large: 1.22 } as const;

// userConfig used Chinese option values before 2.8; read both spellings.
const legacySize: Record<string, Settings['size'] | 'off'> = {
  关闭: 'off', 小: 'small', 中: 'medium', 大: 'large',
  Off: 'off', Small: 'small', Medium: 'medium', Large: 'large',
};

export function seed(options: Record<string, unknown>): Settings {
  const size = legacySize[String(options.mascot ?? '')] ?? 'medium';
  const language = options.language === 'English' ? 'en' : options.language === '中文' ? 'zh' : 'auto';
  return { mascot: size !== 'off', size: size === 'off' ? 'medium' : size, motion: options.motion !== false, language };
}

export function restore(stored: unknown, fallback: Settings): Settings {
  if (!stored || typeof stored !== 'object') return fallback;
  const value = stored as Partial<Settings>;
  return {
    mascot: typeof value.mascot === 'boolean' ? value.mascot : fallback.mascot,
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
    mascot: '萤火虫',
    show: '显示',
    hide: '隐藏',
    size: '大小',
    small: '小', medium: '中', large: '大',
    motion: '动作',
    on: '开', off: '关',
    language: '语言',
    auto: '跟随系统',
    hint: '点击萤火虫打开设置',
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
    mascot: 'Firefly',
    show: 'Show',
    hide: 'Hide',
    size: 'Size',
    small: 'S', medium: 'M', large: 'L',
    motion: 'Motion',
    on: 'On', off: 'Off',
    language: 'Language',
    auto: 'System',
    hint: 'Click the firefly for settings',
  },
} as const;

export type Strings = (typeof strings)['zh'] | (typeof strings)['en'];
