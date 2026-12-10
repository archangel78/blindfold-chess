#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ -d node_modules/chess.js ]; then node scripts/vendor-engine.cjs --check; fi
node --test tests/chess-engine.cjs tests/play-v5.cjs tests/play-v7.cjs tests/v7-finish-proof.cjs tests/v8-finish-real.cjs
python3 scripts/vendor-chessnut.py --check
python3 scripts/bundle.py
node tests/browser-v6.cjs
node tests/play-v7-browser.cjs

node tests/v7-finish-mobile.cjs
node tests/finish-rotation-browser.cjs
node tests/play-progress-browser.cjs
node tests/play-compact-browser.cjs
node tests/finish-progression-browser.cjs
node tests/finish-records-browser.cjs
node tests/v8-mode-settings-browser.cjs
node tests/chessnut-browser.cjs
