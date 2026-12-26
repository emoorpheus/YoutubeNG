/**
 * Regression test for YouTube TV native Playback speed menu (PlayerProxy closure).
 *
 * Verifies:
 *  1. Plain proxy objects whose `setPlaybackRate` closure captures the unwrapped
 *     player method still trigger `controller.setSpeed(rate, { immediate: true })`
 *     and reload the video via `loadVideoById`.
 *  2. Class prototypes (non-plain objects) are NOT wrapped with `__ytngUnwrapped`.
 *  3. When `enablePlaybackSpeed` is false at startup, neither `enableSpeedOptions`
 *     nor `setPlaybackRate` is defined on `Object.prototype`.
 *  4. Toggling `enablePlaybackSpeed` from true to false live removes
 *     `Object.prototype.setPlaybackRate`.
 *  5. `attachElementShim` resets an already-skewed native `playbackRate` back to 1
 *     while reporting `timeMap.speed` to callers.
 *  6. On `1.25x -> 1x`, `installMseHook` resets native `playbackRate` left by
 *     YouTube's `m.Ka` (`saved = v.playbackRate; v.src = url; v.playbackRate = saved`).
 *
 * Usage: node bench/speed-native-menu-test.cjs dist/webOSUserScripts/userScript.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { JSDOM, VirtualConsole } = require('jsdom');
const { UA, setUserAgent } = require('./chrome38-env.cjs');

const bundle = fs.readFileSync(
  process.argv[2] || path.resolve(__dirname, '../dist/webOSUserScripts/userScript.js'),
  'utf8'
);

function boot(enabled) {
  const dom = new JSDOM(
    '<!doctype html><html><body class="WEB_PAGE_TYPE_WATCH"><ytlr-app>' +
      '<div id="ytlr-player__player-container"><div id="ytlr-player__player-container-player"></div><video></video></div>' +
      '</ytlr-app></body></html>',
    {
      runScripts: 'outside-only',
      url: 'https://www.youtube.com/tv#/watch?v=test123',
      virtualConsole: new VirtualConsole(),
      pretendToBeVisual: true
    }
  );
  const win = dom.window;
  setUserAgent(win, UA.webos23);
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
  win.AudioDecoder = function () {};
  win.AudioContext = function () {};
  if (!win.MediaSource) win.MediaSource = function () {};
  win.localStorage.setItem(
    'ytng-configuration',
    JSON.stringify({
      enablePlaybackSpeed: enabled,
      enableSponsorBlock: false,
      enableReturnYouTubeDislike: false,
      firstRunHintShown: true
    })
  );

  const player = win.document.getElementById('ytlr-player__player-container-player');
  const state = { loadCalls: [], nativeRateCalls: [] };
  const unwrappedSetRate = function (r) {
    state.nativeRateCalls.push(r);
    return r;
  };
  Object.assign(player, {
    getCurrentTime: () => 12,
    getVideoData: () => ({ video_id: 'test123' }),
    loadVideoById: (id, at) => {
      state.loadCalls.push({ id, at });
    },
    setPlaybackQualityRange: () => {},
    getPlayerState: () => 1,
    getPlaybackQuality: () => 'hd1080',
    getPlaybackRate: () => 1,
    setPlaybackRate: unwrappedSetRate
  });

  win.eval(bundle);
  return { win, player, state, unwrappedSetRate };
}

let pass = 0;
let fail = 0;
const check = (name, ok, extra) => {
  if (ok) {
    pass++;
    console.log('PASS ' + name);
  } else {
    fail++;
    console.log('FAIL ' + name + (extra !== undefined ? ' -- ' + extra : ''));
  }
};

setTimeout(async () => {
  // 1. PlayerProxy plain api object capturing unwrapped setPlaybackRate
  const env = boot(true);
  const { win, player, state, unwrappedSetRate } = env;
  const ctrl = win.ytngSpeed;
  check('controller active when enabled', !!ctrl);

  const api = win.eval('({})');
  api.setPlaybackRate = function (r) {
    return unwrappedSetRate.call(player, r);
  };
  const ret = api.setPlaybackRate(1.5);
  check('proxy api.setPlaybackRate triggers controller 1.5x', ctrl.getSpeed() === 1.5, ctrl.getSpeed());
  check('proxy api.setPlaybackRate triggers loadVideoById', state.loadCalls.length === 1, JSON.stringify(state.loadCalls));
  check('proxy api.setPlaybackRate preserves return value', ret === 1.5, ret);

  // 2. Non-plain class prototype is NOT wrapped
  const protoWrapped = win.eval(`
    (function () {
      function Ctor() {}
      Ctor.prototype.setPlaybackRate = function () {};
      return Boolean(Ctor.prototype.setPlaybackRate.__ytngUnwrapped);
    })()
  `);
  check('class prototype setPlaybackRate is not wrapped', protoWrapped === false, protoWrapped);

  // 3. Disabled at boot: neither property installed on Object.prototype
  const envOff = boot(false);
  check(
    'enableSpeedOptions not installed when disabled',
    !Object.prototype.hasOwnProperty.call(envOff.win.Object.prototype, 'enableSpeedOptions')
  );
  check(
    'setPlaybackRate not installed when disabled',
    !Object.prototype.hasOwnProperty.call(envOff.win.Object.prototype, 'setPlaybackRate')
  );

  // 4. Live disable via the real settings panel removes Object.prototype.setPlaybackRate
  const hadBeforeOff = Object.prototype.hasOwnProperty.call(win.Object.prototype, 'setPlaybackRate');
  check('Object.prototype.setPlaybackRate installed while enabled', hadBeforeOff);
  const openEvt = new win.KeyboardEvent('keydown', { bubbles: true, cancelable: true });
  Object.defineProperty(openEvt, 'keyCode', { get: () => 404, configurable: true });
  win.document.body.dispatchEvent(openEvt);
  let speedCheckbox = null;
  const labels = win.document.querySelectorAll('label');
  for (let i = 0; i < labels.length; i++) {
    if (labels[i].textContent && labels[i].textContent.indexOf('Playback Speed Control') !== -1) {
      speedCheckbox = labels[i].querySelector('input[type="checkbox"]');
      break;
    }
  }
  check('settings panel checkbox for Playback Speed Control found', !!speedCheckbox);
  if (speedCheckbox) {
    speedCheckbox.click();
  }
  const hasAfterOff = Object.prototype.hasOwnProperty.call(win.Object.prototype, 'setPlaybackRate');
  check(
    'live disable removes Object.prototype.setPlaybackRate',
    hadBeforeOff && !!speedCheckbox && !hasAfterOff,
    'hadBeforeOff=' + hadBeforeOff + ', hasAfterOff=' + hasAfterOff
  );

  // 5. attachElementShim resets skewed native playbackRate to 1
  const mseMod = await import(pathToFileURL(path.resolve(__dirname, '../src/speed/mse-hook.js')).href);
  function FakeMedia() {
    this._playbackRate = 1.5;
    this._src = 'blob:fake';
  }
  Object.defineProperty(FakeMedia.prototype, 'src', {
    configurable: true,
    enumerable: true,
    get() {
      return this._src;
    },
    set(v) {
      this._src = v;
    }
  });
  Object.defineProperty(FakeMedia.prototype, 'playbackRate', {
    configurable: true,
    enumerable: true,
    get() {
      return this._playbackRate;
    },
    set(v) {
      this._playbackRate = v;
    }
  });
  Object.defineProperty(FakeMedia.prototype, 'currentTime', {
    configurable: true,
    enumerable: true,
    get() {
      return 10;
    },
    set() {}
  });
  Object.defineProperty(FakeMedia.prototype, 'duration', {
    configurable: true,
    enumerable: true,
    get() {
      return 100;
    }
  });
  Object.defineProperty(FakeMedia.prototype, 'buffered', {
    configurable: true,
    enumerable: true,
    get() {
      return { length: 0, start: () => 0, end: () => 0 };
    }
  });
  Object.defineProperty(FakeMedia.prototype, 'seekable', {
    configurable: true,
    enumerable: true,
    get() {
      return { length: 0, start: () => 0, end: () => 0 };
    }
  });
  const fakeVideo = new FakeMedia();
  const shim = mseMod.attachElementShim(fakeVideo, new mseMod.SpeedTimeMap(1.5), {});
  check('attachElementShim resets native playbackRate to 1', fakeVideo._playbackRate === 1, fakeVideo._playbackRate);
  check('attachElementShim exposes shimmed playbackRate 1.5', fakeVideo.playbackRate === 1.5, fakeVideo.playbackRate);
  shim.detach();

  // 6. Simulate m.Ka on 1.25x -> 1x transition
  class FakeSourceBuffer {
    constructor() {
      this._timestampOffset = 0;
      this._appendWindowStart = 0;
      this._appendWindowEnd = Infinity;
    }
    get timestampOffset() {
      return this._timestampOffset;
    }
    set timestampOffset(v) {
      this._timestampOffset = v;
    }
    get appendWindowStart() {
      return this._appendWindowStart;
    }
    set appendWindowStart(v) {
      this._appendWindowStart = v;
    }
    get appendWindowEnd() {
      return this._appendWindowEnd;
    }
    set appendWindowEnd(v) {
      this._appendWindowEnd = v;
    }
    get buffered() {
      return { length: 0, start: () => 0, end: () => 0 };
    }
    appendBuffer() {}
    remove() {}
  }
  class FakeMediaSource {}
  FakeMediaSource.prototype.addSourceBuffer = function () {
    return new FakeSourceBuffer();
  };
  let nextUrl = 1;
  const urlMap = new Map();
  const fakeWin = {
    MediaSource: FakeMediaSource,
    URL: {
      createObjectURL: (obj) => {
        const u = 'blob:ms-' + nextUrl++;
        urlMap.set(u, obj);
        return u;
      },
      revokeObjectURL: (u) => {
        urlMap.delete(u);
      }
    },
    HTMLMediaElement: FakeMedia,
    EventTarget,
    Event
  };
  let activeSpeed = 1.25;
  const mseHook = mseMod.installMseHook(fakeWin, {
    getSpeed: () => activeSpeed,
    createAudioSink: () => ({ push() {}, discard() {}, reset() {} }),
    onRateRequest: () => {},
    onError: () => {},
    onNativeAudio: () => {}
  });
  const el = new FakeMedia();
  el._playbackRate = 1;
  const ms1 = new FakeMediaSource();
  el.src = fakeWin.URL.createObjectURL(ms1);
  ms1.addSourceBuffer('video/mp4');
  check('m.Ka setup attaches shim at 1.25x', el.playbackRate === 1.25 && Object.prototype.hasOwnProperty.call(el, 'currentTime'));

  activeSpeed = 1;
  const ms2 = new FakeMediaSource();
  const saved = el.playbackRate;
  el.src = fakeWin.URL.createObjectURL(ms2);
  el.playbackRate = saved;
  ms2.addSourceBuffer('video/mp4');
  check('m.Ka 1.25x->1x resets native playbackRate to 1', el._playbackRate === 1, el._playbackRate);
  check('m.Ka 1.25x->1x exposes playbackRate 1', el.playbackRate === 1, el.playbackRate);
  check('m.Ka 1.25x->1x leaves currentTime unshimmed', !Object.prototype.hasOwnProperty.call(el, 'currentTime'));
  mseHook.uninstall();

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}, 100);
