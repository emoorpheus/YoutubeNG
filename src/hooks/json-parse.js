/**
 * Single shared JSON.parse hook registry.
 *
 * Multiple features (adblock, force-codec, playback-speed, settings-entry,
 * playlist-previews, math-letters) need to inspect or transform YouTube's
 * InnerTube JSON responses. Previously each module wrapped JSON.parse on its
 * own, so toggling one off (e.g., Ad Blocking) silently restored an older
 * snapshot and wiped out hooks installed after it.
 *
 * Install once, keep a single fast-path length gate, and let each consumer
 * register/unregister independently by id.
 */

let origParse = JSON.parse;
let installed = false;
const textHooks = [];
const parseHooks = [];
let minLen = Infinity;

function recomputeMinLen() {
  let min = Infinity;
  for (let i = 0; i < textHooks.length; i++) {
    if (textHooks[i].minLength < min) min = textHooks[i].minLength;
  }
  for (let i = 0; i < parseHooks.length; i++) {
    if (parseHooks[i].minLength < min) min = parseHooks[i].minLength;
  }
  minLen = min;
}

function upsertHook(list, id, run, minLength) {
  const entry = {
    id,
    run,
    minLength: typeof minLength === 'number' ? minLength : 500
  };
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) {
      list[i] = entry;
      recomputeMinLen();
      return;
    }
  }
  list.push(entry);
  recomputeMinLen();
}

function removeHook(list, id) {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) {
      list.splice(i, 1);
      recomputeMinLen();
      return true;
    }
  }
  return false;
}

function hookedParse(text, reviver) {
  if (typeof text !== 'string' || text.length < minLen) {
    return origParse.call(this, text, reviver);
  }

  let len = text.length;
  for (let i = 0; i < textHooks.length; i++) {
    const th = textHooks[i];
    if (len < th.minLength) continue;
    try {
      const next = th.run(text);
      if (typeof next === 'string') {
        text = next;
        len = text.length;
      }
    } catch {
      // A text transform must never break JSON parsing.
    }
  }

  const data = origParse.call(this, text, reviver);
  if (!data || typeof data !== 'object') return data;

  for (let i = 0; i < parseHooks.length; i++) {
    const ph = parseHooks[i];
    if (len < ph.minLength) continue;
    try {
      ph.run(data, text);
    } catch {
      // A response hook must never break JSON parsing.
    }
  }

  return data;
}

function install() {
  if (installed) return;
  origParse = JSON.parse;
  JSON.parse = hookedParse;
  installed = true;
}

export function registerJsonTextHook(id, run, minLength) {
  install();
  upsertHook(textHooks, id, run, minLength);
}

export function unregisterJsonTextHook(id) {
  return removeHook(textHooks, id);
}

export function registerJsonParseHook(id, run, minLength) {
  install();
  upsertHook(parseHooks, id, run, minLength);
}

export function unregisterJsonParseHook(id) {
  return removeHook(parseHooks, id);
}

export function hasJsonParseHook(id) {
  for (let i = 0; i < parseHooks.length; i++) {
    if (parseHooks[i].id === id) return true;
  }
  for (let i = 0; i < textHooks.length; i++) {
    if (textHooks[i].id === id) return true;
  }
  return false;
}

install();
