import {
  clockModes,
  dearrowThumbnailFallbacks,
  dearrowTitleFormats,
  logoStyles,
  pauseScreensaverDelays,
  thumbnailQualityModes,
  videoCodecModes,
  configAddChangeListener,
  configRemoveChangeListener,
  configRead,
  configWrite,
  configGetDesc,
  segmentTypes,
  shortcutActions,
  sbModes,
  sbModesHighlight,
  forcePreviewModes
} from './config.js';
import { titleFormattingSupported } from './dearrow/index.js';
import { previewCoverAvailable } from './preview-cover.js';
import sponsorBlockUI from './Sponsorblock-UI.js';
import { REMOTE_KEYS, COLOR_CODE_MAP, isGuestMode, isWatchPage } from './utils.js';
import { getWebOSVersion } from './webos-utils.js';
import { t, uiLanguage, uiLanguages } from './i18n/index.js';
import { applyOledMode, setStylesPanelRef } from './ui-styles.js';

export const shortcutKeys = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'red', 'green', 'blue'];

const DEBUG = false;
const COLOR_KEYS = new Set(['red', 'green', 'blue']);
const COLOR_LABELS = { red: 'Red Button', green: 'Green Button', blue: 'Blue Button' };

const ARROW_KEY_CODE = {
  [REMOTE_KEYS.LEFT.code]: 'left',
  [REMOTE_KEYS.UP.code]: 'up',
  [REMOTE_KEYS.RIGHT.code]: 'right',
  [REMOTE_KEYS.DOWN.code]: 'down'
};

const PAGE_FOCUSABLES = 'input:not([disabled]), .shortcut-control-row, button:not([disabled])';

const getKeyColor = (charCode) => COLOR_CODE_MAP.get(charCode) || null;

let lastSafeFocus = null;
let previousFocus = null;
let optionsPanel = null;
let optionsPanelVisible = false;
let panelInitBlock = false;
let panelListeners = [];

function listen(key, callback) {
  configAddChangeListener(key, callback);
  panelListeners.push([key, callback]);
}

export function isOptionsPanelVisible() {
  return optionsPanelVisible;
}

export function getOptionsPanel() {
  return optionsPanel;
}

function pageFocusables(page) {
  const out = [];
  if (!page) return out;
  const nodes = page.querySelectorAll(PAGE_FOCUSABLES);
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].tabIndex !== -1) out.push(nodes[i]);
  }
  return out;
}

function boxOf(el) {
  const label = el.tagName === 'INPUT' ? el.closest('label') : null;
  return (label || el).getBoundingClientRect();
}

function nearestInDirection(from, dir, candidates) {
  const a = boxOf(from);
  const ax = (a.left + a.right) / 2;
  const ay = (a.top + a.bottom) / 2;
  const vertical = dir === 'up' || dir === 'down';
  let best = null;
  let bestOverlap = false;
  let bestAhead = Infinity;
  let bestAside = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const el = candidates[i];
    if (el === from) continue;
    const b = boxOf(el);
    if (b.width === 0 && b.height === 0) continue;
    const bx = (b.left + b.right) / 2;
    const by = (b.top + b.bottom) / 2;

    let ahead;
    if (dir === 'up') ahead = ay - by;
    else if (dir === 'down') ahead = by - ay;
    else if (dir === 'left') ahead = ax - bx;
    else ahead = bx - ax;
    if (ahead <= 0) continue;

    const aside = vertical ? Math.abs(bx - ax) : Math.abs(by - ay);
    const overlap = vertical
      ? b.right > a.left && b.left < a.right
      : b.bottom > a.top && b.top < a.bottom;
    if (!vertical && !overlap) continue;

    let better;
    if (overlap !== bestOverlap) better = overlap;
    else if (ahead !== bestAhead) better = ahead < bestAhead;
    else better = aside < bestAside;
    if (better) {
      best = el;
      bestOverlap = overlap;
      bestAhead = ahead;
      bestAside = aside;
    }
  }
  return best;
}

