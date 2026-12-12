import { configAddChangeListener, configRead } from './config.js';
import './ui.css';
import './auto-login.js';
import './return-dislike.js';
import { initVideoQuality } from './video-quality.js';
import { initLogoStyle } from './logo-style.js';
import { initPlaybackSpeed } from './playback-speed.js';
import { syncAdblockHook, syncTrackingBlock } from './adblock.js';
import { showNotification as _showNotification } from './notifications.js';
import { initGlobalStyles, syncOledShelfOpacity, applyOledMode, applyTheme } from './ui-styles.js';
import './ui-panel.js';
import { initShortcuts } from './ui-shortcuts.js';

// Re-export so existing `import { showNotification } from './ui'` sites keep working.
export const showNotification = _showNotification;

// --- Start-up ---
initGlobalStyles();
initVideoQuality();
initLogoStyle();
initPlaybackSpeed();
initShortcuts();

// Initial apply (will skip UI elements if they don't exist yet, but handle global styles)
applyOledMode(configRead('enableOledCareMode'));
configAddChangeListener('enableOledCareMode', (evt) => applyOledMode(evt.detail.newValue));

applyTheme(configRead('uiTheme'));
configAddChangeListener('uiTheme', (evt) => applyTheme(evt.detail.newValue));

configAddChangeListener('enableAdBlock', () => {
  syncAdblockHook();
  // Tracking Block is gated on Ad Blocking, so its network hooks follow too.
  syncTrackingBlock();
});

configAddChangeListener('enableTrackingBlock', syncTrackingBlock);

// The emoji fix lives on the same JSON.parse hook, so toggling it has to be
// able to install that hook even with Ad Blocking off.
configAddChangeListener('enableLegacyEmojiFix', () => syncAdblockHook());
configAddChangeListener('hideGuestSignInPrompts', () => syncAdblockHook());
configAddChangeListener('hideEndcards', () => syncAdblockHook());
// Max Thumbnail Quality rewrites URLs inside the same JSON.parse hook.
configAddChangeListener('upgradeThumbnails', () => syncAdblockHook());
// So does DeArrow (src/dearrow).
configAddChangeListener('enableDeArrow', () => syncAdblockHook());

configAddChangeListener('videoShelfOpacity', () => {
  // Cheap update — just retargets the CSS custom property and toggles the
  // transparent-shelf class. No <style> rebuild.
  if (configRead('enableOledCareMode')) syncOledShelfOpacity();
});

// Apply initial states on boot
syncAdblockHook();
syncTrackingBlock();
