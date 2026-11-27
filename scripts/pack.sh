#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(python3 -c "import json; print(json.load(open('$ROOT_DIR/manifest.json'))['version'])")"
OUT_DIR="$ROOT_DIR/dist"
OUT_ZIP="$OUT_DIR/feed-focus-v${VERSION}.zip"

mkdir -p "$OUT_DIR"
rm -f "$OUT_ZIP"

cd "$ROOT_DIR"
zip -r -q "$OUT_ZIP" \
  manifest.json \
  background.js \
  shared \
  content \
  popup \
  icons \
  LICENSE \
  README.md

echo "Packed extension: $OUT_ZIP ($(wc -c < "$OUT_ZIP" | tr -d ' ') bytes)"