const createElement = (tag, props = {}, ...children) => {
  const el = document.createElement(tag);

  for (const [key, val] of Object.entries(props)) {
    if (key === 'style' && typeof val === 'object') {
      for (const [styleKey, styleVal] of Object.entries(val)) {
        el.style[styleKey] = styleVal;
      }
    } else if (key === 'class') el.className = val;
    else if (key === 'events' && typeof val === 'object') {
      for (const [evt, handler] of Object.entries(val)) {
        el.addEventListener(evt, handler);
      }
    } else if (key === 'text') el.textContent = t(val);
    else el[key] = val;
  }

  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    el.appendChild(typeof child === 'string' ? document.createTextNode(t(child)) : child);
  }
  return el;
};

function createConfigCheckbox(key) {
  const elmInput = createElement('input', {
    type: 'checkbox',
    checked: configRead(key),
    events: { change: (evt) => configWrite(key, evt.target.checked) }
  });

  const labelContent = createElement('div', { class: 'label-content', style: { fontSize: '2.1vh' } }, elmInput, `\u00A0${configGetDesc(key)}`);
  const elmLabel = createElement('label', {}, labelContent);

  listen(key, (evt) => (elmInput.checked = evt.detail.newValue));
  return elmLabel;
}

function createSection(title, elements, variant) {
  const legend = createElement('div', { text: title, class: 'section-title' });
  const fieldset = createElement('div', { class: 'ytng-settings-section' + (variant ? ' ' + variant : '') }, legend, ...elements);
  return fieldset;
}

function createGenericControlRow(labelText, displayValueGetter, onLeft, onRight, onClick, extraElements = null) {
  const valueText = createElement('span', { class: 'current-value' });
  const updateDisplay = () => (valueText.textContent = t(displayValueGetter()));

  const container = createElement(
    'div',
    {
      class: 'shortcut-control-row',
      style: { padding: '0.6vh 0', margin: '0.2vh 0' },
      tabIndex: 0,
      events: {
        keydown: (e) => {
          if (e.keyCode === REMOTE_KEYS.LEFT.code) {
            onLeft();
            e.stopPropagation();
            e.preventDefault();
          } else if (e.keyCode === REMOTE_KEYS.RIGHT.code || e.keyCode === REMOTE_KEYS.ENTER.code) {
            onRight();
            e.stopPropagation();
            e.preventDefault();
          }
        },
        click: () => onClick()
      }
    },
    createElement('span', { text: labelText, class: 'shortcut-label', style: { fontSize: '2.1vh' } }),
    createElement(
      'div',
      { class: 'shortcut-value-container' },
      createElement('span', {
        text: '<',
        class: 'arrow-btn',
        events: {
          click: (e) => {
            e.stopPropagation();
            onLeft();
          }
        }
      }),
      valueText,
      createElement('span', {
        text: '>',
        class: 'arrow-btn',
        events: {
          click: (e) => {
            e.stopPropagation();
            onRight();
          }
        }
      })
    )
  );

  if (extraElements) {
    container.querySelector('.shortcut-value-container').appendChild(extraElements);
  }

  return { container, updateDisplay };
}

function createCycleControl(configKey, labelText, modesArray, displayMap = null, extraElements = null) {
  const displayValueGetter = () => (displayMap ? displayMap[configRead(configKey)] || configRead(configKey) : configRead(configKey));
  const cycle = (dir) => {
    let idx = modesArray.indexOf(configRead(configKey));
    if (idx === -1) idx = 0;
    idx = dir === 'next' ? (idx + 1) % modesArray.length : (idx - 1 + modesArray.length) % modesArray.length;
    configWrite(configKey, modesArray[idx]);
    updateDisplay();
  };

  const { container, updateDisplay } = createGenericControlRow(
    labelText,
    displayValueGetter,
    () => cycle('prev'),
    () => cycle('next'),
    () => cycle('next'),
    extraElements
  );

  listen(configKey, updateDisplay);
  updateDisplay();
  return container;
}

