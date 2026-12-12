/**
 * Unified JSON.parse registry isolation test + JSON.stringify adblock gate.
 * Verifies that disabling Ad Blocking leaves force-codec, playlist-previews,
 * math-letters, and settings-entry working, and gates isInlinePlaybackNoAd on
 * enableAdBlock.
 *
 * Usage: node bench/json-hooks-test.cjs dist/webOSUserScripts/userScript.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { UA, setUserAgent } = require('./chrome38-env.cjs');

const bundle = fs.readFileSync(process.argv[2] || path.resolve(__dirname, '../dist/webOSUserScripts/userScript.js'), 'utf8');

function boot(cfg) {
  const dom = new JSDOM('<!doctype html><html><body class="WEB_PAGE_TYPE_BROWSE"><ytlr-app></ytlr-app></body></html>',
    { runScripts: 'outside-only', url: 'https://www.youtube.com/tv',
      virtualConsole: new VirtualConsole(), pretendToBeVisual: true });
  const win = dom.window;
  setUserAgent(win, UA.webos23);
  win.launchParams = '{}';
  win.XMLHttpRequest = class { open(){} send(){} setRequestHeader(){} getResponseHeader(){return null;} addEventListener(){} };
  win.fetch = () => Promise.reject(new Error('offline'));
  win.MediaSource = { isTypeSupported: () => true };
  win.localStorage.setItem('ytng-configuration', win.JSON.stringify(Object.assign({
    enableAdBlock: false, enableTrackingBlock: false, enableLegacyEmojiFix: false,
    enableSponsorBlock: false, enableReturnYouTubeDislike: false,
    upgradeThumbnails: false, enableAutoLogin: false, forceVideoCodec: 'vp9',
    firstRunHintShown: true
  }, cfg)));
  win.eval(bundle);
  return win;
}

let pass = 0, fail = 0;
const check = (name, ok, extra) => {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' -- ' + extra : '')); }
};
const pad = 'z'.repeat(1100);

setTimeout(() => {
  const win = boot({ enableAdBlock: false, forceVideoCodec: 'vp9' });

  // 1. force-codec still filters streamingData with Ad Blocking OFF
  const playerRes = win.JSON.parse(JSON.stringify({
    responseContext: { _pad: pad },
    streamingData: {
      adaptiveFormats: [
        { itag: 1, mimeType: 'video/mp4; codecs="av01.0.08M.08"' },
        { itag: 2, mimeType: 'video/webm; codecs="vp9"' },
        { itag: 3, mimeType: 'audio/webm; codecs="opus"' }
      ]
    }
  }));
  const itags = playerRes.streamingData.adaptiveFormats.map((f) => f.itag).join(',');
  check('force-codec still filters with AdBlock OFF', itags === '2,3', itags);

  // 2. playlist-previews still strips startInlinePlaybackCommand with Ad Blocking OFF
  const playlistRes = win.JSON.parse(JSON.stringify({
    responseContext: { _pad: pad },
    contents: { tvBrowseRenderer: { content: { tvSurfaceContentRenderer: { content: {
      twoColumnRenderer: { rightColumn: { playlistVideoListRenderer: { contents: [
        { tileRenderer: { onFocusCommand: { startInlinePlaybackCommand: { videoId: 'x' } } } }
      ] } } }
    } } } } }
  }));
  const rowTile = playlistRes.contents.tvBrowseRenderer.content.tvSurfaceContentRenderer
    .content.twoColumnRenderer.rightColumn.playlistVideoListRenderer.contents[0].tileRenderer;
  check('playlist-previews still strips preview command with AdBlock OFF', !rowTile.onFocusCommand);

  // 3. math-letters still converts Mathematical Alphanumeric Symbols on webOS 5+ with AdBlock OFF
  // U+1D400 = Mathematical Bold Capital A
  const mathRes = win.JSON.parse(JSON.stringify({
    responseContext: { _pad: pad },
    title: '\uD835\uDC00BC'
  }));
  check('math-letters converts bold A with AdBlock OFF', mathRes.title.indexOf('\uD835\uDC00') === -1 && mathRes.title.charAt(0) === 'A', JSON.stringify(mathRes.title));

  // 4. settings-entry still injects item with AdBlock OFF
  const settingsRes = win.JSON.parse(JSON.stringify({
    responseContext: { _pad: pad },
    items: [{ settingCategoryCollectionRenderer: { items: [{ settingActionRenderer: { itemId: 'OTHER' } }] } }]
  }));
  check('settings-entry still injects NG item with AdBlock OFF',
    settingsRes.items[0].settingCategoryCollectionRenderer.items[0].settingActionRenderer.itemId === 'YTNG_SETTINGS');

  // 5. JSON.stringify does NOT inject isInlinePlaybackNoAd when AdBlock is OFF
  const body = { context: { client: {} }, playbackContext: { contentPlaybackContext: { html5Preference: 'HTML5_PREF_WANTS' } } };
  const sOff = win.JSON.stringify(body);
  check('JSON.stringify skips isInlinePlaybackNoAd when AdBlock OFF', sOff.indexOf('isInlinePlaybackNoAd') === -1, sOff);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}, 100);
