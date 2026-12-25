// Adapted third-party code (resolveCommand), see NOTICE.

import {
  ResolveCommandRegistry,
  type ResolveCommandHook
} from './app_api/index';

function getPrefsCookie() {
  const PREFIX = 'PREF=';

  const cookies = document.cookie.split(';');
  let str: string | undefined;
  for (let i = 0; i < cookies.length; i++) {
    const part = cookies[i].trim();
    if (part.startsWith(PREFIX)) {
      str = part.slice(PREFIX.length);
      break;
    }
  }
  if (!str) return new URLSearchParams();

  return new URLSearchParams(str);
}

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

  const date = new Date();
  date.setFullYear(date.getFullYear() + 10);

  const prefs = getPrefsCookie();
  prefs.set('hl', lang);
  document.cookie = `PREF=${prefs.toString()}; Domain=.youtube.com; Path=/; expires=${date.toUTCString()};`;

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