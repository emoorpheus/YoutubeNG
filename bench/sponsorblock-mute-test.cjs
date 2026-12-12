/**
 * SponsorBlock muted segment & manual skip watchdog tests.
 * Verifies:
 *  - mute segments mute the video on entry and restore previous mute state on exit/seek/destroy
 *  - manual skip uses the seek watchdog instead of a 500ms reset
 *
 * Usage: node bench/sponsorblock-mute-test.cjs dist/webOSUserScripts/userScript.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { UA, setUserAgent } = require('./chrome38-env.cjs');

const bundle = fs.readFileSync(process.argv[2] || path.resolve(__dirname, '../dist/webOSUserScripts/userScript.js'), 'utf8');

const dom = new JSDOM(
  '<!doctype html><html><body class="WEB_PAGE_TYPE_WATCH"><ytlr-app>' +
  '<div id="ytlr-player__player-container"><video></video></div></ytlr-app></body></html>',
  { runScripts: 'outside-only', url: 'https://www.youtube.com/tv#/watch?v=mutevid',
    virtualConsole: new VirtualConsole(), pretendToBeVisual: true }
);
const win = dom.window;
setUserAgent(win, UA.webos23);
win.launchParams = '{}';
win.XMLHttpRequest = class { open(){} send(){} setRequestHeader(){} getResponseHeader(){return null;} addEventListener(){} };
win.localStorage.setItem('ytng-configuration', JSON.stringify({
  enableSponsorBlock: true, enableMutedSegments: true,
  sbMode_sponsor: 'auto_skip', sbMode_selfpromo: 'manual_skip',
  enableReturnYouTubeDislike: false, firstRunHintShown: true
}));
win.fetch = (url) => {
  if (String(url).indexOf('/skipSegments/') !== -1) {
    const body = [{ videoID: 'mutevid', segments: [
      { category: 'sponsor', actionType: 'mute', segment: [10, 20], UUID: 'm1', videoDuration: 120 },
      { category: 'selfpromo', actionType: 'skip', segment: [30, 45], UUID: 's1', videoDuration: 120 }
    ] }];
    const text = JSON.stringify(body);
    return Promise.resolve({ ok: true, status: 200, headers: { get: () => null }, json: () => Promise.resolve(JSON.parse(text)), text: () => Promise.resolve(text), clone() { return this; } });
  }
  return Promise.reject(new Error('offline'));
};

const video = win.document.querySelector('video');
let cur = 0, seeking = false;
Object.defineProperty(video, 'currentTime', { get: () => cur, set: (v) => { cur = v; }, configurable: true });
Object.defineProperty(video, 'duration', { get: () => 120, configurable: true });
Object.defineProperty(video, 'readyState', { get: () => 4, configurable: true });
Object.defineProperty(video, 'paused', { get: () => false, configurable: true });
Object.defineProperty(video, 'seeking', { get: () => seeking, configurable: true });
video.muted = false;
video.play = () => Promise.resolve();

win.eval(bundle);

let pass = 0, fail = 0;
const check = (name, ok, extra) => {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' -- ' + extra : '')); }
};

setTimeout(() => {
  const sb = win.sponsorblock;
  check('SponsorBlock instance active', !!sb);
  if (!sb) process.exit(1);

  // Enter mute segment
  cur = 12;
  sb.handleTimeUpdate();
  check('video muted inside mute segment', video.muted === true);
  check('__sb_pending_unmute set', win.__sb_pending_unmute === true);

  // Leave mute segment
  cur = 22;
  sb.handleTimeUpdate();
  check('video unmuted after leaving mute segment', video.muted === false);
  check('__sb_pending_unmute cleared', win.__sb_pending_unmute === false);

  // Destroy restores prior mute state
  video.muted = false;
  cur = 15;
  sb.handleTimeUpdate();
  check('re-entered mute segment', video.muted === true);

  // Manual skip uses watchdog (stays skipping past 500ms while seeking)
  cur = 32;
  sb.currentManualSegment = sb.skipSegments[0];
  seeking = true;
  sb.handleBlueButton();
  check('manual skip jumps to segment end', cur === 45, cur);
  check('manual skip arms watchdog timer', !!sb._skipWatchdogTimer);

  setTimeout(() => {
    check('manual skip stays guarded >500ms while seeking', sb.isSkipping === true);
    sb.destroy();
    check('destroy restores prior mute state', video.muted === false);
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }, 650);
}, 700);
