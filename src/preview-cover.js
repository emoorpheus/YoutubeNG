// Fix Black Tile Previews (webOS 22 and newer; the legacy build aliases this to
// preview-cover-absent.js). A tile preview plays behind the browse page on a
// hardware video plane: anything painted over it (including OLED-Care Mode's
// true-black browse background) turns the tile black while audio plays
// (NicholasBly/youtube-webos#221, #231; foxi69/youtube-webos#156, PR #229).
//
// Ported from upstream youtube-webos 0.8.6-b3.
import { configAddChangeListener, configRead } from './config.js';
import { isWatchPage, isShortsPage } from './utils.js';
import { getWebOSVersion } from './webos-utils.js';
import './preview-cover.css';

const CLEAR = 'ytng-preview-cover';
const RESCAN_MS = 5000;
let active = null;
let timer = null;
let frame = null;
let cleared = [];

/** Restore the elements that are no longer above the current preview. */
function updateCover(next) {
  for (const el of cleared) if (!next.includes(el)) el.classList.remove(CLEAR);
  for (const el of next) if (!el.classList.contains(CLEAR)) el.classList.add(CLEAR);
  cleared = next;
}

/** Stop sampling when playback stops, the element is removed, or the page changes. */
function stop() {
  clearInterval(timer);
  timer = null;
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  active = null;
  updateCover([]);
}

/** Can this element's own paint cover a hardware video plane? */
function paints(el) {
  if (el.classList.contains(CLEAR) || el.matches('img, canvas, svg')) return true;
  const style = getComputedStyle(el);
  const bg = style.backgroundColor;
  return (
    (bg && bg !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(bg)) ||
    (style.backgroundImage && style.backgroundImage !== 'none')
  );
}

/** Hit-test decoration too, without changing the pointer target of any user event. */
function previewStack(x, y) {
  const probe = document.createElement('style');
  probe.textContent = '* { pointer-events: auto !important; }';
  document.head.appendChild(probe);
  try {
    return document.elementsFromPoint(x, y);
  } finally {
    probe.remove();
  }
}

/** Follow tile recycling, clearing only layers in front of the playing video. */
function refresh() {
  if (!active?.isConnected || active.paused || active.ended || isWatchPage() || isShortsPage()) {
    stop();
    return;
  }
  const rect = active.getBoundingClientRect();
  const next = [];
  if (rect.width && rect.height && (rect.width < innerWidth || rect.height < innerHeight)) {
    const stack = previewStack(rect.left + rect.width / 2, rect.top + rect.height / 2);
    for (const el of stack) {
      if (el.contains(active)) break;
      // Do not erase an open settings panel or its contents.
      if (el.closest('.ytng-ui-container')) continue;
      if (paints(el)) next.push(el);
    }
  }
  updateCover(next);
}

/** Coalesce navigation events into one hit-test after the layout settles. */
function queueRefresh() {
  if (!active || frame !== null) return;
  frame = requestAnimationFrame(() => {
    frame = null;
    refresh();
  });
}

/**
 * Whether the fix runs: its switch, or OLED-Care Mode, whose true-black browse
 * page is drawn over every preview on every TV (NicholasBly/youtube-webos#231).
 */
function wanted() {
  return configRead('clearPreviewCover') || configRead('enableOledCareMode');
}

/** Start following an already-playing inline video or the one that just started. */
function follow(video) {
  if (isWatchPage() || isShortsPage() || !wanted()) return;
  active = video;
  refresh();
  if (active && timer === null) timer = setInterval(queueRefresh, RESCAN_MS);
}

/** Handle changes of page or setting without requiring a new playing event. */
function sync() {
  stop();
  if (!wanted() || isWatchPage() || isShortsPage()) return;
  for (const video of document.querySelectorAll('video')) {
    if (!video.paused && !video.ended) {
      follow(video);
      break;
    }
  }
}

export const previewCoverAvailable =
  getWebOSVersion() >= 22 && typeof document.elementsFromPoint === 'function';

if (previewCoverAvailable) {
  document.addEventListener('focusin', queueRefresh, true);
  window.addEventListener('resize', queueRefresh);
  document.addEventListener('transitionend', ({ target }) => {
    if (active && target && target.contains && target.contains(active)) queueRefresh();
  });
  document.addEventListener(
    'playing',
    ({ target }) => {
      if (target instanceof HTMLVideoElement) follow(target);
    },
    true
  );
  for (const event of ['pause', 'ended', 'emptied', 'error']) {
    document.addEventListener(
      event,
      ({ target }) => {
        if (target === active) stop();
      },
      true
    );
  }
  window.addEventListener('ytng-page-update', sync);
  configAddChangeListener('clearPreviewCover', sync);
  configAddChangeListener('enableOledCareMode', sync);
  sync();
}
