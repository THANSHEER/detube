import React, { useEffect, useState, useMemo } from 'react';
import {
  DeTubeStorage,
  DeTubeTheme,
  DeTubeFocus,
  DeTubeProductivity,
  FOCUS_DEFAULTS,
  PRODUCTIVITY_DEFAULTS,
  Settings,
  DEFAULTS,
  type ThemeMode,
  type FocusConfig,
  type ProductivityConfig,
} from '../lib/storage';
import {
  SETTING_REGISTRY,
  SECTION_TITLES,
  ALL_SETTING_KEYS,
  getSectionsForCategory,
  type SettingCategory,
  type SettingSection,
  type SettingDefinition,
} from '../lib/config';
import {
  Home,
  PlayCircle,
  User,
  MessageSquare,
  Heart,
  Monitor,
  Layout,
  Settings as SettingsIcon,
  Search,
  Mic,
  Bell,
  Layers,
  Zap,
  Library,
  Clock,
  ListVideo,
  Download,
  Compass,
  Palette,
  Users,
  AtSign,
  Share2,
  FileText,
  Play,
  SquarePlus,
  ShoppingBag,
  Music,
  Film,
  Radio,
  Gamepad2,
  Newspaper,
  Trophy,
  GraduationCap,
  Shirt,
  Podcast,
  Joystick,
  TvMinimal,
  Video,
  SlidersHorizontal,
  PanelLeft,
  Scissors,
  Power,
  Target,
  Flag,
  AlignVerticalSpaceAround,
  X,
  Ban,
  EyeOff,
  Repeat,
  Info,
  BarChart2,
  ArrowRightLeft,
  Bug,
  ExternalLink,
  type LucideIcon,
} from 'lucide-react';

import { Youtube, BuyMeACoffee } from '../components/Icons';

import { Header } from '../components/Header';
import { NavRail, type NavTab } from '../components/NavRail';
import { SettingCard } from '../components/SettingCard';
import { SectionDivider } from '../components/SectionDivider';
import { SettingsPanel } from '../components/SettingsPanel';
import { FocusPanel } from '../components/FocusPanel';

// ---------------------------------------------------------------------------
// Category display labels
// ---------------------------------------------------------------------------

const CATEGORY_LABELS: Record<string, string> = {
  header: 'Header',
  sidebar: 'Sidebar',
  homepage: 'Home',
  videopage: 'Video',
  channelpage: 'Channel',
  shortspage: 'Shorts',
};

// ---------------------------------------------------------------------------
// Icon resolver
// ---------------------------------------------------------------------------

const ICON_MAP: Record<string, LucideIcon> = {
  Home,
  PlayCircle,
  User,
  MessageSquare,
  Heart,
  Monitor,
  Layout,
  Settings: SettingsIcon,
  Search,
  Mic,
  Bell,
  Layers,
  Zap,
  Library,
  Clock,
  ListVideo,
  Download,
  Compass,
  Palette,
  Users,
  AtSign,
  Share2,
  FileText,
  Play,
  PlusSquare: SquarePlus,
  ShoppingBag,
  Music,
  Film,
  Radio,
  Gamepad2,
  Newspaper,
  Trophy,
  GraduationCap,
  Shirt,
  Podcast,
  Joystick,
  Youtube: Youtube as unknown as LucideIcon,
  Tv2: TvMinimal,
  Video,
  Flag,
  AlignVerticalSpaceAround,
  Scissors,
  Ban,
  EyeOff,
  Repeat,
  Info,
  BarChart2,
  ArrowRightLeft,
};

function resolveIcon(name: string): LucideIcon {
  return ICON_MAP[name] || SettingsIcon;
}

// ---------------------------------------------------------------------------
// Tab definitions — 6 pages
// ---------------------------------------------------------------------------

const TABS: NavTab[] = [
  { id: 'header',      label: 'Header',  Icon: SlidersHorizontal },
  { id: 'sidebar',     label: 'Sidebar', Icon: PanelLeft         },
  { id: 'homepage',    label: 'Home',    Icon: Home               },
  { id: 'videopage',   label: 'Video',   Icon: PlayCircle         },
  { id: 'channelpage', label: 'Channel', Icon: User               },
  { id: 'shortspage',  label: 'Shorts',  Icon: Scissors           },
  { id: 'focus',       label: 'Focus',   Icon: Target             },
];

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

