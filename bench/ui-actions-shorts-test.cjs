/**
 * Regression test for ui-actions.js Shorts play/pause control-hiding guard,
 * performBurstSeek duration/zero clamping, and burst reset on ytng-page-update.
 *
 * Usage: node bench/ui-actions-shorts-test.cjs [bundle] [legacy|modern]
 */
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

function pressKey(win, code) {
  const e = new win.KeyboardEvent('keydown', { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'keyCode', { get: () => code, configurable: true });
  win.document.body.dispatchEvent(e);
}

(async () => {
  const dom = new JSDOM(
    '<!doctype html><html><head></head><body class="WEB_PAGE_TYPE_SHORTS"><ytlr-app>' +
      '<div id="ytlr-player__player-container"><video></video></div></ytlr-app></body></html>',
    {
      runScripts: 'outside-only',
      url: 'https://www.youtube.com/tv#/shorts/abc',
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
  win.localStorage.setItem(
    'ytng-configuration',
    JSON.stringify({
      shortcut_key_1: 'play_pause',
      shortcut_key_2: 'seek_5_fwd',
      shortcut_key_3: 'seek_5_back',
      enableSponsorBlock: false,
      enableReturnYouTubeDislike: false,
      enableAutoLogin: false,
      firstRunHintShown: true
    })
  );
  const nativeRemove = win.Element.prototype.remove;
  if (mode !== 'modern') applyChrome38Downgrade(win);
  win.Element.prototype.remove = nativeRemove;
  win.fetch = () => Promise.reject(new Error('offline'));

  const video = doc.querySelector('video');
  const st = { paused: false, currentTime: 50, duration: 60 };
  Object.defineProperty(video, 'paused', { configurable: true, get: () => st.paused });
  Object.defineProperty(video, 'currentTime', {
    configurable: true,
    get: () => st.currentTime,
    set: (v) => {
      st.currentTime = v;
    }
  });
  Object.defineProperty(video, 'duration', { configurable: true, get: () => st.duration });
  video.play = () => {
    st.paused = false;
    return Promise.resolve();
  };
  video.pause = () => {
    st.paused = true;
  };

  win.eval(bundle);
  await sleep(100);

  // 1. playPauseLogic on Shorts must pause without adding ytng-hide-controls
  pressKey(win, 49);
  const hiddenNow = doc.body.classList.contains('ytng-hide-controls');
  check('Shorts play/pause shortcut pauses video', st.paused === true, st.paused);
  check('Shorts pause does not add ytng-hide-controls immediately', hiddenNow === false, hiddenNow);

  await sleep(900);
  const hiddenLater = doc.body.classList.contains('ytng-hide-controls');
  check('Shorts pause keeps ytng-hide-controls absent after 900ms', hiddenLater === false, hiddenLater);

  // 2. performBurstSeek clamps to [0, duration]
  st.currentTime = 50;
  for (let i = 0; i < 4; i++) pressKey(win, 50);
  await sleep(300);
  check('burst seek forward clamps to video.duration (60)', st.currentTime === 60, st.currentTime);

  for (let i = 0; i < 20; i++) pressKey(win, 51);
  await sleep(300);
  check('burst seek backward clamps to 0', st.currentTime === 0, st.currentTime);

  // 3. ytng-page-update cancels pending burst seek
  st.currentTime = 20;
  pressKey(win, 50);
  doc.body.className = 'WEB_PAGE_TYPE_BROWSE';
  await sleep(300);
  check('ytng-page-update cancels pending burst seek', st.currentTime === 20, st.currentTime);

  win.close();
  console.log(`\n${pass} passed, ${fail} failed (${mode})`);
  process.exit(fail ? 1 : 0);
})();
