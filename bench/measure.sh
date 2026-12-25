#!/bin/bash
# Build + measure both variants. Usage: bench/measure.sh <label>
LABEL="${1:-run}"
cd "$(dirname "$0")/.."
rm -rf dist
S=$(node -e 'console.log(Date.now())'); npx webpack --mode=production > /tmp/legacy.log 2>&1; E=$(node -e 'console.log(Date.now())')
LEG_MS=$((E-S))
LEG_RAW=$(wc -c < dist/webOSUserScripts/userScript.js | tr -d ' ')
LEG_GZ=$(gzip -9 -c dist/webOSUserScripts/userScript.js | wc -c | tr -d ' ')
LEG_IDX=$(wc -c < dist/index.js | tr -d ' ')
rm -rf dist
S=$(node -e 'console.log(Date.now())'); npx webpack --mode=production --env modern > /tmp/modern.log 2>&1; E=$(node -e 'console.log(Date.now())')
MOD_MS=$((E-S))
MOD_RAW=$(wc -c < dist/webOSUserScripts/userScript.js | tr -d ' ')
MOD_GZ=$(gzip -9 -c dist/webOSUserScripts/userScript.js | wc -c | tr -d ' ')
MOD_IDX=$(wc -c < dist/index.js | tr -d ' ')
# Leave dist/ as the legacy build: every other harness assumes webOS 3.
npx webpack --mode=production > /dev/null 2>&1
printf "%-22s legacy=%7d B (gz %6d) idx=%6d build=%5dms | modern=%7d B (gz %6d) idx=%6d build=%5dms\n" \
  "$LABEL" "$LEG_RAW" "$LEG_GZ" "$LEG_IDX" "$LEG_MS" "$MOD_RAW" "$MOD_GZ" "$MOD_IDX" "$MOD_MS"