function createAlignedCycleControl(configKey, displayMap) {
  const control = createCycleControl(configKey, configGetDesc(configKey), Object.keys(displayMap), displayMap);

  const label = control.querySelector('.shortcut-label');
  if (label) {
    label.style.color = 'inherit';
    label.style.display = 'flex';
    label.style.alignItems = 'center';
    label.style.lineHeight = 'inherit';

    const dummyBox = createElement('input', {
      tabIndex: -1,
      style: {
        visibility: 'hidden',
        paddingLeft: '2.2vh'
      }
    });
    dummyBox.setAttribute('type', 'checkbox');

    label.textContent = '';
    label.appendChild(dummyBox);
    label.appendChild(document.createTextNode('\u00A0' + configGetDesc(configKey)));
  }

  return control;
}

const createLogoControl = () => createAlignedCycleControl('logoStyle', logoStyles);
function createLanguageControl() {
  const control = createAlignedCycleControl('uiLanguage', uiLanguages);
  control.id = 'ytng-language-row';
  return control;
}
const createVideoCodecControl = () => createAlignedCycleControl('forceVideoCodec', videoCodecModes);
function createThumbnailQualityControl() {
  const control = createAlignedCycleControl('thumbnailQualityMode', thumbnailQualityModes);
  const sync = () => {
    const on = configRead('upgradeThumbnails');
    control.style.opacity = on ? '1' : '0.5';
    control.tabIndex = on ? 0 : -1;
  };
  listen('upgradeThumbnails', sync);
  sync();
  return control;
}

function createSegmentControl(key) {
  const isHighlight = key === 'sbMode_highlight';
  const modesMap = isHighlight ? sbModesHighlight : sbModes;
  const modes = Object.keys(modesMap);
  const colorKey = isHighlight ? 'poi_highlightColor' : key.replace('sbMode_', '') + 'Color';

  const hasColorPicker = segmentTypes[key.replace('sbMode_', '')] || (isHighlight && segmentTypes['poi_highlight']);
  let extraElements = null;

  if (hasColorPicker) {
    const colorInput = createElement('input', {
      type: 'color',
      value: configRead(colorKey),
      tabIndex: -1,
      events: {
        click: (evt) => {
          evt.stopPropagation();
        },
        input: (evt) => configWrite(colorKey, evt.target.value)
      }
    });

    listen(colorKey, (evt) => {
      colorInput.value = evt.detail.newValue;
      window.sponsorblock?.drawOverlay();
    });
    extraElements = createElement('div', { style: { display: 'flex', marginLeft: '10px' } }, colorInput);
  }

  return createCycleControl(key, configGetDesc(key), modes, modesMap, extraElements);
}

function createShortcutControl(keyIdentifier) {
  const configKey = `shortcut_key_${keyIdentifier}`;
  const actions = Object.keys(shortcutActions);
  const isColor = COLOR_KEYS.has(keyIdentifier);
  const labelText = isColor ? COLOR_LABELS[keyIdentifier] : `Key ${keyIdentifier}`;
  return createCycleControl(configKey, labelText, actions, shortcutActions);
}

function createPreviewControl(key) {
  return createCycleControl(key, configGetDesc(key), Object.keys(forcePreviewModes), forcePreviewModes);
}

function createOpacityControl(key) {
  const step = 5;
  const min = 0;
  const max = 100;

  const displayValueGetter = () => `${configRead(key)}%`;

  const changeValue = (delta) => {
    let val = configRead(key);
    val = Math.min(max, Math.max(min, val + delta));
    configWrite(key, val);
    updateDisplay();
  };

  const { container, updateDisplay } = createGenericControlRow(
    configGetDesc(key),
    displayValueGetter,
    () => changeValue(-step),
    () => changeValue(step),
    () => changeValue(step)
  );

  listen(key, updateDisplay);
  updateDisplay();
  return container;
}

