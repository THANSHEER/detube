/**
 * DeTube Content Script
 *
 * Injected into YouTube pages. Reads settings from chrome.storage and toggles
 * CSS classes on <html> to hide/show elements via the companion detube.css.
 *
 * All setting definitions and CSS class mappings come from the centralized
 * config registry (../lib/config.ts). Storage API from ../lib/storage.ts.
 *
 * NOTE: Vite bundles all imports into a single content.js — no code splitting.
 */

import { SETTING_TO_CSS_CLASS } from '../lib/config';
import {
  Settings,
  DEFAULTS,
  DeTubeStorage,
  DeTubeFocus,
  DeTubeWhitelist,
  DeTubeProductivity,
  FOCUS_DEFAULTS,
  PRODUCTIVITY_DEFAULTS,
  getLocalDateString,
  normalizeChannelIdentifier,
  type FocusConfig,
  type ProductivityConfig,
} from '../lib/storage';

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

class DeTubeEngine {
  private settings: Settings = { ...DEFAULTS };
  private focusConfig: FocusConfig = { ...FOCUS_DEFAULTS };
  private productivityConfig: ProductivityConfig = { ...PRODUCTIVITY_DEFAULTS };
  private whitelist: string[] = [];
  private isApplying = false;
  private applyScheduled = false;
  private lockOverlayEl: HTMLElement | null = null;
  private intentionalSearchEl: HTMLElement | null = null;
  private lastWatchVideoId: string | null = null;

  constructor() {
    this.init().catch((err) => {
      console.error('❌ DeTube: Initialization failed:', err);
    });
  }

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  private async init(): Promise<void> {
    console.log('🕹️ DeTube: Initializing...');

    try {
      const [settings, focusConfig, whitelist, productivityConfig] = await Promise.all([
        DeTubeStorage.getSettings(),
        DeTubeFocus.getConfig(),
        DeTubeWhitelist.get(),
        DeTubeProductivity.getConfig(),
      ]);
      this.settings = settings;
      this.focusConfig = focusConfig;
      this.whitelist = whitelist;
      this.productivityConfig = productivityConfig;

      console.log('📊 DeTube: Settings loaded:', this.settings.enabled ? 'ON' : 'OFF');

      // Apply immediately (and check Shorts redirect / Daily Limit lock)
      this.applyAll();

      // Listen for settings changes from popup
      DeTubeStorage.onChanged((changes) => {
        console.log('⚡ DeTube: Settings changed:', changes);
        Object.assign(this.settings, changes);
        this.scheduleApply();
      });

      DeTubeFocus.onFocusChanged((config) => {
        this.focusConfig = config;
        this.scheduleApply();
      });

      DeTubeWhitelist.onChange((channels) => {
        this.whitelist = channels;
        this.scheduleApply();
      });

      DeTubeProductivity.onChanged((config) => {
        this.productivityConfig = config;
        this.lastWatchVideoId = null; // allow re-applying speed if changed
        this.scheduleApply();
      });

      // Watch for YouTube SPA navigation and DOM mutations
      this.observe();

      console.log('✅ DeTube: Ready');
    } catch (error) {
      console.error('❌ DeTube: Storage error:', error);
    }
  }

  // -------------------------------------------------------------------------
  // Channel Whitelist & Shorts Redirect Helpers
  // -------------------------------------------------------------------------

