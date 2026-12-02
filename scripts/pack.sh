#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(python3 -c "import json; print(json.load(open('$ROOT_DIR/manifest.json'))['version'])")"
OUT_DIR="$ROOT_DIR/dist"
OUT_ZIP="$OUT_DIR/feed-focus-v${VERSION}.zip"
OUT_CRX="$OUT_DIR/feed-focus-v${VERSION}.crx"
OUT_SUMS="$OUT_DIR/SHA256SUMS.txt"
EDGE_BIN="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"

TMP_DIR="$(mktemp -d)"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

STAGE_DIR="$TMP_DIR/feed-focus"
mkdir -p "$STAGE_DIR" "$OUT_DIR"

cp "$ROOT_DIR/manifest.json" "$STAGE_DIR/"
cp "$ROOT_DIR/background.js" "$STAGE_DIR/"
cp "$ROOT_DIR/LICENSE" "$STAGE_DIR/"
cp "$ROOT_DIR/README.md" "$STAGE_DIR/"
cp -R "$ROOT_DIR/shared" "$STAGE_DIR/"
cp -R "$ROOT_DIR/content" "$STAGE_DIR/"
cp -R "$ROOT_DIR/popup" "$STAGE_DIR/"
cp -R "$ROOT_DIR/settings" "$STAGE_DIR/"
cp -R "$ROOT_DIR/icons" "$STAGE_DIR/"

rm -f "$OUT_ZIP" "$OUT_CRX" "$OUT_SUMS"

# 1. Build ZIP archive with manifest.json at archive root
(
  cd "$STAGE_DIR"
  zip -r -q "$OUT_ZIP" .
)

# 2. Build CRX3 package using isolated Edge profile so running Edge is untouched
if [[ ! -x "$EDGE_BIN" ]]; then
  echo "ERROR: Microsoft Edge binary not found at $EDGE_BIN" >&2
  exit 1
fi

"$EDGE_BIN" \
  --headless=new \
  --user-data-dir="$TMP_DIR/edge-profile" \
  --pack-extension="$STAGE_DIR" \
  --no-message-box >/dev/null 2>&1 || true

if [[ ! -f "$TMP_DIR/feed-focus.crx" ]]; then
  echo "ERROR: Microsoft Edge did not produce $TMP_DIR/feed-focus.crx" >&2
  exit 1
fi

MAGIC="$(head -c 4 "$TMP_DIR/feed-focus.crx")"
if [[ "$MAGIC" != "Cr24" ]]; then
  echo "ERROR: Invalid CRX magic header: $MAGIC" >&2
  exit 1
fi

mv "$TMP_DIR/feed-focus.crx" "$OUT_CRX"

# 3. Generate SHA256SUMS.txt
(
  cd "$OUT_DIR"
  shasum -a 256 "feed-focus-v${VERSION}.zip" "feed-focus-v${VERSION}.crx" > "$OUT_SUMS"
)

echo "Packed ZIP: $OUT_ZIP ($(wc -c < "$OUT_ZIP" | tr -d ' ') bytes)"
echo "Packed CRX: $OUT_CRX ($(wc -c < "$OUT_CRX" | tr -d ' ') bytes)"
cat "$OUT_SUMS"
