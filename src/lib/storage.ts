import { SETTING_REGISTRY, ALL_SETTING_KEYS, buildDefaults } from './config';

// ---------------------------------------------------------------------------
// Local Date Helpers (avoids UTC midnight reset bugs)
// ---------------------------------------------------------------------------

/**
 * Returns the local calendar date formatted as YYYY-MM-DD.
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns true if `today` (YYYY-MM-DD) is the local calendar day immediately
 * following `prev` (YYYY-MM-DD).
 */
export function isConsecutiveDay(prev: string, today: string): boolean {
  if (!prev || !today) return false;
  const [py, pm, pd] = prev.split('-').map(Number);
  if (!py || !pm || !pd) return false;
  // Construct at local noon to avoid DST midnight edge cases
  const next = new Date(py, pm - 1, pd + 1, 12, 0, 0, 0);
  return getLocalDateString(next) === today;
}

// ---------------------------------------------------------------------------
// Focus / Blocking Mode
// ---------------------------------------------------------------------------

export type BlockingMode = 'always' | 'timer' | 'schedule' | 'daily-limit';
export type DailyLimitAction = 'lock-youtube' | 'disable-extension';

export interface FocusConfig {
  blockingMode: BlockingMode;
  timerDurationMinutes: number;
  timerEndTime: number | null;
  scheduleDays: number[];
  scheduleStartTime: string;
  scheduleEndTime: string;
  scheduleEnabled: boolean;
  dailyLimitMinutes: number;
  dailyUsedSeconds: number;
  dailyResetDate: string;
  dailyLimitAction: DailyLimitAction;
  strictMode: boolean;
}

export const FOCUS_DEFAULTS: FocusConfig = {
  blockingMode: 'always',
  timerDurationMinutes: 60,
  timerEndTime: null,
  scheduleDays: [1, 2, 3, 4, 5],
  scheduleStartTime: '09:00',
  scheduleEndTime: '18:00',
  scheduleEnabled: false,
  dailyLimitMinutes: 60,
  dailyUsedSeconds: 0,
  dailyResetDate: '',
  dailyLimitAction: 'lock-youtube',
  strictMode: false,
};

export interface FocusStats {
  focusMinutesToday: number;
  focusMinutesTotal: number;
  sessionCount: number;
  streak: number;
  lastActiveDate: string;
}

export const STATS_DEFAULTS: FocusStats = {
  focusMinutesToday: 0,
  focusMinutesTotal: 0,
  sessionCount: 0,
  streak: 0,
  lastActiveDate: '',
};

export const DeTubeFocus = {
  getConfig(): Promise<FocusConfig> {
    return new Promise((resolve) => {
      chrome.storage.local.get({ focusConfig: FOCUS_DEFAULTS }, (items) => {
        resolve({ ...FOCUS_DEFAULTS, ...(items['focusConfig'] as FocusConfig) });
      });
    });
  },

  saveConfig(patch: Partial<FocusConfig>): Promise<void> {
    return new Promise((resolve) => {
      DeTubeFocus.getConfig().then((current) => {
        chrome.storage.local.set({ focusConfig: { ...current, ...patch } }, () => resolve());
      });
    });
  },

  getStats(): Promise<FocusStats> {
    return new Promise((resolve) => {
      chrome.storage.local.get({ focusStats: STATS_DEFAULTS }, (items) => {
        resolve({ ...STATS_DEFAULTS, ...(items['focusStats'] as FocusStats) });
      });
    });
  },

  saveStats(patch: Partial<FocusStats>): Promise<void> {
    return new Promise((resolve) => {
      DeTubeFocus.getStats().then((current) => {
        chrome.storage.local.set({ focusStats: { ...current, ...patch } }, () => resolve());
      });
    });
  },

  onFocusChanged(callback: (config: FocusConfig) => void): void {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes['focusConfig']) {
        callback({ ...FOCUS_DEFAULTS, ...(changes['focusConfig'].newValue as FocusConfig) });
      }
    });
  },

  onStatsChanged(callback: (stats: FocusStats) => void): void {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes['focusStats']) {
        callback({ ...STATS_DEFAULTS, ...(changes['focusStats'].newValue as FocusStats) });
      }
    });
  },
};

// ---------------------------------------------------------------------------
// Channel Whitelist — channels where DeTube hiding is temporarily paused
// ---------------------------------------------------------------------------

export function normalizeChannelIdentifier(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('youtube.com/')) {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
      const path = url.pathname.replace(/\/+$/, '');
      const handleMatch = path.match(/^\/(@[^/]+)/);
      if (handleMatch) return handleMatch[1].toLowerCase();
      const channelMatch = path.match(/^\/channel\/([^/]+)/);
      if (channelMatch) return channelMatch[1];
      const legacyMatch = path.match(/^\/(?:c|user)\/([^/]+)/);
      if (legacyMatch) return legacyMatch[1].toLowerCase();
    }
  } catch { /* fallback to raw string */ }

  if (trimmed.startsWith('/@')) return trimmed.slice(1).toLowerCase();
  if (trimmed.startsWith('@')) return trimmed.toLowerCase();
  if (trimmed.startsWith('UC') && trimmed.length >= 20) return trimmed;
  return `@${trimmed.toLowerCase()}`;
}