function createOptionsPanel() {
  const elmContainer = createElement('div', {
    class: isGuestMode() ? 'ytng-ui-container guest-mode' : 'ytng-ui-container',
    style: { display: 'none' },
    tabIndex: 0,
    events: {
      focus: () => {
        if (DEBUG) console.info('Options panel focused!');
      },
      blur: () => {
        if (DEBUG) console.info('Options panel blurred!');
      }
    }
  });

  let activePage = 0;
  elmContainer.activePage = 0;
  elmContainer.lang = uiLanguage();
  let pageMain, pageSponsor, pageDeArrow, pageShortcuts, pageUITweaks;

  const tabMenu = createElement('div', {
    class: 'ytng-tab-menu',
    events: {
      mouseleave: () => {
        const activeTabBtn = tabBtns[activePage];
        if (activeTabBtn && document.activeElement && document.activeElement.classList.contains('ytng-tab-btn')) {
          activeTabBtn.focus();
        }
      }
    }
  });
  const tabs = ['Main', 'SponsorBlock', 'DeArrow', 'Shortcuts', 'UI Tweaks'];
  const tabBtns = tabs.map((name, index) =>
    createElement('button', {
      class: index === 0 ? 'ytng-tab-btn active' : 'ytng-tab-btn',
      text: name,
      tabIndex: 0,
      events: {
        click: () => setActivePage(index),
        mouseenter: (e) => e.target.focus()
      }
    })
  );
  tabBtns.forEach((btn) => {
    tabMenu.appendChild(btn);
  });

  const setActivePage = (pageIndex) => {
    if (pageIndex === activePage) return;
    ensurePage(pageIndex);
    const pagesArray = [pageMain, pageSponsor, pageDeArrow, pageShortcuts, pageUITweaks];
    const focusSelectors = ['input', '.shortcut-control-row, input', 'input', '.shortcut-control-row', '.shortcut-control-row, input'];
    const hasPopups = [false, true, false, false, false];

    pagesArray[activePage].style.display = 'none';
    tabBtns[activePage].classList.remove('active');

    activePage = elmContainer.activePage = pageIndex;
    pagesArray[activePage].style.display = 'block';
    tabBtns[activePage].classList.add('active');

    const activeEl = document.activeElement;
    const isTabFocused = activeEl && activeEl.classList.contains('ytng-tab-btn');

    if (!isTabFocused) {
      const focusTarget = pagesArray[activePage].querySelector(focusSelectors[activePage]);
      if (focusTarget) focusTarget.focus();
    }

    sponsorBlockUI.togglePopup(hasPopups[activePage] && isWatchPage());
  };

  const openPage = () => [pageMain, pageSponsor, pageDeArrow, pageShortcuts, pageUITweaks][activePage];
  const moveFocus = (dir) => {
    const target = nearestInDirection(document.activeElement, dir, tabBtns.concat(pageFocusables(openPage())));
    if (target) target.focus();
  };

  elmContainer.addEventListener(
    'keydown',
    (evt) => {
      if (getKeyColor(evt.charCode || evt.keyCode) === 'green') return;

      if (evt.keyCode in ARROW_KEY_CODE) {
        const dir = ARROW_KEY_CODE[evt.keyCode];
        const preFocus = document.activeElement;

        if (dir === 'left' || dir === 'right') {
          if (preFocus.classList.contains('shortcut-control-row')) return;

          moveFocus(dir);

          if (preFocus === document.activeElement && preFocus.classList.contains('ytng-tab-btn')) {
            const idx = tabBtns.indexOf(preFocus);
            if (dir === 'right' && idx === tabBtns.length - 1) tabBtns[0].focus();
            else if (dir === 'left' && idx === 0) tabBtns[tabBtns.length - 1].focus();
          }

          evt.preventDefault();
          evt.stopPropagation();
          return;
        } else if (dir === 'up' || dir === 'down') {
          moveFocus(dir);
          const postFocus = document.activeElement;

          if (dir === 'up' && preFocus !== postFocus) {
            if (preFocus.closest('.ytng-settings-page') && postFocus.classList.contains('ytng-tab-btn')) {
              const activeTabBtn = tabBtns[activePage];
              if (activeTabBtn) activeTabBtn.focus();
            }
          }

          if (preFocus === postFocus) {
            const activeTabBtn = tabBtns[activePage];
            const focusables = [activeTabBtn, ...pageFocusables(openPage())].filter(Boolean);

            if (focusables.length > 0) {
              if (dir === 'up') focusables[focusables.length - 1].focus();
              else if (dir === 'down') focusables[0].focus();
            }
          }
          evt.preventDefault();
          evt.stopPropagation();
          return;
        }
      } else if (evt.keyCode === REMOTE_KEYS.ENTER.code) {
        if (evt instanceof KeyboardEvent) document.activeElement.click();
      } else if (evt.keyCode === 27 || evt.keyCode === REMOTE_KEYS.BACK.code) {
        showOptionsPanel(false);
      }
      evt.preventDefault();
      evt.stopPropagation();
    },
    true
  );

  const elmHeading = createElement(
    'h1',
    {},
    createElement('span', { text: 'YouTube Next-Gen' }),
    // eslint-disable-next-line no-undef -- set by webpack DefinePlugin
    createElement('span', { class: 'ytng-version', text: typeof __YTNG_VERSION__ === 'string' ? __YTNG_VERSION__ : '' })
  );
  elmContainer.appendChild(elmHeading);
  elmContainer.appendChild(tabMenu);

  // --- Page 1: Main ---
  pageMain = createElement('div', { class: 'ytng-settings-page', id: 'ytng-page-main' });

  const elAdBlock = createConfigCheckbox('enableAdBlock');
  const elTrackingBlock = createConfigCheckbox('enableTrackingBlock');
  const cosmeticGroup = [elAdBlock, elTrackingBlock];
  const elRemoveGlobalShorts = createConfigCheckbox('removeGlobalShorts');
  const elRemoveLiveVideos = createConfigCheckbox('removeLiveVideos');
  const elRemoveTopLiveGames = createConfigCheckbox('removeTopLiveGames');
  const elRemoveMostRelevant = createConfigCheckbox('removeMostRelevant');
  let elGuestPrompts = null;
  cosmeticGroup.push(elRemoveGlobalShorts, elRemoveLiveVideos, elRemoveTopLiveGames, elRemoveMostRelevant);
  if (isGuestMode()) {
    elGuestPrompts = createConfigCheckbox('hideGuestSignInPrompts');
    cosmeticGroup.push(elGuestPrompts);
  }

  pageMain.appendChild(createSection('Cosmetic Filtering', cosmeticGroup, 'ytng-section-2col'));

  const setState = (el, enabled) => {
    if (!el) return;
    const input = el.querySelector('input');
    if (input) {
      input.disabled = !enabled;
      el.style.opacity = enabled ? '1' : '0.5';
    }
  };

  const adBlockDependents = [elTrackingBlock, elRemoveGlobalShorts, elRemoveLiveVideos, elRemoveTopLiveGames, elRemoveMostRelevant, elGuestPrompts];
  const updateDependencyState = () => {
    const enabled = configRead('enableAdBlock');
    adBlockDependents.forEach((el) => {
      setState(el, enabled);
    });
  };

  listen('enableAdBlock', updateDependencyState);
  updateDependencyState();

  pageMain.appendChild(
    createSection('Video Player', [
      createConfigCheckbox('forceHighResVideo'),
      createConfigCheckbox('enablePlaybackSpeed'),
      createVideoCodecControl(),
      createConfigCheckbox('hideEndcards'),
      createConfigCheckbox('enableReturnYouTubeDislike')
    ])
  );
  pageMain.appendChild(
    createSection('Interface', [
      createLanguageControl(),
      createConfigCheckbox('enableAutoLogin'),
      createConfigCheckbox('upgradeThumbnails'),
      createThumbnailQualityControl(),
      createLogoControl(),
      createAlignedCycleControl('showWatch', clockModes),
      createConfigCheckbox('enableOledCareMode'),
      createAlignedCycleControl('pauseScreensaver', pauseScreensaverDelays),
      createConfigCheckbox('disableNotifications')
    ])
  );
  elmContainer.appendChild(pageMain);

  const pageBuilders = [
    null,
    function buildSponsorPage() {
      pageSponsor = createElement('div', { class: 'ytng-settings-page', id: 'ytng-page-sponsor', style: { display: 'none' } });
      pageSponsor.appendChild(createConfigCheckbox('enableSponsorBlock'));

      const sponsorRows = [
        ...['Sponsor', 'Intro', 'Outro', 'Interaction', 'SelfPromo', 'MusicOfftopic', 'Filler', 'Hook', 'Preview'].map((s) =>
          createSegmentControl(`sbMode_${s.toLowerCase()}`)
        ),
        createSegmentControl('sbMode_highlight'),
        createConfigCheckbox('enableMutedSegments'),
        createConfigCheckbox('skipSegmentsOnce'),
        createConfigCheckbox('sbFullVideoLabel'),
        createConfigCheckbox('sbShowTimeWithSkips')
      ];
      const elmBlock = createElement('blockquote', {}, ...sponsorRows);
      pageSponsor.appendChild(elmBlock);
      pageSponsor.appendChild(createElement('div', {}, createElement('small', { text: 'Sponsor segments skipping - https://sponsor.ajay.app' })));
      elmContainer.appendChild(pageSponsor);

      const sync = () => {
        const on = !!configRead('enableSponsorBlock');
        sponsorRows.forEach((row) => {
          row.style.opacity = on ? '1' : '0.5';
          if (row.classList.contains('shortcut-control-row')) row.tabIndex = on ? 0 : -1;
          const inputs = row.querySelectorAll('input');
          for (let i = 0; i < inputs.length; i++) inputs[i].disabled = !on;
        });
      };
      listen('enableSponsorBlock', sync);
      sync();
    },
    function buildDeArrowPage() {
      pageDeArrow = createElement('div', { class: 'ytng-settings-page', id: 'ytng-page-dearrow', style: { display: 'none' } });
      pageDeArrow.appendChild(createConfigCheckbox('enableDeArrow'));
      const elBadge = createConfigCheckbox('dearrowShowBadge');
      pageDeArrow.appendChild(elBadge);

      const titleRows = [createConfigCheckbox('dearrowCrowdTitles')];
      if (titleFormattingSupported) {
        titleRows.push(createAlignedCycleControl('dearrowTitleFormatting', dearrowTitleFormats), createConfigCheckbox('dearrowCleanEmojis'));
      }
      const elFallback = createAlignedCycleControl('dearrowThumbnailFallback', dearrowThumbnailFallbacks);
      const elFallbackHelp = createElement('div', {
        text: "Random frame: a frame DeArrow picks from the video. Start, middle and end frames: YouTube's own.",
        style: { color: '#aaa', fontSize: '18px', padding: '4px 12px 12px' }
      });
      const thumbRows = [createConfigCheckbox('dearrowCrowdThumbnails'), elFallback, elFallbackHelp];
      pageDeArrow.appendChild(createSection('Titles', titleRows));
      pageDeArrow.appendChild(createSection('Thumbnails', thumbRows));
      pageDeArrow.appendChild(
        createElement('div', {}, createElement('small', { text: 'Crowdsourced titles and thumbnails, in place of clickbait - https://dearrow.ajay.app' }))
      );
      elmContainer.appendChild(pageDeArrow);

      const setRowOff = (row, off) => {
        row.style.opacity = off ? '0.5' : '1';
        if (row.classList.contains('shortcut-control-row')) row.tabIndex = off ? -1 : 0;
        else {
          const input = row.querySelector('input');
          if (input) input.disabled = off;
        }
      };
      const sync = () => {
        const on = !!configRead('enableDeArrow');
        const thumbsOn = !!configRead('dearrowCrowdThumbnails');
        [elBadge].concat(titleRows, thumbRows).forEach((row) => {
          const fallbackRow = row === elFallback || row === elFallbackHelp;
          setRowOff(row, !on || (fallbackRow && !thumbsOn));
        });
      };
      listen('enableDeArrow', sync);
      listen('dearrowCrowdThumbnails', sync);
      sync();
    },
    function buildShortcutsPage() {
      pageShortcuts = createElement('div', { class: 'ytng-settings-page', id: 'ytng-page-shortcuts', style: { display: 'none' } });
      shortcutKeys.forEach((key) => {
        pageShortcuts.appendChild(createShortcutControl(key));
      });
      elmContainer.appendChild(pageShortcuts);
    },
    function buildUITweaksPage() {
      pageUITweaks = createElement('div', { class: 'ytng-settings-page', id: 'ytng-page-ui-tweaks', style: { display: 'none' } });

      const playerUITweaks = [
        createOpacityControl('videoShelfOpacity'),
        createElement('div', {
          text: 'Adjusts opacity of black background underneath videos (Requires OLED-care mode)',
          style: { color: '#aaa', fontSize: '18px', padding: '4px 12px 12px' }
        }),
        createPreviewControl('forcePreviews'),
        createElement('div', {
          text: 'Forces the video thumbnail preview on/off on app load',
          style: { color: '#aaa', fontSize: '18px', padding: '4px 12px 12px' }
        }),
        createConfigCheckbox('fixMultilineTitles'),
        createConfigCheckbox('removeBlackBorders')
      ];

      if (previewCoverAvailable) {
        playerUITweaks.push(createConfigCheckbox('clearPreviewCover'));
      }

      if (getWebOSVersion() <= 4) {
        playerUITweaks.push(createConfigCheckbox('enableLegacyEmojiFix'));
      }

      pageUITweaks.appendChild(createSection('Player UI Tweaks', playerUITweaks));
      elmContainer.appendChild(pageUITweaks);
    }
  ];

  const ensurePage = (index) => {
    const build = pageBuilders[index];
    if (!build) return;
    pageBuilders[index] = null;
    build();
  };
  elmContainer.ensurePage = ensurePage;
  elmContainer.setActivePage = setActivePage;

  let deferredRafId = null;

  elmContainer.buildDeferredPages = () => {
    if (deferredRafId !== null) return;
    let index = 1;
    while (index < pageBuilders.length && !pageBuilders[index]) index++;
    if (index >= pageBuilders.length) return;
    const step = () => {
      deferredRafId = null;
      while (index < pageBuilders.length && !pageBuilders[index]) index++;
      if (index >= pageBuilders.length) return;
      ensurePage(index++);
      while (index < pageBuilders.length && !pageBuilders[index]) index++;
      if (index < pageBuilders.length) deferredRafId = requestAnimationFrame(step);
    };
    deferredRafId = requestAnimationFrame(step);
  };

  elmContainer.cancelDeferredPages = () => {
    if (deferredRafId !== null) {
      cancelAnimationFrame(deferredRafId);
      deferredRafId = null;
    }
  };

  return elmContainer;
}

