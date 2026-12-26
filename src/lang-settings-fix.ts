// Adapted third-party code (resolveCommand), see NOTICE.

import {
  ResolveCommandRegistry,
  type ResolveCommandHook
} from './app_api/index';

const SEARCH_LANGUAGES_STORAGE_KEY =
  'yt.leanback.default::search-menu-languages-key';
const EXPIRED_COOKIE = 'Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT';

function getAllPrefCookies(): string[] {
  const PREFIX = 'PREF=';
  const cookies = (document.cookie || '').split(';');
  const values: string[] = [];
  for (let i = 0; i < cookies.length; i++) {
    const part = cookies[i].trim();
    if (part.indexOf(PREFIX) === 0) {
      values.push(part.slice(PREFIX.length));
    }
  }
  return values;
}

function getPrefsCookie(): URLSearchParams {
  const values = getAllPrefCookies();
  const merged = new URLSearchParams();
  // Browsers list longer-path (/tv) cookies before shorter-path (/),
  // so merging first-to-last lets the canonical Path=/ values win.
  for (let i = 0; i < values.length; i++) {
    const parsed = new URLSearchParams(values[i]);
    parsed.forEach((value, key) => {
      merged.set(key, value);
    });
  }
  return merged;
}

function expireStalePrefCookies(): void {
  document.cookie = `PREF=; Path=/tv; ${EXPIRED_COOKIE};`;
  document.cookie = `PREF=; Domain=.youtube.com; Path=/tv; ${EXPIRED_COOKIE};`;
  document.cookie = `PREF=; Path=/; ${EXPIRED_COOKIE};`;
}

function writeCanonicalPrefCookie(prefs: URLSearchParams): void {
  expireStalePrefCookies();
  const date = new Date();
  date.setFullYear(date.getFullYear() + 10);
  document.cookie = `PREF=${prefs.toString()}; Domain=.youtube.com; Path=/; expires=${date.toUTCString()};`;
}

function dedupePrefCookiesOnBoot(): void {
  try {
    if (getAllPrefCookies().length <= 1) return;
    writeCanonicalPrefCookie(getPrefsCookie());
  } catch {
    // Ignore restricted cookie contexts.
  }
}

function clearSearchLanguageStorage(): void {
  try {
    window.localStorage.removeItem(SEARCH_LANGUAGES_STORAGE_KEY);
  } catch {
    // Ignore storage access errors.
  }
}

dedupePrefCookiesOnBoot();

const hook: ResolveCommandHook = function (resolveCommand, payload, extra) {
  const passthrough = () => {
    console.warn(
      '[lang-settings-fix] Passing through due to payload mismatch.'
    );
    return resolveCommand(payload, extra);
  };

  if (
    !payload.setClientSettingEndpoint ||
    typeof payload.setClientSettingEndpoint !== 'object'
  )
    return passthrough();

  const setClientSettingEndpoint = payload.setClientSettingEndpoint as Record<
    string,
    unknown
  >;

  if (!Array.isArray(setClientSettingEndpoint.settingDatas))
    return passthrough();

  const settingDatas: unknown[] = setClientSettingEndpoint.settingDatas;

  const idx = settingDatas.findIndex(
    (setting) =>
      !!setting &&
      typeof setting === 'object' &&
      (setting as { clientSettingEnum?: { item?: unknown } }).clientSettingEnum
        ?.item === 'I18N_LANGUAGE'
  );

  if (idx === -1) return resolveCommand(payload, extra);

  const setting = settingDatas[idx];
  if (!setting || typeof setting !== 'object') return passthrough();

  const lang = (setting as { stringValue?: unknown }).stringValue;
  if (typeof lang !== 'string' || lang.length === 0) return passthrough();

  const prefs = getPrefsCookie();
  prefs.set('hl', lang);
  writeCanonicalPrefCookie(prefs);
  clearSearchLanguageStorage();

  resolveCommand({
    signalAction: {
      signal: 'RELOAD_PAGE'
    }
  });

  return true;
};

ResolveCommandRegistry.getInstance()
  .then((registry) => registry.setHook('setClientSettingEndpoint', hook))
  .catch((e) => {
    console.warn('[lang-settings-fix] hook not installed:', e);
  });