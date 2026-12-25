#!/usr/bin/env node
// npm run package:all -> the two installers in dist/ named in tools/ipk-name.cjs.

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const names = require('./ipk-name.cjs');

const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');
const pkg = require(path.join(root, 'package.json'));
const appinfo = require(path.join(root, 'assets', 'appinfo.json'));
const expectedAppVersion = pkg.version.split('-')[0];

if (appinfo.version !== expectedAppVersion) {
  throw new Error(
    `Version mismatch: assets/appinfo.json has ${appinfo.version}, expected ${expectedAppVersion} (from package.json ${pkg.version})`
  );
}

const built = path.join(distDir, names.aresOutput);
const ipk = path.join(distDir, names.legacy);
const modern = path.join(distDir, names.modern);
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });

fs.rmSync(distDir, { recursive: true, force: true });

run('npm run build:modern');
run('npm run package');
fs.renameSync(built, modern);
run('npm run build');
run('npm run package');   // leaves dist/ with the legacy build, as `npm run build` does
if (built !== ipk) fs.renameSync(built, ipk);
for (const f of [ipk, modern]) console.log(`${f}  ${fs.statSync(f).size} bytes`);
