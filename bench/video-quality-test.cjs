/**
 * video-quality.js Force Max Quality logic test.
 * Verifies that lower resolutions (large/hd720/hd1080) are upgraded when a
 * higher level is available, already-max levels are skipped, and the speed cap
 * still suspends Force Max Quality.
 *
 * Usage: node bench/video-quality-test.cjs dist/webOSUserScripts/userScript.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { UA, setUserAgent } = require('./chrome38-env.cjs');

const bundle = fs.readFileSync(process.argv[2] || path.resolve(__dirname, '../dist/webOSUserScripts/userScript.js'), 'utf8');

let pass = 0, fail = 0;
const check = (name, ok, extra) => {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' -- ' + JSON.stringify(extra) : '')); }
};

function runCase({ current, available, speed, videoId, state = 3 }) {
  return new Promise((resolve) => {
    const dom = new JSDOM(
      '<!doctype html><html><body class="WEB_PAGE_TYPE_WATCH"><ytlr-app>' +
      '<div id="ytlr-player__player-container"><div id="ytlr-player__player-container-player"></div><video></video></div>' +
      '</ytlr-app></body></html>',
      { runScripts: 'outside-only', url: 'https://www.youtube.com/tv#/watch?v=' + videoId,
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
      forceHighResVideo: true, enablePlaybackSpeed: true,
      enableSponsorBlock: false, enableReturnYouTubeDislike: false, firstRunHintShown: true
    }));

    const calls = [];
    const p = win.document.getElementById('ytlr-player__player-container-player');
    let stateCb = null;
    Object.assign(p, {
      getPlayerState: () => state,
      getPlaybackQuality: () => current,
      getPlaybackQualityLabel: () => current,
      getAvailableQualityLevels: () => available,
      getVideoData: () => ({ video_id: videoId }),
      setPlaybackQualityRange: (a, b) => calls.push(['range', a, b]),
      setPlaybackQuality: (q) => calls.push(['set', q]),
      loadVideoById: () => {},
      getCurrentTime: () => 0,
      addEventListener: (ev, cb) => { if (ev === 'onStateChange') stateCb = cb; },
      removeEventListener: () => {}
    });

    win.eval(bundle);
    if (speed && speed > 1 && win.ytngSpeed) {
      win.ytngSpeed.setSpeed(speed, { immediate: true });
      calls.length = 0;
    }
    if (stateCb) stateCb({ data: state });
    setTimeout(() => {
      win.close();
      resolve(calls);
    }, 50);
  });
}

(async () => {
  const c1 = await runCase({ current: 'large', available: ['hd2160', 'hd1080', 'hd720', 'large'], videoId: 'vid480' });
  check('480p (large) upgraded when 2160p available', c1.some((x) => x[0] === 'range' && x[1] === 'highres'), c1);

  const c2 = await runCase({ current: 'hd720', available: ['hd1080', 'hd720'], videoId: 'vid720' });
  check('720p upgraded when 1080p available', c2.some((x) => x[0] === 'range' && x[1] === 'highres'), c2);

  const c3 = await runCase({ current: 'hd1080', available: ['hd1080', 'hd720', 'large'], videoId: 'vid1080max' });
  check('1080p skipped when 1080p is highest available', !c3.some((x) => x[0] === 'range' && x[1] === 'highres'), c3);

  const c4 = await runCase({ current: 'hd2160', available: ['hd2160', 'hd1080'], videoId: 'vid2160max' });
  check('2160p skipped when already at max', !c4.some((x) => x[0] === 'range' && x[1] === 'highres'), c4);

  const c5 = await runCase({ current: 'hd720', available: [], videoId: 'vidnoavail', state: 1 });
  check('720p upgraded on PLAYING when available list is empty', c5.some((x) => x[0] === 'range' && x[1] === 'highres'), c5);

  const c6 = await runCase({ current: 'hd1080', available: ['hd2160', 'hd1080'], speed: 1.5, videoId: 'vidcap' });
  check('speed cap (>1x) prevents highres forcing', !c6.some((x) => x[0] === 'range' && x[1] === 'highres'), c6);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
