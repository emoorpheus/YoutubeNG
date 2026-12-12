import { configRead, configWrite, configAddChangeListener } from './config.js';
import { COLOR_CODE_MAP, isWatchPage, isShortsPage, isSearchPage, SELECTORS, getVideo, SYNTHETIC_KEY_FLAG } from './utils.js';
import { showNotification } from './notifications.js';
import { stepSpeed, resetSpeed } from './playback-speed.js';
import { shortcutKeys, isOptionsPanelVisible, showOptionsPanel } from './ui-panel.js';
import {
  skipChapter,
  performBurstSeek,
  toggleSubtitlesLogic,
  toggleCommentsLogic,
  toggleDescriptionLogic,
  saveToPlaylistLogic,
  refreshPageLogic,
  playPauseLogic,
  toggleOledOverlay
} from './ui-actions.js';

let lastShortcutTime = 0;
let lastShortcutKey = -1;
let shortcutDebounceTime = 100;

const shortcutCache = {};

const ACTION_SCOPES = {
  config_menu: 'GLOBAL',
  oled_toggle: 'GLOBAL',
  refresh_page: 'NON_VIDEO',
  chapter_skip: 'VIDEO',
  chapter_skip_prev: 'VIDEO',
  seek_5_fwd: 'VIDEO',
  seek_5_back: 'VIDEO',
  seek_15_fwd: 'VIDEO',
  seek_15_back: 'VIDEO',
  play_pause: 'VIDEO',
  toggle_subs: 'VIDEO',
  toggle_comments: 'VIDEO',
  toggle_description: 'VIDEO',
  save_to_playlist: 'VIDEO',
  sb_skip_prev: 'VIDEO',
  sb_manual_skip: 'VIDEO',
  speed_up: 'VIDEO',
  speed_down: 'VIDEO',
  speed_reset: 'VIDEO'
};

const getKeyColor = (charCode) => COLOR_CODE_MAP.get(charCode) || null;

function updateShortcutCache(key) {
  shortcutCache[key] = configRead(`shortcut_key_${key}`);
}

function handleShortcutAction(action) {
  if (action === 'config_menu') {
    showOptionsPanel(!isOptionsPanelVisible());
    return;
  }

  if (action === 'oled_toggle') {
    toggleOledOverlay(isOptionsPanelVisible(), () => showOptionsPanel(false));
    return;
  }

  if (action === 'refresh_page') {
    if (isWatchPage() || isShortsPage()) {
      showNotification('Cannot refresh on player pages');
      return;
    }
    refreshPageLogic();
    return;
  }

  if (!isWatchPage() && !isShortsPage()) return;

  const video = getVideo();
  if (!video) return;

  switch (action) {
    case 'chapter_skip':
      skipChapter('next');
      break;
    case 'chapter_skip_prev':
      skipChapter('prev');
      break;
    case 'seek_5_fwd':
    case 'seek_15_fwd':
      performBurstSeek(5, video);
      break;
    case 'seek_5_back':
    case 'seek_15_back':
      performBurstSeek(-5, video);
      break;
    case 'play_pause':
      playPauseLogic(video, (ms) => {
        shortcutDebounceTime = ms;
      });
      break;
    case 'speed_up':
      stepSpeed(1);
      break;
    case 'speed_down':
      stepSpeed(-1);
      break;
    case 'speed_reset':
      resetSpeed();
      break;
    case 'toggle_subs':
      toggleSubtitlesLogic(
        document.getElementById(SELECTORS.PLAYER_ID) || document.querySelector('.html5-video-player')
      );
      break;
    case 'toggle_comments':
      toggleCommentsLogic();
      break;
    case 'toggle_description':
      toggleDescriptionLogic();
      break;
    case 'save_to_playlist':
      saveToPlaylistLogic();
      break;
    case 'sb_skip_prev':
      if (window.sponsorblock) {
        const success = window.sponsorblock.skipToPreviousSegment();
        if (!success) showNotification('No previous segment found');
      } else {
        showNotification('SponsorBlock not loaded');
      }
      break;
    case 'sb_manual_skip':
      try {
        if (window.sponsorblock) {
          const handled = window.sponsorblock.handleBlueButton();
          if (!handled) showNotification('No action available');
        } else showNotification('SponsorBlock not loaded');
      } catch (e) {
        showNotification('Error: ' + e.message);
      }
      break;
    default:
      console.warn(`[Shortcut] Unknown action: ${action}`);
  }
}

const eventHandler = (evt) => {
  if (evt.repeat || evt[SYNTHETIC_KEY_FLAG]) return;

  const code = evt.keyCode || evt.charCode;
  const keyColor = getKeyColor(code);

  if (!keyColor && (evt.target.tagName === 'INPUT' || evt.target.tagName === 'TEXTAREA')) {
    return true;
  }

  let keyName = keyColor;
  const isNumberKey = evt.type === 'keydown' && evt.keyCode >= 48 && evt.keyCode <= 57;

  if (isNumberKey) {
    if (isSearchPage()) return true;
    keyName = String(evt.keyCode - 48);
  }

  if (!keyName) return true;

  const action = shortcutCache[keyName];
  if (!action || action === 'none') return true;

  const isVideoPage = isWatchPage() || isShortsPage();
  const actionScope = ACTION_SCOPES[action] || 'VIDEO';

  if (actionScope === 'VIDEO' && !isVideoPage) return true;

  const isBurstAction =
    action === 'seek_5_fwd' ||
    action === 'seek_5_back' ||
    action === 'seek_15_fwd' ||
    action === 'seek_15_back';
  const now = Date.now();

  if (!isBurstAction && now - lastShortcutTime < shortcutDebounceTime && lastShortcutKey === keyName) {
    evt.preventDefault();
    evt.stopPropagation();
    return false;
  }

  if (isOptionsPanelVisible() && action !== 'config_menu') {
    evt.preventDefault();
    evt.stopPropagation();
    return false;
  }

  shortcutDebounceTime = 100;
  lastShortcutTime = now;
  lastShortcutKey = keyName;

  evt.preventDefault();
  evt.stopPropagation();
  handleShortcutAction(action);

  return false;
};

export function initShortcuts() {
  shortcutKeys.forEach((key) => {
    updateShortcutCache(key);
    configAddChangeListener(`shortcut_key_${key}`, () => updateShortcutCache(key));
  });

  const menuKeyExists = shortcutKeys.some((key) => shortcutCache[key] === 'config_menu');
  if (!menuKeyExists) {
    console.warn('[UI] No menu keybind found. Forcing Green button to Open Settings.');
    configWrite('shortcut_key_green', 'config_menu');
  }

  document.addEventListener('keydown', eventHandler, true);
}
