import { t } from './i18n/index.js';

const CONFIG_KEY = 'ytng-configuration';

export const segmentTypes = {
  sponsor: { color: '#00d400', opacity: '0.7', name: 'sponsored' },
  intro: { color: '#00ffff', opacity: '0.7', name: 'intro' },
  outro: { color: '#0202ed', opacity: '0.7', name: 'outro' },
  interaction: { color: '#cc00ff', opacity: '0.7', name: 'interaction reminder' },
  selfpromo: { color: '#ffff00', opacity: '0.7', name: 'self-promotion' },
  musicofftopic: { color: '#ff9900', opacity: '0.7', name: 'non-music part' },
  preview: { color: '#008fd6', opacity: '0.7', name: 'recap or preview' },
  poi_highlight: { color: '#ff1684', opacity: '0.8', name: 'poi_highlight' },
  filler: { color: '#7300ff', opacity: '0.7', name: 'tangents/jokes' },
  hook: { color: '#395699', opacity: '0.7', name: 'hook/greetings' }
};

/**
 * YouTube ships two wordmarks and swaps between them based on the account's
 * Premium status. Both are the same asset family, so switching is a matter of
 * pointing at the other file and matching its intrinsic width - see
 * applyLogoStyle() in ui.js.
 */
export const logoStyles = {
  default: 'Default',
  premium: 'Premium',
  hidden: 'Hidden'
};

/**
 * Max Thumbnail Quality strategy.
 *
 * 'safe'    - only ever emit a derivative already known to exist, so a tile can
 *             never land on a 404. Upgrades past that arrive once verified.
 * 'eager'   - go straight to maxresdefault. Sharpest first paint, but videos
 *             with no maxres show a grey box until the correction lands.
 */
export const thumbnailQualityModes = {
  safe: 'Original',
  eager: 'Fast'
};

/** DeArrow title formatting, in the extension's order (src/dearrow, upstream 0.8.5 b2 #200). */
export const dearrowTitleFormats = {
  disable: 'Disabled',
  title_case: 'Title Case',
  sentence_case: 'Sentence case',
  lower_case: 'lower case',
  first_letter_uppercase: 'First letter uppercase',
  capitalize_words: 'Capitalize Words'
};

/**
 * What DeArrow shows for a video nobody submitted a thumbnail for. 'random', the
 * extension's default, is a frame the DeArrow thumbnail server renders on demand
 * (YouTube's start frame stands in until it has); start, middle and end are
 * YouTube's own auto-generated frames (hq1, hq2, hq3).
 */
export const dearrowThumbnailFallbacks = {
  random: 'Random frame',
  start: 'Start frame',
  middle: 'Middle frame',
  end: 'End frame',
  // Not 'Original' as upstream: that text is already Thumbnail Strategy's 'safe'.
  original: 'Original thumbnail',
  blank: 'Blank'
};

// The DeArrow extension title-cases by default only when the browser is in English.
const isEnglishUI = typeof navigator !== 'undefined' && /^en\b/i.test(navigator.language || '');

/** Display Time in UI (watch.js): no clock, the time, or the date and time (upstream 0.8.5 b2, #203). */
export const clockModes = {
  off: 'Off',
  time: 'Time',
  datetime: 'Date + Time'
};

/**
 * Black screen over a paused video (pause-screensaver.js): seconds without
 * input before it appears. Number keys sort first, so 'off' ends the cycle.
 */
export const pauseScreensaverDelays = {
  30: '30 s',
  60: '1 min',
  120: '2 min',
  300: '5 min',
  off: 'Off'
};

export const shortcutActions = {
  none: 'None',
  refresh_page: 'Refresh Page',
  chapter_skip: 'Skip to Next Chapter',
  chapter_skip_prev: 'Skip to Previous Chapter',
  sb_skip_prev: 'Skip to Last SponsorBlock Segment',
  seek_5_fwd: 'Fast Forward (Burst)',
  seek_5_back: 'Rewind (Burst)',
  play_pause: 'Play/Pause',
  toggle_subs: 'Toggle Subtitles',
  toggle_comments: 'Toggle Comments',
  toggle_description: 'Toggle Description',
  save_to_playlist: 'Save / Watch Later',
  oled_toggle: 'Toggle OLED Black Overlay',
  sb_manual_skip: 'Manual Skip / Jump to Highlight',
  config_menu: 'Open/Close Settings',
  speed_up: 'Playback Speed +',
  speed_down: 'Playback Speed -',
  speed_reset: 'Playback Speed Reset (1x)'
};