const App: React.FC = () => {
  const [settings, setSettings] = useState<Settings>(() => {
    try {
      const cached = localStorage.getItem('detube_settings');
      if (cached) return { ...DEFAULTS, ...JSON.parse(cached) };
    } catch { /* ignore */ }
    return DEFAULTS;
  });

  const [activeTab, setActiveTab] = useState<SettingCategory | 'focus' | 'settings'>(() => {
    try {
      const cached = localStorage.getItem('detube_active_tab');
      if (cached) return cached as SettingCategory | 'focus' | 'settings';
    } catch { /* ignore */ }
    return 'header';
  });

  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const cached = localStorage.getItem('detube_theme');
      if (cached) return cached as ThemeMode;
    } catch { /* ignore */ }
    return 'system';
  });

  const [browser, setBrowser] = useState<string>('chrome');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [focusConfig, setFocusConfig] = useState<FocusConfig>(FOCUS_DEFAULTS);
  const [productivityConfig, setProductivityConfig] = useState<ProductivityConfig>(PRODUCTIVITY_DEFAULTS);
  const [keywordInput, setKeywordInput] = useState<string>('');
  const [activeChannel, setActiveChannel] = useState<{ id: string; label: string } | null>(null);
  const [activePageUrl, setActivePageUrl] = useState<string>('');

  // ── Apply theme to <html> whenever it changes ──────────────
  useEffect(() => {
    if (theme === 'system') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);

  // ── Init ───────────────────────────────────────────────────
  useEffect(() => {
    DeTubeStorage.getSettings().then((loadedSettings) => {
      setSettings(loadedSettings);
      try {
        localStorage.setItem('detube_settings', JSON.stringify(loadedSettings));
      } catch { /* ignore */ }
    });

    DeTubeTheme.get().then((loadedTheme) => {
      setTheme(loadedTheme);
      try {
        localStorage.setItem('detube_theme', loadedTheme);
      } catch { /* ignore */ }
    });

    DeTubeFocus.getConfig().then(setFocusConfig);
    DeTubeFocus.onFocusChanged(setFocusConfig);
    DeTubeProductivity.getConfig().then(setProductivityConfig);
    DeTubeProductivity.onChanged(setProductivityConfig);
    DeTubeStorage.onChanged((changes) => {
      setSettings((prev) => {
        const next = { ...prev, ...changes } as Settings;
        try {
          localStorage.setItem('detube_settings', JSON.stringify(next));
        } catch { /* ignore */ }
        return next;
      });
    });

    // Detect the build-time browser from data-browser attribute
    const detectedBrowser = document.documentElement.getAttribute('data-browser') || 'chrome';
    setBrowser(detectedBrowser);

    // Query active tab to auto-switch to relevant category (desktop + mobile compatible)
    const handleActiveTab = (currentTab?: chrome.tabs.Tab) => {
      if (!currentTab?.id) return;
      const url = currentTab.url || '';
      setActivePageUrl(url);
      if (url.includes('youtube.com')) {
        // Auto-switch popup tab based on current YouTube page
        let targetTab: SettingCategory | null = null;
        if (url.includes('/shorts/')) {
          targetTab = 'shortspage';
        } else if (url.includes('/watch')) {
          targetTab = 'videopage';
        } else if (
          url.includes('/@') ||
          url.includes('/channel/') ||
          url.includes('/c/') ||
          url.includes('/user/')
        ) {
          targetTab = 'channelpage';
        } else {
          try {
            const path = new URL(url).pathname;
            if (path === '/' || path === '') targetTab = 'homepage';
          } catch { /* ignore */ }
        }

        if (targetTab) {
          setActiveTab(targetTab);
          try {
            localStorage.setItem('detube_active_tab', targetTab);
          } catch { /* ignore */ }
        }

        chrome.tabs.sendMessage(currentTab.id, { action: 'checkLogin' }, (response) => {
          if (chrome.runtime.lastError) return;
          if (response && typeof response.isLoggedIn === 'boolean') {
            setIsLoggedIn(response.isLoggedIn);
          }
        });

        chrome.tabs.sendMessage(currentTab.id, { action: 'getChannelInfo' }, (response) => {
          if (chrome.runtime.lastError) return;
          if (response?.channel) {
            setActiveChannel(response.channel);
          }
        });
      }
    };

    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs && tabs.length > 0) {
          handleActiveTab(tabs[0]);
        } else {
          // Mobile browser fallback: currentWindow might not be set
          chrome.tabs.query({ active: true }, (fallbackTabs) => {
            const tab = fallbackTabs?.find((t) => t.active) || fallbackTabs?.[0];
            handleActiveTab(tab);
          });
        }
      });
    }
  }, []);

  // ── Global Keyboard Shortcuts ──────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!settings.enabled) return;
      // Toggle search with "/" or "Cmd/Ctrl+K" when not focused on an input
      if (
        (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) &&
        document.activeElement?.tagName !== 'INPUT'
      ) {
        e.preventDefault();
        setIsSearching((prev) => !prev);
      } else if (e.key === 'Escape' && isSearching) {
        e.preventDefault();
        setIsSearching(false);
        setSearchQuery('');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearching, settings.enabled]);

  // ── Handlers ───────────────────────────────────────────────
  const handleSetEnabled = async (val: boolean) => {
    if (!val) {
      setIsSearching(false);
      setSearchQuery('');
    }
    const updated = { ...settings, enabled: val } as Settings;
    setSettings(updated);
    try {
      localStorage.setItem('detube_settings', JSON.stringify(updated));
    } catch { /* ignore */ }
    await DeTubeStorage.saveSettings({ enabled: val } as Partial<Settings>);
  };

  const handleThemeChange = async (newTheme: ThemeMode) => {
    setTheme(newTheme);
    try {
      localStorage.setItem('detube_theme', newTheme);
    } catch { /* ignore */ }
    await DeTubeTheme.save(newTheme);
  };

  const handleTabChange = (tab: SettingCategory | 'focus' | 'settings') => {
    if (isSearching) setIsSearching(false);
    setActiveTab(tab);
    try {
      localStorage.setItem('detube_active_tab', tab);
    } catch { /* ignore */ }
  };

  const handleToggle = async (key: string) => {
    if (key === 'enabled' && settings.enabled) {
      setIsSearching(false);
      setSearchQuery('');
    }
    const currentValue = (settings as Record<string, boolean>)[key];
    const newValue = !currentValue;
    const updated = { ...settings, [key]: newValue } as Settings;
    setSettings(updated);
    try {
      localStorage.setItem('detube_settings', JSON.stringify(updated));
    } catch { /* ignore */ }
    await DeTubeStorage.saveSettings({ [key]: newValue } as Partial<Settings>);
  };

  const handleResetDefaults = async () => {
    setSettings(DEFAULTS);
    try {
      localStorage.setItem('detube_settings', JSON.stringify(DEFAULTS));
    } catch { /* ignore */ }
    await DeTubeStorage.saveSettings(DEFAULTS);
  };

  const handleToggleSection = async (section: SettingSection, enableAll: boolean) => {
    const patch: Partial<Settings> = {};
    for (const def of SETTING_REGISTRY) {
      if (def.section === section && isVisibleForLogin(def)) {
        (patch as Record<string, boolean>)[def.key] = enableAll;
      }
    }
    const updated = { ...settings, ...patch } as Settings;
    setSettings(updated);
    try {
      localStorage.setItem('detube_settings', JSON.stringify(updated));
    } catch { /* ignore */ }
    await DeTubeStorage.saveSettings(patch);
  };

  const handleApplyPreset = async (rules: Record<string, boolean>) => {
    const next: Record<string, boolean> = { ...DEFAULTS, enabled: true };
    for (const k of ALL_SETTING_KEYS) {
      next[k] = !!rules[k];
    }
    const updated = next as Settings;
    setSettings(updated);
    try {
      localStorage.setItem('detube_settings', JSON.stringify(updated));
    } catch { /* ignore */ }
    await DeTubeStorage.saveSettings(updated);
  };

  const strictUnlockRequired = useMemo(() => {
    if (!settings.enabled || !focusConfig.strictMode) return false;
    if (focusConfig.blockingMode === 'timer' && focusConfig.timerEndTime && focusConfig.timerEndTime > Date.now()) {
      return true;
    }
    if (focusConfig.blockingMode === 'schedule' && focusConfig.scheduleEnabled) {
      return true;
    }
    return false;
  }, [settings.enabled, focusConfig]);

  // ── Active rule counts per tab category ────────────────────
  const activeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const setting of SETTING_REGISTRY) {
      if ((settings as Record<string, boolean>)[setting.key]) {
        counts[setting.category] = (counts[setting.category] || 0) + 1;
      }
    }
    return counts;
  }, [settings]);

  // ── Memoized settings for current tab ──────────────────────
  const currentSettings = useMemo(() => {
    if (activeTab === 'settings') return [];
    return SETTING_REGISTRY.filter((s) => s.category === activeTab);
  }, [activeTab]);

  const currentSections = useMemo(() => {
    if (activeTab === 'settings') return [];
    return getSectionsForCategory(activeTab as SettingCategory);
  }, [activeTab]);

  // ── Render helpers ─────────────────────────────────────────
  const isParentEnabled = (def: SettingDefinition): boolean => {
    if (!def.parentKey) return false;
    return !!(settings as Record<string, boolean>)[def.parentKey];
  };

  const isVisibleForLogin = (def: SettingDefinition): boolean => {
    if (!def.requiresLogin) return true;
    return isLoggedIn;
  };

  // ── Global Search Filter ───────────────────────────────────
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const query = searchQuery.toLowerCase().trim();
    return SETTING_REGISTRY.filter((s) => {
      if (!isVisibleForLogin(s)) return false;
      const labelMatch = s.label.toLowerCase().includes(query);
      const categoryName = (CATEGORY_LABELS[s.category] || s.category).toLowerCase();
      const categoryMatch = categoryName.includes(query) || s.category.toLowerCase().includes(query);
      const sectionMatch = (SECTION_TITLES[s.section] || '').toLowerCase().includes(query);
      return labelMatch || categoryMatch || sectionMatch;
    });
  }, [searchQuery, isLoggedIn]);

  const renderSection = (section: SettingSection, idx: number) => {
    const sectionSettings = currentSettings.filter((s) => s.section === section);
    if (sectionSettings.length === 0) return null;

    const topLevel = sectionSettings.filter((s) => !s.parentKey);
    const children = sectionSettings.filter((s) => !!s.parentKey);
    const visibleChildren = children.filter(isVisibleForLogin);

    // Calculate active count for this section
    const activeCount = sectionSettings.filter((s) => !!(settings as Record<string, boolean>)[s.key]).length;
    const totalCount = sectionSettings.length;

    return (
      <div
        key={section}
        className="mb-3 last:mb-0 animate-tab-enter"
        style={{ animationDelay: `${idx * 25}ms` }}
      >
        <SectionDivider
          title={SECTION_TITLES[section]}
          activeCount={activeCount}
          totalCount={totalCount}
          onToggleSection={(enableAll) => handleToggleSection(section, enableAll)}
        />

        {/* Grouped section container */}
        <div className="bg-[var(--dt-surface-raised)] border border-[var(--dt-border)] rounded-[var(--dt-radius)] overflow-hidden divide-y divide-[var(--dt-border)] shadow-sm">
          {topLevel.map((def) => {
            const itemChildren = visibleChildren.filter(
              (c) => c.parentKey === def.key && !isParentEnabled(c)
            );
            return (
              <React.Fragment key={def.key}>
                <SettingCard
                  label={def.label}
                  Icon={resolveIcon(def.icon)}
                  checked={!!(settings as Record<string, boolean>)[def.key]}
                  onToggle={() => handleToggle(def.key)}
                />
                {itemChildren.length > 0 && (
                  <div className="divide-y divide-[var(--dt-border)] bg-[var(--dt-surface-overlay)] animate-fade-in">
                    {itemChildren.map((childDef) => (
                      <SettingCard
                        key={childDef.key}
                        label={childDef.label}
                        Icon={resolveIcon(childDef.icon)}
                        checked={!!(settings as Record<string, boolean>)[childDef.key]}
                        onToggle={() => handleToggle(childDef.key)}
                        isChild
                      />
                    ))}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  };

  const openExternal = (url: string) => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url });
    } else {
      window.open(url, '_blank');
    }
  };

  const handleQuickBugReport = () => {
    const manifestVersion =
      typeof chrome !== 'undefined' && chrome.runtime?.getManifest
        ? chrome.runtime.getManifest().version
        : '3.6.0';
    const activeKeys = ALL_SETTING_KEYS.filter(
      (k) => (settings as Record<string, boolean>)[k]
    );
    const diagnostics = [
      `DeTube Version: v${manifestVersion}`,
      `Browser Target: ${browser}`,
      `Extension Enabled: ${settings.enabled ? 'Yes' : 'No'}`,
      `Active Toggles (${activeKeys.length}): ${activeKeys.length > 0 ? activeKeys.join(', ') : 'None'}`,
    ].join('\n');

    const params = new URLSearchParams({
      template: 'bug_report.yml',
      labels: 'bug',
      title: '[Bug]: ',
      browser,
      version: `v${manifestVersion}`,
      diagnostics,
    });
    openExternal(`https://github.com/THANSHEER/detube/issues/new?${params.toString()}`);
  };

  // ── Render ─────────────────────────────────────────────────
  return (
    <div className="dt-popup animate-popup-open">

      {/* Fixed slim header strip */}
      <div className="dt-header-area">
        <Header
          enabled={settings.enabled}
          onToggle={() => handleToggle('enabled')}
          isSearching={isSearching}
          strictUnlockRequired={strictUnlockRequired}
          onToggleSearch={() => {
            setIsSearching((prev) => {
              if (prev) setSearchQuery('');
              return !prev;
            });
          }}
        />
      </div>

      {/* Search Input Bar (when search is toggled open) */}
      {settings.enabled && isSearching && (
        <div className="dt-search-container">
          <div className="dt-search-input-wrap">
            <Search size={13} className="text-[var(--dt-text-muted)] shrink-0" strokeWidth={2} />
            <input
              type="text"
              placeholder={`Search ${ALL_SETTING_KEYS.length} settings... (e.g. comments, shorts)`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setIsSearching(false);
                  setSearchQuery('');
                }
              }}
              className="dt-search-input"
              autoFocus
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-0.5 rounded text-[var(--dt-text-muted)] hover:text-[var(--dt-text-primary)] cursor-pointer border-none bg-transparent"
                title="Clear search"
              >
                <X size={12} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setIsSearching(false);
                setSearchQuery('');
              }}
              className="dt-search-kbd cursor-pointer hover:bg-[var(--dt-surface-raised)] transition-colors border-none"
              title="Close search (ESC)"
            >
              ESC
            </button>
          </div>
        </div>
      )}

      {/* Middle: nav rail (left) + content (right) */}
      <div className="dt-main-area">
        {!settings.enabled ? (
          <div 
            className="flex-1 flex flex-col items-center justify-center p-6 text-center animate-fade-in select-none gap-3 cursor-pointer group active:scale-95 transition-transform duration-300 [transition-timing-function:var(--dt-spring)]"
            onClick={() => handleToggle('enabled')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); handleToggle('enabled'); }
            }}
          >
            <div className="w-12 h-12 rounded-full bg-[var(--dt-surface-raised)] border border-[var(--dt-border)] flex items-center justify-center text-[var(--dt-text-muted)] group-hover:text-[var(--dt-accent)] group-hover:border-[var(--dt-accent-border)] group-hover:bg-[var(--dt-accent-soft)] transition-all duration-300 [transition-timing-function:var(--dt-spring)] shadow-sm">
              <Power size={22} strokeWidth={1.7} className="animate-pulse-soft group-hover:animate-none" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-[13px] font-semibold text-[var(--dt-text-primary)] tracking-tight transition-colors duration-300">
                Extension is Disabled
              </h2>
              <p className="text-[11px] font-medium text-[var(--dt-text-muted)] max-w-[160px] leading-relaxed group-hover:text-[var(--dt-text-secondary)] transition-colors duration-300">
                Press anywhere to enable
              </p>
            </div>
          </div>
        ) : isSearching && searchQuery.trim() ? (
          /* Search results view */
          <main className="dt-body animate-tab-enter space-y-3">
            <div className="flex items-center justify-between px-1 mb-1">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--dt-text-secondary)]">
                Search Results
              </span>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--dt-surface-overlay)] text-[var(--dt-text-muted)]">
                {searchResults.length} {searchResults.length === 1 ? 'result' : 'results'}
              </span>
            </div>

            {searchResults.length === 0 ? (
              <div className="p-8 text-center bg-[var(--dt-surface-raised)] rounded-[var(--dt-radius)] border border-[var(--dt-border)] flex flex-col items-center gap-2">
                <Search size={20} className="text-[var(--dt-text-muted)] opacity-50" />
                <p className="text-[12px] font-medium text-[var(--dt-text-secondary)]">
                  No settings matching &ldquo;{searchQuery}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[11px] text-[var(--dt-accent)] font-semibold border-none bg-transparent cursor-pointer hover:underline"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="bg-[var(--dt-surface-raised)] border border-[var(--dt-border)] rounded-[var(--dt-radius)] overflow-hidden divide-y divide-[var(--dt-border)] shadow-sm">
                {searchResults.map((def) => (
                  <SettingCard
                    key={def.key}
                    label={def.label}
                    Icon={resolveIcon(def.icon)}
                    checked={!!(settings as Record<string, boolean>)[def.key]}
                    onToggle={() => handleToggle(def.key)}
                    categoryName={CATEGORY_LABELS[def.category] || def.category}
                  />
                ))}
              </div>
            )}
          </main>
        ) : (
          <>
            <NavRail
              tabs={TABS}
              activeTab={activeTab}
              onTabChange={handleTabChange}
              activeCounts={activeCounts}
            />

            {/* Content area: settings panel, focus panel, or settings list */}
            {activeTab === 'settings' ? (
              <SettingsPanel
                theme={theme}
                onThemeChange={handleThemeChange}
                browser={browser}
                onResetDefaults={handleResetDefaults}
                settings={settings}
                activePageUrl={activePageUrl}
                onImported={({ settings: importedSettings, theme: importedTheme }) => {
                  setSettings(importedSettings);
                  setTheme(importedTheme);
                  try {
                    localStorage.setItem('detube_settings', JSON.stringify(importedSettings));
                    localStorage.setItem('detube_theme', importedTheme);
                  } catch { /* ignore */ }
                }}
              />
            ) : activeTab === 'focus' ? (
              <div className="dt-focus-panel animate-tab-enter">
                <FocusPanel
                  onSetEnabled={handleSetEnabled}
                  settings={settings}
                  onApplyPreset={handleApplyPreset}
                  activeChannel={activeChannel}
                />
              </div>
            ) : (
              <main key={activeTab} className="dt-body animate-tab-enter space-y-3">
                {currentSections.map((sec, idx) => renderSection(sec, idx))}

                {/* Home tab: Intentional prompt + Title Keyword Filter */}
                {activeTab === 'homepage' && (
                  <div className="space-y-3">
                    {settings.intentionalHomeSearch && (
                      <div className="bg-[var(--dt-surface-raised)] border border-[var(--dt-border)] rounded-[var(--dt-radius)] p-2.5 space-y-1.5">
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--dt-text-muted)]">
                          Home Search Prompt
                        </label>
                        <input
                          type="text"
                          value={productivityConfig.intentionalPrompt}
                          placeholder="What are you here to learn?"
                          onChange={(e) => {
                            const val = e.target.value;
                            setProductivityConfig((p) => ({ ...p, intentionalPrompt: val }));
                            DeTubeProductivity.saveConfig({ intentionalPrompt: val });
                          }}
                          className="w-full px-2.5 py-1.5 text-[11px] rounded-[var(--dt-radius-sm)] bg-[var(--dt-surface)] border border-[var(--dt-border)] text-[var(--dt-text-primary)] outline-none focus:border-[var(--dt-accent)]"
                        />
                      </div>
                    )}

                    <div className="bg-[var(--dt-surface-raised)] border border-[var(--dt-border)] rounded-[var(--dt-radius)] p-2.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[var(--dt-text-primary)]">
                          Title Keyword Filter
                        </span>
                        <span className="text-[10px] text-[var(--dt-text-muted)]">
                          {productivityConfig.blockedKeywords.length} blocked
                        </span>
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const kw = keywordInput.trim().toLowerCase();
                          if (!kw) return;
                          const next = Array.from(new Set([...productivityConfig.blockedKeywords, kw]));
                          setProductivityConfig((p) => ({ ...p, blockedKeywords: next }));
                          DeTubeProductivity.saveConfig({ blockedKeywords: next });
                          setKeywordInput('');
                        }}
                        className="flex gap-1.5"
                      >
                        <input
                          type="text"
                          value={keywordInput}
                          onChange={(e) => setKeywordInput(e.target.value)}
                          placeholder="Add word (e.g. shorts, drama)"
                          className="flex-1 min-w-0 px-2.5 py-1 text-[11px] rounded-[var(--dt-radius-sm)] bg-[var(--dt-surface)] border border-[var(--dt-border)] text-[var(--dt-text-primary)] outline-none focus:border-[var(--dt-accent)]"
                        />
                        <button
                          type="submit"
                          className="px-2.5 py-1 text-[11px] font-semibold rounded-[var(--dt-radius-sm)] bg-[var(--dt-accent)] text-white border-none cursor-pointer"
                        >
                          Add
                        </button>
                      </form>
                      {productivityConfig.blockedKeywords.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {productivityConfig.blockedKeywords.map((kw) => (
                            <span
                              key={kw}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] rounded-full bg-[var(--dt-surface)] border border-[var(--dt-border)] text-[var(--dt-text-secondary)]"
                            >
                              {kw}
                              <button
                                type="button"
                                aria-label={`Remove ${kw}`}
                                onClick={() => {
                                  const next = productivityConfig.blockedKeywords.filter((k) => k !== kw);
                                  setProductivityConfig((p) => ({ ...p, blockedKeywords: next }));
                                  DeTubeProductivity.saveConfig({ blockedKeywords: next });
                                }}
                                className="text-[var(--dt-text-muted)] hover:text-[var(--dt-text-primary)] bg-transparent border-none p-0 cursor-pointer flex items-center"
                              >
                                <X size={10} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Video tab: Default Playback Speed */}
                {activeTab === 'videopage' && (
                  <div className="bg-[var(--dt-surface-raised)] border border-[var(--dt-border)] rounded-[var(--dt-radius)] p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[var(--dt-text-primary)]">
                        Default Playback Speed
                      </span>
                      <span className="text-[10px] text-[var(--dt-text-muted)]">
                        {productivityConfig.defaultPlaybackSpeed === 1
                          ? 'Default'
                          : `${productivityConfig.defaultPlaybackSpeed}×`}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {[1, 1.25, 1.5, 1.75, 2].map((speed) => {
                        const active = productivityConfig.defaultPlaybackSpeed === speed;
                        return (
                          <button
                            key={speed}
                            type="button"
                            onClick={() => {
                              setProductivityConfig((p) => ({ ...p, defaultPlaybackSpeed: speed }));
                              DeTubeProductivity.saveConfig({ defaultPlaybackSpeed: speed });
                            }}
                            className={[
                              'py-1 text-[10px] font-semibold rounded-[var(--dt-radius-sm)] border cursor-pointer transition-colors',
                              active
                                ? 'bg-[var(--dt-accent-soft)] border-[var(--dt-accent-border)] text-[var(--dt-accent)]'
                                : 'bg-[var(--dt-surface)] border-[var(--dt-border)] text-[var(--dt-text-secondary)] hover:border-[var(--dt-border-strong)]',
                            ].join(' ')}
                          >
                            {speed === 1 ? 'Off' : `${speed}×`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </main>
            )}
          </>
        )}
      </div>

      {/* Dedicated Footer — Support & Quick Bug Report */}
      <footer className="dt-footer-area">
        <button
          type="button"
          onClick={handleQuickBugReport}
          className="dt-footer-bug-btn"
          title="Report a bug on GitHub Issues"
        >
          <Bug size={11} strokeWidth={2} />
          <span>Report bug</span>
        </button>

        <button
          type="button"
          onClick={() => openExternal('https://buymeacoffee.com/thanshi26')}
          className="dt-footer-bmc-btn"
          aria-label="Buy me a coffee"
          title="Support DeTube on Buy Me a Coffee"
        >
          <BuyMeACoffee size={14} strokeWidth={2} />
          <span>Buy me a coffee</span>
          <ExternalLink size={10} strokeWidth={2.2} />
        </button>
      </footer>

    </div>
  );
};

export default App;
