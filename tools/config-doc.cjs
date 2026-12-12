#!/usr/bin/env node
// npm run docs:config        -> writes docs/configuration.md from src/config.js
// npm run docs:config:check  -> exits 1 if docs/configuration.md is out of date

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const srcFile = path.join(root, 'src', 'config.js');
const outFile = path.join(root, 'docs', 'configuration.md');

const source = fs.readFileSync(srcFile, 'utf8').replace(/\r\n/g, '\n');

function objectBody(name) {
  const m = new RegExp(`export const ${name} = \\{\\n([\\s\\S]*?)\\n\\};`).exec(source);
  return m ? m[1] : null;
}

// `key: 'Label'` pairs of a flat export such as videoCodecModes.
function labelMap(name) {
  const body = objectBody(name);
  if (!body) throw new Error(`export ${name} not found in src/config.js`);
  const out = [];
  for (const line of body.split('\n')) {
    const m = /^\s*['"]?([\w-]+)['"]?:\s*'((?:[^'\\]|\\.)*)'/.exec(line);
    if (m) out.push([m[1], m[2].replace(/\\'/g, "'")]);
  }
  return out;
}

function segmentColors() {
  const body = objectBody('segmentTypes');
  const out = [];
  for (const line of body.split('\n')) {
    const m = /^\s*(\w+): \{ color: '(#[0-9a-fA-F]+)'.*name: '([^']*)'/.exec(line);
    if (m) out.push({ key: m[1], color: m[2], name: m[3] });
  }
  return out;
}

function staticOptions() {
  const start = source.indexOf('const configOptions = new Map([');
  const end = source.indexOf(']);', start);
  const block = source.slice(start, end).split('\n').slice(1);
  const entries = [];
  let current = null;
  for (const line of block) {
    const open = /^\s*\['(\w+)', \{(.*)$/.exec(line);
    if (open) {
      current = { key: open[1], text: open[2] };
      entries.push(current);
    } else if (current) {
      current.text += '\n' + line;
    }
  }
  return entries.map(({ key, text }) => {
    const def = /default:\s*(.+?)(?:,\s*(?:desc:|\n)|,?\s*\}\]|\s*$)/m.exec(text);
    const desc = /desc:\s*'((?:[^'\\]|\\.)*)'/.exec(text) || /desc:\s*"((?:[^"\\]|\\.)*)"/.exec(text);
    if (!def || !desc) throw new Error(`cannot parse option ${key}`);
    let value = def[1].trim().replace(/,$/, '');
    if (value === "isEnglishUI ? 'title_case' : 'disable'") value = "'title_case' (English UI), 'disable' otherwise";
    return { key, def: value, desc: desc[1].replace(/\\(['"])/g, '$1') };
  });
}

const esc = (s) => s.replace(/\|/g, '\\|');
const code = (s) => '`' + s.replace(/`/g, '') + '`';

function enumTable(title, exportName, note) {
  const rows = labelMap(exportName).map(([k, v]) => `| ${code(k)} | ${esc(v)} |`).join('\n');
  return `### ${title}\n\n${note ? note + '\n\n' : ''}| Value | Label in the panel |\n|---|---|\n${rows}\n`;
}

function build() {
  const opts = staticOptions();
  const rows = opts.map((o) => `| ${code(o.key)} | ${code(o.def)} | ${esc(o.desc)} |`).join('\n');
  const colors = segmentColors().map((c) => `| ${code(c.key + 'Color')} | ${code(c.color)} | Color for ${esc(c.name)} |`).join('\n');
  const shortcuts = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    .map((i) => `| ${code('shortcut_key_' + i)} | ${code(i === 5 ? 'chapter_skip' : 'none')} | Key ${i} action |`)
    .join('\n');
  return `# Configuration reference

> [!NOTE]
> Generated from [\`src/config.js\`](../src/config.js) by \`npm run docs:config\`. Do not edit by hand; CI-style check: \`npm run docs:config:check\`.

All settings live in the app's settings panel (Green remote button by default, or Settings → YouTube Next-Gen → Open settings) and are stored in the browser \`localStorage\` key \`ytng-configuration\`. The "Default" column shows the value used until you change it.

## Options

| Key | Default | Panel label (English) |
|---|---|---|
${rows}

### Shortcut keys

| Key | Default | Panel label (English) |
|---|---|---|
${shortcuts}
| \`shortcut_key_red\` | \`oled_toggle\` | Red button action |
| \`shortcut_key_green\` | \`config_menu\` | Green button action |
| \`shortcut_key_blue\` | \`sb_manual_skip\` | Blue button action |

### SponsorBlock segment colors

| Key | Default | Panel label (English) |
|---|---|---|
${colors}

## Allowed values

${enumTable('Pause screensaver delay (`pauseScreensaver`, seconds)', 'pauseScreensaverDelays')}
${enumTable('Video codec (`forceVideoCodec`)', 'videoCodecModes')}
${enumTable('SponsorBlock mode (`sbMode_*`)', 'sbModes', 'Highlight segments use their own list below.')}
${enumTable('SponsorBlock highlight mode (`sbMode_highlight`)', 'sbModesHighlight')}
${enumTable('Force previews (`forcePreviews`)', 'forcePreviewModes')}
${enumTable('Display time (`showWatch`)', 'clockModes')}
${enumTable('YouTube logo (`logoStyle`)', 'logoStyles')}
${enumTable('Thumbnail strategy (`thumbnailQualityMode`)', 'thumbnailQualityModes')}
${enumTable('DeArrow title formatting (`dearrowTitleFormatting`)', 'dearrowTitleFormats')}
${enumTable('DeArrow thumbnail fallback (`dearrowThumbnailFallback`)', 'dearrowThumbnailFallbacks')}
${enumTable('Shortcut actions (`shortcut_key_*`)', 'shortcutActions')}`;
}

const text = build().replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '\n');

if (process.argv.includes('--check')) {
  const current = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8').replace(/\r\n/g, '\n') : '';
  if (current !== text) {
    console.error('docs/configuration.md is out of date: run `npm run docs:config`');
    process.exit(1);
  }
  console.log('docs/configuration.md is up to date');
} else {
  fs.writeFileSync(outFile, text);
  console.log('wrote docs/configuration.md');
}
