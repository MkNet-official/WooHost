<?php
/**
 * WooHost — MySQL dump -> SQLite converter for WordPress / WooCommerce.
 *
 * Usage:
 *   php mysql2sqlite.php input.sql output.sql [--site-url=https://newdomain.com]
 *   cat input.sql | php mysql2sqlite.php > output.sql
 *
 * Converts mysqldump / phpMyAdmin SQL dumps (CREATE TABLE, INSERT, ALTER TABLE ADD KEY)
 * into SQLite SQL that can be pasted into the WooHost panel's "Import SQL" tool.
 */

if (!defined('STDIN'))  define('STDIN', fopen('php://stdin', 'r'));
if (!defined('STDERR')) define('STDERR', fopen('php://stderr', 'w'));

$args = array_slice($argv ?? [], 1);
$inFile = getenv('WOOHOST_MYSQL_INPUT') ?: null;
$outFile = getenv('WOOHOST_MYSQL_OUTPUT') ?: null;
$siteUrl = getenv('WOOHOST_SITE_URL') ?: null;
foreach ($args as $arg) {
    if (str_starts_with($arg, '--site-url=')) {
        $siteUrl = trim(substr($arg, strlen('--site-url=')));
    } elseif ($inFile === null) {
        $inFile = $arg;
    } elseif ($outFile === null) {
        $outFile = $arg;
    }
}

$sql = $inFile ? @file_get_contents($inFile) : stream_get_contents(STDIN);
if ($sql === false || trim($sql) === '') {
    fwrite(STDERR, "ERROR: Empty or unreadable SQL input\n");
    exit(1);
}

/** Split a MySQL dump into statements, respecting quotes, escapes and comments. */
function splitStatements(string $sql): array
{
    $statements = [];
    $buf = '';
    $len = strlen($sql);
    $inSingle = false;
    $inDouble = false;
    $inBacktick = false;
    $inLineComment = false;
    $inBlockComment = false;
    $delimiter = ';';

    for ($i = 0; $i < $len; $i++) {
        $c = $sql[$i];
        $next = $i + 1 < $len ? $sql[$i + 1] : '';

        if ($inLineComment) {
            if ($c === "\n") { $inLineComment = false; $buf .= "\n"; }
            continue;
        }
        if ($inBlockComment) {
            if ($c === '*' && $next === '/') { $inBlockComment = false; $i++; }
            continue;
        }
        // MySQL conditional comments /*!40101 SET ... */; are executable in MySQL only.
        if (!$inSingle && !$inDouble && !$inBacktick && $c === '/' && $next === '*') {
            // Skip all block comments (including versioned ones — they only contain SET/charset).
            $inBlockComment = true;
            $i++;
            continue;
        }
        if (!$inSingle && !$inDouble && !$inBacktick && $c === '-' && $next === '-' && ($i + 2 >= $len || $sql[$i + 2] === ' ' || $sql[$i + 2] === "\n" || $sql[$i + 2] === "\t")) {
            $inLineComment = true;
            $i++;
            continue;
        }
        if (!$inSingle && !$inDouble && !$inBacktick && $c === '#') {
            $inLineComment = true;
            continue;
        }

        if ($inBacktick) {
            $buf .= $c;
            if ($c === '`') { $inBacktick = false; }
            continue;
        }
        if ($inSingle || $inDouble) {
            $q = $inSingle ? "'" : '"';
            if ($c === '\\' && $inSingle) {
                // Consume escaped char verbatim; conversion happens later.
                if ($i + 1 < $len) { $buf .= $c . $sql[$i + 1]; $i++; }
                else { $buf .= $c; }
                continue;
            }
            $buf .= $c;
            if ($c === $q) {
                if ($next === $q) { $buf .= $next; $i++; } else { $inSingle = $inDouble = false; }
            }
            continue;
        }

        if ($c === '`') { $inBacktick = true; $buf .= $c; continue; }
        if ($c === "'") { $inSingle = true; $buf .= $c; continue; }
        if ($c === '"') { $inDouble = true; $buf .= $c; continue; }

        if (str_starts_with(substr($sql, $i), $delimiter)) {
            $s = trim($buf);
            if ($s !== '') $statements[] = $s;
            $buf = '';
            $i += strlen($delimiter) - 1;
            continue;
        }
        if (preg_match('/^DELIMITER\s+(\S+)/i', ltrim($buf), $m) && str_contains($buf, "\n")) {
            $delimiter = $m[1];
            $buf = '';
            continue;
        }
        $buf .= $c;
    }
    $s = trim($buf);
    if ($s !== '') $statements[] = $s;
    return $statements;
}

