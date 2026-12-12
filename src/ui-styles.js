import { addStyle } from './styles.js';
import { configRead, configAddChangeListener } from './config.js';
import { setNotificationOled, setNotificationTheme } from './notifications.js';

let panelRef = null;

export function setStylesPanelRef(panel) {
  panelRef = panel;
}

export function initGlobalStyles() {
  // Static stylesheet — written once, never rebuilt, into the bundle's one
  // <style> (src/styles.js) right after the stylesheets of ui.js's imports,
  // where its own <style> used to go. Toggling a class on the
  // <html> element activates/deactivates each section. We use documentElement
  // rather than body because YouTube's leanback app rewrites body.className
  // on tab navigation (Home -> Gaming, etc.) and would wipe our toggles.
  // .ytng-hide-controls stays on body because it's owned by play/pause logic,
  // not config — YouTube never touches it.
  addStyle(`
        :root { --ytng-oled-opacity: 1; }

        html.ytng-hide-logo ytlr-redux-connect-ytlr-logo-entity,
        html.ytng-hide-logo ytlr-logo-entity { visibility: hidden !important; }

        body.ytng-hide-controls .GLc3cc,
        body.ytng-hide-controls .webOs-watch,
        body.ytng-hide-controls .ytLrWatchDefaultShadow,
        body.ytng-hide-controls [idomkey='shadow'],
        body.ytng-hide-controls .ytLrWatchDefault2025Shadow { opacity: 0 !important; }

        html.oled-theme-active #container,
        html.oled-theme-active .ytLrGuideResponseMask,
        html.oled-theme-active .geClSe,
        html.oled-theme-active .hsdF6b,
        html.oled-theme-active .ytLrAnimatedOverlayContainer,
        html.oled-theme-active .ZghAqf,
        html.oled-theme-active .RAE3Re .AmQJbe,
        html.oled-theme-active .tVp1L,
        html.oled-theme-active .app-quality-root .DnwJH,
        html.oled-theme-active .qRdzpd.stQChb .TYE3Ed,
        html.oled-theme-active .k82tDb { background-color: #000 !important; }
        html.oled-theme-active .ytLrGuideResponseGradient { display: none; }
        html.oled-theme-active .iha0pc { color: #000 !important; }
        html.oled-theme-active .Jx9xPc { background-color: rgba(0, 0, 0, var(--ytng-oled-opacity)) !important; }
        html.oled-theme-active .p0DeOc { background-color: #000 !important; background-image: none !important; }
        html.oled-theme-active ytlr-player-focus-ring { border: 0.375rem solid rgb(200, 200, 200) !important; }
        html.oled-theme-active ytlr-surface-page { background-image: none !important; background-color: #000 !important; }
        html.oled-theme-active.oled-transparent-shelf .app-quality-root .UGcxnc .dxLAmd,
        html.oled-theme-active.oled-transparent-shelf .app-quality-root .UGcxnc .Dc2Zic .JkDfAc { background-color: rgba(0, 0, 0, 0) !important; }

        html.ytng-fix-titles .app-quality-root .SK1srf .WVWtef,
        html.ytng-fix-titles .app-quality-root .SK1srf .niS3yd {
            padding-bottom: 0.37vh !important;
            padding-top: 0.37vh !important;
        }

        html.ytng-remove-borders yt-formatted-string,
        html.ytng-remove-borders .style-scope.ytd-rich-grid-media,
        html.ytng-remove-borders #video-title,
        html.ytng-remove-borders #metadata-line,
        html.ytng-remove-borders .ytd-video-meta-block {
            background-color: transparent !important;
            background: none !important;
            box-shadow: none !important;
        }
        html.ytng-remove-borders #details.ytd-rich-grid-media {
            background-color: transparent !important;
            margin-top: 4px !important;
        }
        html.ytng-remove-borders ytd-thumbnail,
        html.ytng-remove-borders .ytd-searchbox,
        html.ytng-remove-borders .ytp-videowall-still-info-bg {
            background-color: transparent !important;
        }
        html.ytng-remove-borders .app-quality-root .boSXqb .QFqCxd:before,
        html.ytng-remove-borders .app-quality-root .V7jTHe,
        html.ytng-remove-borders .app-quality-root .g6XRz,
        html.ytng-remove-borders .app-quality-root .UGcxnc .sjENQb {
            background-color: transparent !important;
        }
        html.ytng-remove-borders .ltewod.BZ345e { background-color: #f1f1f1 !important; }
        html.ytng-remove-borders .MIiKQd.CgA6bd,
        html.ytng-remove-borders .clJQEe,
        html.ytng-remove-borders .dySudf,
        html.ytng-remove-borders .ltewod {
            background-color: rgba(45, 45, 45, 0.45) !important;
            background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.12) 0%, rgba(255, 255, 255, 0) 100%) !important;
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3) !important;
        }

        body .ytLrWatchDefaultShadow,
        body [idomkey='shadow'] {
            display: block !important;
            height: 100% !important;
            width: 100% !important;
            pointer-events: none !important;
            position: absolute !important;
            background-image: linear-gradient(to bottom, rgba(0, 0, 0, 0) 0, rgba(0, 0, 0, 0.8) 90%) !important;
            background-color: rgba(0, 0, 0, 0.3) !important;
        }
        body .ytLrWatchDefault2025Shadow { background-color: rgba(11, 11, 11, 0.5) !important; }
    `);

  const syncClass = (cls, key) => document.documentElement.classList.toggle(cls, !!configRead(key));
  const CLASS_KEYS = {
    'ytng-fix-titles': 'fixMultilineTitles',
    'ytng-remove-borders': 'removeBlackBorders'
  };
  for (const [cls, key] of Object.entries(CLASS_KEYS)) {
    syncClass(cls, key);
    configAddChangeListener(key, () => syncClass(cls, key));
  }
}

export function syncOledShelfOpacity() {
  const opacityVal = configRead('videoShelfOpacity');
  document.documentElement.style.setProperty('--ytng-oled-opacity', String(opacityVal / 100));
  document.documentElement.classList.toggle('oled-transparent-shelf', opacityVal > 50);
}

export function applyOledMode(enabled) {
  if (panelRef) panelRef.classList.toggle('oled-care', enabled);
  setNotificationOled(enabled);

  document.documentElement.classList.toggle('oled-theme-active', !!enabled);
  if (enabled) syncOledShelfOpacity();
  else document.documentElement.classList.remove('oled-transparent-shelf');
}

export function applyTheme(theme) {
  if (panelRef) {
    panelRef.classList.toggle('theme-classic-red', theme === 'classic-red');
  }
  setNotificationTheme(theme);
}
