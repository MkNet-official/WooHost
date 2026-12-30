<?php
/**
 * Plugin Name: WooHost SMTP
 * Description: Sends WooCommerce / WordPress transactional email through the SMTP server configured in the WooHost panel.
 * Author: WooHost
 *
 * Config is stored at wp-content/woohost-smtp.json by the hosting panel.
 */
if (!defined('ABSPATH')) { exit; }

add_action('phpmailer_init', function ($phpmailer) {
    $cfg_path = WP_CONTENT_DIR . '/woohost-smtp.json';
    if (!is_readable($cfg_path)) { return; }
    $cfg = json_decode(file_get_contents($cfg_path), true);
    if (!is_array($cfg) || empty($cfg['enabled']) || empty($cfg['host'])) { return; }

    $phpmailer->isSMTP();
    $phpmailer->Host       = $cfg['host'];
    $phpmailer->SMTPAuth   = !empty($cfg['user']);
    if ($phpmailer->SMTPAuth) {
        $phpmailer->Username = $cfg['user'];
        $phpmailer->Password = $cfg['pass'] ?? '';
    }
    $secure = $cfg['secure'] ?? 'tls';
    $phpmailer->SMTPSecure = in_array($secure, ['tls', 'ssl'], true) ? $secure : '';
    $phpmailer->Port       = (int) ($cfg['port'] ?? ($secure === 'ssl' ? 465 : 587));
    $phpmailer->SMTPAutoTLS = true;
    $phpmailer->CharSet    = 'UTF-8';
    $phpmailer->From       = $cfg['from'] ?: get_option('admin_email');
    $phpmailer->FromName   = $cfg['from_name'] ?: get_option('blogname');
});
