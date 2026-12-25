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

export const PLAYER_CONTROLS_FOCUSED_CLASS = 'MFDzfe--focused';
export const PLAYER_CONTROLS_OVERLAY_SELECTOR = '.GLc3cc';

export const DESCRIPTION_PANEL_SELECTORS = {
  panel: 'ytlr-structured-description-content-renderer',
  standardContainer: '.ytLrVideoDescriptionHeaderRendererFactoidContainer',
  compactContainer: '.rznqCe',
  stdFactoid: '.ytLrVideoDescriptionHeaderRendererFactoid',
  stdValue: '.ytLrVideoDescriptionHeaderRendererValue',
  stdLabel: '.ytLrVideoDescriptionHeaderRendererLabel',
  cptFactoid: '.nOJlw',
  cptValue: '.axf6h',
  cptLabel: '.Ph2lNb',
  menuItem: '[role="menuitem"]',
  dynamicList: 'yt-dynamic-virtual-list',
  focusState: 'zylon-focus',
  legacyHighlight: 'bNqvrc',
  focusedModifier: '--focused',
  parentWrappers:
    'ytlr-video-owner-renderer, ytlr-expandable-video-description-body-renderer, ytlr-comments-entry-point-renderer, ytlr-chapter-renderer'
};

export const OLED_HIDE_CONTROLS_EXTRA_SELECTORS = [
  PLAYER_CONTROLS_OVERLAY_SELECTOR,
  WATCH_OVERLAY_SELECTOR,
  '.ytLrWatchDefaultShadow',
  "[idomkey='shadow']",
  '.ytLrWatchDefault2025Shadow'
];

export const OLED_SURFACE_SELECTORS = [
  '#container',
  '.ytLrGuideResponseMask',
  '.geClSe',
  '.hsdF6b',
  '.ytLrAnimatedOverlayContainer',
  '.ZghAqf',
  '.RAE3Re .AmQJbe',
  '.tVp1L',
  '.app-quality-root .DnwJH',
  '.qRdzpd.stQChb .TYE3Ed',
  '.k82tDb'
];

export const OLED_GUIDE_GRADIENT_SELECTOR = '.ytLrGuideResponseGradient';
export const OLED_TEXT_HIDE_SELECTOR = '.iha0pc';
export const OLED_SHELF_OPACITY_SELECTOR = '.Jx9xPc';
export const OLED_BG_NONE_SELECTOR = '.p0DeOc';

export const OLED_TRANSPARENT_SHELF_SELECTORS = [
  '.app-quality-root .UGcxnc .dxLAmd',
  '.app-quality-root .UGcxnc .Dc2Zic .JkDfAc'
];

export const MULTILINE_TITLE_SELECTORS = [
  '.app-quality-root .SK1srf .WVWtef',
  '.app-quality-root .SK1srf .niS3yd'
];

export const REMOVE_BORDERS_BG_SELECTORS = [
  '.app-quality-root .boSXqb .QFqCxd:before',
  '.app-quality-root .V7jTHe',
  '.app-quality-root .g6XRz',
  '.app-quality-root .UGcxnc .sjENQb'
];

export const REMOVE_BORDERS_HIGHLIGHT_SELECTOR = '.ltewod.BZ345e';

export const REMOVE_BORDERS_GLASS_SELECTORS = [
  '.MIiKQd.CgA6bd',
  '.clJQEe',
  '.dySudf',
  '.ltewod'
];