export const sbModes = {
  auto_skip: 'Auto Skip',
  manual_skip: 'Manual Skip',
  seek_bar: 'Show in Seek Bar',
  disable: 'Disable'
};

export const sbModesHighlight = {
  auto_skip: 'Auto Skip to Start',
  ask: 'Ask when video loads',
  seek_bar: 'Show in Seek Bar',
  disable: 'Disable'
};

export const forcePreviewModes = {
  disabled: 'Disabled',
  force_on: 'Force On',
  force_off: 'Force Off'
};

/**
 * Force Video Codec.
 *
 * 'auto' leaves the player and the server to negotiate, which is what the app
 * has always done. Everything else narrows what the player will accept - see
 * force-codec.js. 'no_av1' is kept separate from 'vp9' because opting out of
 * AV1 (issue #143) should not also cost a set its AVC fallback.
 */
export const videoCodecModes = {
  auto: 'Auto',
  av1: 'AV1',
  vp9: 'VP9',
  avc: 'AVC (H.264)',
  hevc: 'HEVC (H.265)',
  no_av1: 'Avoid AV1'
};

const configOptions = new Map([
  ['uiLanguage', { default: 'auto', desc: 'Interface language' }],
  ['enableAdBlock', { default: true, desc: 'Ad Blocking' }],
  ['enableTrackingBlock', { default: false, desc: 'Reduce Telemetry & Tracking' }],
  ['enableReturnYouTubeDislike', { default: true, desc: 'Return YouTube Dislike' }],
  ['enableDeArrow', { default: false, desc: 'DeArrow' }],
  ['dearrowCrowdTitles', { default: true, desc: 'Crowdsourced titles' }],
  // Every title shown, crowdsourced or YouTube's own.
  ['dearrowTitleFormatting', { default: isEnglishUI ? 'title_case' : 'disable', desc: 'Title formatting' }],
  ['dearrowCleanEmojis', { default: true, desc: 'Remove emojis and fancy text' }],
  ['dearrowCrowdThumbnails', { default: true, desc: 'Crowdsourced thumbnails' }],
  ['dearrowThumbnailFallback', { default: 'random', desc: 'Without a crowdsourced thumbnail' }],
  ['dearrowShowBadge', { default: true, desc: 'Show the DeArrow logo on crowdsourced titles/thumbnails' }],
  ['upgradeThumbnails', { default: false, desc: 'Max Thumbnail Quality' }],
  ['thumbnailQualityMode', { default: 'safe', desc: 'Thumbnail Strategy' }],
  ['removeGlobalShorts', { default: false, desc: 'Remove Shorts (Global)' }],
  ['removeLiveVideos', { default: false, desc: 'Remove Live Videos (Global)' }],
  ['removeTopLiveGames', { default: false, desc: 'Remove Top Live Games' }],
  ['removeMostRelevant', { default: false, desc: 'Remove "Most Relevant" Shelf' }],
  ['enableSponsorBlock', { default: true, desc: 'SponsorBlock' }],
  ['enableMutedSegments', { default: false, desc: 'Allow segments that mute audio' }],
  ['skipSegmentsOnce', { default: false, desc: 'Skip Segments Once' }],
  ['sbFullVideoLabel', { default: false, desc: 'Show an icon when a video is entirely an advertisement' }],
  ['sbShowTimeWithSkips', { default: false, desc: 'Show time with skips removed' }],
  ['sbMode_sponsor', { default: 'auto_skip', desc: 'Sponsor' }],
  ['sbMode_intro', { default: 'auto_skip', desc: 'Intermission/Intro' }],
  ['sbMode_outro', { default: 'auto_skip', desc: 'Endcards/Credits' }],
  ['sbMode_interaction', { default: 'auto_skip', desc: 'Interaction Reminder' }],
  ['sbMode_selfpromo', { default: 'auto_skip', desc: 'Self Promotion' }],
  ['sbMode_musicofftopic', { default: 'auto_skip', desc: 'Non-Music Section' }],
  ['sbMode_preview', { default: 'seek_bar', desc: 'Preview/Recap' }],
  ['sbMode_filler', { default: 'seek_bar', desc: 'Filler/Tangents' }],
  ['sbMode_hook', { default: 'seek_bar', desc: 'Hook/Greetings' }],
  ['sbMode_highlight', { default: 'seek_bar', desc: 'Highlight' }],
  ['hideEndcards', { default: false, desc: 'Hide Endcards' }],
  ['enableAutoLogin', { default: true, desc: 'Bypass Nag Screens' }],
  ['logoStyle', { default: 'default', desc: 'YouTube Logo' }],
  ['showWatch', {
    default: 'off',
    desc: 'Display Time in UI',
    // Up to pre-release04 a checkbox: true was the time alone.
    upgrade: (value) => (value === true ? 'time' : value === false ? 'off' : value)
  }],
  ['enableOledCareMode', { default: false, desc: 'OLED-Care Mode (True Black UI)' }],
  ['pauseScreensaver', { default: '60', desc: 'Screensaver on pause' }],
  ['videoShelfOpacity', { default: 100, desc: 'Video shelf opacity' }],
  ['fixMultilineTitles', { default: true, desc: 'Fix Multiline Titles' }],
  ['removeBlackBorders', { default: false, desc: 'New Liquid Glass UI' }],
  ['forcePreviews', { default: 'disabled', desc: 'Force Previews' }],
  ['clearPreviewCover', { default: true, desc: 'Fix Black Tile Previews' }],
  ['enableLegacyEmojiFix', { default: true, desc: 'Emoji + Characters Fix' }],
  ['hideGuestSignInPrompts', { default: false, desc: 'Guest Mode: Hide Sign-in Buttons' }],
  ['forceHighResVideo', { default: false, desc: 'Force Max Quality' }],
  ['forceVideoCodec', { default: 'auto', desc: 'Force Video Codec' }],
  ['enablePlaybackSpeed', { default: true, desc: 'Playback Speed Control' }],
  ['disableNotifications', { default: false, desc: 'Disable Notifications' }],
  // Not shown in the panel: set once the first-launch card (welcome.js) is dismissed.
  ['firstRunHintShown', { default: false, desc: 'First-launch hint shown' }]
]);

