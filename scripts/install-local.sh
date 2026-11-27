#!/usr/bin/env bash
set -euo pipefail

NO_OPEN=false
for arg in "$@"; do
  case "$arg" in
    --no-open)
      NO_OPEN=true
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(python3 -c "import json; print(json.load(open('$ROOT_DIR/manifest.json'))['version'])")"
ZIP_PATH="$ROOT_DIR/dist/feed-focus-v${VERSION}.zip"
INSTALL_DIR="$HOME/Applications/FeedFocus"

if [[ ! -f "$ZIP_PATH" ]]; then
  "$ROOT_DIR/scripts/pack.sh"
fi

mkdir -p "$HOME/Applications"
rm -rf "$INSTALL_DIR"
mkdir -p "$INSTALL_DIR"
unzip -q "$ZIP_PATH" -d "$INSTALL_DIR"

echo "Installed FeedFocus v${VERSION} to: $INSTALL_DIR"

if [[ "$NO_OPEN" == "false" ]]; then
  # Open edge://extensions/ in running Microsoft Edge (non-fatal if Automation is denied)
  if command -v osascript >/dev/null 2>&1; then
    osascript >/dev/null 2>&1 <<'EOF' || open -a "Microsoft Edge" || true
tell application "Microsoft Edge"
  activate
  if (count of windows) = 0 then
    make new window
  end if
  tell front window
    make new tab with properties {URL:"edge://extensions/"}
  end tell
end tell
EOF
  fi

  # Highlight the installed extension folder in Finder
  if command -v open >/dev/null 2>&1; then
    open -R "$INSTALL_DIR" || true
  fi
fi
