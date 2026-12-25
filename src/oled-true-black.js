/**
 * True Black OLED preset.
 *
 * Gated by the existing "OLED-Care Mode" switch (html.oled-theme-active), so
 * turning that switch off restores YouTube's stock colours with no reload.
 *
 * Two parts:
 *  1. oled-true-black.css - static rules on stable selectors (player progress
 *     bar, toasts, ...).
 *  2. A palette sweep over YouTube's own stylesheets (below). YouTube TV paints
 *     its surfaces (#0f0f0f page, #181818 raised, #212121 menus) from ~120
 *     rules behind obfuscated class names that change with every YouTube
 *     release. Chasing those names breaks on the next update, so instead every
 *     rule whose background is one of those surface greys is rewritten to
 *     #000, and the gradient photos YouTube uses as full-screen backdrops are
 *     dropped. Rules for :hover / :focus states are left alone so focus
 *     feedback never disappears. Colour gradients are never touched: the red
 *     progress bars are drawn with them.
 *     Controls (buttons, pills, text boxes, keyboard keys, the player's round
 *     buttons) are grey #373737 chips; they turn near-black #1a1a1a so their
 *     shape stays readable on #000. The colour is swapped in place, keeping
 *     YouTube's own priority: its focus and "selected" rules - which outrank
 *     the base rule - keep winning exactly as before, and wherever YouTube
 *     resets a chip to transparent nothing new appears. (A ring would not
 *     work: box-shadow lives in other rules than the fill, so it would show
 *     on reset chips such as the guide buttons.)
 *     Only colours that were already opaque change, so nothing new can end up
 *     painted over the video plane.
 */
import { configRead, configAddChangeListener } from './config.js';
import './oled-true-black.css';

const SURFACE_GREYS = {
  'rgb(15, 15, 15)': true,
  'rgb(18, 18, 18)': true,
  'rgb(24, 24, 24)': true,
  'rgb(28, 28, 28)': true,
  'rgb(33, 33, 33)': true,
  'rgb(40, 40, 40)': true   // banners
};
const CHIP_GREYS = {
  'rgb(55, 55, 55)': true,          // buttons, pills, text boxes, keys
  'rgba(255, 255, 255, 0.1)': true  // the same chips on low-end UI quality
};
const CHIP_FILL = 'rgb(26, 26, 26)';
const STATE_SELECTOR = /:hover|:focus|:active|zylon-focus/;
// YouTube's start-up screen (#loader, grey with its logo) is painted before
// this script runs. Recolouring it here would switch it to black at once, with
// a grey box round the logo; start-screen.js fades it to black instead.
const START_SCREEN = /#loader\b/;
const BACKDROP_IMAGE = /gstatic\.com\/ytlr\/img\/[^)]*gradient/i;

const OWN_STYLE_IDS = {
  'sb-labels': true,
  'ryd-shift-style': true,
  'ytng-comments-close-fix': true
};

let enabled = false;
let observer = null;
let windowLoadAttached = false;
const pendingElLoads = new Set(); // { el, fn }
// Stylesheets already processed while enabled. Weakly: a rewritten <style>
// gets a new sheet, and the old one must be free to go.
let swept = new WeakSet();
const patchedBySheet = new Map(); // CSSStyleSheet -> Array<{ style, prop, value, priority }>

function isOwnStyleNode(node) {
  return !!(
    node &&
    node.nodeType === 1 &&
    ((node.hasAttribute && node.hasAttribute('data-ytng-own-style')) || OWN_STYLE_IDS[node.id])
  );
}

function patch(list, style, prop, value, priority = 'important') {
  list.push({
    style,
    prop,
    value: style.getPropertyValue(prop),
    priority: style.getPropertyPriority(prop)
  });
  style.setProperty(prop, value, priority);
}

