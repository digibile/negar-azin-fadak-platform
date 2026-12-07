<?php
declare(strict_types=1);

require dirname(__DIR__) . '/src/bootstrap.php';

use Sookar\Http\Request;
use Sookar\Http\Response;
use Sookar\Security\Auth;
use Sookar\Security\Captcha;
use Sookar\Database\Database;

$request = Request::fromGlobals();
$path = $request->path();
$method = $request->method();

try {
    if ($method === 'GET' && $path === '/health') {
        Database::connection()->query('SELECT 1');
        Response::json(['status' => 'ok', 'database' => 'ok', 'version' => Sookar\VERSION]);
    }
    if ($method === 'GET' && $path === '/api/public/version') {
        Response::json(['product' => 'Sookar', 'generation' => 2, 'version' => Sookar\VERSION]);
    }
    if ($method === 'GET' && $path === '/api/auth/human-check') {
        Response::json(Captcha::issue());
    }
    if ($method === 'POST' && $path === '/api/auth/login') {
        $body = $request->json();
        if (!Captcha::verify((string)($body['humanCheck'] ?? ''), (string)($body['humanAnswer'] ?? ''))) {
            Response::json(['error' => 'کد امنیتی نادرست یا منقضی شده است'], 400);
        }
        $user = Auth::login((string)($body['email'] ?? ''), (string)($body['password'] ?? ''));
        if (!$user) Response::json(['error' => 'اطلاعات ورود صحیح نیست'], 401);
        Response::json(['user' => $user, 'csrfToken' => Auth::csrfToken()]);
    }
    if ($method === 'POST' && $path === '/api/auth/logout') {
        Auth::requireCsrf($request);
        Auth::logout();
        Response::json(['ok' => true]);
    }
    if ($method === 'GET' && $path === '/api/auth/me') {
        Response::json(['user' => Auth::user(), 'csrfToken' => Auth::csrfToken()]);
    }

    Response::json(['error' => 'مسیر موردنظر پیدا نشد'], 404);
} catch (\Throwable $error) {
    error_log('[sookar] ' . $error::class . ': ' . $error->getMessage());
    Response::json(['error' => 'خطای داخلی سامانه'], 500);
}
