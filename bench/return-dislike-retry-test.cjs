/**
 * return-dislike.js timeout/retry race & malformed hash test.
 * Verifies:
 *  - A fast failure on attempt 1 clears its timeout so it never aborts attempt 2.
 *  - A malformed location.hash does not throw.
 *  - aria-label uses t('Dislikes').
 *
 * Usage: node bench/return-dislike-retry-test.cjs dist/webOSUserScripts/userScript.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '..', 'src', 'return-dislike.js');
const SELECTORS_SRC = path.join(__dirname, '..', 'src', 'yt-selectors.js');

let pass = 0, fail = 0;
const check = (name, ok, extra) => {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' -- ' + extra : '')); }
};

const selectorsSource = fs
  .readFileSync(SELECTORS_SRC, 'utf8')
  .replace(/^export /gm, '');
const source = fs
  .readFileSync(SRC, 'utf8')
  .replace(/^import[^;]+;$/gm, '')
  .replace(/^export\b.*$/gm, '');

const clearedTimers = [];
let nextTimerId = 1;
const activeTimers = new Map();
let fetchCall = 0;
const signals = [];

const hashHandlers = [];
const sandbox = {
  console: { info: () => {}, warn: () => {}, log: () => {}, error: () => {} },
  t: (s) => (s === 'Dislikes' ? 'Дизлайки' : s),
  uiLanguage: () => 'ru',
  configRead: () => true,
  configAddChangeListener: () => {},
  configRemoveChangeListener: () => {},
  sendKey: () => {},
  REMOTE_KEYS: { ENTER: { code: 13, key: 'Enter' } },
  SYNTHETIC_KEY_FLAG: '__ytngSynthetic',
  AbortController: class {
    constructor() { this.signal = { aborted: false }; }
    abort() { this.signal.aborted = true; }
  },
  IntersectionObserver: undefined,
  URL,
  Date,
  Map,
  Set,
  Promise,
  Object,
  Array,
  Math,
  parseFloat,
  encodeURIComponent,
  setTimeout: (cb, ms) => {
    const id = nextTimerId++;
    activeTimers.set(id, { cb, ms });
    return id;
  },
  clearTimeout: (id) => {
    clearedTimers.push(id);
    activeTimers.delete(id);
  },
  fetch: (url, opts) => {
    fetchCall++;
    signals.push(opts && opts.signal);
    if (fetchCall === 1) return Promise.reject(new Error('network blip'));
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ dislikes: 123 }) });
  },
  location: { href: 'https://www.youtube.com/tv', hash: '' },
  document: {
    readyState: 'loading',
    addEventListener: () => {},
    removeEventListener: () => {},
    getElementById: () => null,
    querySelector: () => null
  },
  addEventListener: (type, fn) => { if (type === 'hashchange') hashHandlers.push(fn); },
  removeEventListener: () => {}
};
sandbox.window = sandbox;

vm.createContext(sandbox);
vm.runInContext(selectorsSource + '\nvar SELECTORS = DESCRIPTION_PANEL_SELECTORS;\n' + source + '\nvar __RYD = ReturnYouTubeDislike;', sandbox, { filename: 'return-dislike.js' });

(async () => {
  const ryd = new sandbox.__RYD('abc123', true);
  // Attempt 1 fails immediately
  await ryd.fetchVideoData();
  check('attempt 1 ran', fetchCall === 1);
  check('attempt 1 timeout was cleared in finally', clearedTimers.length >= 1, clearedTimers.length);
  check('attempt 1 signal was NOT aborted by stale timer', signals[0] && signals[0].aborted === false);

  // Attempt 2 succeeds and keeps its own controller
  await ryd.fetchVideoData();
  check('attempt 2 ran', fetchCall === 2);
  check('dislikes populated from retry', ryd.dislikesValue === 123, ryd.dislikesValue);

  // Localized aria-label
  let ariaLabel = '';
  ryd.dislikeValueElement = { isConnected: true, textContent: '—' };
  ryd.dislikeFactoidElement = { parentElement: null, setAttribute: (k, v) => { if (k === 'aria-label') ariaLabel = v; } };
  ryd.compensateHeaderGrowth = () => {};
  ryd.updateDislikeDisplay();
  check('aria-label uses localized Dislikes string', ariaLabel === '123 Дизлайки', ariaLabel);

  // Malformed hash must not throw
  let hashThrew = false;
  sandbox.location.hash = '#http://[bad';
  try {
    hashHandlers.forEach((fn) => fn());
  } catch {
    hashThrew = true;
  }
  check('malformed hash does not throw', hashHandlers.length > 0 && hashThrew === false, { handlers: hashHandlers.length, hashThrew });

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