/** Convert a MySQL single-quoted string body (already wrapped in quotes) to SQLite. */
function convertStringLiteral(string $lit): string
{
    if (strlen($lit) < 2 || $lit[0] !== "'" || substr($lit, -1) !== "'") return $lit;
    $body = substr($lit, 1, -1);
    $out = '';
    $len = strlen($body);
    $map = ['0' => "\0", 'b' => "\x08", 'n' => "\n", 'r' => "\r", 't' => "\t",
            'Z' => "\x1a", '\\' => '\\', "'" => "'", '"' => '"', '%' => '\\%', '_' => '\\_'];
    for ($i = 0; $i < $len; $i++) {
        $c = $body[$i];
        if ($c === "\\" && $i + 1 < $len) {
            $n = $body[$i + 1];
            $out .= $map[$n] ?? $n;
            $i++;
            continue;
        }
        if ($c === "'") {
            // Doubled quote inside MySQL literal -> single quote.
            if ($i + 1 < $len && $body[$i + 1] === "'") { $out .= "'"; $i++; continue; }
            $out .= "''";
            continue;
        }
        $out .= $c;
    }
    // SQLite has no backslash escapes: single quotes must be doubled.
    return "'" . str_replace("'", "''", $out) . "'";
}

/** Convert a MySQL VALUES tuple into SQLite literals, or null if unsupported. */
function convertValues(string $values): ?string
{
    $out = '';
    $buf = '';
    $len = strlen($values);
    $inStr = false;
    $depth = 0;
    $parts = [];
    for ($i = 0; $i < $len; $i++) {
        $c = $values[$i];
        if ($inStr) {
            $buf .= $c;
            if ($c === '\\' && $i + 1 < $len) { $buf .= $values[$i + 1]; $i++; continue; }
            if ($c === "'") {
                if ($i + 1 < $len && $values[$i + 1] === "'") { $buf .= $values[++$i]; continue; }
                $inStr = false;
            }
            continue;
        }
        if ($c === "'") { $inStr = true; $buf .= $c; continue; }
        if ($c === '(') { $depth++; $buf .= $c; continue; }
        if ($c === ')') { $depth--; $buf .= $c; continue; }
        if ($c === ',' && $depth === 0) { $parts[] = trim($buf); $buf = ''; continue; }
        $buf .= $c;
    }
    if (trim($buf) !== '') $parts[] = trim($buf);

    foreach ($parts as $p) {
        if ($p === '') { $out .= ($out === '' ? '' : ', ') . 'NULL'; continue; }
        if ($p[0] === "'") { $out .= ($out === '' ? '' : ', ') . convertStringLiteral($p); continue; }
        if (preg_match('/^0x([0-9a-fA-F]+)$/', $p, $m)) {
            $out .= ($out === '' ? '' : ', ') . "X'" . $m[1] . "'";
            continue;
        }
        $upper = strtoupper($p);
        if ($upper === 'NULL' || $upper === 'CURRENT_TIMESTAMP' || is_numeric($p)) {
            $out .= ($out === '' ? '' : ', ') . $p;
            continue;
        }
        if ($upper === 'TRUE' || $upper === 'FALSE') {
            $out .= ($out === '' ? '' : ', ') . ($upper === 'TRUE' ? '1' : '0');
            continue;
        }
        if ($upper === 'DEFAULT' || str_starts_with($upper, 'B\'')) {
            $out .= ($out === '' ? '' : ', ') . 'NULL';
            continue;
        }
        // Unsupported expression: bail out on this statement rather than corrupt data.
        return null;
    }
    return '(' . $out . ')';
}

