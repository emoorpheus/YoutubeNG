/**
 * Forces `isInlinePlaybackNoAd` on outgoing InnerTube player requests.
 *
 * JSON.stringify is a global hook, so YouTube calls it constantly - every
 * localStorage write, every request body, every internal log. The previous
 * implementation ran a breadth-first search over the entire object graph to
 * depth 6 on *every* call, which measured at 3.1x native stringify on a
 * payload containing no playbackContext at all.
 *
 * Two guards fix that:
 *   1. An O(1) direct hit for the shape YouTube actually sends, where
 *      playbackContext sits at the root of the request body.
 *   2. A cheap rejection for everything else: only InnerTube request bodies
 *      carry contentPlaybackContext, and those always carry a `context`
 *      object too. Anything without one is skipped before any walking.
 *
 * The bounded BFS is kept for the case where both are true but the shape has
 * moved, so an InnerTube schema change degrades to "slower" rather than
 * "silently stops working".
 */
import { configGetAll } from '../config';

const cfgSnapshot = configGetAll() as { enableAdBlock?: boolean };
const originalStringify = JSON.stringify;
const hasOwn = Object.prototype.hasOwnProperty;
const MAX_DEPTH = 6;
// Bounds the fallback walk. A request body is a few hundred nodes; anything
// far past that is not the object we are looking for.
const MAX_NODES = 2000;
const DEBUG = false;

function findCtx(root: unknown): Record<string, unknown> | null {
  if (!root || typeof root !== 'object') return null;
  const seen = new Set<object>([root]);
  const queue: unknown[] = [root, 0];
  let i = 0;
  let visited = 0;
  while (i < queue.length) {
    if (++visited > MAX_NODES) return null;
    const node = queue[i++] as Record<string, unknown>;
    const depth = queue[i++] as number;
    const pc = node.playbackContext;
    if (
      pc &&
      typeof pc === 'object' &&
      typeof (pc as Record<string, unknown>).contentPlaybackContext === 'object' &&
      (pc as Record<string, unknown>).contentPlaybackContext !== null
    ) {
      return (pc as Record<string, unknown>).contentPlaybackContext as Record<string, unknown>;
    }
    if (depth >= MAX_DEPTH) continue;
    const nextDepth = depth + 1;
    for (const k in node) {
      if (!hasOwn.call(node, k)) continue;
      const v = node[k];
      if (v && typeof v === 'object' && !seen.has(v)) {
        seen.add(v);
        queue.push(v, nextDepth);
      }
    }
  }
  return null;
}

function stringify(value: any, replacer?: any, space?: any): string {
  if (!cfgSnapshot.enableAdBlock) {
    return originalStringify(value, replacer, space);
  }
  let ctx: Record<string, unknown> | null = null;
  let had = false;
  let prev: unknown;
  try {
    if (value !== null && typeof value === 'object') {
      // (1) The shape YouTube actually sends - no traversal at all.
      const rootPc = (value as Record<string, unknown>).playbackContext;
      if (rootPc && typeof rootPc === 'object') {
        const rootCpc = (rootPc as Record<string, unknown>).contentPlaybackContext;
        if (rootCpc && typeof rootCpc === 'object') {
          ctx = rootCpc as Record<string, unknown>;
        }
      }
      if (
        !ctx &&
        (value as Record<string, unknown>).context &&
        typeof (value as Record<string, unknown>).context === 'object'
      ) {
        // (2) Looks like an InnerTube request, but not the expected shape.
        ctx = findCtx(value);
      }

      if (ctx && ctx.isInlinePlaybackNoAd !== true) {
        had = hasOwn.call(ctx, 'isInlinePlaybackNoAd');
        prev = ctx.isInlinePlaybackNoAd;
        ctx.isInlinePlaybackNoAd = true;
        if (DEBUG) console.info('[JSON.stringify] Set isInlinePlaybackNoAd');
      } else {
        ctx = null;
      }
    }
  } catch {
    ctx = null; // our logic must never break YouTube's serialization
  }

  try {
    return originalStringify(value, replacer, space);
  } finally {
    if (ctx) {
      try {
        if (had) ctx.isInlinePlaybackNoAd = prev;
        else delete ctx.isInlinePlaybackNoAd;
      } catch {
        /* ignore */
      }
    }
  }
}

JSON.stringify = stringify;
