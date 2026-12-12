#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXT_DIR="$ROOT_DIR/extension"
DIST_DIR="$ROOT_DIR/dist"

VERSION="$(node -e "console.log(JSON.parse(require('fs').readFileSync('$EXT_DIR/manifest.json', 'utf8')).version)")"
OUT_ZIP="$DIST_DIR/screenfit-chrome-v${VERSION}.zip"

mkdir -p "$DIST_DIR"
rm -f "$OUT_ZIP"

(
  cd "$EXT_DIR"
  zip -r -X "$OUT_ZIP" . -x "*.DS_Store" -x "__MACOSX/*"
)

echo "Built Chrome Web Store package: $OUT_ZIP"
unzip -l "$OUT_ZIP" | head -n 20
