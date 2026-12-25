/**
 * Cancels YouTube's /wake_cast_core request on webOS.
 */

import { FetchRegistry, type FetchRequestInfo } from './hooks';

let initialized = false;

const onCastRequest = (evt: CustomEvent<FetchRequestInfo>) => {
  const { url } = evt.detail;
  if (url.pathname === '/wake_cast_core') evt.preventDefault();
};

export function initBlockWebOSCast() {
  if (initialized) return;
  initialized = true;

  if (window.__ytng_debug__) {
    console.info('[Block WebOS Cast] Initialized');
  }

  FetchRegistry.getInstance().addEventListener('request', onCastRequest);
}