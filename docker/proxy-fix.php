<?php
/**
 * Cloudflare proxy fix — required from wp-config.php BEFORE wp-settings.php.
 *
 * The container only ever sees plain HTTP on port 80, while visitors reach it
 * through Cloudflare over HTTPS. This snippet makes WordPress generate
 * correct https:// URLs for whatever public hostname (and optional
 * /s/<siteId> path prefix used by the panel's local-dev routing) was used.
 */
if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https') {
    $_SERVER['HTTPS'] = 'on';
}

$cf_host = '';
if (!empty($_SERVER['HTTP_X_FORWARDED_HOST'])) {
    // May contain a path prefix, e.g. "woo-host.example.workers.dev/s/mystore"
    $cf_host = trim($_SERVER['HTTP_X_FORWARDED_HOST']);
} elseif (!empty($_SERVER['HTTP_HOST'])) {
    $cf_host = trim($_SERVER['HTTP_HOST']);
}

if ($cf_host !== '' && !defined('WP_HOME')) {
    define('WP_HOME', 'https://' . $cf_host);
    define('WP_SITEURL', 'https://' . $cf_host);
}
