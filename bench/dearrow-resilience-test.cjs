/**
 * Regression test for DeArrow thumbnail resilience:
 *  (a) Stalled Image loads time out instead of exhausting MAX_CONCURRENT (4)
 *      slots, so subsequent videos complete and receive their thumbnails.
 *  (b) Toggling enableDeArrow OFF during an in-flight canvas.toBlob() revokes
 *      the late blob: URL and prevents it from repopulating caches.
 *
 * Usage: node bench/dearrow-resilience-test.cjs [bundle] [modern|legacy]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { applyChrome38Downgrade, UA, setUserAgent } = require('./chrome38-env.cjs');

const bundle = fs.readFileSync(
  process.argv[2] || path.resolve(__dirname, '../dist/webOSUserScripts/userScript.js'),
  'utf8'
);
const mode = process.argv[3] || 'modern';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return true;
    // eslint-disable-next-line no-await-in-loop -- polling until condition is met
    await sleep(10);
  }
  return fn();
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

function tile(id, title) {
  return {
    tileRenderer: {
      contentId: id,
      contentType: 'TILE_CONTENT_TYPE_VIDEO',
      header: {
        tileHeaderRenderer: {
          thumbnail: { thumbnails: [{ url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }] }
        }
      },
      metadata: { tileMetadataRenderer: { title: { simpleText: title } } }
    }
  };
}

const response = (tiles) =>
  JSON.stringify({ responseContext: {}, contents: tiles, padding: 'x'.repeat(600) });

function render(win, data) {
  const app = win.document.querySelector('ytlr-app');
  for (const item of data.contents) {
    const tr = item.tileRenderer;
    const el = win.document.createElement('ytlr-tile-renderer');
    el.setAttribute('data-test-id', tr.contentId);
    el.innerHTML =
      '<ytlr-thumbnail-details></ytlr-thumbnail-details>' +
      '<ytlr-tile-metadata-renderer><div><yt-formatted-string></yt-formatted-string></div></ytlr-tile-metadata-renderer>';
    el.querySelector('ytlr-thumbnail-details').style.backgroundImage =
      `url("${tr.header.tileHeaderRenderer.thumbnail.thumbnails[0].url}")`;
    el.querySelector('yt-formatted-string').textContent =
      tr.metadata.tileMetadataRenderer.title.simpleText;
    app.appendChild(el);
  }
}

function sendGreen(win) {
  const e = new win.KeyboardEvent('keydown', { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'keyCode', { get: () => 404, configurable: true });
  win.document.body.dispatchEvent(e);
}

function bootBase() {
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
  setUserAgent(win, mode === 'modern' ? UA.webos23 : UA.webos3);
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
  win.localStorage.setItem(
    'ytng-configuration',
    JSON.stringify({
      enableAdBlock: true,
      enableDeArrow: true,
      dearrowCrowdTitles: true,
      dearrowCrowdThumbnails: true,
      upgradeThumbnails: false,
      enableSponsorBlock: false,
      enableReturnYouTubeDislike: false,
      enableAutoLogin: false,
      firstRunHintShown: true
    })
  );
  const nativeRemove = win.Element.prototype.remove;
  if (mode !== 'modern') applyChrome38Downgrade(win);
  win.Element.prototype.remove = nativeRemove;

  win.fetch = () => {
    const body = {
      titles: [],
      thumbnails: [{ timestamp: 12.5, original: false, votes: 1, locked: false }],
      randomTime: 0.3,
      videoDuration: 100
    };
    return Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve(body)
    });
  };
  win.HTMLCanvasElement.prototype.getContext = function () {
    const canvas = this;
    return {
      drawImage: (img) => {
        canvas._src = img._src;
      }
    };
  };
  return win;
}

(async () => {
  // (a) Stalled Image loads must time out and release MAX_CONCURRENT slots
  {
    const win = bootBase();
    const origSetTimeout = win.setTimeout;
    win.setTimeout = function (fn, delay, ...args) {
      const scaled = typeof delay === 'number' && delay >= 8000 ? 60 : delay;
      return origSetTimeout.call(this, fn, scaled, ...args);
    };

    win.Image = class {
      set src(url) {
        this._src = url;
        if (!url) return;
        if (url.indexOf('good00000') !== -1) {
          this.naturalWidth = 640;
          this.naturalHeight = 360;
          origSetTimeout.call(win, () => this.onload && this.onload(), 5);
        }
        // stall00000* never fires onload or onerror
      }
    };

    if (mode === 'modern') {
      win.HTMLCanvasElement.prototype.toBlob = function (done) {
        const src = this._src;
        origSetTimeout.call(win, () => done({ size: 1234, src }), 0);
      };
      win.URL.createObjectURL = (b) => 'blob:https://www.youtube.com/SMALL#' + encodeURIComponent(b.src);
      win.URL.revokeObjectURL = () => {};
    } else {
      win.HTMLCanvasElement.prototype.toBlob = undefined;
      win.HTMLCanvasElement.prototype.toDataURL = function () {
        return 'data:image/jpeg;base64,AAAASMALL#' + encodeURIComponent(this._src);
      };
    }

    win.eval(bundle);
    await sleep(50);

    const parsed = win.JSON.parse(
      response([
        tile('stall000001', 'S1'),
        tile('stall000002', 'S2'),
        tile('stall000003', 'S3'),
        tile('stall000004', 'S4'),
        tile('good0000005', 'G5'),
        tile('good0000006', 'G6')
      ])
    );
    render(win, parsed);
    await sleep(450);

    const thumbUrlOf = (idx) =>
      parsed.contents[idx].tileRenderer.header.tileHeaderRenderer.thumbnail.thumbnails[0].url;
    const domThumbOf = (id) => {
      const el = win.document.querySelector(`ytlr-tile-renderer[data-test-id="${id}"] ytlr-thumbnail-details`);
      return el ? el.style.backgroundImage : '';
    };

    const g5Ok =
      thumbUrlOf(4).indexOf('SMALL#') !== -1 || domThumbOf('good0000005').indexOf('SMALL#') !== -1;
    const g6Ok =
      thumbUrlOf(5).indexOf('SMALL#') !== -1 || domThumbOf('good0000006').indexOf('SMALL#') !== -1;

    check('good0000005 finished after stalled images timed out', g5Ok, {
      tile: thumbUrlOf(4),
      dom: domThumbOf('good0000005')
    });
    check('good0000006 finished after stalled images timed out', g6Ok, {
      tile: thumbUrlOf(5),
      dom: domThumbOf('good0000006')
    });
    win.close();
  }

  // (b) Settings toggle during in-flight toBlob revokes late blob URL and skips cache
  if (mode === 'modern') {
    const win = bootBase();
    const created = [];
    const revoked = [];
    let capturedToBlob = null;
    let blobSeq = 0;

    win.Image = class {
      set src(url) {
        this._src = url;
        if (!url) return;
        this.naturalWidth = 640;
        this.naturalHeight = 360;
        setTimeout(() => this.onload && this.onload(), 5);
      }
    };
    win.HTMLCanvasElement.prototype.toBlob = function (done) {
      const src = this._src;
      capturedToBlob = (blob) => {
        if (blob) blob.src = src;
        done(blob);
      };
    };
    win.URL.createObjectURL = () => {
      const url = 'blob:https://www.youtube.com/late-' + ++blobSeq;
      created.push(url);
      return url;
    };
    win.URL.revokeObjectURL = (url) => {
      revoked.push(url);
    };

    win.eval(bundle);
    await sleep(50);

    const payload = response([tile('late0000001', 'Late')]);
    render(win, win.JSON.parse(payload));
    const gotCb = await waitFor(() => !!capturedToBlob, 1000);
    check('captured in-flight canvas.toBlob callback', gotCb);

    if (gotCb) {
      sendGreen(win);
      await waitFor(() => win.document.querySelectorAll('.ytng-tab-btn').length > 2, 1000);
      const daTab = Array.from(win.document.querySelectorAll('.ytng-tab-btn')).find(
        (b) => b.textContent.trim() === 'DeArrow'
      );
      if (daTab) daTab.click();
      await waitFor(() => !!win.document.querySelector('#ytng-page-dearrow input[type="checkbox"]'), 1000);
      const daCheckbox = win.document.querySelector('#ytng-page-dearrow input[type="checkbox"]');
      daCheckbox.click(); // OFF -> bumps generation
      await sleep(50);

      capturedToBlob({ size: 1234 });
      await sleep(50);

      const lateUrl = created[0] || null;
      check(
        'late blob: URL created after generation bump is revoked immediately',
        !!lateUrl && revoked.indexOf(lateUrl) !== -1,
        { created, revoked }
      );

      daCheckbox.click(); // ON again
      await sleep(150);
      const reparsed = win.JSON.parse(payload);
      const reparsedUrl =
        reparsed.contents[0].tileRenderer.header.tileHeaderRenderer.thumbnail.thumbnails[0].url;
      check(
        'revoked late blob: URL is NOT stored or reused from cache',
        reparsedUrl !== lateUrl,
        { lateUrl, reparsedUrl }
      );
    }
    win.close();
  }

  console.log(`\n${pass} passed, ${fail} failed (${mode})`);
  process.exit(fail ? 1 : 0);
})();
