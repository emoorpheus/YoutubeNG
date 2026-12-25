/**
 * Regression test for playback speed cleanup and Yellow key gating:
 *  (a) installMseHook().uninstall() detaches ElementShim own-property overrides.
 *  (b) restorePosition interval is cancelled when navigating away from Watch.
 *  (c) Yellow key (405/170) is ignored on Home and while the settings panel is open,
 *      and cycles speed once back on Watch with the panel closed.
 *
 * Usage: node bench/playback-speed-cleanup-test.cjs [bundle] [modern]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { UA, setUserAgent } = require('./chrome38-env.cjs');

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

function sendYellow(win, code) {
  const e = new win.KeyboardEvent('keydown', { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'keyCode', { get: () => code, configurable: true });
  win.document.body.dispatchEvent(e);
}

function sendGreen(win) {
  const e = new win.KeyboardEvent('keydown', { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'keyCode', { get: () => 404, configurable: true });
  win.document.body.dispatchEvent(e);
}

function boot(initialClass, initialHash) {
  const dom = new JSDOM(
    `<!doctype html><html><head></head><body class="${initialClass}"><ytlr-app>` +
      '<div id="ytlr-player__player-container"><div id="ytlr-player__player-container-player"></div><video></video></div>' +
      '</ytlr-app></body></html>',
    {
      runScripts: 'outside-only',
      url: 'https://www.youtube.com/tv' + initialHash,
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
      enablePlaybackSpeed: true,
      enableSponsorBlock: false,
      enableReturnYouTubeDislike: false,
      enableAutoLogin: false,
      firstRunHintShown: true
    })
  );
  return win;
}

(async () => {
  // (a) Direct ESM test: installMseHook uninstall() detaches ElementShim
  const { installMseHook } = await import('../src/speed/mse-hook.js');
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
  class FakeMediaSource {
    addSourceBuffer() {
      return new FakeSourceBuffer();
    }
  }
  class FakeHTMLMediaElement {
    constructor() {
      this._src = '';
      this._currentTime = 0;
      this._duration = 100;
      this._playbackRate = 1;
    }
    get src() {
      return this._src;
    }
    set src(v) {
      this._src = v;
    }
    get currentTime() {
      return this._currentTime;
    }
    set currentTime(v) {
      this._currentTime = v;
    }
    get duration() {
      return this._duration;
    }
    get buffered() {
      return { length: 0, start: () => 0, end: () => 0 };
    }
    get seekable() {
      return { length: 0, start: () => 0, end: () => 0 };
    }
    get playbackRate() {
      return this._playbackRate;
    }
    set playbackRate(v) {
      this._playbackRate = v;
    }
  }
  let nextUrl = 1;
  const fakeWin = {
    MediaSource: FakeMediaSource,
    HTMLMediaElement: FakeHTMLMediaElement,
    URL: {
      createObjectURL: () => 'blob:mock/' + nextUrl++,
      revokeObjectURL: () => {}
    },
    EventTarget: class {
      addEventListener() {}
      removeEventListener() {}
      dispatchEvent() {}
    },
    Event: class {
      constructor(type) {
        this.type = type;
      }
    }
  };
  const hook = installMseHook(fakeWin, {
    getSpeed: () => 1.5,
    createAudioSink: () => ({ push() {}, discard() {}, reset() {} }),
    onRateRequest: () => {},
    onError: () => {},
    onNativeAudio: () => {}
  });
  const fakeVideo = new FakeHTMLMediaElement();
  const ms = new FakeMediaSource();
  fakeVideo.src = fakeWin.URL.createObjectURL(ms);
  ms.addSourceBuffer('video/mp4');
  const attachedBefore = Object.prototype.hasOwnProperty.call(fakeVideo, 'currentTime');
  hook.uninstall();
  const attachedAfter = Object.prototype.hasOwnProperty.call(fakeVideo, 'currentTime');
  check('installMseHook attaches ElementShim own currentTime at 1.5x', attachedBefore === true);
  check('installMseHook.uninstall() detaches ElementShim own currentTime', attachedAfter === false);

  // (b) restorePosition cancelled on navigation
  {
    const win = boot('WEB_PAGE_TYPE_WATCH', '#/watch?v=spd123');
    let now = 100;
    let state = 1;
    const seekCalls = [];
    const p = win.document.getElementById('ytlr-player__player-container-player');
    Object.assign(p, {
      getCurrentTime: () => now,
      getVideoData: () => ({ video_id: 'spd123' }),
      loadVideoById: (_id, at) => {
        now = at - 25;
        state = 3;
      },
      seekTo: (t) => seekCalls.push(t),
      setPlaybackQualityRange: () => {},
      getPlayerState: () => state,
      getPlaybackQuality: () => 'hd1080',
      getPlaybackRate: () => 1,
      setPlaybackRate: () => {}
    });
    win.eval(bundle);
    await sleep(50);

    now = 100;
    win.ytngSpeed.setSpeed(1.5, { immediate: true });
    win.document.body.className = 'WEB_PAGE_TYPE_BROWSE';
    win.location.hash = '#/';
    state = 1;
    await sleep(400);
    check('restorePosition cancelled on navigation away from Watch', seekCalls.length === 0, seekCalls);
    win.close();
  }

  // (c) Yellow key (405/170) ignored on Home and while settings panel is open
  {
    const win = boot('WEB_PAGE_TYPE_BROWSE', '#/');
    const p = win.document.getElementById('ytlr-player__player-container-player');
    Object.assign(p, {
      getCurrentTime: () => 0,
      getVideoData: () => ({ video_id: 'spd456' }),
      loadVideoById: () => {},
      setPlaybackQualityRange: () => {},
      getPlayerState: () => 1,
      getPlaybackQuality: () => 'hd1080',
      getPlaybackRate: () => 1,
      setPlaybackRate: () => {}
    });
    win.eval(bundle);
    await sleep(50);

    sendYellow(win, 405);
    check('Yellow (405) ignored on Home', win.ytngSpeed.getSpeed() === 1, win.ytngSpeed.getSpeed());

    win.document.body.className = 'WEB_PAGE_TYPE_WATCH';
    win.location.hash = '#/watch?v=spd456';
    await sleep(50);

    sendGreen(win);
    await sleep(600);
    const panel = win.document.querySelector('.ytng-ui-container');
    check('settings panel is open', !!panel && panel.style.display !== 'none');

    sendYellow(win, 405);
    sendYellow(win, 170);
    check(
      'Yellow (405/170) ignored while settings panel is open',
      win.ytngSpeed.getSpeed() === 1,
      win.ytngSpeed.getSpeed()
    );

    sendGreen(win);
    await sleep(50);
    sendYellow(win, 405);
    check(
      'Yellow (405) cycles speed to 1.25 on Watch after closing panel',
      win.ytngSpeed.getSpeed() === 1.25,
      win.ytngSpeed.getSpeed()
    );
    win.close();
  }

  console.log(`\n${pass} passed, ${fail} failed (${mode})`);
  process.exit(fail ? 1 : 0);
})();
