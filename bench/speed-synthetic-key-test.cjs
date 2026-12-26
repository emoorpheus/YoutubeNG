/**
 * playback-speed.js synthetic key isolation & enablePlaybackSpeed gating test.
 * Verifies:
 *  - App-synthesized Yellow keypresses (__ytngSynthetic) are ignored.
 *  - Real Yellow keypresses still cycle speed.
 *  - When enablePlaybackSpeed is false, no hooks/controller/Object.prototype
 *    mutations are installed.
 *
 * Usage: node bench/speed-synthetic-key-test.cjs dist/webOSUserScripts/userScript.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { UA, setUserAgent } = require('./chrome38-env.cjs');

const bundle = fs.readFileSync(process.argv[2] || path.resolve(__dirname, '../dist/webOSUserScripts/userScript.js'), 'utf8');

function boot(enabled) {
  const dom = new JSDOM(
    '<!doctype html><html><body class="WEB_PAGE_TYPE_SHORTS"><ytlr-app>' +
    '<div id="ytlr-player__player-container"><div id="ytlr-player__player-container-player"></div><video></video></div>' +
    '</ytlr-app></body></html>',
    { runScripts: 'outside-only', url: 'https://www.youtube.com/tv#/shorts/xyz',
      virtualConsole: new VirtualConsole(), pretendToBeVisual: true }
  );
  const win = dom.window;
  setUserAgent(win, UA.webos23);
  win.launchParams = '{}';
  win.webOS = { deviceInfo: (cb) => cb({ modelName: 'sim' }), platformBack: () => {} };
  win.XMLHttpRequest = class { open(){} send(){} setRequestHeader(){} getResponseHeader(){return null;} addEventListener(){} };
  win.fetch = () => Promise.reject(new Error('offline'));
  win.AudioDecoder = function () {};
  win.AudioContext = function () {};
  if (!win.MediaSource) win.MediaSource = function () {};
  win.localStorage.setItem('ytng-configuration', JSON.stringify({
    enablePlaybackSpeed: enabled, enableSponsorBlock: false,
    enableReturnYouTubeDislike: false, firstRunHintShown: true
  }));
  const p = win.document.getElementById('ytlr-player__player-container-player');
  Object.assign(p, {
    getCurrentTime: () => 0, getVideoData: () => ({ video_id: 'xyz' }),
    loadVideoById: () => {}, setPlaybackQualityRange: () => {},
    getPlayerState: () => 1, getPlaybackQuality: () => 'hd1080',
    getPlaybackRate: () => 1, setPlaybackRate: () => {}
  });
  win.eval(bundle);
  return win;
}

function sendYellow(win, code, synthetic) {
  const e = new win.KeyboardEvent('keydown', { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'keyCode', { get: () => code, configurable: true });
  if (synthetic) e.__ytngSynthetic = true;
  win.document.body.dispatchEvent(e);
}

let pass = 0, fail = 0;
const check = (name, ok, extra) => {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' -- ' + extra : '')); }
};

setTimeout(() => {
  // 1. Enabled: synthetic Yellow ignored, real Yellow cycles, native-menu rate hook active
  const winOn = boot(true);
  const c = winOn.ytngSpeed;
  check('speed controller exposed when enabled', !!c);
  const setRateDesc = Object.getOwnPropertyDescriptor(winOn.Object.prototype, 'setPlaybackRate');
  check('Object.prototype.setPlaybackRate installed as non-enumerable when enabled',
    !!setRateDesc && setRateDesc.enumerable === false && typeof setRateDesc.set === 'function');
  sendYellow(winOn, 405, true);
  sendYellow(winOn, 170, true);
  check('synthetic Yellow (405/170) ignored', c.getSpeed() === 1, c.getSpeed());
  sendYellow(winOn, 405, false);
  check('real Yellow (405) cycles speed to 1.25', c.getSpeed() === 1.25, c.getSpeed());

  // 2. Disabled: no controller or hooks installed
  const winOff = boot(false);
  check('no speed controller when enablePlaybackSpeed is false', winOff.ytngSpeed === null || winOff.ytngSpeed === undefined, winOff.ytngSpeed);
  check('Object.prototype.enableSpeedOptions NOT installed when disabled',
    !Object.prototype.hasOwnProperty.call(winOff.Object.prototype, 'enableSpeedOptions'));
  check('Object.prototype.setPlaybackRate NOT installed when disabled',
    !Object.prototype.hasOwnProperty.call(winOff.Object.prototype, 'setPlaybackRate'));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}, 100);