// Migrate legacy seek_15_* shortcut keys (which actually seek 5s per press).
const upgradeShortcutValue = (v) =>
  v === 'seek_15_fwd' ? 'seek_5_fwd' : v === 'seek_15_back' ? 'seek_5_back' : v;

// Register shortcut keys 0-9
for (let i = 0; i < 10; i++) {
  configOptions.set(`shortcut_key_${i}`, {
    default: i === 5 ? 'chapter_skip' : 'none',
    desc: `Key ${i} Action`,
    upgrade: upgradeShortcutValue
  });
}

// Register shortcut keys Red, Green, Blue
const COLOR_ACTIONS = { red: 'Red Button Action', green: 'Green Button Action', blue: 'Blue Button Action' };
['red', 'green', 'blue'].forEach(color => {
    let def = 'none';
    if (color === 'red') def = 'oled_toggle';
    if (color === 'green') def = 'config_menu';
    if (color === 'blue') def = 'sb_manual_skip';
    configOptions.set(`shortcut_key_${color}`, {
      default: def,
      desc: COLOR_ACTIONS[color],
      upgrade: upgradeShortcutValue
    });
});

for (const [key, value] of Object.entries(segmentTypes)) {
  configOptions.set(`${key}Color`, { default: value.color, desc: `Color for ${value.name}` });
}

const defaultConfig = {};
for (const [k, v] of configOptions) { defaultConfig[k] = v.default; }

const changeListeners = new Map();

const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

