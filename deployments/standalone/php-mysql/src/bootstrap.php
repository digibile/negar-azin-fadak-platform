<?php
declare(strict_types=1);

namespace Sookar;

const VERSION = '2.0.0';

$root = dirname(__DIR__);
$configFile = $root . '/var/config.php';
if (!is_file($configFile)) {
    http_response_code(503);
    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>نصب سوکار</title><body><h1>سوکار هنوز نصب نشده است</h1><p>فایل install.php را در مرورگر باز کنید.</p></body></html>';
    exit;
}
$config = require $configFile;
if (!is_array($config)) {
    throw new \RuntimeException('Invalid application configuration');
}
$GLOBALS['sookar_config'] = $config;

spl_autoload_register(static function (string $class): void {
    $prefix = 'Sookar\\';
    if (!str_starts_with($class, $prefix)) return;
    $relative = substr($class, strlen($prefix));
    $file = dirname(__DIR__) . '/src/' . str_replace('\\', '/', $relative) . '.php';
    if (is_file($file)) require $file;
});

date_default_timezone_set((string)($config['app']['timezone'] ?? 'Asia/Tehran'));
ini_set('display_errors', '0');
ini_set('log_errors', '1');

$secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
session_name('sookar_v2');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => $secure,
    'httponly' => true,
    'samesite' => 'Lax',
]);
if (session_status() !== PHP_SESSION_ACTIVE) session_start();

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('X-Frame-Options: DENY');
header('Cache-Control: no-store');
