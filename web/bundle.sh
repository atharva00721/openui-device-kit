#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
bundle=(node_modules/.bin/esbuild --bundle --minify --platform=browser --format=esm)
"${bundle[@]}" app.mjs --outfile=site/app.js
"${bundle[@]}" attention/browser.mjs --outfile=site/attention/app.js
"${bundle[@]}" exhibits/app.mjs --outfile=site/examples/app.js
"${bundle[@]}" --loader:.oui=text playground.mjs --outfile=site/playground/app.js
node exhibits/capture.mjs site/scenes
