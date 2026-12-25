import { sendKey, REMOTE_KEYS, isShortsPage, getVideo } from './utils.js';
import { showNotification } from './notifications.js';
import {
  COMMENT_SELECTORS,
  DESCRIPTION_FALLBACK_SELECTOR,
  DESCRIPTION_STRUCTURAL_SELECTORS,
  DESCRIPTION_TEXT_SELECTOR,
  ENGAGEMENT_PANEL_SELECTOR,
  LIVE_CHAT_SELECTORS,
  OVERLAY_DIALOG_SELECTOR,
  PLAYER_CONTROLS_SELECTOR,
  SAVE_SELECTORS,
  WATCH_OVERLAY_SELECTOR
} from './yt-selectors.js';

const DEBUG = false;

let oledKeepAliveTimer = null;
let oledKeepAliveSubTimer = null;

function stopOledKeepAlive() {
  if (oledKeepAliveTimer) {
    clearInterval(oledKeepAliveTimer);
    oledKeepAliveTimer = null;
  }
  if (oledKeepAliveSubTimer) {
    clearTimeout(oledKeepAliveSubTimer);
    oledKeepAliveSubTimer = null;
  }
}

window.addEventListener('beforeunload', stopOledKeepAlive);

// Seek Burst Variables
let seekAccumulator = 0;
let pendingSeekOffset = 0;
let seekResetTimer = null;
let seekApplyTimer = null;
let activeSeekNotification = null;

let activePlayPauseNotification = null;
let playPauseNotificationTimer = null;

const cachedSelectors = {
  comments: null,
  description: null,
  save: null
};

function resolveCached(cacheKey, selectors) {
  const cached = cachedSelectors[cacheKey];
  if (cached) {
    const hit = document.querySelector(cached);
    if (hit) return hit;
  }
  for (let i = 0; i < selectors.length; i++) {
    const el = document.querySelector(selectors[i]);
    if (el) {
      cachedSelectors[cacheKey] = selectors[i];
      return el;
    }
  }
  return null;
}

function clearSeekBurst() {
  if (seekApplyTimer) {
    clearTimeout(seekApplyTimer);
    seekApplyTimer = null;
  }
  if (seekResetTimer) {
    clearTimeout(seekResetTimer);
    seekResetTimer = null;
  }
  seekAccumulator = 0;
  pendingSeekOffset = 0;
  activeSeekNotification = null;
}

window.addEventListener('ytng-page-update', (e) => {
  clearSeekBurst();
  if (e.detail.isWatch) {
    cachedSelectors.comments = null;
    cachedSelectors.description = null;
    cachedSelectors.save = null;
  }
});

const simulateBack = () => {
  if (DEBUG) console.log('[Shortcut] Simulating Back/Escape...');
  sendKey(REMOTE_KEYS.BACK);
};

const getEngagementPanel = () => document.querySelector(ENGAGEMENT_PANEL_SELECTOR);
const isEngagementPanelVisible = () => {
  const panel = getEngagementPanel();
  return !!(panel && window.getComputedStyle(panel).display !== 'none');
};