// Text the rule itself paints dark (a pale chip with dark text) would vanish on black.
function hasDarkText(style) {
  const m = /^rgba?\((\d+), (\d+), (\d+)/.exec(style.color);
  return !!m && (+m[1] + +m[2] + +m[3]) < 3 * 80;
}

function patchChip(list, style) {
  if (hasDarkText(style)) return;
  patch(list, style, 'background-color', CHIP_FILL, style.getPropertyPriority('background-color'));
}

function sweepRules(rules, list) {
  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i];
    const style = rule.style;
    if (!style) {
      if (rule.cssRules) sweepRules(rule.cssRules, list); // @media / @supports
      continue;
    }
    if (!rule.selectorText || STATE_SELECTOR.test(rule.selectorText) || START_SCREEN.test(rule.selectorText)) continue;
    if (SURFACE_GREYS[style.backgroundColor]) patch(list, style, 'background-color', '#000');
    else if (CHIP_GREYS[style.backgroundColor]) patchChip(list, style);
    if (BACKDROP_IMAGE.test(style.backgroundImage)) patch(list, style, 'background-image', 'none');
  }
}

function pruneDetachedSheets() {
  if (patchedBySheet.size === 0) return;
  const live = new Set();
  const sheets = document.styleSheets;
  for (let i = 0; i < sheets.length; i++) live.add(sheets[i]);
  const stale = [];
  patchedBySheet.forEach((_list, sheet) => {
    if (!live.has(sheet)) stale.push(sheet);
  });
  for (let i = 0; i < stale.length; i++) patchedBySheet.delete(stale[i]);
}

function sweepSheet(sheet) {
  if (!sheet || swept.has(sheet) || isOwnStyleNode(sheet.ownerNode)) return;
  let rules;
  try { rules = sheet.cssRules; } catch { return; } // cross-origin sheet
  if (!rules) return;
  swept.add(sheet);
  const list = [];
  sweepRules(rules, list);
  if (list.length) patchedBySheet.set(sheet, list);
}

function sweepAll() {
  pruneDetachedSheets();
  const sheets = document.styleSheets;
  for (let i = 0; i < sheets.length; i++) sweepSheet(sheets[i]);
}

function onWindowLoad() {
  windowLoadAttached = false;
  window.removeEventListener('load', onWindowLoad);
  if (enabled) sweepAll();
}

function onHeadMutation(mutations) {
  let needsPrune = false;
  for (let i = 0; i < mutations.length; i++) {
    const mutation = mutations[i];
    if (mutation.removedNodes && mutation.removedNodes.length > 0) needsPrune = true;
    const added = mutation.addedNodes;
    for (let j = 0; j < added.length; j++) {
      const node = added[j];
      const el = node.nodeType === 1 ? node : node.parentNode;
      if (!el || (el.tagName !== 'STYLE' && el.tagName !== 'LINK') || isOwnStyleNode(el)) continue;
      if (el.tagName === 'STYLE') needsPrune = true;
      if (el.sheet) sweepSheet(el.sheet);
      else {
        const entry = { el, fn: null };
        entry.fn = () => {
          el.removeEventListener('load', entry.fn);
          el.removeEventListener('error', entry.fn);
          pendingElLoads.delete(entry);
          if (enabled && el.sheet) sweepSheet(el.sheet);
        };
        pendingElLoads.add(entry);
        el.addEventListener('load', entry.fn);
        el.addEventListener('error', entry.fn);
      }
    }
  }
  if (needsPrune) pruneDetachedSheets();
}

function setTrueBlack(on) {
  on = !!on;
  if (on === enabled) return;
  enabled = on;
  if (on) {
    sweepAll();
    if (!observer && document.head) {
      observer = new MutationObserver(onHeadMutation);
      observer.observe(document.head, { childList: true, subtree: true });
    }
    // YouTube keeps loading styles for a while after start-up.
    if (document.readyState !== 'complete' && !windowLoadAttached) {
      window.addEventListener('load', onWindowLoad);
      windowLoadAttached = true;
    }
    return;
  }
  if (observer) { observer.disconnect(); observer = null; }
  if (windowLoadAttached) {
    window.removeEventListener('load', onWindowLoad);
    windowLoadAttached = false;
  }
  pendingElLoads.forEach((entry) => {
    entry.el.removeEventListener('load', entry.fn);
    entry.el.removeEventListener('error', entry.fn);
  });
  pendingElLoads.clear();
  patchedBySheet.forEach((list) => {
    while (list.length) {
      const p = list.pop();
      if (p.value) p.style.setProperty(p.prop, p.value, p.priority);
      else p.style.removeProperty(p.prop);
    }
  });
  patchedBySheet.clear();
  swept = new WeakSet();
}

setTrueBlack(configRead('enableOledCareMode'));
configAddChangeListener('enableOledCareMode', (evt) => setTrueBlack(evt.detail.newValue));
