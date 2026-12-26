/**
 * Regression test for src/lang-settings-fix.ts and src/i18n/index.js PREF handling.
 *
 * Verifies:
 *  1. Boot deduplicates conflicting PREF cookies (e.g. Path=/tv shadowing Path=/),
 *     expiring stale variants and writing one canonical Domain=.youtube.com; Path=/
 *     cookie where canonical (last) values win while preserving extra keys.
 *  2. Boot does NOT touch cookies when there are 0 or 1 PREF entries.
 *  3. I18N_LANGUAGE changes write canonical PREF (expiring stale variants),
 *     remove yt.leanback.default::search-menu-languages-key, and reload the page.
 *  4. Non-language setClientSettingEndpoint payloads pass through untouched
 *     without clearing search-menu-languages-key.
 *  5. i18n prefsHl() uses the last (canonical Path=/) PREF entry when duplicate
 *     PREF cookies are present (uiLanguage: 'auto', no ytcfg, navigator.language='en-US').
 *
 * Usage: node bench/lang-settings-fix-test.cjs <bundle> [legacy|modern]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { UA, setUserAgent, applyChrome38Downgrade } = require('./chrome38-env.cjs');

const bundle = fs.readFileSync(
  process.argv[2] || path.resolve(__dirname, '../dist/webOSUserScripts/userScript.js'),
  'utf8'
);
const mode = process.argv[3] || 'modern';
const SEARCH_KEY = 'yt.leanback.default::search-menu-languages-key';

function boot({ initialCookie, uiLanguage = 'en', navLang = 'en-US', searchLangs = null }) {
  const dom = new JSDOM(
    '<!doctype html><html><head></head><body class="WEB_PAGE_TYPE_BROWSE"><ytlr-app></ytlr-app></body></html>',
    {
      runScripts: 'outside-only',
      url: 'https://www.youtube.com/tv#/',
      virtualConsole: new VirtualConsole(),
      pretendToBeVisual: true
    }
  );
  const win = dom.window;
  if (mode === 'legacy') {
    applyChrome38Downgrade(win);
    setUserAgent(win, UA.webos3);
  } else {
    setUserAgent(win, UA.webos23);
  }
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
  Object.defineProperty(win.navigator, 'language', {
    configurable: true,
    get: () => navLang
  });

  const cookieWrites = [];
  Object.defineProperty(win.document, 'cookie', {
    configurable: true,
    get: () => initialCookie,
    set: (val) => {
      cookieWrites.push(String(val));
    }
  });

  const resolvedCommands = [];
  function FakeCommandBus() {}
  FakeCommandBus.instance = {
    resolveCommand(payload, extra) {
      resolvedCommands.push({ payload, extra });
      return true;
    }
  };
  win._yttv = { FakeCommandBus };

  win.localStorage.setItem(
    'ytng-configuration',
    JSON.stringify({
      uiLanguage,
      enableAdBlock: false,
      enableSponsorBlock: false,
      enableReturnYouTubeDislike: false,
      enablePlaybackSpeed: false,
      enableAutoLogin: false,
      firstRunHintShown: true
    })
  );
  if (searchLangs !== null) {
    win.localStorage.setItem(SEARCH_KEY, JSON.stringify({ data: searchLangs }));
  }

  win.eval(bundle);
  return { win, cookieWrites, resolvedCommands, bus: FakeCommandBus.instance };
}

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

function hasCanonicalPrefWrite(writes, expectedPairs) {
  const last = writes[writes.length - 1] || '';
  if (!last.startsWith('PREF=')) return false;
  if (!/Domain=\.youtube\.com/i.test(last) || !/Path=\/(?:;|$)/i.test(last)) return false;
  const raw = last.slice(5).split(';')[0];
  const sp = new URLSearchParams(raw);
  return Object.keys(expectedPairs).every((k) => sp.get(k) === expectedPairs[k]);
}

function hasStaleExpirations(writes) {
  const hasTvHost = writes.some((w) => /^PREF=;\s*Path=\/tv;\s*Max-Age=0/i.test(w));
  const hasTvDom = writes.some((w) => /^PREF=;\s*Domain=\.youtube\.com;\s*Path=\/tv;\s*Max-Age=0/i.test(w));
  const hasRootHost = writes.some((w) => /^PREF=;\s*Path=\/;\s*Max-Age=0/i.test(w));
  return hasTvHost && hasTvDom && hasRootHost;
}

setTimeout(async () => {
  const flushHooks = () => new Promise((r) => setTimeout(r, 25));
  // 1. Boot deduplicates duplicate PREF cookies, canonical (last) wins
  const env1 = boot({ initialCookie: 'PREF=hl=en&f6=400; other=1; PREF=hl=ru&tz=UTC' });
  check('boot expires stale PREF variants on duplicates', hasStaleExpirations(env1.cookieWrites), env1.cookieWrites);
  check(
    'boot writes merged canonical PREF with last hl winning',
    hasCanonicalPrefWrite(env1.cookieWrites, { hl: 'ru', f6: '400', tz: 'UTC' }),
    env1.cookieWrites
  );

  // 2. Boot is a no-op with 0 or 1 PREF cookie
  const env2a = boot({ initialCookie: 'other=1; foo=bar' });
  const env2b = boot({ initialCookie: 'PREF=hl=ru; other=1' });
  check('boot writes no PREF cookie when 0 present', env2a.cookieWrites.filter((w) => w.startsWith('PREF=')).length === 0, env2a.cookieWrites);
  check('boot writes no PREF cookie when 1 present', env2b.cookieWrites.filter((w) => w.startsWith('PREF=')).length === 0, env2b.cookieWrites);

  // 3. I18N_LANGUAGE expires stale PREF, writes canonical PREF, clears search-menu-languages-key, reloads
  const env3 = boot({
    initialCookie: 'PREF=hl=en&f6=400',
    searchLangs: ['en', 'ru']
  });
  await flushHooks();
  env3.cookieWrites.length = 0;
  env3.resolvedCommands.length = 0;
  const ret3 = env3.bus.resolveCommand({
    setClientSettingEndpoint: {
      settingDatas: [{ clientSettingEnum: { item: 'I18N_LANGUAGE' }, stringValue: 'ru' }]
    }
  });
  check('I18N_LANGUAGE hook returns true', ret3 === true, ret3);
  check('I18N_LANGUAGE removes search-menu-languages-key', env3.win.localStorage.getItem(SEARCH_KEY) === null, env3.win.localStorage.getItem(SEARCH_KEY));
  check('I18N_LANGUAGE expires stale PREF variants', hasStaleExpirations(env3.cookieWrites), env3.cookieWrites);
  check('I18N_LANGUAGE writes canonical PREF=hl=ru keeping f6=400', hasCanonicalPrefWrite(env3.cookieWrites, { hl: 'ru', f6: '400' }), env3.cookieWrites);
  check(
    'I18N_LANGUAGE triggers RELOAD_PAGE',
    env3.resolvedCommands.length === 1 &&
      env3.resolvedCommands[0].payload &&
      env3.resolvedCommands[0].payload.signalAction &&
      env3.resolvedCommands[0].payload.signalAction.signal === 'RELOAD_PAGE',
    env3.resolvedCommands
  );

  // 4. Other setClientSettingEndpoint payloads pass through without clearing search-menu-languages-key
  const env4 = boot({ initialCookie: 'PREF=hl=ru', searchLangs: ['en', 'ru'] });
  await flushHooks();
  env4.resolvedCommands.length = 0;
  env4.cookieWrites.length = 0;
  const safetyPayload = {
    setClientSettingEndpoint: {
      settingDatas: [{ clientSettingEnum: { item: 'SAFETY_MODE' }, boolValue: true }]
    }
  };
  env4.bus.resolveCommand(safetyPayload);
  check('non-language setting preserves search-menu-languages-key', env4.win.localStorage.getItem(SEARCH_KEY) !== null);
  check('non-language setting writes no PREF cookie', env4.cookieWrites.length === 0, env4.cookieWrites);
  check(
    'non-language setting passes original payload through',
    env4.resolvedCommands.length === 1 && env4.resolvedCommands[0].payload === safetyPayload,
    env4.resolvedCommands
  );

  // 5. i18n prefsHl picks canonical (last) PREF entry when duplicates exist
  const env5 = boot({
    initialCookie: 'PREF=hl=en; PREF=hl=ru',
    uiLanguage: 'auto',
    navLang: 'en-US'
  });
  const openEvt = new env5.win.KeyboardEvent('keydown', { bubbles: true, cancelable: true });
  Object.defineProperty(openEvt, 'keyCode', { get: () => 404, configurable: true });
  env5.win.document.body.dispatchEvent(openEvt);
  const panelText = (env5.win.document.querySelector('.ytng-ui-container') || {}).textContent || '';
  check(
    'i18n prefsHl uses canonical last PREF (renders Russian panel)',
    panelText.indexOf('Настройки') !== -1 || panelText.indexOf('Воспроизведение') !== -1 || panelText.indexOf('Блокировка рекламы') !== -1,
    panelText.slice(0, 120)
  );

  console.log(`\n${pass} passed, ${fail} failed (${mode})`);
  process.exit(fail ? 1 : 0);
}, 100);
