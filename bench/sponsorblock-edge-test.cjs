/**
 * Regression test for SponsorBlock edge cases:
 *  (a) Trailing mute segment after the last skip segment still triggers via real timeupdate.
 *  (b) Live enableSponsorBlock panel toggle destroys/unmutes and recreates SponsorBlock.
 *  (c) HTTP 404 does not hit fallbackAPI; HTTP 500 does hit fallbackAPI.
 *
 * Usage: node bench/sponsorblock-edge-test.cjs [bundle] [legacy|modern]
 */
'use strict';
const crypto = require('crypto');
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
async function waitFor(fn, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return true;
    // eslint-disable-next-line no-await-in-loop -- polling until condition is met
    await sleep(10);
  }
  return fn();
}

const prefix = (id) => crypto.createHash('sha256').update(id).digest('hex').slice(0, 4);
const P_EDGE = prefix('edgevid1');
const P_404 = prefix('vid404');
const P_500 = prefix('vid500');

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
    '<!doctype html><html><head></head><body class="WEB_PAGE_TYPE_WATCH"><ytlr-app>' +
      '<div id="ytlr-player__player-container"><video></video></div></ytlr-app></body></html>',
    {
      runScripts: 'outside-only',
      url: 'https://www.youtube.com/tv#/watch?v=edgevid1',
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
      enableSponsorBlock: true,
      enableMutedSegments: true,
      sbMode_sponsor: 'auto_skip',
      sbMode_selfpromo: 'auto_skip',
      enableReturnYouTubeDislike: false,
      enableAutoLogin: false,
      firstRunHintShown: true
    })
  );
  const nativeRemove = win.Element.prototype.remove;
  if (mode !== 'modern') applyChrome38Downgrade(win);
  win.Element.prototype.remove = nativeRemove;

  const fetchedUrls = [];
  win.fetch = (url) => {
    const u = String(url);
    fetchedUrls.push(u);
    if (u.indexOf('/skipSegments/' + P_EDGE) !== -1) {
      const body = [
        {
          videoID: 'edgevid1',
          segments: [
            { category: 'sponsor', actionType: 'skip', segment: [10, 20], UUID: 's1', videoDuration: 120 },
            { category: 'selfpromo', actionType: 'mute', segment: [50, 60], UUID: 'm1', videoDuration: 120 }
          ]
        }
      ];
      const text = JSON.stringify(body);
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: () => Promise.resolve(JSON.parse(text)),
        text: () => Promise.resolve(text),
        clone() {
          return this;
        }
      });
    }
    if (u.indexOf('/skipSegments/' + P_404) !== -1) {
      return Promise.resolve({
        ok: false,
        status: 404,
        headers: { get: () => null },
        json: () => Promise.reject(new Error('not found')),
        text: () => Promise.resolve('Not Found'),
        clone() {
          return this;
        }
      });
    }
    if (u.indexOf('/skipSegments/' + P_500) !== -1) {
      return Promise.resolve({
        ok: false,
        status: 500,
        headers: { get: () => null },
        json: () => Promise.reject(new Error('server error')),
        text: () => Promise.resolve('Server Error'),
        clone() {
          return this;
        }
      });
    }
    return Promise.reject(new Error('offline'));
  };

  const video = doc.querySelector('video');
  let cur = 0;
  Object.defineProperty(video, 'currentTime', {
    configurable: true,
    get: () => cur,
    set: (v) => {
      cur = v;
    }
  });
  Object.defineProperty(video, 'duration', { configurable: true, get: () => 120 });
  Object.defineProperty(video, 'readyState', { configurable: true, get: () => 4 });
  Object.defineProperty(video, 'paused', { configurable: true, get: () => false });
  video.muted = false;
  video.play = () => Promise.resolve();
  video.pause = () => {};

  win.eval(bundle);

  // (a) Trailing mute segment after the last skip segment
  const ready = await waitFor(
    () => win.sponsorblock && win.sponsorblock.segments && win.sponsorblock.segments.length === 2,
    2500
  );
  check('SponsorBlock loaded edgevid1 segments', ready);

  if (ready) {
    video.dispatchEvent(new win.Event('playing'));
    cur = 25;
    video.dispatchEvent(new win.Event('timeupdate'));
    cur = 55;
    video.dispatchEvent(new win.Event('timeupdate'));
    check('trailing mute segment mutes video via timeupdate after last skip', video.muted === true, video.muted);

    cur = 65;
    video.dispatchEvent(new win.Event('timeupdate'));
    check('leaving trailing mute segment unmutes video', video.muted === false, video.muted);

    // (b) Live enableSponsorBlock toggle in settings panel
    cur = 55;
    video.dispatchEvent(new win.Event('timeupdate'));
    check('re-entered mute segment before toggle off', video.muted === true, video.muted);

    const openedAt = Date.now();
    pressKey(win, 404);
    await waitFor(() => doc.querySelectorAll('.ytng-tab-btn').length > 1, 1000);
    const sbTab = Array.from(doc.querySelectorAll('.ytng-tab-btn')).find(
      (b) => b.textContent.trim() === 'SponsorBlock'
    );
    if (sbTab) sbTab.click();
    const cb = await waitFor(() => doc.querySelector('#ytng-page-sponsor input[type="checkbox"]'), 1000);
    const checkbox = cb ? doc.querySelector('#ytng-page-sponsor input[type="checkbox"]') : null;
    check('SponsorBlock enable checkbox present in panel', !!checkbox);

    if (checkbox) {
      checkbox.click();
      await waitFor(() => win.sponsorblock === null, 500);
      await sleep(50);
      check('toggling enableSponsorBlock OFF sets window.sponsorblock = null', win.sponsorblock === null);
      check('toggling enableSponsorBlock OFF unmutes video', video.muted === false, video.muted);

      checkbox.click();
      const recreated = await waitFor(
        () => win.sponsorblock !== null && win.sponsorblock.videoID === 'edgevid1',
        1000
      );
      check('toggling enableSponsorBlock ON recreates handler for edgevid1', recreated);
    }

    const waitClose = Math.max(0, 560 - (Date.now() - openedAt));
    if (waitClose) await sleep(waitClose);
    pressKey(win, 404);
    await sleep(50);
  }

  // (c) 404 must NOT hit fallbackAPI; 500 MUST hit fallbackAPI
  fetchedUrls.length = 0;
  win.location.hash = '#/watch?v=vid404';
  const saw404Primary = await waitFor(
    () => fetchedUrls.some((u) => u.indexOf('sponsorblock.inf.re') !== -1 && u.indexOf(P_404) !== -1),
    1500
  );
  await sleep(150);
  const saw404Fallback = fetchedUrls.some(
    (u) => u.indexOf('sponsor.ajay.app') !== -1 && u.indexOf(P_404) !== -1
  );
  check('404 hits primary API', saw404Primary, fetchedUrls);
  check('404 does NOT hit fallbackAPI (sponsor.ajay.app)', !saw404Fallback, fetchedUrls);

  fetchedUrls.length = 0;
  win.location.hash = '#/watch?v=vid500';
  const saw500Fallback = await waitFor(
    () => fetchedUrls.some((u) => u.indexOf('sponsor.ajay.app') !== -1 && u.indexOf(P_500) !== -1),
    1500
  );
  check('500 hits fallbackAPI (sponsor.ajay.app)', saw500Fallback, fetchedUrls);

  win.close();
  console.log(`\n${pass} passed, ${fail} failed (${mode})`);
  process.exit(fail ? 1 : 0);
})();
