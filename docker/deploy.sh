#!/usr/bin/env bash
# Deploy an uploaded WordPress/WooCommerce source ZIP into the running site.
# Usage: woohost-deploy /tmp/woohost-upload.zip
set -euo pipefail

ZIP="${1:?zip path required}"
ROOT=/var/www/html
WORK=$(mktemp -d /tmp/woohost-deploy.XXXXXX)
trap 'rm -rf "$WORK"' EXIT

unzip -q -o "$ZIP" -d "$WORK/incoming"

# Locate the WordPress root inside the archive (root or one nested directory).
SRC=""
for dir in "$WORK/incoming" "$WORK/incoming"/*/; do
  if [ -d "$dir/wp-includes" ] && [ -d "$dir/wp-content" ]; then
    SRC="$dir"
    break
  fi
done
if [ -z "$SRC" ]; then
  echo "ERROR: ZIP does not contain a WordPress root (wp-includes + wp-content)." >&2
  exit 1
fi

echo "Source root: $SRC"

# Copy everything except files that must remain managed by the host.
rsync -a --exclude='wp-config.php' \
         --exclude='wp-content/db.php' \
         --exclude='wp-content/database' \
         --exclude='wp-content/cache' \
         --exclude='wp-content/uploads' \
         --exclude='.git' --exclude='node_modules' --exclude='.env' \
         "$SRC/" "$ROOT/"

# Ensure the SQLite drop-in and database dir always exist.
mkdir -p "$ROOT/wp-content/database"
if [ -f "$ROOT/wp-content/plugins/sqlite-database-integration/db.copy" ] && \
   [ ! -f "$ROOT/wp-content/db.php" ]; then
  sed -e "s|{SQLITE_IMPLEMENTATION_FOLDER_PATH}|$ROOT/wp-content/plugins/sqlite-database-integration|g" \
      -e "s|{SQLITE_PLUGIN}|sqlite-database-integration/load.php|g" \
      "$ROOT/wp-content/plugins/sqlite-database-integration/db.copy" > "$ROOT/wp-content/db.php"
fi

# Re-assert host mu-plugins (user source archives must not remove them).
mkdir -p "$ROOT/wp-content/mu-plugins"
cp -f /usr/local/share/woohost/mu-plugins/*.php "$ROOT/wp-content/mu-plugins/" 2>/dev/null || true

chown -R www-data:www-data "$ROOT/wp-content"
cd "$ROOT"

wp core update-db --allow-root || true
wp plugin activate woocommerce --allow-root || true
wp rewrite flush --hard --allow-root || true
echo "DEPLOY OK"
