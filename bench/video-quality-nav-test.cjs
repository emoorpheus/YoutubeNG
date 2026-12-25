/**
 * Regression test for video-quality.js Home->Watch navigation and shared
 * yt-player-state-change publishing with forceHighResVideo disabled.
 *
 * Verifies:
 *  - Booting on Home (WEB_PAGE_TYPE_BROWSE) and advancing past 10s of 200ms
 *    startup poll intervals does not permanently suppress Watch attachment.
 *  - Navigating to Watch mounts the player listener and dispatches
 *    yt-player-state-change with detail.videoId even when forceHighResVideo
 *    is false.
 *
 * Usage: node bench/video-quality-nav-test.cjs [bundle] [legacy|modern]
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

(async () => {
  const dom = new JSDOM(
    '<!doctype html><html><head></head><body class="WEB_PAGE_TYPE_BROWSE"><ytlr-app>' +
      '<div id="ytlr-player__player-container"><video></video></div></ytlr-app></body></html>',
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
  win.localStorage.setItem(
    'ytng-configuration',
    JSON.stringify({
      forceHighResVideo: false,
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

  // Accelerate 200ms startup polling so >55 iterations elapse without sleeping 10 real seconds.
  const origSetTimeout = win.setTimeout;
  let poll200Count = 0;
  win.setTimeout = function (fn, delay, ...args) {
    if (delay === 200) {
      poll200Count++;
      return origSetTimeout.call(this, fn, 1, ...args);
    }
    return origSetTimeout.call(this, fn, delay, ...args);
  };

  win.eval(bundle);
  // Give any Home 200ms startup poll time to run past 55 iterations (>10s simulated).
  await sleep(220);

  const stateEvents = [];
  win.addEventListener('yt-player-state-change', (evt) => {
    stateEvents.push(evt && evt.detail ? evt.detail : null);
  });

  let state = 3;
  let addCalls = 0;
  let stateCb = null;
  const container = doc.getElementById('ytlr-player__player-container');
  const player = doc.createElement('div');
  player.id = 'ytlr-player__player-container-player';
  Object.assign(player, {
    getPlayerState: () => state,
    getVideoData: () => ({ video_id: 'navvid123' }),
    setPlaybackQualityRange: () => {},
    addEventListener: (ev, cb) => {
      if (ev === 'onStateChange') {
        addCalls++;
        stateCb = cb;
      }
    },
    removeEventListener: () => {}
  });
  container.appendChild(player);

  doc.body.className = 'WEB_PAGE_TYPE_WATCH';
  win.location.hash = '#/watch?v=navvid123';
  await sleep(120);

  state = 1;
  if (stateCb) stateCb({ data: 1 });
  await sleep(50);

  check(
    'player onStateChange listener attached after Home->Watch navigation',
    addCalls > 0,
    { addCalls, poll200Count }
  );
  check(
    'yt-player-state-change fires with detail.videoId even with forceHighResVideo off',
    stateEvents.some((d) => d && d.videoId === 'navvid123' && d.state === 1),
    { stateEvents, poll200Count }
  );

  win.close();
  console.log(`\n${pass} passed, ${fail} failed (${mode})`);
  process.exit(fail ? 1 : 0);
})();
