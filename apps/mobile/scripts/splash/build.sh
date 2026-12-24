#!/bin/sh
# Regenerates the launch screen from scripts/splash/render.html (the design's
# "Sunrise" launch screen, one layer at a time). Needs Google Chrome and
# Python 3 with Pillow. Run from apps/mobile: sh scripts/splash/build.sh
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$(mktemp -d)"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
shot() { # device layer width height scale
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --no-first-run --no-default-browser-check \
    --user-data-dir="$OUT/profile" --default-background-color=00000000 --force-device-scale-factor="$5" \
    --window-size="$3,$4" --virtual-time-budget=3000 --screenshot="$OUT/$1-$2.png" \
    "file://$HERE/render.html?device=$1&layer=$2" >/dev/null 2>&1
}
for layer in bg back front glow core words lightL shadeL shadeR glowR top; do
  shot phone "$layer" 440 956 3
  shot pad "$layer" 1376 1376 2
done
python3 "$HERE/build.py" "$OUT" "$HERE/../.."
rm -rf "$OUT"