  public getCurrentChannelInfo(): { id: string; label: string } | null {
    const path = window.location.pathname;
    const handleMatch = path.match(/^\/(@[^/?#]+)/);
    if (handleMatch) {
      return { id: normalizeChannelIdentifier(handleMatch[1]), label: handleMatch[1] };
    }
    const channelMatch = path.match(/^\/channel\/([^/?#]+)/);
    if (channelMatch) {
      return { id: channelMatch[1], label: channelMatch[1] };
    }

    // On watch pages, inspect owner link in DOM
    const ownerLink = document.querySelector<HTMLAnchorElement>(
      'ytd-watch-metadata #channel-name a, ytd-video-owner-renderer a.yt-simple-endpoint[href^="/@"], ytd-video-owner-renderer a.yt-simple-endpoint[href^="/channel/"], .ytm-slim-owner-icon-and-title a'
    );
    if (ownerLink) {
      const href = ownerLink.getAttribute('href') || '';
      const hMatch = href.match(/^\/(@[^/?#]+)/);
      if (hMatch) {
        const name = ownerLink.textContent?.trim() || hMatch[1];
        return { id: normalizeChannelIdentifier(hMatch[1]), label: name };
      }
      const cMatch = href.match(/^\/channel\/([^/?#]+)/);
      if (cMatch) {
        const name = ownerLink.textContent?.trim() || cMatch[1];
        return { id: cMatch[1], label: name };
      }
    }
    return null;
  }

  private isWhitelistedPage(): boolean {
    if (this.whitelist.length === 0) return false;
    const info = this.getCurrentChannelInfo();
    if (!info) return false;
    return this.whitelist.includes(info.id);
  }

  private maybeRedirectShorts(): boolean {
    if (!this.settings.enabled || !this.settings.redirectShorts) return false;
    if (this.isWhitelistedPage()) return false;

    const match = window.location.pathname.match(/^\/shorts\/([^/?#]+)/);
    if (match?.[1]) {
      const targetUrl = `${window.location.origin}/watch?v=${encodeURIComponent(match[1])}`;
      window.location.replace(targetUrl);
      return true;
    }
    return false;
  }

  private maybeRedirectHome(): boolean {
    if (!this.settings.enabled || !this.settings.redirectHomeToSubs) return false;
    if (this.isWhitelistedPage()) return false;

    if (window.location.pathname === '/' || window.location.pathname === '') {
      window.location.replace(`${window.location.origin}/feed/subscriptions`);
      return true;
    }
    return false;
  }

  // -------------------------------------------------------------------------
  // Minimalist Home Search Bar ("Intentional Mode")
  // -------------------------------------------------------------------------

  private syncIntentionalSearch(): void {
    const isHome = window.location.pathname === '/' || window.location.pathname === '';
    const shouldShow =
      this.settings.enabled &&
      this.settings.hideHomeRecommendations &&
      this.settings.intentionalHomeSearch &&
      !this.settings.redirectHomeToSubs &&
      !this.isWhitelistedPage() &&
      isHome;

    if (!shouldShow) {
      if (this.intentionalSearchEl) {
        this.intentionalSearchEl.remove();
        this.intentionalSearchEl = null;
      }
      return;
    }

    const promptText =
      this.productivityConfig.intentionalPrompt.trim() || 'What are you here to learn?';

    if (this.intentionalSearchEl && document.documentElement.contains(this.intentionalSearchEl)) {
      const promptNode = this.intentionalSearchEl.querySelector<HTMLElement>('[data-dt-prompt]');
      if (promptNode && promptNode.textContent !== promptText) {
        promptNode.textContent = promptText;
      }
      return;
    }

    const container = document.createElement('div');
    container.id = 'detube-intentional-search';
    container.style.cssText = [
      'position:fixed',
      'top:50%',
      'left:50%',
      'transform:translate(-50%,-55%)',
      'z-index:2000',
      'width:min(520px,90vw)',
      'display:flex',
      'flex-direction:column',
      'align-items:center',
      'gap:14px',
      'padding:24px',
      'font-family:Roboto,Inter,system-ui,-apple-system,sans-serif',
    ].join(';');

    const prompt = document.createElement('p');
    prompt.setAttribute('data-dt-prompt', 'true');
    prompt.textContent = promptText;
    prompt.style.cssText = [
      'margin:0',
      'font-size:20px',
      'font-weight:600',
      'color:var(--yt-spec-text-primary, #f1f1f1)',
      'text-align:center',
      'letter-spacing:-0.01em',
    ].join(';');

    const form = document.createElement('form');
    form.style.cssText = 'width:100%;display:flex;gap:8px;';

    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Search YouTube intentionally...';
    input.setAttribute('aria-label', 'Search YouTube intentionally');
    input.style.cssText = [
      'flex:1',
      'height:44px',
      'padding:0 16px',
      'border-radius:22px',
      'border:1px solid var(--yt-spec-10-percent-layer, rgba(255,255,255,0.18))',
      'background:var(--yt-spec-raised-background, #181818)',
      'color:var(--yt-spec-text-primary, #f1f1f1)',
      'font-size:15px',
      'outline:none',
    ].join(';');

    const btn = document.createElement('button');
    btn.type = 'submit';
    btn.textContent = 'Search';
    btn.style.cssText = [
      'height:44px',
      'padding:0 20px',
      'border-radius:22px',
      'border:none',
      'background:#ff0000',
      'color:#ffffff',
      'font-size:14px',
      'font-weight:600',
      'cursor:pointer',
    ].join(';');

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      window.location.href = `${window.location.origin}/results?search_query=${encodeURIComponent(q)}`;
    });

    form.appendChild(input);
    form.appendChild(btn);
    container.appendChild(prompt);
    container.appendChild(form);

    const mountTarget = document.body || document.documentElement;
    mountTarget.appendChild(container);
    this.intentionalSearchEl = container;
  }

  // -------------------------------------------------------------------------
  // Title Keyword Filter
  // -------------------------------------------------------------------------

  private applyKeywordFilter(): void {
    const keywords = this.productivityConfig.blockedKeywords;
    const active = this.settings.enabled && !this.isWhitelistedPage() && keywords.length > 0;

    if (!active) {
      document.querySelectorAll('[data-dt-keyword-hidden="true"]').forEach((el) => {
        el.removeAttribute('data-dt-keyword-hidden');
      });
      return;
    }

    const cards = document.querySelectorAll<HTMLElement>(
      'ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, yt-lockup-view-model, ytm-video-with-context-renderer'
    );

    for (const card of cards) {
      const titleEl = card.querySelector(
        '#video-title, a#video-title-link, .yt-lockup-metadata-view-model__title, h3, h4'
      );
      const titleText = titleEl?.textContent?.toLowerCase() ?? '';
      const matched = titleText.length > 0 && keywords.some((kw) => titleText.includes(kw));
      if (matched) {
        if (card.getAttribute('data-dt-keyword-hidden') !== 'true') {
          card.setAttribute('data-dt-keyword-hidden', 'true');
        }
      } else if (card.hasAttribute('data-dt-keyword-hidden')) {
        card.removeAttribute('data-dt-keyword-hidden');
      }
    }
  }

  // -------------------------------------------------------------------------
  // Watch Page Conveniences (Force Theater Mode & Default Playback Speed)
  // -------------------------------------------------------------------------

  private applyWatchConveniences(): void {
    if (!this.settings.enabled || this.isWhitelistedPage()) return;
    if (window.location.pathname !== '/watch') {
      this.lastWatchVideoId = null;
      return;
    }

    const videoId = new URLSearchParams(window.location.search).get('v');
    if (!videoId || videoId === this.lastWatchVideoId) return;

    const flexy = document.querySelector('ytd-watch-flexy');
    const video = document.querySelector<HTMLVideoElement>('video.html5-main-video');

    if (this.settings.forceTheaterMode && flexy && !flexy.hasAttribute('theater')) {
      const sizeBtn = document.querySelector<HTMLButtonElement>('.ytp-size-button');
      if (sizeBtn) sizeBtn.click();
    }

    const targetSpeed = this.productivityConfig.defaultPlaybackSpeed;
    if (targetSpeed && targetSpeed !== 1 && video) {
      video.playbackRate = targetSpeed;
    }

    // Mark applied once the player/video element is present
    if (video || flexy) {
      this.lastWatchVideoId = videoId;
    }
  }

  // -------------------------------------------------------------------------
  // Daily Limit Lockout Overlay
  // -------------------------------------------------------------------------

  private isDailyLimitLocked(): boolean {
    if (!this.settings.enabled) return false;
    if (this.focusConfig.blockingMode !== 'daily-limit') return false;
    if (this.focusConfig.dailyLimitAction !== 'lock-youtube') return false;
    if (this.focusConfig.dailyLimitMinutes <= 0) return false;
    const today = getLocalDateString();
    const usedSec = this.focusConfig.dailyResetDate === today ? this.focusConfig.dailyUsedSeconds : 0;
    return usedSec >= this.focusConfig.dailyLimitMinutes * 60;
  }

  private syncLockOverlay(): void {
    const shouldLock = this.isDailyLimitLocked();
    if (!shouldLock) {
      if (this.lockOverlayEl) {
        this.lockOverlayEl.remove();
        this.lockOverlayEl = null;
      }
      return;
    }

    // Pause active playback when daily limit is reached
    document.querySelectorAll('video').forEach((v) => {
      if (!v.paused) {
        try { v.pause(); } catch { /* ignore */ }
      }
    });

    if (this.lockOverlayEl && document.documentElement.contains(this.lockOverlayEl)) {
      return;
    }

    const host = document.createElement('div');
    host.id = 'detube-daily-limit-overlay';
    host.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:2147483647',
      'background:rgba(10,10,12,0.96)',
      'backdrop-filter:blur(12px)',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'padding:24px',
      'font-family:Inter,system-ui,-apple-system,sans-serif',
      'color:#ffffff',
    ].join(';');

    const card = document.createElement('div');
    card.style.cssText = [
      'max-width:400px',
      'width:100%',
      'background:#1a1a1e',
      'border:1px solid rgba(255,255,255,0.1)',
      'border-radius:16px',
      'padding:28px 24px',
      'text-align:center',
      'box-shadow:0 20px 50px rgba(0,0,0,0.6)',
    ].join(';');

    const badge = document.createElement('div');
    badge.textContent = 'DeTube Focus';
    badge.style.cssText = [
      'display:inline-block',
      'font-size:11px',
      'font-weight:700',
      'letter-spacing:0.1em',
      'text-transform:uppercase',
      'color:#ff4d4d',
      'background:rgba(255,0,0,0.12)',
      'border:1px solid rgba(255,0,0,0.25)',
      'border-radius:999px',
      'padding:4px 10px',
      'margin-bottom:14px',
    ].join(';');

    const title = document.createElement('h1');
    title.textContent = 'Daily YouTube Limit Reached';
    title.style.cssText = 'font-size:20px;font-weight:700;margin:0 0 8px;color:#ffffff;';

    const desc = document.createElement('p');
    desc.textContent = `You have reached your ${this.focusConfig.dailyLimitMinutes}-minute daily YouTube allowance. Your limit resets at local midnight, or you can adjust it in the DeTube extension popup.`;
    desc.style.cssText = 'font-size:13px;line-height:1.55;color:#a1a1b5;margin:0;';

    card.appendChild(badge);
    card.appendChild(title);
    card.appendChild(desc);
    host.appendChild(card);
    document.documentElement.appendChild(host);
    this.lockOverlayEl = host;
  }

  // -------------------------------------------------------------------------
  // Class toggling — batched for performance
  // -------------------------------------------------------------------------

  /**
   * Schedule an apply on the next animation frame to coalesce rapid changes.
   */
  private scheduleApply(): void {
    if (this.applyScheduled) return;
    this.applyScheduled = true;
    requestAnimationFrame(() => {
      this.applyScheduled = false;
      this.applyAll();
    });
  }

  /**
   * Toggle all dt-* CSS classes on <html> based on current settings.
   */
  private applyAll(): void {
    if (this.isApplying) return;
    this.isApplying = true;

    try {
      this.syncLockOverlay();
      if (this.maybeRedirectShorts()) return;
      if (this.maybeRedirectHome()) return;
      this.syncIntentionalSearch();
      this.applyKeywordFilter();
      this.applyWatchConveniences();

      const html = document.documentElement;

      if (!this.settings.enabled || this.isWhitelistedPage()) {
        this.removeAllClasses();
        return;
      }

      // Batch: build list of classes to add/remove
      const toAdd: string[] = [];
      const toRemove: string[] = [];

      for (const [settingKey, cssClass] of Object.entries(SETTING_TO_CSS_CLASS)) {
        const value = (this.settings as Record<string, boolean>)[settingKey];
        if (value) {
          if (!html.classList.contains(cssClass)) {
            toAdd.push(cssClass);
          }
        } else {
          if (html.classList.contains(cssClass)) {
            toRemove.push(cssClass);
          }
        }
      }

      if (toRemove.length > 0) {
        html.classList.remove(...toRemove);
      }
      if (toAdd.length > 0) {
        html.classList.add(...toAdd);
      }

      if (toAdd.length > 0) {
        console.log(`🔄 DeTube: Applied ${toAdd.length} class(es)`);
      }
    } finally {
      this.isApplying = false;
    }
  }

  /**
   * Remove all dt-* classes (used when extension is disabled or channel whitelisted).
   */
  private removeAllClasses(): void {
    const html = document.documentElement;
    const dtClasses = Array.from(html.classList).filter((c) => c.startsWith('dt-'));
    if (dtClasses.length > 0) {
      html.classList.remove(...dtClasses);
      console.log('❌ DeTube: Disabled & classes removed');
    }
  }

  // -------------------------------------------------------------------------
  // Observation — SPA navigation + DOM changes
  // -------------------------------------------------------------------------

  private observe(): void {
    // 1. Watch for class attribute changes on <html> (YouTube may strip classes)
    const classObserver = new MutationObserver((mutations) => {
      if (!this.settings.enabled) return;

      for (const mutation of mutations) {
        if (mutation.type === 'attributes' && mutation.target === document.documentElement) {
          const hasDtClasses = Array.from(document.documentElement.classList).some((c) =>
            c.startsWith('dt-')
          );
          if (!hasDtClasses && !this.isWhitelistedPage()) {
            this.scheduleApply();
            break;
          }
        }
      }
    });

    classObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    // 2. Listen for YouTube SPA navigation events (Desktop & Mobile)
    const handleNavigation = () => {
      if (this.settings.enabled) {
        this.scheduleApply();
        // Watch page metadata renders slightly after navigation; re-check whitelist shortly after
        if (this.whitelist.length > 0) {
          window.setTimeout(() => this.scheduleApply(), 600);
        }
      }
    };

    window.addEventListener('yt-navigate-start', handleNavigation);
    window.addEventListener('yt-navigate-finish', handleNavigation);
    window.addEventListener('yt-page-data-updated', handleNavigation);
    window.addEventListener('popstate', handleNavigation);

    // 3. Re-run keyword filter when new feed/search cards stream into the DOM
    let feedTimer: number | null = null;
    const feedObserver = new MutationObserver(() => {
      if (!this.settings.enabled || this.productivityConfig.blockedKeywords.length === 0) return;
      if (feedTimer !== null) return;
      feedTimer = window.setTimeout(() => {
        feedTimer = null;
        this.applyKeywordFilter();
      }, 250);
    });
    if (document.body) {
      feedObserver.observe(document.body, { childList: true, subtree: true });
    } else {
      window.addEventListener('DOMContentLoaded', () => {
        if (document.body) {
          feedObserver.observe(document.body, { childList: true, subtree: true });
        }
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

const engine = new DeTubeEngine();

// ---------------------------------------------------------------------------
// Daily usage tracking — reports every 30s when page is visible
// Reports to background for daily-limit mode enforcement
// ---------------------------------------------------------------------------

window.setInterval(() => {
  if (document.hidden) return;
  if (document.getElementById('detube-daily-limit-overlay')) return;
  try {
    chrome.runtime.sendMessage({ action: 'addUsageTime', seconds: 30 }, () => {
      if (chrome.runtime.lastError) { /* background may be inactive — ignore */ }
    });
  } catch {
    // Extension context might be invalidated if updated/reloaded
  }
}, 30000);

// ---------------------------------------------------------------------------
// Message handler — popup queries login state & active channel info
// ---------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action === 'checkLogin') {
    const avatar = document.querySelector(
      '#avatar-btn, ytd-topbar-menu-button-renderer, .ytp-user-avatar, ytm-avatar-button, .ytm-profile-icon'
    );
    const signinPromo = document.querySelector(
      'ytd-guide-signin-promo-renderer, #signin-promo, .ytm-signin-promo-renderer'
    );
    const signinButton = document.querySelector(
      'a[aria-label*="Sign in" i], ytd-button-renderer:has(a[href*="login"]), .ytm-header-bar-signin-button'
    );

    const isLoggedIn = !!avatar && !signinPromo && !signinButton;

    sendResponse({ isLoggedIn, url: window.location.href });
  } else if (request.action === 'getChannelInfo') {
    sendResponse({ channel: engine.getCurrentChannelInfo() });
  }
});