export function showOptionsPanel(visible) {
  if (panelInitBlock) {
    if (DEBUG) console.log('[UI] Options panel toggle blocked due to initialization lock.');
    return;
  }
  if (visible === undefined || visible === null) visible = true;

  if (visible && !optionsPanelVisible) {
    if (!previousFocus && (!optionsPanel || !optionsPanel.contains(document.activeElement))) {
      previousFocus = document.activeElement;
    }
    if (!optionsPanel) {
      if (DEBUG) console.log('[UI] Initializing Options Panel (Lazy Load)...');
      panelInitBlock = true;
      setTimeout(() => {
        panelInitBlock = false;
      }, 500);
      optionsPanel = createOptionsPanel();
      setStylesPanelRef(optionsPanel);
      document.body.appendChild(optionsPanel);

      applyOledMode(configRead('enableOledCareMode'));
    }

    if (DEBUG) console.info('Showing and focusing options panel!');
    optionsPanel.style.display = 'block';
    if (optionsPanel.buildDeferredPages) optionsPanel.buildDeferredPages();
    if (optionsPanel.activePage === 1 && isWatchPage()) sponsorBlockUI.togglePopup(true);
    else sponsorBlockUI.togglePopup(false);

    const activeTabBtn = optionsPanel.querySelector('.ytng-tab-btn.active');
    if (activeTabBtn) {
      activeTabBtn.focus();
      lastSafeFocus = activeTabBtn;
    } else {
      optionsPanel.focus();
      lastSafeFocus = optionsPanel;
    }
    optionsPanelVisible = true;
  } else if (!visible && optionsPanelVisible && optionsPanel) {
    if (DEBUG) console.info('Hiding options panel!');
    optionsPanel.style.display = 'none';
    sponsorBlockUI.togglePopup(false);
    optionsPanel.blur();
    optionsPanelVisible = false;
    lastSafeFocus = null;
    const restore = previousFocus;
    previousFocus = null;
    if (restore && restore.isConnected && typeof restore.focus === 'function') {
      try {
        restore.focus();
      } catch {
        /* ignore */
      }
    }
  }
}

