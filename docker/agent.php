<?php
/**
 * WooHost Origin Agent — free-plan backend.
 *
 * Runs inside the same nginx + PHP + WordPress + WooCommerce + SQLite image.
 * The Cloudflare Free Worker calls these endpoints using ORIGIN_TOKEN; PHP
 * execution, WP-CLI, file operations and DB imports happen on this origin.
 *
 * All endpoints except /health require the X-WooHost-Token header.
 */
if (!defined('ABSPATH')) {
    // Served directly by nginx via __woohost-agent.php (outside WordPress).
    define('ABSPATH', '/var/www/html/');
}
header('Content-Type: application/json; charset=utf-8');

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '';
$token = getenv('ORIGIN_TOKEN') ?: '';

if ($path === '/__woohost-agent/health') {
    echo json_encode(['ok' => true, 'service' => 'woohost-origin', 'php' => PHP_VERSION]);
    exit;
}

if ($token === '' || ($_SERVER['HTTP_X_WOOHOST_TOKEN'] ?? '') !== $token) {
    http_response_code(403);
    echo json_encode(['error' => 'Forbidden']);
    exit;
}

function fail(string $msg, int $code = 400): never
{
    http_response_code($code);
    echo json_encode(['error' => $msg]);
    exit;
}

function safe_agent_path(string $p): string
{
    $p = str_replace("\0", '', $p);
    $allowed = $p === '/tmp' || $p === '/var/www/html'
        || str_starts_with($p, '/tmp/')
        || str_starts_with($p, '/var/www/html/');
    if (!$allowed) {
        fail('Path outside allowed roots');
    }
    if (str_contains($p, '..')) fail('Invalid path');
    return $p;
}

// ---------------------------------------------------------------------------
// POST /__woohost-agent/exec  {"cmd":[...], "cwd":"...", "stdin":"..."}
// ---------------------------------------------------------------------------
if ($path === '/__woohost-agent/exec' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = json_decode(file_get_contents('php://input') ?: '{}', true);
    $cmd = $in['cmd'] ?? null;
    if (!is_array($cmd) || !$cmd || !is_string($cmd[0])) fail('cmd array required');
    foreach ($cmd as $c) {
        if (!is_string($c)) fail('cmd entries must be strings');
    }
    $cwd = is_string($in['cwd'] ?? null) ? safe_agent_path($in['cwd']) : '/var/www/html';
    $stdin = is_string($in['stdin'] ?? null) ? $in['stdin'] : '';

    $spec = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
    $proc = @proc_open($cmd, $spec, $pipes, $cwd);
    if (!is_resource($proc)) fail('Failed to start process', 500);

    fwrite($pipes[0], $stdin);
    fclose($pipes[0]);
    $stdout = stream_get_contents($pipes[1]);
    $stderr = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    $exit = proc_close($proc);

    echo json_encode([
        'stdout'   => substr((string) $stdout, 0, 40 * 1024 * 1024),
        'stderr'   => substr((string) $stderr, 0, 4 * 1024 * 1024),
        'exitCode' => $exit,
    ], JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

// ---------------------------------------------------------------------------
// POST /__woohost-agent/upload?path=/tmp/foo  (raw binary body)
// ---------------------------------------------------------------------------
if ($path === '/__woohost-agent/upload' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $target = safe_agent_path($_GET['path'] ?? '');
    $dir = dirname($target);
    if (!is_dir($dir)) @mkdir($dir, 0755, true);
    $input = fopen('php://input', 'rb');
    $out = fopen($target, 'wb');
    if (!$out) fail('Cannot write target', 500);
    $bytes = stream_copy_to_stream($input, $out);
    fclose($out);
    fclose($input);
    echo json_encode(['ok' => true, 'bytes' => $bytes]);
    exit;
}

// ---------------------------------------------------------------------------
// GET /__woohost-agent/download?path=/var/www/html/...  (raw binary stream)
// ---------------------------------------------------------------------------
if ($path === '/__woohost-agent/download' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $target = safe_agent_path($_GET['path'] ?? '');
    if (!is_file($target)) fail('File not found', 404);
    header('Content-Type: application/octet-stream');
    header('Content-Length: ' . filesize($target));
    readfile($target);
    exit;
}

fail('Not found', 404);