export const DeTubeWhitelist = {
  get(): Promise<string[]> {
    return new Promise((resolve) => {
      chrome.storage.local.get({ whitelistedChannels: [] as string[] }, (items) => {
        const list = Array.isArray(items['whitelistedChannels'])
          ? (items['whitelistedChannels'] as string[])
          : [];
        resolve(list);
      });
    });
  },

  save(channels: string[]): Promise<void> {
    const unique = Array.from(
      new Set(channels.map(normalizeChannelIdentifier).filter(Boolean))
    );
    return new Promise((resolve) => {
      chrome.storage.local.set({ whitelistedChannels: unique }, () => resolve());
    });
  },

  async add(raw: string): Promise<string[]> {
    const normalized = normalizeChannelIdentifier(raw);
    if (!normalized) return DeTubeWhitelist.get();
    const current = await DeTubeWhitelist.get();
    if (current.includes(normalized)) return current;
    const next = [...current, normalized];
    await DeTubeWhitelist.save(next);
    return next;
  },

  async remove(channel: string): Promise<string[]> {
    const current = await DeTubeWhitelist.get();
    const next = current.filter((c) => c !== channel);
    await DeTubeWhitelist.save(next);
    return next;
  },

  onChange(callback: (channels: string[]) => void): void {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes['whitelistedChannels']) {
        const next = Array.isArray(changes['whitelistedChannels'].newValue)
          ? (changes['whitelistedChannels'].newValue as string[])
          : [];
        callback(next);
      }
    });
  },
};

// ---------------------------------------------------------------------------
// Theme — stored separately from boolean settings
// ---------------------------------------------------------------------------

export type ThemeMode = 'system' | 'light' | 'dark';

export const DeTubeTheme = {
  get(): Promise<ThemeMode> {
    return new Promise((resolve) => {
      chrome.storage.local.get({ theme: 'dark' }, (items) => {
        resolve((items['theme'] as ThemeMode) || 'dark');
      });
    });
  },

  save(theme: ThemeMode): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ theme }, () => resolve());
    });
  },

  onChange(callback: (theme: ThemeMode) => void) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes['theme']) {
        callback(changes['theme'].newValue as ThemeMode);
      }
    });
  },
};

// ---------------------------------------------------------------------------
// Settings type (boolean toggles only)
// ---------------------------------------------------------------------------

export type Settings = { enabled: boolean } & {
  [K in (typeof SETTING_REGISTRY)[number]['key']]: boolean;
};

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

export const DEFAULTS = buildDefaults() as Settings;

// ---------------------------------------------------------------------------
// Storage API
// ---------------------------------------------------------------------------

export const DeTubeStorage = {
  getSettings(): Promise<Settings> {
    return new Promise((resolve) => {
      chrome.storage.local.get(DEFAULTS as unknown as Record<string, unknown>, (items) => {
        if (chrome.runtime.lastError) {
          console.warn('DeTube: Error reading settings', chrome.runtime.lastError.message);
          resolve({ ...DEFAULTS });
        } else {
          resolve(items as Settings);
        }
      });
    });
  },

  saveSettings(settings: Partial<Settings>): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set(settings as Record<string, unknown>, () => {
        if (chrome.runtime.lastError) {
          console.warn('DeTube: Error saving settings', chrome.runtime.lastError.message);
        }
        resolve();
      });
    });
  },

  onChanged(callback: (changes: Partial<Settings>) => void) {
    const validKeys = new Set(['enabled', ...ALL_SETTING_KEYS]);
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local') {
        const newSettings: Partial<Settings> = {};
        let hasSettingChange = false;
        for (const [key, value] of Object.entries(changes)) {
          if (validKeys.has(key)) {
            (newSettings as Record<string, unknown>)[key] = value.newValue;
            hasSettingChange = true;
          }
        }
        if (hasSettingChange) {
          callback(newSettings);
        }
      }
    });
  },
};

// ---------------------------------------------------------------------------
// Productivity Config (Keyword Filter, Intentional Prompt, Default Speed)
// ---------------------------------------------------------------------------

export interface ProductivityConfig {
  blockedKeywords: string[];
  intentionalPrompt: string;
  defaultPlaybackSpeed: number;
}

export const PRODUCTIVITY_DEFAULTS: ProductivityConfig = {
  blockedKeywords: [],
  intentionalPrompt: 'What are you here to learn?',
  defaultPlaybackSpeed: 1,
};