document.addEventListener(
  'focus',
  (e) => {
    if (!optionsPanelVisible || !optionsPanel) return;
    const target = e.target;
    const isSafeFocus = (optionsPanel && optionsPanel.contains(target)) || (target.closest && target.closest('.sb-segments-popup'));
    if (isSafeFocus) lastSafeFocus = target;
    else {
      e.stopPropagation();
      e.preventDefault();
      if (lastSafeFocus && lastSafeFocus.isConnected) lastSafeFocus.focus();
      else {
        const firstVisibleInput = optionsPanel.querySelector(
          '.ytng-tab-btn.active, .ytng-settings-page[style*="block"] input:not([disabled]), .ytng-settings-page[style*="block"] .shortcut-control-row'
        );
        if (firstVisibleInput) firstVisibleInput.focus();
        else optionsPanel.focus();
      }
    }
  },
  true
);

window.ytng_showOptionsPanel = showOptionsPanel;

configAddChangeListener('uiLanguage', () =>
  setTimeout(() => {
    if (!optionsPanel || optionsPanel.lang === uiLanguage()) return;
    const wasVisible = optionsPanelVisible;
    const page = optionsPanel.activePage;
    const savedPrev = previousFocus;
    if (wasVisible) previousFocus = null;
    showOptionsPanel(false);
    for (const [key, callback] of panelListeners) configRemoveChangeListener(key, callback);
    panelListeners = [];
    optionsPanel.cancelDeferredPages?.();
    optionsPanel.remove();
    optionsPanel = null;
    setStylesPanelRef(null);
    if (!wasVisible) return;
    panelInitBlock = false;
    previousFocus = savedPrev;
    showOptionsPanel(true);
    if (page) optionsPanel.setActivePage(page);
    const row = optionsPanel.querySelector('#ytng-language-row');
    if (row && page === 0) {
      row.focus();
      lastSafeFocus = row;
    }
  }, 0)
);
