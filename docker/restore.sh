#!/usr/bin/env bash
# Restore a full WooHost archive (wp-config.php + database + uploads + plugins).
# Usage: woohost-restore /tmp/woohost-restore.zip
set -euo pipefail

ZIP="${1:?zip path required}"
ROOT=/var/www/html
WORK=$(mktemp -d /tmp/woohost-restore.XXXXXX)
trap 'rm -rf "$WORK"' EXIT

unzip -q -o "$ZIP" -d "$WORK/out"

SRC=""
for dir in "$WORK/out" "$WORK/out"/*/; do
  if [ -f "$dir/wp-config.php" ] && [ -d "$dir/wp-content" ]; then
    SRC="$dir"
    break
  fi
done
if [ -z "$SRC" ]; then
  echo "ERROR: بکاپ معتبر نیست (wp-config.php و wp-content پیدا نشد)" >&2
  exit 1
fi

rsync -a --delete \
  --exclude='.woohost-maintenance' \
  --exclude='proxy-fix.php' \
  --exclude='__woohost-agent.php' \
  --exclude='woohost-smtp.json' \
  --exclude='wp-content/mu-plugins/woohost-*.php' \
  "$SRC/" "$ROOT/"

mkdir -p "$ROOT/wp-content/mu-plugins"
cp -f /usr/local/share/woohost/mu-plugins/*.php "$ROOT/wp-content/mu-plugins/" 2>/dev/null || true
chown -R www-data:www-data "$ROOT/wp-content"
cd "$ROOT"
wp rewrite flush --hard --allow-root >/dev/null 2>&1 || true
echo "RESTORE OK"