/** Map a MySQL column type to a SQLite type. */
function mapType(string $type): string
{
    $t = strtolower(trim($type));
    $base = preg_replace('/^([a-z]+).*/', '$1', $t) ?? $t;
    return match ($base) {
        'tinyint', 'smallint', 'mediumint', 'int', 'integer', 'bigint', 'bit', 'bool', 'boolean' => 'INTEGER',
        'decimal', 'numeric', 'float', 'double', 'real' => 'NUMERIC',
        'binary', 'varbinary', 'blob', 'tinyblob', 'mediumblob', 'longblob' => 'BLOB',
        default => 'TEXT',
    };
}

/** Split top-level comma-separated items inside CREATE TABLE (...). */
function splitTopLevel(string $s): array
{
    $parts = [];
    $buf = '';
    $depth = 0;
    $inStr = false;
    $inTick = false;
    $len = strlen($s);
    for ($i = 0; $i < $len; $i++) {
        $c = $s[$i];
        if ($inTick) { $buf .= $c; if ($c === '`') $inTick = false; continue; }
        if ($inStr) {
            $buf .= $c;
            if ($c === '\\' && $i + 1 < $len) { $buf .= $s[$i + 1]; $i++; continue; }
            if ($c === "'") $inStr = false;
            continue;
        }
        if ($c === '`') { $inTick = true; $buf .= $c; continue; }
        if ($c === "'") { $inStr = true; $buf .= $c; continue; }
        if ($c === '(') { $depth++; $buf .= $c; continue; }
        if ($c === ')') { $depth--; $buf .= $c; continue; }
        if ($c === ',' && $depth === 0) { $parts[] = trim($buf); $buf = ''; continue; }
        $buf .= $c;
    }
    if (trim($buf) !== '') $parts[] = trim($buf);
    return $parts;
}

function qi(string $name): string
{
    $name = trim($name, "`\" \t\n\r\0\x0B");
    return '"' . str_replace('"', '""', $name) . '"';
}

/** Convert a MySQL key column list ("`post_title`(191),`post_date`") to SQLite. */
function convertKeyColumns(string $cols): string
{
    $out = [];
    foreach (explode(',', $cols) as $col) {
        $col = trim($col);
        $col = preg_replace('/\(\d+\)\s*(ASC|DESC)?/i', '', $col) ?? $col;
        $col = trim($col);
        if ($col === '') continue;
        $out[] = qi($col);
    }
    return implode(', ', $out);
}

