#!/bin/sh
# Assembles the game from src/ parts.
#  traveler.html : single file, loads three.js from the unpkg CDN (double-click to play on desktop)
#  docs/         : installable web app (PWA) for phones; three.js bundled locally, works offline once loaded.
#                  Must be served over https (or localhost) for install/offline; see NOTES.md.
set -e
cd "$(dirname "$0")"
cat src/00_head.html src/*.js src/99_tail.html > traveler.html
rm -rf dist docs && mkdir -p docs/vendor
cp -r vendor/three docs/vendor/three
cp src/pwa/*.png src/pwa/manifest.webmanifest docs/
mkdir -p docs/assets && cp -r assets/audio docs/assets/audio
sed "s/__BUILD__/$(date +%Y%m%d%H%M%S)/" src/pwa/sw.js > docs/sw.js
python3 - <<'PY'
s = open('traveler.html').read()
s = s.replace('"three": "https://unpkg.com/three@0.160.0/build/three.module.js"', '"three": "./vendor/three/three.module.js"')
s = s.replace('"three/addons/": "https://unpkg.com/three@0.160.0/examples/jsm/"', '"three/addons/": "./vendor/three/jsm/"')
s = s.replace('<!--PWA-->', '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-180.png">\n'
  '<script>if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js");</script>')
assert 'unpkg' not in s
open('docs/index.html', 'w').write(s)
PY
echo "built traveler.html ($(wc -l < traveler.html) lines) and docs/ ($(du -sh docs | cut -f1))"
