import React, { useEffect, useState, useCallback } from 'react';
import {
  Shield, Timer, CalendarClock, Gauge,
  Play, Square, Minus, Plus, ArrowRight,
  Lock, Sparkles, X, Check,
} from 'lucide-react';
import {
  DeTubeFocus,
  DeTubeWhitelist,
  getLocalDateString,
  type FocusConfig, type FocusStats, type BlockingMode, type Settings,
  FOCUS_DEFAULTS, STATS_DEFAULTS,
} from '../lib/storage';
import { FOCUS_PRESETS } from '../lib/config';

const DAYS_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const TIMER_PRESETS = [
  { label: '25m', value: 25 },
  { label: '45m', value: 45 },
  { label: '1h',  value: 60 },
  { label: '2h',  value: 120 },
];

const LIMIT_PRESETS = [
  { label: '30m', value: 30 },
  { label: '1h',  value: 60 },
  { label: '2h',  value: 120 },
  { label: '3h',  value: 180 },
];

const MODE_ITEMS: { id: BlockingMode; Icon: typeof Shield; label: string }[] = [
  { id: 'always',      Icon: Shield,        label: 'Always'   },
  { id: 'timer',       Icon: Timer,         label: 'Timer'    },
  { id: 'schedule',    Icon: CalendarClock, label: 'Schedule' },
  { id: 'daily-limit', Icon: Gauge,         label: 'Limit'    },
];

const STAT_COLORS = { today: '#ff6b6b', streak: '#fb923c', sessions: '#34d399', allTime: '#60a5fa' };


export interface FocusPanelProps {
  onSetEnabled: (val: boolean) => Promise<void>;
  settings: Settings;
  onApplyPreset: (rules: Record<string, boolean>) => Promise<void>;
  activeChannel: { id: string; label: string } | null;
}

function isScheduleActive(config: FocusConfig): boolean {
  if (!config.scheduleEnabled) return false;
  const now = new Date();
  const day = now.getDay();
  if (!config.scheduleDays || !config.scheduleDays.includes(day)) return false;
  if (!config.scheduleStartTime || !config.scheduleEndTime) return false;
  const [sh, sm] = config.scheduleStartTime.split(':').map(Number);
  const [eh, em] = config.scheduleEndTime.split(':').map(Number);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return false;
  const nowMins = now.getHours() * 60 + now.getMinutes();
  
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;
  
  if (startMins <= endMins) {
    return nowMins >= startMins && nowMins < endMins;
  } else {
    return nowMins >= startMins || nowMins < endMins;
  }
}

