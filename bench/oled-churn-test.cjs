/**
 * Regression test for oled-true-black.js sheet retention and window 'load'
 * listener lifecycle:
 *  (a) Detached dynamic non-own <style> sheets are GC'd instead of retained.
 *  (b) Toggling OLED OFF/ON with document.readyState === 'complete' leaks zero
 *      window 'load' listeners.
 *  (c) Toggling OLED OFF while document.readyState === 'loading' removes the
 *      pending window 'load' listener.
 *
 * Usage: node bench/oled-churn-test.cjs [bundle] [legacy|modern]
 */
/* eslint-disable no-await-in-loop -- GC rounds and toggles execute sequentially */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { applyChrome38Downgrade, UA, setUserAgent } = require('./chrome38-env.cjs');

const bundle = fs.readFileSync(
  process.argv[2] || path.resolve(__dirname, '../dist/webOSUserScripts/userScript.js'),
  'utf8'
);
const mode = process.argv[3] || 'modern';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let gc = global.gc;
if (!gc) {
  require('v8').setFlagsFromString('--expose-gc');
  gc = require('vm').runInNewContext('gc');
}

let pass = 0;
let fail = 0;
const check = (name, ok, extra) => {
  if (ok) {
    pass++;
    console.log('PASS ' + name);
  } else {
    fail++;
    console.log('FAIL ' + name + (extra !== undefined ? ' -- ' + JSON.stringify(extra) : ''));
  }
};

function installCssomShim(win) {
  const hexToRgb = (v) => {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(v).trim());
    if (!m) return v;
    let h = m[1];
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    return 'rgb(' + [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ') + ')';
  };
  const probe = win.document.createElement('style');
  probe.textContent = '.probe { background-color: #0f0f0f; }';
  win.document.head.appendChild(probe);
  const ruleStyle = Object.getPrototypeOf(probe.sheet.cssRules[0].style);
  for (const [prop, css] of [
    ['backgroundColor', 'background-color'],
    ['backgroundImage', 'background-image']
  ]) {
    if (!(prop in ruleStyle)) {
      Object.defineProperty(ruleStyle, prop, {
        configurable: true,
        get() {
          return hexToRgb(this.getPropertyValue(css));
        }
      });
    }
  }
  probe.remove();
}

function sendGreen(win) {
  const e = new win.KeyboardEvent('keydown', { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'keyCode', { get: () => 404, configurable: true });
  win.document.body.dispatchEvent(e);
}

function boot(readyStateOverride) {
  const dom = new JSDOM(
    '<!doctype html><html><head></head><body class="WEB_PAGE_TYPE_BROWSE"><ytlr-app></ytlr-app></body></html>',
    {
      runScripts: 'outside-only',
      url: 'https://www.youtube.com/tv#/',
      virtualConsole: new VirtualConsole(),
      pretendToBeVisual: true
    }
  );
  const win = dom.window;
  const doc = win.document;
  setUserAgent(win, mode === 'modern' ? UA.webos23 : UA.webos3);
  win.launchParams = '{}';
  win.webOS = { deviceInfo: (cb) => cb({ modelName: 'sim' }), platformBack: () => {} };
  win.XMLHttpRequest = class {
    open() {}
    send() {}
    setRequestHeader() {}
    getResponseHeader() {
      return null;
    }
    addEventListener() {}
  };
  win.fetch = () => Promise.reject(new Error('offline'));
  win.localStorage.setItem(
    'ytng-configuration',
    JSON.stringify({
      enableOledCareMode: true,
      enableSponsorBlock: false,
      enableReturnYouTubeDislike: false,
      enableAutoLogin: false,
      firstRunHintShown: true
    })
  );
  installCssomShim(win);

  if (readyStateOverride) {
    Object.defineProperty(doc, 'readyState', {
      configurable: true,
      get: () => readyStateOverride
    });
  }

  const nativeRemove = win.Element.prototype.remove;
  if (mode !== 'modern') applyChrome38Downgrade(win);
  win.Element.prototype.remove = nativeRemove;

  const activeLoadListeners = new Set();
  const origAdd = win.addEventListener.bind(win);
  const origRemove = win.removeEventListener.bind(win);
  win.addEventListener = function (type, fn, opt) {
    if (type === 'load' && fn) activeLoadListeners.add(fn);
    return origAdd(type, fn, opt);
  };
  win.removeEventListener = function (type, fn, opt) {
    if (type === 'load' && fn) activeLoadListeners.delete(fn);
    return origRemove(type, fn, opt);
  };

  win.eval(bundle);
  return { win, doc, activeLoadListeners };
}

function findOledCheckbox(doc) {
  const labels = Array.from(doc.querySelectorAll('#ytng-page-main label'));
  const label = labels.find((l) => /OLED-Care Mode/.test(l.textContent));
  return label ? label.querySelector('input[type="checkbox"]') : null;
}

(async () => {
  // (a) Detached sheet GC & (b) no 'load' listener leak when readyState === 'complete'
  {
    const { win, doc, activeLoadListeners } = boot('complete');
    await sleep(100);

    let collected = 0;
    const registry = new FinalizationRegistry(() => {
      collected++;
    });

    for (let i = 0; i < 25; i++) {
      const el = doc.createElement('style');
      el.textContent = `.dyn${i} { background-color: #0f0f0f; }`;
      doc.head.appendChild(el);
      await sleep(15);
      if (el.sheet) registry.register(el.sheet, i);
      el.remove();
      await sleep(5);
    }

    await sleep(40);
    for (let r = 0; r < 8; r++) {
      gc();
      await sleep(30);
    }
    check(
      'detached dynamic <style> sheets are GCd (>= 20 of 25)',
      collected >= 20,
      { collected }
    );

    const baseLoads = activeLoadListeners.size;
    sendGreen(win);
    await sleep(100);
    const cb = findOledCheckbox(doc);
    check('OLED checkbox present in panel', !!cb);

    if (cb) {
      for (let i = 0; i < 8; i++) {
        cb.click(); // OFF
        await sleep(15);
        cb.click(); // ON
        await sleep(15);
      }
      const leaked = activeLoadListeners.size - baseLoads;
      check(
        'no window load listener leak across 8 OLED OFF/ON toggles (complete)',
        leaked === 0,
        { baseLoads, now: activeLoadListeners.size, leaked }
      );
    }
    win.close();
  }

  // (c) Toggling OLED OFF while readyState === 'loading' removes pending 'load' listener
  {
    const { win, doc, activeLoadListeners } = boot('loading');
    await sleep(100);
    const beforeToggleOff = activeLoadListeners.size;
    sendGreen(win);
    await sleep(100);
    const cb = findOledCheckbox(doc);
    check('loading state added window load listener for OLED', beforeToggleOff > 0, {
      beforeToggleOff
    });
    if (cb) {
      cb.click(); // OFF
      await sleep(50);
      const afterToggleOff = activeLoadListeners.size;
      check(
        'toggling OLED OFF while loading removes pending window load listener',
        afterToggleOff < beforeToggleOff,
        { beforeToggleOff, afterToggleOff }
      );
    }
    win.close();
  }

  console.log(`\n${pass} passed, ${fail} failed (${mode})`);
  process.exit(fail ? 1 : 0);
})();