export async function skipChapter(direction = 'next') {
  if (isShortsPage()) return;
  const video = getVideo();
  if (!video || !video.duration) return;

  skipChapter.lastSrc = skipChapter.lastSrc || '';
  skipChapter.hasForced = skipChapter.hasForced || false;

  const currentSrc = video.src || window.location.href;
  let wasForcedNow = false;

  if (skipChapter.lastSrc !== currentSrc) {
    skipChapter.lastSrc = currentSrc;
    skipChapter.hasForced = false;
  }

  const getChapterEls = () => {
    const bar = document.querySelector('ytlr-multi-markers-player-bar-renderer [idomkey="progress-bar"]');
    if (!bar) return [];
    return bar.children;
  };

  let chapterEls = getChapterEls();

  if (chapterEls.length === 0 && !skipChapter.hasForced) {
    if (DEBUG) console.log('[Chapters] No chapters found. Forcing UI...');
    skipChapter.hasForced = true;
    wasForcedNow = true;
    showNotification('Loading chapters...');
    sendKey(REMOTE_KEYS.ENTER);
    await new Promise((resolve) => setTimeout(resolve, 500));
    chapterEls = getChapterEls();
  }

  if (chapterEls.length === 0) {
    showNotification('No chapters found');
    if (wasForcedNow) setTimeout(() => simulateBack(), 250);
    return;
  }

  const totalDuration = video.duration;
  const currentTime = video.currentTime;

  // Prefer exact chapter start times from the bar renderer's own data
  // (upstream 0.8.6 b2 #225; marker widths can be minutes off on long videos).
  const starts = [];
  const barRenderer = document.querySelector('ytlr-multi-markers-player-bar-renderer');
  const dataChapters =
    barRenderer &&
    barRenderer.__instance &&
    barRenderer.__instance.props &&
    barRenderer.__instance.props.data &&
    barRenderer.__instance.props.data.chapters;
  if (Array.isArray(dataChapters)) {
    for (let i = 0; i < dataChapters.length; i++) {
      const s = dataChapters[i] ? Number(dataChapters[i].start) : NaN;
      if (isFinite(s) && s >= 0) starts.push(s);
    }
  }

  // Fallback to marker widths when renderer data is absent.
  if (starts.length === 0) {
    let totalWidth = 0;
    const widths = [];
    for (let i = 0; i < chapterEls.length; i++) {
      const el = chapterEls[i];
      if (el.getAttribute('idomkey')?.startsWith('chapter-')) {
        const width = parseFloat(el.style.width || '0');
        totalWidth += width;
        widths.push(width);
      }
    }
    if (totalWidth === 0) return;
    let accumulatedWidth = 0;
    for (let i = 0; i < widths.length; i++) {
      starts.push((accumulatedWidth / totalWidth) * totalDuration);
      accumulatedWidth += widths[i];
    }
  }

  let targetTime = -1;
  let currentChapterStart = 0;
  let prevChapterStart = 0;

  for (let i = 0; i < starts.length; i++) {
    const startTimestamp = starts[i];

    if (direction === 'next') {
      if (startTimestamp > currentTime + 1) {
        targetTime = startTimestamp;
        break;
      }
    } else if (currentTime >= startTimestamp) {
      prevChapterStart = currentChapterStart;
      currentChapterStart = startTimestamp;
    } else {
      break;
    }
  }

  if (direction !== 'next') {
    if (currentTime - currentChapterStart > 3) targetTime = currentChapterStart;
    else targetTime = prevChapterStart;
  }

  if (targetTime !== -1 && targetTime < video.duration) {
    video.currentTime = targetTime;
    showNotification(direction === 'next' ? 'Next Chapter' : 'Previous Chapter');
    if (wasForcedNow) setTimeout(() => simulateBack(), 250);
  } else {
    showNotification(direction === 'next' ? 'No next chapter' : 'Start of video');
    if (wasForcedNow) setTimeout(() => simulateBack(), 250);
  }
}

export function performBurstSeek(seconds, video) {
  if (!video) video = getVideo();
  if (!video) return;

  if ((seekAccumulator > 0 && seconds < 0) || (seekAccumulator < 0 && seconds > 0)) {
    seekAccumulator = 0;
    pendingSeekOffset = 0;
  }

  seekAccumulator += seconds;
  pendingSeekOffset += seconds;

  if (seekResetTimer) clearTimeout(seekResetTimer);

  const directionSymbol = seekAccumulator > 0 ? '+' : '';
  const msg = `Skipped ${directionSymbol}${seekAccumulator}s`;

  if (activeSeekNotification) {
    activeSeekNotification.update(msg);
  } else {
    activeSeekNotification = showNotification(msg);
  }

  if (seekApplyTimer) clearTimeout(seekApplyTimer);

  seekApplyTimer = setTimeout(() => {
    seekApplyTimer = null;
    if (!video.isConnected) {
      pendingSeekOffset = 0;
      return;
    }
    if (pendingSeekOffset !== 0) {
      let target = video.currentTime + pendingSeekOffset;
      if (isFinite(video.duration) && video.duration >= 0) {
        target = Math.min(video.duration, Math.max(0, target));
      } else {
        target = Math.max(0, target);
      }
      video.currentTime = target;
      pendingSeekOffset = 0;
    }
  }, 200);

  seekResetTimer = setTimeout(() => {
    seekAccumulator = 0;
    pendingSeekOffset = 0;
    activeSeekNotification = null;
    seekResetTimer = null;
  }, 1200);
}