function convertCreateTable(string $stmt): ?array
{
    if (!preg_match('/^CREATE\s+(?:TEMPORARY\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(`[^`]+`|[^\s(]+)\s*\(/i', $stmt, $m)) {
        return null;
    }
    $table = qi($m[1]);
    $start = strpos($stmt, '(', strlen($m[0]) - 1);
    $depth = 0; $end = null; $inStr = false; $inTick = false;
    for ($i = $start, $len = strlen($stmt); $i < $len; $i++) {
        $c = $stmt[$i];
        if ($inTick) { if ($c === '`') $inTick = false; continue; }
        if ($inStr) {
            if ($c === '\\') { $i++; continue; }
            if ($c === "'") $inStr = false;
            continue;
        }
        if ($c === '`') { $inTick = true; continue; }
        if ($c === "'") { $inStr = true; continue; }
        if ($c === '(') $depth++;
        elseif ($c === ')') { $depth--; if ($depth === 0) { $end = $i; break; } }
    }
    if ($end === null) return null;

    $body = substr($stmt, $start + 1, $end - $start - 1);
    $columns = [];
    $indexes = [];
    $pkCols = '';
    $autoIncCol = null;

    foreach (splitTopLevel($body) as $item) {
        if ($item === '') continue;
        if (preg_match('/^PRIMARY\s+KEY\s*\((.*)\)/is', $item, $k)) {
            $pkCols = convertKeyColumns($k[1]);
            continue;
        }
        if (preg_match('/^(UNIQUE\s+)?(?:KEY|INDEX|FULLTEXT\s+KEY|SPATIAL\s+KEY)\s*(?:`[^`]+`|[^\s(]*)\s*\((.*)\)/is', $item, $k)) {
            if (stripos($item, 'FULLTEXT') !== false || stripos($item, 'SPATIAL') !== false) continue;
            $indexes[] = ['unique' => !empty($k[1]), 'cols' => convertKeyColumns($k[2])];
            continue;
        }
        if (preg_match('/^(CONSTRAINT|UNIQUE\s+KEY|UNIQUE\s+INDEX|FOREIGN\s+KEY|CHECK)/i', $item)) {
            if (preg_match('/^UNIQUE\s+(?:KEY|INDEX)\s*(?:`[^`]+`|[^\s(]*)\s*\((.*)\)/is', $item, $k)) {
                $indexes[] = ['unique' => true, 'cols' => convertKeyColumns($k[1])];
            }
            continue;
        }
        if (!preg_match('/^(`[^`]+`|[^\s]+)\s+(.+)$/s', $item, $col)) continue;
        $name = qi($col[1]);
        $rest = trim($col[2]);
        $autoInc = (bool) preg_match('/\bAUTO_INCREMENT\b/i', $rest);
        $type = mapType($rest);
        if ($autoInc) $type = 'INTEGER';

        // NOT NULL / NULL
        $notNull = (bool) preg_match('/\bNOT\s+NULL\b/i', $rest);
        // DEFAULT (single-quoted, number, NULL, CURRENT_TIMESTAMP)
        $default = '';
        if (preg_match("/\bDEFAULT\s+('(?:\\\\.|''|[^'])*'|[^\s,]+)/i", $rest, $dm)) {
            $dv = trim($dm[1]);
            if (stripos($dv, "b'") === 0 || strcasecmp($dv, 'DEFAULT') === 0) {
                // skip unsupported default
            } elseif ($dv[0] === "'") {
                $default = ' DEFAULT ' . convertStringLiteral($dv);
            } elseif (preg_match('/^(NULL|CURRENT_TIMESTAMP|[0-9.+-]+)$/i', $dv)) {
                $default = ' DEFAULT ' . strtoupper($dv);
            }
        }

        $line = $name . ' ' . $type;
        if ($autoInc) {
            $line .= ' PRIMARY KEY AUTOINCREMENT';
            $autoIncCol = strtolower(trim($col[1], "`\" \t\n\r\0\x0B"));
        } elseif ($notNull) {
            $line .= ' NOT NULL';
        }
        $line .= $default;
        $columns[] = $line;
    }

    if (!$columns) return null;
    if ($autoIncCol === null && $pkCols !== '') {
        array_unshift($columns, 'PRIMARY KEY (' . $pkCols . ')');
    }
    $out = ['CREATE TABLE IF NOT EXISTS ' . $table . " (\n  " . implode(",\n  ", $columns) . "\n);"];
    foreach ($indexes as $i => $idx) {
        if ($idx['cols'] === '') continue;
        $uniq = $idx['unique'] ? 'UNIQUE ' : '';
        $out[] = 'CREATE ' . $uniq . 'INDEX IF NOT EXISTS ' . qi(str_replace('"', '', $table) . '_idx_' . $i) . ' ON ' . $table . ' (' . $idx['cols'] . ');';
    }
    return $out;
}

