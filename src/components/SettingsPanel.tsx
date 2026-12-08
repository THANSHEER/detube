import React from 'react';
import {
  Sun, Moon, Monitor, ExternalLink, Heart, Star,
  Download, Upload, Bug, Copy, Check,
} from 'lucide-react';
import { Github, BuyMeACoffee } from './Icons';
import {
  exportDeTubeBundle,
  importDeTubeBundle,
  type ThemeMode,
  type Settings,
} from '../lib/storage';
import { ALL_SETTING_KEYS } from '../lib/config';

interface SettingsPanelProps {
  theme: ThemeMode;
  onThemeChange: (t: ThemeMode) => void;
  browser: string;
  onResetDefaults?: () => void;
  settings?: Settings;
  activePageUrl?: string;
  onImported?: (bundle: { settings: Settings; theme: ThemeMode }) => void;
}

const THEME_OPTIONS: { mode: ThemeMode; Icon: typeof Sun; label: string }[] = [
  { mode: 'light',  Icon: Sun,     label: 'Light'  },
  { mode: 'system', Icon: Monitor, label: 'System' },
  { mode: 'dark',   Icon: Moon,    label: 'Dark'   },
];

const BROWSER_DISPLAY_NAMES: Record<string, string> = {
  chrome:  'Google Chrome',
  firefox: 'Mozilla Firefox',
  edge:    'Microsoft Edge',
  safari:  'Apple Safari',
  opera:   'Opera',
};

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  theme,
  onThemeChange,
  browser,
  onResetDefaults,
  settings,
  activePageUrl,
  onImported,
}) => {
  const browserName = BROWSER_DISPLAY_NAMES[browser] || browser;
  const [confirmReset, setConfirmReset] = React.useState(false);

  // Backup / Import state
  const [exportStatus, setExportStatus] = React.useState<'idle' | 'copied'>('idle');
  const [showImport, setShowImport] = React.useState(false);
  const [importText, setImportText] = React.useState('');
  const [importError, setImportError] = React.useState('');
  const [importSuccess, setImportSuccess] = React.useState(false);

  // GitHub Bug Report form state
  const [showBugForm, setShowBugForm] = React.useState(false);
  const [bugCategory, setBugCategory] = React.useState('Element not hiding');
  const [bugTitle, setBugTitle] = React.useState('');
  const [bugDetails, setBugDetails] = React.useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = React.useState(true);
  const [copiedReport, setCopiedReport] = React.useState(false);

  const manifestVersion =
    typeof chrome !== 'undefined' && chrome.runtime?.getManifest
      ? chrome.runtime.getManifest().version
      : '3.6.0';

  const openLink = (url: string) => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url });
    } else {
      window.open(url, '_blank');
    }
  };

  const handleExport = async () => {
    const bundle = await exportDeTubeBundle();
    const json = JSON.stringify(bundle, null, 2);

    try {
      await navigator.clipboard.writeText(json);
      setExportStatus('copied');
      window.setTimeout(() => setExportStatus('idle'), 2000);
    } catch { /* ignore clipboard failure */ }

    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `detube-backup-v${manifestVersion}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch { /* ignore download failure in headless */ }
  };

  const handleApplyImport = async () => {
    setImportError('');
    try {
      const result = await importDeTubeBundle(importText);
      onImported?.({ settings: result.settings, theme: result.theme });
      setImportSuccess(true);
      setImportText('');
      window.setTimeout(() => {
        setImportSuccess(false);
        setShowImport(false);
      }, 1500);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid JSON backup');
    }
  };

  const buildDiagnosticsText = (): string => {
    if (!includeDiagnostics) return '';
    const activeKeys = settings
      ? ALL_SETTING_KEYS.filter((k) => (settings as Record<string, boolean>)[k])
      : [];
    let pagePath = 'N/A';
    if (activePageUrl) {
      try {
        const u = new URL(activePageUrl);
        pagePath = `${u.hostname}${u.pathname}`;
      } catch { /* ignore */ }
    }

    return [
      `DeTube Version: v${manifestVersion}`,
      `Browser Target: ${browserName} (${browser})`,
      `Extension Enabled: ${settings?.enabled ? 'Yes' : 'No'}`,
      `YouTube Page: ${pagePath}`,
      `Active Toggles (${activeKeys.length}): ${activeKeys.length > 0 ? activeKeys.join(', ') : 'None'}`,
    ].join('\n');
  };

  const buildBugReportMarkdown = (): string => {
    const lines = [
      `### Category`,
      bugCategory,
      ``,
      `### Description / Steps to Reproduce`,
      bugDetails.trim() || '_Describe what happened and what you expected..._',
    ];

    const diagnostics = buildDiagnosticsText();
    if (diagnostics) {
      lines.push(``, `### Diagnostics`, '```', diagnostics, '```');
    }
    return lines.join('\n');
  };

  const handleSubmitGitHubIssue = () => {
    const finalTitle = `[Bug]: ${bugTitle.trim() || `${bugCategory} issue`}`;
    const diagnostics = buildDiagnosticsText();
    const params = new URLSearchParams({
      template: 'bug_report.yml',
      labels: 'bug',
      title: finalTitle,
      category: bugCategory,
      description: bugDetails.trim(),
      browser: `${browserName} (${browser})`,
      version: `v${manifestVersion}`,
      diagnostics,
    });
    openLink(`https://github.com/THANSHEER/detube/issues/new?${params.toString()}`);
  };

  const handleCopyBugReport = async () => {
    const text = `# [${bugCategory}] ${bugTitle.trim() || 'Bug report'}\n\n${buildBugReportMarkdown()}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2000);
    } catch { /* ignore */ }
  };

  return (
    <div className="dt-settings-panel animate-tab-enter">


      {/* ── Appearance — single inline row ── */}
      <section className="flex items-center justify-between gap-3">
        <p className="dt-settings-section-title" style={{ marginBottom: 0 }}>Appearance</p>
        <div className="flex items-center border border-[var(--dt-border)] rounded-[8px] overflow-hidden bg-[var(--dt-surface-raised)] shrink-0 p-0.5 gap-0.5">
          {THEME_OPTIONS.map(({ mode, Icon, label }) => (
            <button
              key={mode}
              onClick={() => onThemeChange(mode)}
              title={label}
              aria-pressed={theme === mode}
              className={[
                'w-[28px] h-[24px] rounded-[6px] flex items-center justify-center border-none cursor-pointer outline-none',
                'transition-all duration-200 active:scale-90',
                'focus-visible:outline-2 focus-visible:outline-[var(--dt-accent)] focus-visible:outline-offset-[-2px]',
                theme === mode
                  ? 'text-white [background:var(--dt-gradient)] shadow-sm'
                  : 'bg-transparent text-[var(--dt-text-muted)] hover:text-[var(--dt-text-primary)] hover:bg-[var(--dt-surface-overlay)]',
              ].join(' ')}
            >
              <Icon size={12} strokeWidth={theme === mode ? 2.4 : 1.7} />
            </button>
          ))}
        </div>
      </section>

      {/* ── Browser ── */}
      <section>
        <p className="dt-settings-section-title">Browser</p>
        <div className="dt-browser-badge">
          <div className="dt-browser-badge-dot" />
          <span className="dt-browser-badge-name">{browserName}</span>
          <span className="dt-browser-badge-version">Active</span>
        </div>
      </section>

      {/* ── About ── */}
      <section>
        <p className="dt-settings-section-title">About</p>
        <div className="flex flex-col gap-1.5">
          <div className="dt-about-row">
            <span className="dt-about-label">DeTube</span>
            <span className="dt-about-value">
              v{manifestVersion}
            </span>
          </div>
          <div className="dt-about-row">
            <span className="dt-about-label">Website</span>
            <button
              className="dt-about-value flex items-center gap-1 hover:text-[var(--dt-accent)] transition-colors duration-150 cursor-pointer border-none bg-transparent p-0 active:scale-95"
              onClick={() => openLink('https://thansheer.github.io/detube/')}
            >
              Visit <ExternalLink size={9} />
            </button>
          </div>
          <div className="dt-about-row">
            <span className="dt-about-label">Source Code</span>
            <button
              className="dt-about-value flex items-center gap-1 hover:text-[var(--dt-accent)] transition-colors duration-150 cursor-pointer border-none bg-transparent p-0 active:scale-95"
              onClick={() => openLink('https://github.com/THANSHEER/detube')}
            >
              GitHub <Github size={9} />
            </button>
          </div>
        </div>
      </section>

      {/* ── Preferences / Backup & Reset ── */}
      <section>
        <p className="dt-settings-section-title">Preferences</p>
        <div className="flex flex-col gap-2">
          {/* Backup & Restore */}
          <div className="flex flex-col gap-2 p-2.5 rounded-[8px] bg-[var(--dt-surface-raised)] border border-[var(--dt-border)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-[12px] font-semibold text-[var(--dt-text-primary)]">Backup &amp; Restore</span>
                <span className="text-[10px] text-[var(--dt-text-muted)]">Export or import JSON settings</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleExport}
                  className="flex items-center gap-1 px-2 py-1 rounded-[6px] bg-[var(--dt-surface-overlay)] hover:bg-[var(--dt-accent-soft)] text-[var(--dt-text-primary)] hover:text-[var(--dt-accent)] border border-[var(--dt-border)] text-[10.5px] font-semibold cursor-pointer transition-colors"
                  title="Download & copy JSON backup"
                >
                  {exportStatus === 'copied' ? <Check size={10} /> : <Download size={10} />}
                  {exportStatus === 'copied' ? 'Saved' : 'Export'}
                </button>
                <button
                  type="button"
                  onClick={() => { setShowImport((v) => !v); setImportError(''); }}
                  className="flex items-center gap-1 px-2 py-1 rounded-[6px] bg-[var(--dt-surface-overlay)] hover:bg-[var(--dt-accent-soft)] text-[var(--dt-text-primary)] hover:text-[var(--dt-accent)] border border-[var(--dt-border)] text-[10.5px] font-semibold cursor-pointer transition-colors"
                >
                  <Upload size={10} />
                  Import
                </button>
              </div>
            </div>

            {showImport && (
              <div className="flex flex-col gap-1.5 pt-1 border-t border-[var(--dt-border)]">
                <textarea
                  rows={3}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="Paste exported DeTube JSON here..."
                  className="w-full p-2 rounded-[6px] bg-[var(--dt-surface-overlay)] border border-[var(--dt-border)] text-[10px] font-mono text-[var(--dt-text-primary)] placeholder:text-[var(--dt-text-muted)] outline-none focus:border-[var(--dt-accent)] resize-none"
                />
                {importError && (
                  <span className="text-[9.5px] text-red-400 font-medium">{importError}</span>
                )}
                {importSuccess && (
                  <span className="text-[9.5px] text-emerald-400 font-medium">Settings restored!</span>
                )}
                <button
                  type="button"
                  onClick={handleApplyImport}
                  disabled={!importText.trim()}
                  className="w-full py-1.5 rounded-[6px] [background:var(--dt-gradient)] text-white text-[10.5px] font-semibold border-none cursor-pointer disabled:opacity-40"
                >
                  Apply Backup
                </button>
              </div>
            )}
          </div>

          {onResetDefaults && (
            <div className="flex items-center justify-between p-2.5 rounded-[8px] bg-[var(--dt-surface-raised)] border border-[var(--dt-border)]">
              <div className="flex flex-col gap-0.5 min-w-0 pr-2">
                <span className="text-[12px] font-semibold text-[var(--dt-text-primary)]">Reset to Defaults</span>
                <span className="text-[10px] text-[var(--dt-text-muted)]">Restore all {ALL_SETTING_KEYS.length} distraction-free toggles</span>
              </div>
              <button
                onClick={() => {
                  if (confirmReset) {
                    onResetDefaults();
                    setConfirmReset(false);
                  } else {
                    setConfirmReset(true);
                    setTimeout(() => setConfirmReset(false), 3000);
                  }
                }}
                className={[
                  'px-2.5 py-1.5 rounded-[6px] text-[11px] font-semibold cursor-pointer transition-all duration-150 shrink-0 border outline-none active:scale-95',
                  confirmReset
                    ? 'bg-red-500 text-white border-red-600 animate-pulse'
                    : 'bg-[var(--dt-surface-overlay)] text-[var(--dt-text-secondary)] hover:text-red-400 hover:border-red-400/30 border-[var(--dt-border)]',
                ].join(' ')}
              >
                {confirmReset ? 'Confirm Reset?' : 'Reset'}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ── Support & Bug Reporting ── */}
      <section>
        <p className="dt-settings-section-title">Support &amp; Community</p>
        <div className="flex flex-col gap-2">
          {/* Report a Bug (GitHub Issues) */}
          <div className="flex flex-col gap-2 p-2.5 rounded-[8px] bg-[var(--dt-surface-raised)] border border-[var(--dt-border)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Bug size={14} className="text-[var(--dt-accent)] shrink-0" />
                <span className="text-[12px] text-[var(--dt-text-secondary)]">Found a bug?</span>
              </div>
              <button
                type="button"
                onClick={() => setShowBugForm((v) => !v)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[var(--dt-surface-overlay)] hover:bg-[var(--dt-accent-soft)] text-[var(--dt-text-primary)] hover:text-[var(--dt-accent)] border border-[var(--dt-border)] active:scale-95 transition-all duration-150 cursor-pointer text-[11px] font-medium shrink-0"
              >
                <Bug size={10} />
                {showBugForm ? 'Close' : 'Report Bug'}
              </button>
            </div>

            {showBugForm && (
              <div className="flex flex-col gap-2 pt-2 border-t border-[var(--dt-border)]">
                <select
                  value={bugCategory}
                  onChange={(e) => setBugCategory(e.target.value)}
                  aria-label="Bug category"
                  className="w-full px-2 py-1.5 rounded-[6px] bg-[var(--dt-surface-overlay)] border border-[var(--dt-border)] text-[11px] text-[var(--dt-text-primary)] outline-none focus:border-[var(--dt-accent)]"
                >
                  <option value="Element not hiding">Element not hiding</option>
                  <option value="Layout / UI issue">Layout / UI issue</option>
                  <option value="Focus / Timer">Focus / Timer</option>
                  <option value="Shorts redirect">Shorts redirect</option>
                  <option value="Other">Other</option>
                </select>
                <input
                  type="text"
                  value={bugTitle}
                  onChange={(e) => setBugTitle(e.target.value)}
                  placeholder="Short summary (e.g. Comments still visible)"
                  className="w-full px-2 py-1.5 rounded-[6px] bg-[var(--dt-surface-overlay)] border border-[var(--dt-border)] text-[11px] text-[var(--dt-text-primary)] placeholder:text-[var(--dt-text-muted)] outline-none focus:border-[var(--dt-accent)]"
                />
                <textarea
                  rows={3}
                  value={bugDetails}
                  onChange={(e) => setBugDetails(e.target.value)}
                  placeholder="Steps to reproduce &amp; expected behavior..."
                  className="w-full px-2 py-1.5 rounded-[6px] bg-[var(--dt-surface-overlay)] border border-[var(--dt-border)] text-[11px] text-[var(--dt-text-primary)] placeholder:text-[var(--dt-text-muted)] outline-none focus:border-[var(--dt-accent)] resize-none"
                />
                <label className="flex items-center gap-1.5 text-[10px] text-[var(--dt-text-secondary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeDiagnostics}
                    onChange={(e) => setIncludeDiagnostics(e.target.checked)}
                    className="accent-[var(--dt-accent)]"
                  />
                  Include browser, version &amp; active toggle names
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSubmitGitHubIssue}
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-[6px] [background:var(--dt-gradient)] text-white text-[11px] font-semibold border-none cursor-pointer shadow-sm active:scale-95 transition-transform"
                  >
                    <Github size={11} />
                    Open GitHub Issue
                    <ExternalLink size={9} />
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyBugReport}
                    title="Copy Markdown report"
                    className="flex items-center gap-1 py-1.5 px-2.5 rounded-[6px] bg-[var(--dt-surface-overlay)] text-[var(--dt-text-primary)] border border-[var(--dt-border)] text-[11px] font-medium cursor-pointer"
                  >
                    {copiedReport ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                    {copiedReport ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Star on GitHub */}
          <div className="flex items-center justify-between p-2.5 rounded-[8px] bg-[var(--dt-surface-raised)] border border-[var(--dt-border)] transition-transform duration-150 hover:-translate-y-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <Star size={14} className="text-amber-400 fill-amber-400 shrink-0" />
              <span className="text-[12px] text-[var(--dt-text-secondary)]">Star on GitHub</span>
            </div>
            <button
              className="flex items-center gap-1 px-3 py-1.5 rounded-[6px] bg-[var(--dt-surface-overlay)] hover:bg-[var(--dt-surface-hover)] text-[var(--dt-text-primary)] border border-[var(--dt-border)] active:scale-95 transition-all duration-150 cursor-pointer text-[11px] font-medium shrink-0"
              onClick={() => openLink('https://github.com/THANSHEER/detube')}
            >
              Star Repo <ExternalLink size={10} />
            </button>
          </div>

          {/* Buy Me a Coffee */}
          <div className="flex items-center justify-between p-2.5 rounded-[8px] bg-[var(--dt-surface-raised)] border border-[var(--dt-border)] transition-transform duration-150 hover:-translate-y-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <Heart size={14} className="text-red-500 animate-pulse shrink-0" />
              <span className="text-[12px] text-[var(--dt-text-secondary)]">Enjoy DeTube?</span>
            </div>
            <button
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#FF5F5F] text-[#ffffff] border border-[#000000] hover:brightness-95 active:scale-95 transition-all duration-150 cursor-pointer text-[11px] font-semibold shadow-sm shrink-0"
              onClick={() => openLink('https://buymeacoffee.com/thanshi26')}
            >
              <BuyMeACoffee size={13} cupColor="#FFDD00" />
              Buy me a coffee
              <ExternalLink size={10} />
            </button>
          </div>
        </div>
      </section>

    </div>
  );
};