export const DeTubeProductivity = {
  getConfig(): Promise<ProductivityConfig> {
    return new Promise((resolve) => {
      chrome.storage.local.get({ productivityConfig: PRODUCTIVITY_DEFAULTS }, (items) => {
        const stored = items['productivityConfig'] as Partial<ProductivityConfig> | undefined;
        resolve({
          ...PRODUCTIVITY_DEFAULTS,
          ...stored,
          blockedKeywords: Array.isArray(stored?.blockedKeywords) ? stored.blockedKeywords : [],
        });
      });
    });
  },

  saveConfig(patch: Partial<ProductivityConfig>): Promise<void> {
    return new Promise((resolve) => {
      DeTubeProductivity.getConfig().then((current) => {
        const next: ProductivityConfig = { ...current, ...patch };
        if (patch.blockedKeywords) {
          next.blockedKeywords = Array.from(
            new Set(patch.blockedKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean))
          );
        }
        chrome.storage.local.set({ productivityConfig: next }, () => resolve());
      });
    });
  },

  onChanged(callback: (config: ProductivityConfig) => void): void {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes['productivityConfig']) {
        const stored = changes['productivityConfig'].newValue as Partial<ProductivityConfig> | undefined;
        callback({
          ...PRODUCTIVITY_DEFAULTS,
          ...stored,
          blockedKeywords: Array.isArray(stored?.blockedKeywords) ? stored.blockedKeywords : [],
        });
      }
    });
  },
};

// ---------------------------------------------------------------------------
// Export / Import Backup Helpers
// ---------------------------------------------------------------------------

export interface DeTubeExportBundle {
  app: 'detube';
  schemaVersion: 1;
  exportedAt: string;
  settings: Settings;
  theme: ThemeMode;
  focusConfig: FocusConfig;
  whitelistedChannels: string[];
  productivityConfig?: ProductivityConfig;
}

export async function exportDeTubeBundle(): Promise<DeTubeExportBundle> {
  const [settings, theme, focusConfig, whitelistedChannels, productivityConfig] = await Promise.all([
    DeTubeStorage.getSettings(),
    DeTubeTheme.get(),
    DeTubeFocus.getConfig(),
    DeTubeWhitelist.get(),
    DeTubeProductivity.getConfig(),
  ]);
  return {
    app: 'detube',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings,
    theme,
    focusConfig,
    whitelistedChannels,
    productivityConfig,
  };
}

export async function importDeTubeBundle(rawJson: string): Promise<{
  settings: Settings;
  theme: ThemeMode;
  focusConfig: FocusConfig;
  whitelistedChannels: string[];
  productivityConfig: ProductivityConfig;
}> {
  const parsed = JSON.parse(rawJson) as Partial<DeTubeExportBundle>;
  if (!parsed || typeof parsed !== 'object' || parsed.app !== 'detube') {
    throw new Error('Invalid DeTube backup file');
  }

  const validKeys = new Set(['enabled', ...ALL_SETTING_KEYS]);
  const sanitizedSettings: Record<string, boolean> = { ...DEFAULTS };
  if (parsed.settings && typeof parsed.settings === 'object') {
    for (const [k, v] of Object.entries(parsed.settings)) {
      if (validKeys.has(k) && typeof v === 'boolean') {
        sanitizedSettings[k] = v;
      }
    }
  }

  const validThemes: ThemeMode[] = ['system', 'light', 'dark'];
  const nextTheme: ThemeMode = validThemes.includes(parsed.theme as ThemeMode)
    ? (parsed.theme as ThemeMode)
    : 'system';

  const nextFocus: FocusConfig = {
    ...FOCUS_DEFAULTS,
    ...(parsed.focusConfig && typeof parsed.focusConfig === 'object' ? parsed.focusConfig : {}),
  };

  const nextWhitelist: string[] = Array.isArray(parsed.whitelistedChannels)
    ? parsed.whitelistedChannels.filter((c): c is string => typeof c === 'string')
    : [];

  const nextProductivity: ProductivityConfig = {
    ...PRODUCTIVITY_DEFAULTS,
    ...(parsed.productivityConfig && typeof parsed.productivityConfig === 'object'
      ? parsed.productivityConfig
      : {}),
  };

  await Promise.all([
    DeTubeStorage.saveSettings(sanitizedSettings as Partial<Settings>),
    DeTubeTheme.save(nextTheme),
    DeTubeFocus.saveConfig(nextFocus),
    DeTubeWhitelist.save(nextWhitelist),
    DeTubeProductivity.saveConfig(nextProductivity),
  ]);

  return {
    settings: sanitizedSettings as Settings,
    theme: nextTheme,
    focusConfig: nextFocus,
    whitelistedChannels: await DeTubeWhitelist.get(),
    productivityConfig: await DeTubeProductivity.getConfig(),
  };
}