function convertInsert(string $stmt): ?string
{
    if (!preg_match('/^INSERT\s+(?:LOW_PRIORITY\s+|DELAYED\s+|HIGH_PRIORITY\s+)?INTO\s+(`[^`]+`|[^\s(]+)/i', $stmt, $m)) {
        if (getenv('WOOHOST_DEBUG')) fwrite(STDERR, "DBG insert-regex\n");
        return null;
    }
    $table = qi($m[1]);
    $rest = ltrim(substr($stmt, strlen($m[0])));

    // Strip ON DUPLICATE KEY UPDATE (make import idempotent via INSERT OR REPLACE).
    if (preg_match('/\s+ON\s+DUPLICATE\s+KEY\s+UPDATE\b/i', $rest, $dm)) {
        $pos = strpos($rest, $dm[0]);
        if ($pos !== false) $rest = substr($rest, 0, $pos);
    }
    // Strip trailing "RETURNING" etc. (rare in dumps)
    $columns = '';
    $hasValues = false;
    if ($rest !== '' && $rest[0] === '(') {
        // Find matching paren then VALUES
        $depth = 0; $end = null; $inTick = false;
        for ($i = 0, $len = strlen($rest); $i < $len; $i++) {
            $c = $rest[$i];
            if ($inTick) { if ($c === '`') $inTick = false; continue; }
            if ($c === '`') { $inTick = true; continue; }
            if ($c === '(') $depth++;
            elseif ($c === ')') { $depth--; if ($depth === 0) { $end = $i; break; } }
        }
        if ($end !== null && preg_match('/^\s*VALUES\s*/i', substr($rest, $end + 1), $vm)) {
            $cols = [];
            foreach (explode(',', substr($rest, 1, $end - 1)) as $c) $cols[] = qi($c);
            $columns = ' (' . implode(', ', $cols) . ')';
            $rest = ltrim(substr($rest, $end + 1 + strlen($vm[0])));
            $hasValues = true;
        }
    }
    if (!$hasValues) {
        if (!preg_match('/^VALUES\s*/i', $rest, $vm)) {
            if (getenv('WOOHOST_DEBUG')) fwrite(STDERR, 'DBG values-regex: ' . substr($rest, 0, 80) . "\n");
            return null;
        }
        $rest = ltrim(substr($rest, strlen($vm[0])));
    }
    $tuplesStr = $rest;

    $tuples = [];
    $buf = ''; $depth = 0; $inStr = false; $inTick = false;
    for ($i = 0, $len = strlen($tuplesStr); $i < $len; $i++) {
        $c = $tuplesStr[$i];
        if ($inTick) { $buf .= $c; if ($c === '`') $inTick = false; continue; }
        if ($inStr) {
            $buf .= $c;
            if ($c === '\\' && $i + 1 < $len) { $buf .= $tuplesStr[$i + 1]; $i++; continue; }
            if ($c === "'") {
                if ($i + 1 < $len && $tuplesStr[$i + 1] === "'") { $buf .= $tuplesStr[++$i]; continue; }
                $inStr = false;
            }
            continue;
        }
        if ($c === '`') { $inTick = true; $buf .= $c; continue; }
        if ($c === "'") { $inStr = true; $buf .= $c; continue; }
        if ($c === '(') { $depth++; if ($depth === 1) { $buf = ''; continue; } }
        if ($c === ')') {
            $depth--;
            if ($depth === 0) {
                $converted = convertValues($buf);
                if ($converted === null) { if (getenv('WOOHOST_DEBUG')) fwrite(STDERR, 'DBG convertValues failed: '.substr($buf,0,120)."\n"); return null; }
                $tuples[] = $converted;
                $buf = '';
                continue;
            }
        }
        if ($depth > 0) $buf .= $c;
    }
    if (!$tuples) { if (getenv('WOOHOST_DEBUG')) fwrite(STDERR, "DBG no tuples\n"); return null; }
    return 'INSERT OR REPLACE INTO ' . $table . $columns . ' VALUES ' . implode(', ', $tuples) . ';';
}

/** Convert ALTER TABLE ADD KEY -> CREATE INDEX. */
function convertAlter(string $stmt): ?string
{
    if (!preg_match('/^ALTER\s+TABLE\s+(`[^`]+`|[^\s]+)\s+ADD\s+(UNIQUE\s+)?(?:KEY|INDEX)\s*(?:`[^`]+`|[^\s(]*)\s*\((.*)\)/is', $stmt, $m)) {
        return null;
    }
    $table = qi($m[1]);
    $cols = convertKeyColumns($m[3]);
    if ($cols === '') return null;
    $uniq = !empty($m[2]) ? 'UNIQUE ' : '';
    return 'CREATE ' . $uniq . 'INDEX IF NOT EXISTS ' . qi(str_replace('"', '', $table) . '_idx_' . substr(md5($cols), 0, 8)) . ' ON ' . $table . ' (' . $cols . ');';
}

