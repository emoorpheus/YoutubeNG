/**
 * preview-cover.js test (modern build).
 * Verifies that hit-testing uses the html.ytng-preview-probe class toggle
 * instead of inserting/removing <style> nodes, clears opaque layers above the
 * preview, and does not trigger OLED True Black's <head> observer.
 *
 * Usage: node bench/preview-cover-test.cjs dist/webOSUserScripts/userScript.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { UA, setUserAgent } = require('./chrome38-env.cjs');

const bundle = fs.readFileSync(process.argv[2] || path.resolve(__dirname, '../dist/webOSUserScripts/userScript.js'), 'utf8');

const dom = new JSDOM(
  '<!doctype html><html><head></head><body class="WEB_PAGE_TYPE_BROWSE"><ytlr-app>' +
  '<div id="cover" style="background-color: rgb(0, 0, 0);"></div>' +
  '<div id="tile"><video id="pv"></video></div>' +
  '</ytlr-app></body></html>',
  { runScripts: 'outside-only', url: 'https://www.youtube.com/tv#/',
    virtualConsole: new VirtualConsole(), pretendToBeVisual: true }
);
const win = dom.window;
const doc = win.document;
setUserAgent(win, UA.webos23);
win.launchParams = '{}';
win.XMLHttpRequest = class { open(){} send(){} setRequestHeader(){} getResponseHeader(){return null;} addEventListener(){} };
win.fetch = () => Promise.reject(new Error('offline'));
win.localStorage.setItem('ytng-configuration', JSON.stringify({
  enableOledCareMode: true, clearPreviewCover: true,
  enableSponsorBlock: false, enableReturnYouTubeDislike: false, firstRunHintShown: true
}));

Object.defineProperty(win, 'innerWidth', { value: 1920, configurable: true });
Object.defineProperty(win, 'innerHeight', { value: 1080, configurable: true });

const cover = doc.getElementById('cover');
const tile = doc.getElementById('tile');
const video = doc.getElementById('pv');
Object.defineProperty(video, 'paused', { value: false, configurable: true });
Object.defineProperty(video, 'ended', { value: false, configurable: true });
video.getBoundingClientRect = () => ({ left: 100, top: 100, width: 320, height: 180, right: 420, bottom: 280 });

let probeClassDuringHitTest = false;
doc.elementsFromPoint = () => {
  probeClassDuringHitTest = doc.documentElement.classList.contains('ytng-preview-probe');
  return [cover, tile, doc.body];
};

let headStyleMutations = 0;
let startedObserving = false;
new win.MutationObserver((records) => {
  if (!startedObserving) return;
  for (const r of records) {
    for (const n of r.addedNodes) if (n.tagName === 'STYLE') headStyleMutations++;
    for (const n of r.removedNodes) if (n.tagName === 'STYLE') headStyleMutations++;
  }
}).observe(doc.head, { childList: true, subtree: true });

win.eval(bundle);

let pass = 0, fail = 0;
const check = (name, ok, extra) => {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' -- ' + extra : '')); }
};

setTimeout(() => {
  startedObserving = true;
  video.dispatchEvent(new win.Event('playing'));
  setTimeout(() => {
    check('probe class toggled ON during elementsFromPoint', probeClassDuringHitTest === true);
    check('probe class removed after elementsFromPoint', !doc.documentElement.classList.contains('ytng-preview-probe'));
    check('opaque cover layer cleared with ytng-preview-cover', cover.classList.contains('ytng-preview-cover'));
    check('zero <style> tags added/removed in <head>', headStyleMutations === 0, headStyleMutations);
    const bundledCss = Array.from(doc.querySelectorAll('style')).map((s) => s.textContent).join('\n');
    check('static probe rule present in bundled CSS', bundledCss.indexOf('ytng-preview-probe') !== -1);
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }, 50);
}, 100);
