/**
 * Centralized YouTube TV DOM & obfuscated CSS selector map.
 *
 * YouTube's leanback app mixes stable custom-element tags / `idomkey` markers
 * with minified class names that rotate between releases. Keeping them in one
 * file makes updates quick and keeps structural selectors ahead of brittle
 * class-name or English text fallbacks.
 */

export const ENGAGEMENT_PANEL_SELECTOR =
  'ytlr-engagement-panel-section-list-renderer, ytlr-engagement-panel-title-header-renderer';

export const OVERLAY_DIALOG_SELECTOR = '.AmQJbe';

export const COMMENTS_CLOSE_CLASSES = ['frHKed', 'xmQAdc'];

export const COMMENTS_PANEL_SELECTOR =
  '.AmQJbe, ytlr-engagement-panel-section-list-renderer';

export const PLAYER_CONTROLS_SELECTOR = 'yt-focus-container[idomkey="controls"]';

export const WATCH_OVERLAY_SELECTOR = '.webOs-watch';

// Structural idomkey / renderer selectors first, then aria-label, then
// minified class-name fallbacks.
export const COMMENT_SELECTORS = [
  '[idomkey="TRANSPORT_CONTROLS_BUTTON_TYPE_COMMENTS"] ytlr-button',
  'ytlr-button-renderer[idomkey="item-1"] ytlr-button',
  'ytlr-redux-connect-ytlr-like-button-renderer + ytlr-button-renderer ytlr-button',
  'ytlr-button-renderer[idomkey="1"] yt-button-container',
  'yt-button-container[aria-label="Comments"]',
  'yt-icon.qHxFAf.ieYpu.nGYLgf',
  'yt-icon.qHxFAf.ieYpu.wFZPnb'
];

export const LIVE_CHAT_SELECTORS =
  'ytlr-live-chat-toggle-button yt-button-container, yt-button-container[aria-label="Live chat"]';

export const SAVE_SELECTORS = [
  '[idomkey="TRANSPORT_CONTROLS_BUTTON_TYPE_ADD_TO_PLAYLIST"] yt-button-container',
  '[idomkey="TRANSPORT_CONTROLS_BUTTON_TYPE_ADD_TO_PLAYLIST"] ytlr-button',
  'ytlr-save-to-playlist-button yt-button-container',
  'yt-button-container[aria-label="Save"]',
  'yt-icon.p9sZp'
];

export const DESCRIPTION_STRUCTURAL_SELECTORS = [
  '[idomkey="TRANSPORT_CONTROLS_BUTTON_TYPE_DESCRIPTION"] yt-button-container',
  '[idomkey="TRANSPORT_CONTROLS_BUTTON_TYPE_DESCRIPTION"] ytlr-button'
];

export const DESCRIPTION_TEXT_SELECTOR = 'yt-formatted-string.XGffTd.OqGroe';
export const DESCRIPTION_FALLBACK_SELECTOR = 'ytlr-button-renderer yt-formatted-string.XGffTd.OqGroe';
