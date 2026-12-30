#!/usr/bin/env bash
# Entrypoint for WooHost containers.
# Idempotent: safe to run again when restoring from a snapshot (entrypoint re-runs).
set -euo pipefail

ROOT=/var/www/html
cd "$ROOT"

rand_key() {
  head -c 40 /dev/urandom | base64 | tr -d '\n=/' | cut -c1-64
}

# ---------------------------------------------------------------------------
# 1. wp-config.php — only created on the very first boot (or after delete).
# ---------------------------------------------------------------------------
if [ ! -f "$ROOT/wp-config.php" ]; then
  K_AUTH=$(rand_key); K_SECURE_AUTH=$(rand_key); K_LOGGED_IN=$(rand_key); K_NONCE=$(rand_key)

  cat > "$ROOT/wp-config.php" <<PHP
<?php
define( 'DB_NAME', 'woohost' );
define( 'DB_USER', 'woohost' );
define( 'DB_PASSWORD', 'woohost' );
define( 'DB_HOST', 'localhost' );
define( 'DB_CHARSET', 'utf8' );
define( 'DB_COLLATE', '' );

define( 'AUTH_KEY',         '$K_AUTH' );
define( 'SECURE_AUTH_KEY',  '$K_SECURE_AUTH' );
define( 'LOGGED_IN_KEY',    '$K_LOGGED_IN' );
define( 'NONCE_KEY',        '$K_NONCE' );

\$table_prefix = 'wp_';

// SQLite drop-in (sqlite-database-integration)
define( 'DB_PATH', __DIR__ . '/wp-content/database/.ht.sqlite' );

// Cloudflare HTTPS + path-prefix / custom-domain handling
require_once __DIR__ . '/proxy-fix.php';

define( 'WP_DEBUG', false );
define( 'WP_AUTO_UPDATE_CORE', 'minor' );
define( 'DISALLOW_FILE_EDIT', true );
define( 'WP_MEMORY_LIMIT', '256M' );
define( 'WP_ENVIRONMENT_TYPE', 'production' );

if ( ! defined( 'ABSPATH' ) ) {
  define( 'ABSPATH', __DIR__ . '/' );
}
require_once ABSPATH . 'wp-settings.php';
PHP

  # Install the SQLite database drop-in with resolved placeholders.
  DROPIN="$ROOT/wp-content/plugins/sqlite-database-integration/db.copy"
  if [ -f "$DROPIN" ]; then
    sed -e "s|{SQLITE_IMPLEMENTATION_FOLDER_PATH}|$ROOT/wp-content/plugins/sqlite-database-integration|g" \
        -e "s|{SQLITE_PLUGIN}|sqlite-database-integration/load.php|g" \
        "$DROPIN" > "$ROOT/wp-content/db.php"
  fi
  chown -R www-data:www-data "$ROOT/wp-content"
fi

# Ensure host mu-plugins exist even after restoring an older source archive.
mkdir -p "$ROOT/wp-content/mu-plugins"
cp -n /usr/local/share/woohost/mu-plugins/*.php "$ROOT/wp-content/mu-plugins/" 2>/dev/null || true

# ---------------------------------------------------------------------------
# 2. First-time WordPress + WooCommerce installation.
# ---------------------------------------------------------------------------
if ! wp core is-installed --allow-root >/dev/null 2>&1; then
  ADMIN_PASS="${ADMIN_PASS:-$(rand_key)}"
  printf '%s\n' "$ADMIN_PASS" > "$ROOT/.woohost-admin-pass"

  wp core install \
    --url="${SITE_URL:-http://localhost}" \
    --title="${SITE_TITLE:-My WooCommerce Store}" \
    --admin_user="${ADMIN_USER:-admin}" \
    --admin_password="$ADMIN_PASS" \
    --admin_email="${ADMIN_EMAIL:-admin@example.com}" \
    --skip-email --allow-root

  wp plugin activate sqlite-database-integration --allow-root >/dev/null 2>&1 || true
  wp plugin activate woocommerce --allow-root >/dev/null 2>&1 || true
  wp rewrite structure '/%postname%/' --hard --allow-root >/dev/null 2>&1 || true
  wp option update woocommerce_default_country "${WC_COUNTRY:-US:CA}" --allow-root >/dev/null 2>&1 || true
  wp option update woocommerce_currency "${WC_CURRENCY:-USD}" --allow-root >/dev/null 2>&1 || true
fi

# ---------------------------------------------------------------------------
# 3. Start services (blocking foreground so the container stays alive).
# ---------------------------------------------------------------------------
PHP_FPM="php-fpm$(php -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;')"
mkdir -p /run/php
"$PHP_FPM" -D
exec nginx -g 'daemon off;'
