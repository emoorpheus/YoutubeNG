// Playlist pages play no tile preview. YouTube sends a preview command
// (startInlinePlaybackCommand) for each row of a playlist page too (Watch
// Later and every other VL... list), where the TV app plays it full screen
// behind the page (sound only) and opens the video by itself after ~40 s
// (NicholasBly/youtube-webos#227; foxi69/youtube-webos 94efeb3).
//
// Ported from upstream youtube-webos 0.8.6-b2.
import { registerJsonParseHook } from './hooks/json-parse.js';

const PLAYLIST_ROWS_PATH = [
  'contents',
  'tvBrowseRenderer',
  'content',
  'tvSurfaceContentRenderer',
  'content',
  'twoColumnRenderer',
  'rightColumn',
  'playlistVideoListRenderer'
];

function getPlaylistList(data) {
  if (data.continuationContents) {
    return data.continuationContents.playlistVideoListContinuation;
  }
  let cur = data;
  for (let i = 0; i < PLAYLIST_ROWS_PATH.length; i++) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = cur[PLAYLIST_ROWS_PATH[i]];
  }
  return cur;
}

/**
 * Takes the preview command off every row of the playlist in `data`, and the
 * row's focus command with it when that was all it held. Returns how many rows
 * lost one.
 */
export function dropPlaylistRowPreviews(data) {
  const list = getPlaylistList(data);
  if (!list || !Array.isArray(list.contents)) return 0;
  let dropped = 0;
  const rows = list.contents;
  for (let i = 0; i < rows.length; i++) {
    const tile = rows[i] && rows[i].tileRenderer;
    const focus = tile && tile.onFocusCommand;
    if (!focus || !focus.startInlinePlaybackCommand) continue;
    delete focus.startInlinePlaybackCommand;
    if (Object.keys(focus).length === 0) delete tile.onFocusCommand;
    dropped++;
  }
  return dropped;
}

registerJsonParseHook('playlist-previews', (data) => {
  if (Array.isArray(data)) return;
  if (data.responseContext === undefined && data.continuationContents === undefined) return;
  dropPlaylistRowPreviews(data);
}, 500);