function triggerInternal(element, name) {
  if (!element) return false;
  let success = false;
  try {
    element.click();
    if (DEBUG) console.log(`[Shortcut] Standard click triggered for ${name}`);
    success = true;
  } catch (e) {
    console.warn(`[Shortcut] Standard click failed for ${name}:`, e);
  }

  const instance = element.__instance;
  if (instance && typeof instance.onSelect === 'function') {
    if (DEBUG) console.log(`[Shortcut] Also calling internal onSelect() for ${name}`);
    try {
      const mockEvent = {
        type: 'click',
        stopPropagation: () => {},
        preventDefault: () => {},
        target: element,
        currentTarget: element,
        bubbles: true,
        cancelable: true
      };
      instance.onSelect(mockEvent);
      success = true;
    } catch (e) {
      console.warn(`[Shortcut] Internal call failed for ${name}:`, e);
    }
  }
  return success;
}

export function toggleSubtitlesLogic(player) {
  let toggledViaApi = false;
  if (player) {
    if (typeof player.loadModule === 'function') player.loadModule('captions');
    if (typeof player.getOption === 'function' && typeof player.setOption === 'function') {
      try {
        const currentTrack = player.getOption('captions', 'track');
        const isEnabled = currentTrack && (currentTrack.languageCode || currentTrack.vssId);
        if (isEnabled) {
          player.setOption('captions', 'track', {});
          showNotification('Subtitles: OFF');
          toggledViaApi = true;
        } else {
          const trackList = player.getOption('captions', 'tracklist');
          const videoData = player.getVideoData ? player.getVideoData() : null;
          const targetTrack = (trackList && trackList[0]) || (videoData && videoData.captionTracks && videoData.captionTracks[0]);
          if (targetTrack) {
            player.setOption('captions', 'track', targetTrack);
            showNotification(`Subtitles: ON (${targetTrack.languageName || targetTrack.name || targetTrack.languageCode})`);
            toggledViaApi = true;
          }
        }
      } catch (e) {
        console.warn('[Shortcut] Subtitle API Error:', e);
      }
    }
  }
  if (!toggledViaApi) {
    const capsBtn = document.querySelector('ytlr-captions-button yt-button-container') || document.querySelector('ytlr-captions-button ytlr-button');
    if (capsBtn) {
      if (triggerInternal(capsBtn, 'Captions')) {
        setTimeout(() => {
          const isPressed = capsBtn.getAttribute('aria-pressed') === 'true';
          showNotification(isPressed ? 'Subtitles: ON' : 'Subtitles: OFF');
        }, 250);
        return;
      }
    }
    showNotification('Subtitles unavailable');
  }
}

export function toggleCommentsLogic() {
  const target = resolveCached('comments', COMMENT_SELECTORS);
  let commBtn = target ? target.closest('yt-button-container, ytlr-button') : null;
  let isLiveChat = false;

  if (!commBtn) {
    const chatTarget = document.querySelector(LIVE_CHAT_SELECTORS);
    if (chatTarget) {
      commBtn = chatTarget;
      isLiveChat = true;
    }
  }

  const isBtnActive = commBtn && (commBtn.getAttribute('aria-pressed') === 'true' || commBtn.getAttribute('aria-selected') === 'true');
  const isPanelVisible = isEngagementPanelVisible();

  if ((isBtnActive || isPanelVisible) && !isLiveChat) simulateBack();
  else if (triggerInternal(commBtn, isLiveChat ? 'Live Chat' : 'Comments')) {
    if (isLiveChat) {
      setTimeout(() => {
        const pressed = commBtn.getAttribute('aria-pressed') === 'true';
        showNotification(pressed ? 'Live Chat: ON' : 'Live Chat: OFF');
      }, 250);
    }
  } else {
    showNotification(isLiveChat ? 'Live Chat Unavailable' : 'Comments Unavailable');
  }
}

export function toggleDescriptionLogic() {
  let target = resolveCached('description', DESCRIPTION_STRUCTURAL_SELECTORS);

  if (!target) {
    const candidates = document.querySelectorAll(DESCRIPTION_TEXT_SELECTOR);
    for (let i = 0; i < candidates.length; i++) {
      if (candidates[i].textContent.trim() === 'Description') {
        target = candidates[i].closest('yt-button-container');
        break;
      }
    }
  }

  if (!target) {
    const genericTextBtn = document.querySelector(DESCRIPTION_FALLBACK_SELECTOR);
    if (genericTextBtn) {
      target = genericTextBtn.closest('yt-button-container');
      cachedSelectors.description = DESCRIPTION_FALLBACK_SELECTOR;
    }
  }

  const isDescActive = target && (target.getAttribute('aria-pressed') === 'true' || target.getAttribute('aria-selected') === 'true');
  const isPanelVisible = isEngagementPanelVisible();

  if (isDescActive || isPanelVisible) simulateBack();
  else if (triggerInternal(target, 'Description')) {
    setTimeout(() => {
      if (window.returnYouTubeDislike) {
        if (DEBUG) console.log('[Shortcut] Manually triggering RYD check for description panel...');
        window.returnYouTubeDislike.observeBodyForPanel();
      }
    }, 350);
  } else showNotification('Description Unavailable');
}