function isValidConfigValue(key, val, option) {
  if (typeof option.default === 'boolean') return typeof val === 'boolean';
  if (key === 'videoShelfOpacity') return typeof val === 'number' && isFinite(val) && val >= 0 && val <= 100;
  if (key === 'uiLanguage') return typeof val === 'string' && /^(?:auto|[a-z]{2,3}(?:-[a-z0-9]{2,8})*)$/.test(val);
  if (key === 'dearrowTitleFormatting') return typeof val === 'string' && has(dearrowTitleFormats, val);
  if (key === 'dearrowThumbnailFallback') return typeof val === 'string' && has(dearrowThumbnailFallbacks, val);
  if (key === 'thumbnailQualityMode') return typeof val === 'string' && has(thumbnailQualityModes, val);
  if (key === 'logoStyle') return typeof val === 'string' && has(logoStyles, val);
  if (key === 'showWatch') return typeof val === 'string' && has(clockModes, val);
  if (key === 'forcePreviews') return typeof val === 'string' && has(forcePreviewModes, val);
  if (key === 'forceVideoCodec') return typeof val === 'string' && has(videoCodecModes, val);
  if (key === 'pauseScreensaver') return val === 'off' || (typeof val === 'string' && /^[1-9]\d*$/.test(val));
  if (key === 'sbMode_highlight') return typeof val === 'string' && has(sbModesHighlight, val);
  if (key.indexOf('sbMode_') === 0) return typeof val === 'string' && has(sbModes, val);
  if (key.indexOf('shortcut_key_') === 0) return typeof val === 'string' && has(shortcutActions, val);
  if (key.slice(-5) === 'Color') return typeof val === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(val.trim());
  return typeof val === typeof option.default;
}

function loadStoredConfig() {
  let storage;
  try { storage = window.localStorage.getItem(CONFIG_KEY); } catch { return null; }
  if (storage === null) return null;
  let stored;
  try { stored = JSON.parse(storage); } catch { return null; }
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return null;
  // An option's `upgrade` turns a value an older build stored into today's form.
  const validated = {};
  for (const [key, option] of configOptions) {
    if (!has(stored, key)) continue;
    const val = option.upgrade ? option.upgrade(stored[key]) : stored[key];
    if (isValidConfigValue(key, val, option)) validated[key] = val;
  }
  return validated;
}

// MUTATE IN PLACE ONLY — adblock.js (and other modules) hold a module-level
// reference to this object via the configGetAll() snapshot. Reassigning
// localConfig (e.g. for a future "reset to defaults") would silently desync
// those holders. Use Object.assign(localConfig, defaultConfig) to reset.
let localConfig = Object.assign({}, defaultConfig, loadStoredConfig() || {});

// Debounce localStorage writes — rapid input (e.g. color picker drag) was
// stringifying the entire ~50-key config object on every event.
let pendingWriteTimer = null;
function writeNow() {
  pendingWriteTimer = null;
  try { window.localStorage[CONFIG_KEY] = JSON.stringify(localConfig); }
  catch { /* quota / SecurityError on private mode */ }
}
const flushPendingWrite = () => {
  if (pendingWriteTimer !== null) { clearTimeout(pendingWriteTimer); writeNow(); }
};
const scheduleWrite = () => {
  if (pendingWriteTimer === null) pendingWriteTimer = setTimeout(writeNow, 200);
};
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', flushPendingWrite);
  window.addEventListener('pagehide', flushPendingWrite);
}

function configExists(key) { return configOptions.has(key); }

export function configGetDesc(key) {
  if (!configExists(key)) throw new Error('tried to get desc for unknown config key: ' + key);
  return t(configOptions.get(key).desc);
}

export function configRead(key) {
  if (!configExists(key)) throw new Error('tried to read unknown config key: ' + key);
  return localConfig[key];
}

// Gate the per-write log behind a flag — configWrite fires per event during
// color-picker drags / opacity-slider scrubs (the localStorage write itself is
// already debounced).
const DEBUG = false;

export function configWrite(key, value) {
  if (!configExists(key)) throw new Error('tried to write unknown config key: ' + key);
  const oldValue = localConfig[key];
  if (oldValue === value) return;

  DEBUG && console.info('Changing key', key, 'from', oldValue, 'to', value);
  localConfig[key] = value;
  scheduleWrite();

  const listeners = changeListeners.get(key);
  if (listeners) {
    const syntheticEvent = { detail: { key, newValue: value, oldValue } };
    for (const callback of listeners) {
      try { callback(syntheticEvent); }
      catch (err) { console.warn('[Config] change listener failed for', key, err); }
    }
  }
}

export function configAddChangeListener(key, callback) {
  if (!configExists(key)) return;
  if (!changeListeners.has(key)) changeListeners.set(key, new Set());
  changeListeners.get(key).add(callback);
}

export function configRemoveChangeListener(key, callback) {
  if (changeListeners.has(key)) changeListeners.get(key).delete(callback);
}

// Export the live object reference directly for zero-overhead caching
export function configGetAll() {
  return localConfig;
}