function formatTime(mins: number): string {
  if (mins === 0) return '0m';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h${m}m` : `${h}h`;
}

function fmtStepper(mins: number): string {
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (m === 0) return `${h} hr`;
  return `${h}h ${m}m`;
}

function stepUp(val: number, max = 1440): number {
  return Math.min(max, val + (val < 60 ? 5 : 15));
}

function stepDown(val: number, min = 5): number {
  return Math.max(min, val - (val <= 60 ? 5 : 15));
}

export const FocusPanel: React.FC<FocusPanelProps> = ({
  onSetEnabled,
  settings,
  onApplyPreset,
  activeChannel,
}) => {
  const [config, setConfig] = useState<FocusConfig>(FOCUS_DEFAULTS);
  const [stats,  setStats]  = useState<FocusStats>(STATS_DEFAULTS);
  const [whitelist, setWhitelist] = useState<string[]>([]);
  const [channelInput, setChannelInput] = useState('');
  const [appliedPresetId, setAppliedPresetId] = useState<string | null>(null);
  const [stopUnlockSec, setStopUnlockSec] = useState<number | null>(null);
  const [countdown,  setCountdown]  = useState('');
  const [elapsedPct, setElapsedPct] = useState(0);

  useEffect(() => {
    DeTubeFocus.getConfig().then(setConfig);
    DeTubeFocus.getStats().then(setStats);
    DeTubeWhitelist.get().then(setWhitelist);
    DeTubeFocus.onFocusChanged(setConfig);
    DeTubeFocus.onStatsChanged(setStats);
    DeTubeWhitelist.onChange(setWhitelist);
  }, []);

  useEffect(() => {
    if (stopUnlockSec === null) return;
    if (stopUnlockSec <= 0) {
      setStopUnlockSec(null);
      DeTubeFocus.saveConfig({ timerEndTime: null }).then(() => onSetEnabled(false));
      return;
    }
    const id = window.setTimeout(() => setStopUnlockSec((s) => (s !== null ? s - 1 : null)), 1000);
    return () => window.clearTimeout(id);
  }, [stopUnlockSec, onSetEnabled]);

  useEffect(() => {
    if (!config.timerEndTime) { setCountdown(''); setElapsedPct(0); return; }
    const totalMs = config.timerDurationMinutes * 60 * 1000;
    const tick = () => {
      const rem = (config.timerEndTime ?? 0) - Date.now();
      if (rem <= 0) { setCountdown('00:00'); setElapsedPct(100); return; }
      setElapsedPct(Math.min(100, ((totalMs - rem) / totalMs) * 100));
      const s  = Math.ceil(rem / 1000);
      const h  = Math.floor(s / 3600);
      const m  = Math.floor((s % 3600) / 60);
      const ss = s % 60;
      setCountdown(
        h > 0
          ? `${h}:${String(m).padStart(2,'0')}:${String(ss).padStart(2,'0')}`
          : `${String(m).padStart(2,'0')}:${String(ss).padStart(2,'0')}`
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [config.timerEndTime, config.timerDurationMinutes]);

  const patchConfig = useCallback((p: Partial<FocusConfig>) => DeTubeFocus.saveConfig(p), []);

  const handleModeChange = async (mode: BlockingMode) => {
    const patch: Partial<FocusConfig> = { blockingMode: mode };

    // Disable schedule if leaving schedule mode
    if (mode !== 'schedule' && config.scheduleEnabled) {
      patch.scheduleEnabled = false;
    }

    // Clear timer state if leaving timer mode
    if (mode !== 'timer' && config.timerEndTime) {
      patch.timerEndTime = null;
      // Only disable extension if a timer was ACTIVELY running
      const wasTimerRunning = config.timerEndTime > Date.now();
      if (wasTimerRunning) {
        await onSetEnabled(false);
      }
    }

    await patchConfig(patch);
  };

  const handleStartTimer = async () => {
    const minutes  = config.timerDurationMinutes;
    const endTime  = Date.now() + minutes * 60 * 1000;
    await patchConfig({ timerEndTime: endTime, timerDurationMinutes: minutes });
    await onSetEnabled(true);
    const s = await DeTubeFocus.getStats();
    await DeTubeFocus.saveStats({ sessionCount: s.sessionCount + 1 });
  };

  const handleStopTimer = async () => {
    if (config.strictMode) {
      setStopUnlockSec((prev) => (prev !== null ? null : 5));
      return;
    }
    await patchConfig({ timerEndTime: null });
    await onSetEnabled(false);
  };

  const handleAddWhitelist = async (raw?: string) => {
    const val = (raw ?? channelInput).trim();
    if (!val) return;
    const next = await DeTubeWhitelist.add(val);
    setWhitelist(next);
    if (!raw) setChannelInput('');
  };

  const handleRemoveWhitelist = async (channel: string) => {
    const next = await DeTubeWhitelist.remove(channel);
    setWhitelist(next);
  };

  const handleSelectPreset = async (presetId: string, rules: Record<string, boolean>) => {
    await onApplyPreset(rules);
    setAppliedPresetId(presetId);
    window.setTimeout(() => setAppliedPresetId((cur) => (cur === presetId ? null : cur)), 2000);
  };

  const handleToggleDay = async (day: number) => {
    const days = config.scheduleDays.includes(day)
      ? config.scheduleDays.filter((d) => d !== day)
      : [...config.scheduleDays, day].sort((a, b) => a - b);
    await patchConfig({ scheduleDays: days });
  };

  const handleToggleSchedule = async () => {
    const next = !config.scheduleEnabled;
    await patchConfig({ scheduleEnabled: next });
    await onSetEnabled(next ? isScheduleActive({ ...config, scheduleEnabled: true }) : false);
  };

  const today    = getLocalDateString();
  const usedSec  = config.dailyResetDate === today ? config.dailyUsedSeconds : 0;
  const usedMin  = Math.floor(usedSec / 60);
  const leftMin  = Math.max(0, config.dailyLimitMinutes - usedMin);
  const usagePct = Math.min(100, (usedSec / (config.dailyLimitMinutes * 60)) * 100);
  const isRunning = !!config.timerEndTime && Date.now() < config.timerEndTime;

  const dur = config.timerDurationMinutes;
  const timerLabel = dur < 60 ? `${dur}m` : dur % 60 === 0 ? `${dur/60}h` : `${Math.floor(dur/60)}h${dur%60}m`;

  const isBlockingActive =
    config.blockingMode === 'always' ||
    (config.blockingMode === 'timer' && isRunning) ||
    (config.blockingMode === 'schedule' && config.scheduleEnabled && isScheduleActive(config)) ||
    (config.blockingMode === 'daily-limit' && config.dailyLimitMinutes > 0 && usedMin >= config.dailyLimitMinutes);

  const modeLabels: Record<BlockingMode, string> = {
    always: 'Always On', timer: 'Focus Timer', schedule: 'Schedule', 'daily-limit': 'Daily Limit',
  };
  const statusLabel = isBlockingActive ? 'Blocking Active' : 'Not Blocking';
  const statusSub   = isBlockingActive ? modeLabels[config.blockingMode] : 'Choose a mode below to start';


  return (
    <>
      {/* ── Status Hero ──────────────────────────────────────────── */}
      <div className={`dt-status-hero${isBlockingActive ? ' active' : ''}`}>
        <div className={`dt-status-dot${isBlockingActive ? ' on' : ''}`} />
        <div className="dt-status-text-group">
          <p className="dt-status-text">{statusLabel}</p>
          <p className="dt-status-sub">{statusSub}</p>
        </div>
        {config.blockingMode === 'timer' && isRunning && countdown && (
          <span className="dt-status-countdown-badge">{countdown}</span>
        )}
      </div>

      {/* ── Blocking Mode — tab strip ────────────────────────────── */}
      <section>
        <p className="dt-settings-section-title">Blocking Mode</p>
        <div className="dt-mode-tabs">
          {MODE_ITEMS.map(({ id, Icon, label }) => {
            const active = config.blockingMode === id;
            return (
              <button
                key={id}
                onClick={() => handleModeChange(id)}
                className={`dt-mode-tab${active ? ' active' : ''}`}
              >
                <Icon size={14} strokeWidth={active ? 2.4 : 1.8} />
                <span className="dt-mode-tab-label">{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ── Always On ────────────────────────────────────────────── */}
      {config.blockingMode === 'always' && (
        <section className="animate-tab-enter">
          <div className="dt-panel-card">
            {/* Icon + title row */}
            <div className="dt-always-info">
              <div className="dt-always-info-icon">
                <Shield size={18} strokeWidth={2.2} />
              </div>
              <div>
                <p className="dt-always-info-title">Always Blocking</p>
                <p className="dt-always-info-sub">All pages · No schedule needed</p>
              </div>
            </div>
            <div className="dt-panel-sep" />
            {/* Description row */}
            <p className="dt-always-block-desc">
              YouTube is fully blocked everywhere, all the time. No timer or schedule required.
            </p>
            <div className="dt-panel-sep" />
            {/* Status bar */}
            <div className="dt-always-status-bar">
              <div className="dt-always-pulse" />
              Active · No configuration needed
            </div>
          </div>
        </section>
      )}

      {/* ── Focus Timer ──────────────────────────────────────────── */}
      {config.blockingMode === 'timer' && (
        <section className="animate-tab-enter">
          {isRunning ? (
            /* Running state — progress bar + countdown + stop */
            <div className="dt-timer-running-card">
              <div className="dt-timer-bar">
                <div className="dt-timer-bar-fill" style={{ width: `${elapsedPct}%` }} />
              </div>
              <div className="dt-timer-countdown-body">
                <p className="dt-timer-countdown-label">Time Remaining</p>
                <p className="dt-timer-countdown-num">{countdown}</p>
              </div>
              <div className="dt-panel-sep" />
              <button onClick={handleStopTimer} className="dt-panel-btn dt-panel-btn-danger">
                <Square size={11} strokeWidth={2.5} />
                {stopUnlockSec !== null ? `Unlocking in ${stopUnlockSec}s (Cancel)` : 'Stop Session'}
              </button>
            </div>
          ) : (
            /* Idle state — stepper + presets + start */
            <div className="dt-panel-card">
              <div className="dt-timer-stepper">
                <button
                  className="dt-timer-stepper-btn"
                  onClick={() => patchConfig({ timerDurationMinutes: stepDown(config.timerDurationMinutes) })}
                  disabled={config.timerDurationMinutes <= 5}
                >
                  <Minus size={13} strokeWidth={2.5} />
                </button>
                <div className="dt-timer-stepper-center">
                  <span className="dt-timer-stepper-num">{fmtStepper(config.timerDurationMinutes)}</span>
                </div>
                <button
                  className="dt-timer-stepper-btn"
                  onClick={() => patchConfig({ timerDurationMinutes: stepUp(config.timerDurationMinutes) })}
                  disabled={config.timerDurationMinutes >= 480}
                >
                  <Plus size={13} strokeWidth={2.5} />
                </button>
              </div>
              <div className="dt-panel-sep" />
              <div className="dt-preset-row">
                {TIMER_PRESETS.map(({ label, value }) => (
                  <button
                    key={value}
                    onClick={() => patchConfig({ timerDurationMinutes: value })}
                    className={`dt-preset-chip${config.timerDurationMinutes === value ? ' active' : ''}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="dt-panel-sep" />
              <button onClick={handleStartTimer} className="dt-panel-btn dt-panel-btn-primary">
                <Play size={11} strokeWidth={2.5} /> Start {timerLabel} Session
              </button>
            </div>
          )}
        </section>
      )}

      {/* ── Schedule ─────────────────────────────────────────────── */}
      {config.blockingMode === 'schedule' && (
        <section className="animate-tab-enter">
          <div className="dt-panel-card">
            {/* Day picker */}
            <div className="dt-sched-days">
              {DAYS_LABELS.map((label, i) => (
                <button
                  key={i}
                  onClick={() => handleToggleDay(i)}
                  className={`dt-day-chip${config.scheduleDays.includes(i) ? ' active' : ''}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="dt-panel-sep" />
            {/* Time window */}
            <div className="dt-sched-time">
              <div className="dt-sched-time-field">
                <span className="dt-sched-time-label">From</span>
                <input
                  type="time"
                  value={config.scheduleStartTime}
                  onChange={(e) => patchConfig({ scheduleStartTime: e.target.value })}
                  className="dt-sched-time-input"
                />
              </div>
              <ArrowRight size={13} className="dt-sched-time-arrow" strokeWidth={1.8} />
              <div className="dt-sched-time-field" style={{ alignItems: 'flex-end' }}>
                <span className="dt-sched-time-label">To</span>
                <input
                  type="time"
                  value={config.scheduleEndTime}
                  onChange={(e) => patchConfig({ scheduleEndTime: e.target.value })}
                  className="dt-sched-time-input"
                  style={{ textAlign: 'right' }}
                />
              </div>
            </div>
            <div className="dt-panel-sep" />
            {/* Enable button */}
            <button
              onClick={handleToggleSchedule}
              className={`dt-panel-btn${config.scheduleEnabled ? ' dt-panel-btn-active' : ' dt-panel-btn-primary'}`}
            >
              <span className={`dt-btn-dot${config.scheduleEnabled ? ' on' : ''}`} />
              {config.scheduleEnabled ? 'Schedule Active' : 'Enable Schedule'}
            </button>
          </div>
        </section>
      )}

      {/* ── Daily Limit ───────────────────────────────────────────── */}
      {config.blockingMode === 'daily-limit' && (
        <section className="animate-tab-enter">
          <div className="dt-panel-card">
            {/* Limit setter row */}
            <div className="dt-limit-row">
              <span className="dt-limit-row-label">Set Limit</span>
              <div className="dt-inline-stepper">
                <button
                  className="dt-inline-stepper-btn"
                  onClick={() => patchConfig({ dailyLimitMinutes: stepDown(config.dailyLimitMinutes) })}
                  disabled={config.dailyLimitMinutes <= 5}
                >
                  <Minus size={11} strokeWidth={2.5} />
                </button>
                <span className="dt-inline-stepper-val">{fmtStepper(config.dailyLimitMinutes)}</span>
                <button
                  className="dt-inline-stepper-btn"
                  onClick={() => patchConfig({ dailyLimitMinutes: stepUp(config.dailyLimitMinutes) })}
                  disabled={config.dailyLimitMinutes >= 1440}
                >
                  <Plus size={11} strokeWidth={2.5} />
                </button>
              </div>
            </div>
            <div className="dt-panel-sep" />
            {/* Quick presets */}
            <div className="dt-preset-row">
              {LIMIT_PRESETS.map(({ label, value }) => (
                <button
                  key={value}
                  onClick={() => patchConfig({ dailyLimitMinutes: value })}
                  className={`dt-preset-chip${config.dailyLimitMinutes === value ? ' active' : ''}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="dt-panel-sep" />
            {/* Usage — thin progress bar + 3-col stats */}
            <div className="dt-limit-progress">
              <div className="dt-limit-progress-fill" style={{ width: `${usagePct}%` }} />
            </div>
            <div className="dt-usage-stat-row">
              <div className="dt-usage-stat-item">
                <span className="dt-usage-stat-val" style={{ color: '#fb923c' }}>{formatTime(usedMin)}</span>
                <span className="dt-usage-stat-label">Used</span>
              </div>
              <div className="dt-usage-stat-item">
                <span className="dt-usage-stat-val" style={{ color: '#34d399' }}>{formatTime(leftMin)}</span>
                <span className="dt-usage-stat-label">Left</span>
              </div>
              <div className="dt-usage-stat-item">
                <span className="dt-usage-stat-val" style={{ color: 'var(--dt-text-secondary)' }}>
                  {Math.round(usagePct)}%
                </span>
                <span className="dt-usage-stat-label">Usage</span>
              </div>
            </div>
            <div className="dt-panel-sep" />
            {/* Action when limit reached */}
            <div className="flex items-center justify-between px-[13px] py-[11px] gap-2.5">
              <span className="dt-limit-row-label">On Limit Hit</span>
              <div className="flex items-center border border-[var(--dt-border)] rounded-[7px] overflow-hidden bg-[var(--dt-surface-overlay)] p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => patchConfig({ dailyLimitAction: 'lock-youtube' })}
                  className={`px-2 py-1 rounded-[5px] text-[10px] font-semibold border-none cursor-pointer transition-colors ${
                    config.dailyLimitAction === 'lock-youtube'
                      ? 'bg-[var(--dt-accent)] text-white'
                      : 'bg-transparent text-[var(--dt-text-muted)] hover:text-[var(--dt-text-primary)]'
                  }`}
                >
                  Lock YT
                </button>
                <button
                  type="button"
                  onClick={() => patchConfig({ dailyLimitAction: 'disable-extension' })}
                  className={`px-2 py-1 rounded-[5px] text-[10px] font-semibold border-none cursor-pointer transition-colors ${
                    config.dailyLimitAction === 'disable-extension'
                      ? 'bg-[var(--dt-accent)] text-white'
                      : 'bg-transparent text-[var(--dt-text-muted)] hover:text-[var(--dt-text-primary)]'
                  }`}
                >
                  Pause
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── Strict Focus Lock ────────────────────────────────────── */}
      <section>
        <div className="dt-panel-card">
          <div className="flex items-center justify-between px-3 py-2.5 gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Lock size={13} className="text-[var(--dt-accent)] shrink-0" />
              <div className="flex flex-col min-w-0">
                <span className="text-[11.5px] font-semibold text-[var(--dt-text-primary)] leading-tight">
                  Strict Focus Lock
                </span>
                <span className="text-[9.5px] text-[var(--dt-text-muted)] leading-tight">
                  5s wait before disabling Timer/Schedule
                </span>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.strictMode}
              onClick={() => patchConfig({ strictMode: !config.strictMode })}
              className={`relative w-8 h-[18px] rounded-full border-none cursor-pointer transition-colors shrink-0 ${
                config.strictMode ? 'bg-[var(--dt-toggle-on)]' : 'bg-[var(--dt-toggle-off)]'
              }`}
            >
              <span
                className={`block w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${
                  config.strictMode ? 'translate-x-[16px]' : 'translate-x-[2px]'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* ── Quick Presets ────────────────────────────────────────── */}
      <section>
        <div className="flex items-center gap-1.5 mb-1.5">
          <Sparkles size={11} className="text-[var(--dt-accent)]" />
          <p className="dt-settings-section-title" style={{ marginBottom: 0 }}>Quick Presets</p>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {FOCUS_PRESETS.map((preset) => {
            const isMatching = Object.entries(preset.rules).every(
              ([k, v]) => (settings as Record<string, boolean>)[k] === v
            );
            const justApplied = appliedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id, preset.rules)}
                title={preset.description}
                className={[
                  'flex flex-col items-start gap-0.5 p-2 rounded-[9px] border text-left cursor-pointer transition-all active:scale-95',
                  justApplied || isMatching
                    ? 'bg-[var(--dt-accent-soft)] border-[var(--dt-accent-border)]'
                    : 'bg-[var(--dt-surface-raised)] border-[var(--dt-border)] hover:border-[var(--dt-border-strong)]',
                ].join(' ')}
              >
                <div className="flex items-center justify-between w-full gap-1">
                  <span className="text-[11px] font-semibold text-[var(--dt-text-primary)] truncate">
                    {preset.label}
                  </span>
                  {(justApplied || isMatching) && (
                    <Check size={11} className="text-[var(--dt-accent)] shrink-0" />
                  )}
                </div>
                <span className="text-[9px] text-[var(--dt-text-muted)] leading-tight line-clamp-1">
                  {Object.keys(preset.rules).length} rules
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ── Channel Whitelist ────────────────────────────────────── */}
      <section>
        <p className="dt-settings-section-title">Channel Whitelist</p>
        <div className="dt-panel-card p-2.5 flex flex-col gap-2">
          {activeChannel && !whitelist.includes(activeChannel.id) && (
            <button
              type="button"
              onClick={() => handleAddWhitelist(activeChannel.id)}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-[7px] bg-[var(--dt-accent-soft)] border border-[var(--dt-accent-border)] text-[var(--dt-accent)] text-[10.5px] font-semibold cursor-pointer hover:opacity-90 transition-opacity"
            >
              <Plus size={11} /> Whitelist {activeChannel.label}
            </button>
          )}
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={channelInput}
              onChange={(e) => setChannelInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddWhitelist();
                }
              }}
              placeholder="@channel or youtube.com/@..."
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-[7px] bg-[var(--dt-surface-overlay)] border border-[var(--dt-border)] text-[11px] text-[var(--dt-text-primary)] placeholder:text-[var(--dt-text-muted)] outline-none focus:border-[var(--dt-accent)]"
            />
            <button
              type="button"
              onClick={() => handleAddWhitelist()}
              className="px-2.5 py-1.5 rounded-[7px] bg-[var(--dt-surface-overlay)] hover:bg-[var(--dt-accent-soft)] text-[var(--dt-text-primary)] hover:text-[var(--dt-accent)] border border-[var(--dt-border)] text-[11px] font-semibold cursor-pointer transition-colors shrink-0"
            >
              Add
            </button>
          </div>
          {whitelist.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {whitelist.map((ch) => (
                <span
                  key={ch}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--dt-surface-overlay)] border border-[var(--dt-border)] text-[10px] font-medium text-[var(--dt-text-secondary)] max-w-full"
                >
                  <span className="truncate">{ch}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveWhitelist(ch)}
                    aria-label={`Remove ${ch}`}
                    className="border-none bg-transparent text-[var(--dt-text-muted)] hover:text-[var(--dt-accent)] cursor-pointer p-0 flex items-center"
                  >
                    <X size={10} />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[9.5px] text-[var(--dt-text-muted)]">
              DeTube pauses hiding on whitelisted channels.
            </p>
          )}
        </div>
      </section>

      {/* ── Focus Stats ──────────────────────────────────────────── */}
      <section>
        <p className="dt-settings-section-title">Focus Stats</p>
        <div className="dt-stats-row">
          <div className="dt-stat-cell dt-stat-tint-red">
            <p className="dt-stat-cell-value" style={{ color: STAT_COLORS.today }}>
              {formatTime(stats.focusMinutesToday)}
            </p>
            <p className="dt-stat-cell-label">Today</p>
          </div>
          <div className="dt-stat-cell dt-stat-tint-orange">
            <p className="dt-stat-cell-value" style={{ color: STAT_COLORS.streak }}>
              {stats.streak}
            </p>
            <p className="dt-stat-cell-label">Streak</p>
          </div>
          <div className="dt-stat-cell dt-stat-tint-green">
            <p className="dt-stat-cell-value" style={{ color: STAT_COLORS.sessions }}>
              {stats.sessionCount}
            </p>
            <p className="dt-stat-cell-label">Sessions</p>
          </div>
          <div className="dt-stat-cell dt-stat-tint-blue">
            <p className="dt-stat-cell-value" style={{ color: STAT_COLORS.allTime }}>
              {formatTime(stats.focusMinutesTotal)}
            </p>
            <p className="dt-stat-cell-label">All Time</p>
          </div>
        </div>
      </section>
    </>
  );
};