export function saveToPlaylistLogic() {
  const el = resolveCached('save', SAVE_SELECTORS);
  const target = el && el.tagName === 'YT-ICON' ? el.closest('yt-button-container') : el;
  const panel = document.querySelector(OVERLAY_DIALOG_SELECTOR);

  if (panel) simulateBack();
  else if (!triggerInternal(target, 'Save/Watch Later')) {
    showNotification('Save Button Unavailable');
  }
}

export function refreshPageLogic() {
  const commandPayload = {
    clickTrackingParams: '',
    signalServiceEndpoint: {
      signal: 'CLIENT_SIGNAL',
      actions: [
        {
          clickTrackingParams: '',
          signalAction: { signal: 'SOFT_RELOAD_PAGE' },
          commandMetadata: { webCommandMetadata: { clientAction: true } }
        }
      ]
    }
  };

  const appRoot = document.querySelector('ytlr-app') || document.body;
  if (DEBUG) console.log('[Shortcut] Triggering soft reload...');

  appRoot.dispatchEvent(
    new CustomEvent('innertube-command', {
      bubbles: true,
      cancelable: false,
      composed: true,
      detail: commandPayload
    })
  );
}

export function playPauseLogic(video, setDebounceTime) {
  const notify = (msg) => {
    if (activePlayPauseNotification) {
      activePlayPauseNotification.update(msg);
    } else {
      activePlayPauseNotification = showNotification(msg);
    }

    if (playPauseNotificationTimer) clearTimeout(playPauseNotificationTimer);
    playPauseNotificationTimer = setTimeout(() => {
      activePlayPauseNotification = null;
      playPauseNotificationTimer = null;
    }, 3000);
  };

  if (video.paused) {
    video.play();
    notify('Playing');
  } else {
    video.pause();
    notify('Paused');

    const controls = document.querySelector(PLAYER_CONTROLS_SELECTOR);
    const isControlsVisible = controls && controls.classList.contains('zylon-focus');

    if (!isControlsVisible && !isShortsPage()) {
      const watchOverlay = document.querySelector(WATCH_OVERLAY_SELECTOR);

      document.body.classList.add('ytng-hide-controls');
      if (watchOverlay) watchOverlay.style.opacity = '0';

      if (!isEngagementPanelVisible()) {
        if (typeof setDebounceTime === 'function') setDebounceTime(650);

        if (document.activeElement && typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }

        setTimeout(() => {
          const currentControls = document.querySelector(PLAYER_CONTROLS_SELECTOR);
          if (currentControls && currentControls.classList.contains('zylon-focus')) {
            sendKey(REMOTE_KEYS.BACK, document.activeElement);
          }
        }, 250);
      }

      setTimeout(() => {
        document.body.classList.remove('ytng-hide-controls');
        if (watchOverlay) watchOverlay.style.opacity = '';
      }, 750);
    }
  }
}

export function toggleOledOverlay(isPanelOpen, closePanel) {
  let overlay = document.getElementById('oled-black-overlay');
  if (overlay) {
    overlay.remove();
    stopOledKeepAlive();
    showNotification('OLED Mode Deactivated');
  } else {
    if (isPanelOpen) closePanel();
    overlay = document.createElement('div');
    overlay.id = 'oled-black-overlay';
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.background = '#000';
    overlay.style.zIndex = '9999';
    document.body.appendChild(overlay);

    stopOledKeepAlive();
    oledKeepAliveTimer = setInterval(() => {
      if (document.hidden) return;
      const target = document.activeElement || document.body;
      sendKey(REMOTE_KEYS.YELLOW, target);
      if (oledKeepAliveSubTimer) clearTimeout(oledKeepAliveSubTimer);
      oledKeepAliveSubTimer = setTimeout(() => {
        sendKey(REMOTE_KEYS.YELLOW_ALT, target);
        oledKeepAliveSubTimer = null;
      }, 250);
    }, 30 * 60 * 1000);
    showNotification('OLED Mode Activated');
  }
}
