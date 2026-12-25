const DEBUG = false;

export let simulatorMode = false;
let cachedWebOSVersion = undefined;

const WEBOS_YEAR_MAP = {
  2016: 3,
  2017: 3,
  2018: 4,
  2019: 4,
  2020: 5,
  2021: 6,
  2022: 22,
  2023: 23,
  2024: 24,
  2025: 25
};

export function getWebOSVersion() {
  if (cachedWebOSVersion !== undefined) {
    return cachedWebOSVersion;
  }

  const ua = window.navigator.userAgent;

  // 1. Platform year (from 2022 the version itself, before that the table).
  const platformMatch = ua.match(/webOS\.TV-(\d{4})/);
  const year = platformMatch ? parseInt(platformMatch[1], 10) : 0;
  const byYear = year >= 2022 ? year - 2000 : WEBOS_YEAR_MAP[year];

  // 2. Firmware version: 33.x is webOS 25, 43.x is webOS 26 (LG Re:New TVs keep
  // their build year in webOS.TV-YYYY while running a newer webOS; upstream 0.8.6 b3 #236).
  const firmwareMatch = ua.match(/_TV_O18\/((\d+)\.\d+\.\d+)/);
  const major = firmwareMatch ? parseInt(firmwareMatch[2], 10) : 0;
  const byFirmware = major >= 33 ? 22 + Math.floor(major / 10) : 0;

  if (byYear || byFirmware) {
    if (byFirmware > (byYear || 0)) {
      cachedWebOSVersion = byFirmware;
      if (DEBUG) console.info(`[WebOSUtils] Detected webOS ${byFirmware} via firmware version: ${firmwareMatch[1]}`);
    } else {
      cachedWebOSVersion = byYear;
      if (DEBUG) console.info(`[WebOSUtils] Detected webOS ${byYear} via platform year: ${year}`);
    }
    return cachedWebOSVersion;
  }

  // 3. Fallback: Chrome version detection (for simulator environments)
  const chromeMatch = ua.match(/Chrome\/(\d+)/);
  if (chromeMatch) {
    const chromeVersion = parseInt(chromeMatch[1], 10);
    if (DEBUG) console.info(`[WebOSUtils] Detected Chrome version: ${chromeVersion} (simulator mode)`);
    simulatorMode = true;

    if (chromeVersion >= 120) {
      cachedWebOSVersion = 25;
    } else if (chromeVersion <= 53) { // webOS 4
      cachedWebOSVersion = 4;
    } else {
      cachedWebOSVersion = 6;
    }
    return cachedWebOSVersion;
  }

  console.warn('[WebOSUtils] Could not detect webOS version from user agent. Defaulting to 6.');
  return cachedWebOSVersion = 6;
}

export function isWebOS25() {
  return getWebOSVersion() >= 25;
}

export function isLegacyWebOS() {
  const version = getWebOSVersion();
  return version >= 3 && version <= 6;
}