// ---------------------------------------------------------------------------
// Main conversion loop
// ---------------------------------------------------------------------------
$outLines = [
    '-- Converted from MySQL by WooHost mysql2sqlite.php',
    '-- Generated: ' . gmdate('c'),
    'PRAGMA foreign_keys = OFF;',
    'BEGIN TRANSACTION;',
];
$skipped = 0;
$convertedTables = 0;
$convertedInserts = 0;

foreach (splitStatements($sql) as $stmt) {
    $head = strtoupper(ltrim($stmt));
    if (preg_match('/^(SET|USE|CREATE\s+DATABASE|DROP\s+DATABASE|LOCK\s+TABLES|UNLOCK\s+TABLES|DELIMITER|CREATE\s+DEFINER|ALTER\s+DATABASE|GRANT|REVOKE|FLUSH|START\s+TRANSACTION|COMMIT|DROP\s+(VIEW|TRIGGER|PROCEDURE|FUNCTION|EVENT))\b/', $head)) {
        $skipped++;
        continue;
    }
    if (preg_match('/^CREATE\s+(?:TEMPORARY\s+)?TABLE\b/i', $head)) {
        $res = convertCreateTable($stmt);
        if ($res !== null) { $outLines = array_merge($outLines, $res); $convertedTables++; }
        else { $skipped++; if (getenv('WOOHOST_DEBUG')) fwrite(STDERR, 'SKIPPED: ' . substr(preg_replace('/\s+/', ' ', $stmt), 0, 180) . "\n"); }
        continue;
    }
    if (preg_match('/^INSERT\s+/i', $head)) {
        $res = convertInsert($stmt);
        if ($res !== null) { $outLines[] = $res; $convertedInserts++; }
        else { $skipped++; if (getenv('WOOHOST_DEBUG')) fwrite(STDERR, 'SKIPPED: ' . substr(preg_replace('/\s+/', ' ', $stmt), 0, 180) . "\n"); }
        continue;
    }
    if (preg_match('/^ALTER\s+TABLE\b/i', $head)) {
        $res = convertAlter($stmt);
        if ($res !== null) { $outLines[] = $res; }
        else { $skipped++; if (getenv('WOOHOST_DEBUG')) fwrite(STDERR, 'SKIPPED: ' . substr(preg_replace('/\s+/', ' ', $stmt), 0, 180) . "\n"); }
        continue;
    }
    if (preg_match('/^DROP\s+TABLE\b/i', $head)) {
        if (preg_match('/^DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?(`[^`]+`|[^\s;]+)/i', $stmt, $dm)) {
            $outLines[] = 'DROP TABLE IF EXISTS ' . qi($dm[1]) . ';';
        }
        continue;
    }
    $skipped++;
    if (getenv('WOOHOST_DEBUG')) {
        fwrite(STDERR, 'SKIPPED: ' . substr(preg_replace('/\s+/', ' ', $stmt), 0, 180) . "\n");
    }
}

if ($siteUrl) {
    $u = str_replace("'", "''", rtrim($siteUrl, '/'));
    $outLines[] = "UPDATE wp_options SET option_value = '" . $u . "' WHERE option_name IN ('home', 'siteurl');";
}

$outLines[] = 'COMMIT;';
$output = implode("\n", $outLines) . "\n";

if ($outFile) {
    if (@file_put_contents($outFile, $output) === false) {
        fwrite(STDERR, "ERROR: Cannot write $outFile\n"); exit(1);
    }
} else {
    echo $output;
}
fwrite(STDERR, "Converted: {$convertedTables} tables, {$convertedInserts} INSERT statements ({$skipped} MySQL-only statements skipped)\n");
