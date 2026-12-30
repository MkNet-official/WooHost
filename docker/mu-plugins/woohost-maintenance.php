<?php
/**
 * Plugin Name: WooHost Maintenance Mode
 * Description: Shows a 503 "coming soon / under maintenance" page when .woohost-maintenance exists, while letting administrators in.
 * Author: WooHost
 */
if (!defined('ABSPATH')) { exit; }

add_action('template_redirect', function () {
    if (!file_exists(ABSPATH . '.woohost-maintenance')) { return; }
    if (current_user_can('manage_options')) { return; }
    if (is_admin()) { return; }

    status_header(503);
    header('Retry-After: 600');
    header('Content-Type: text/html; charset=utf-8');
    $title = get_option('blogname', 'فروشگاه');
    echo '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
       . '<title>' . esc_html($title) . ' — در حال تعمیرات</title>'
       . '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f172a;color:#e2e8f0;font-family:system-ui,sans-serif;text-align:center}'
       . '.c{max-width:420px;padding:2rem}h1{font-size:1.5rem}p{color:#94a3b8}</style>'
       . '<div class="c"><h1>🔧 ' . esc_html($title) . '</h1><p>فروشگاه به‌زودی با قابلیت‌های جدید بازگشت می‌کند. لطفاً کمی بعد مجدداً مراجعه نمایید.</p></div></html>';
    exit;
});
