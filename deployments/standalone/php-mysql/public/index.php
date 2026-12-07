<?php
declare(strict_types=1);

require dirname(__DIR__) . '/src/bootstrap.php';

use Sookar\Http\Request;
use Sookar\Http\Response;
use Sookar\Security\Auth;
use Sookar\Security\Captcha;
use Sookar\Database\Database;
use Sookar\Security\Identity;
use Sookar\Security\Otp;

$request = Request::fromGlobals();
$pathForUi = $request->path();
if ($request->method() === 'GET' && $pathForUi === '/') {
    header('Content-Type: text/html; charset=utf-8');
    echo <<<'HTML'
<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ورود به سوکار</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:linear-gradient(145deg,#eef4f4,#f6f7fb);font-family:Tahoma,Arial,sans-serif;color:#17212b}.panel{width:min(440px,calc(100% - 28px));background:white;border:1px solid #e4e9ef;border-radius:22px;padding:30px;box-shadow:0 24px 70px #142b3b12}.brand{font-size:28px;font-weight:800;color:#0f766e}.sub{color:#667085;margin:6px 0 24px}label{display:block;font-weight:700;margin:14px 0 6px}input{width:100%;padding:13px;border:1px solid #cfd7e2;border-radius:10px;font:inherit}button{width:100%;margin-top:20px;padding:13px;border:0;border-radius:10px;background:#0f766e;color:white;font:inherit;font-weight:700;cursor:pointer}.captcha{display:flex;align-items:center;gap:8px}.captcha input{flex:1}.captcha button{width:auto;margin:0;padding:10px 14px}.msg{margin-top:14px;color:#b42318;min-height:24px}.foot{font-size:12px;color:#98a2b3;margin-top:22px}
</style></head>
<body><main class="panel"><div class="brand">سوکار</div><div class="sub">سامانه یکپارچه مدیریت کسب‌وکار</div>
<form id="login"><label for="email">ایمیل</label><input id="email" type="email" autocomplete="username" required>
<label for="password">گذرواژه</label><input id="password" type="password" autocomplete="current-password" required>
<label id="question">در حال دریافت کد امنیتی...</label><div class="captcha"><input id="answer" inputmode="numeric" required aria-label="پاسخ کد امنیتی"><button type="button" id="refresh">تازه‌سازی</button></div>
<button type="submit">ورود به سامانه</button><div class="msg" id="message" role="status"></div></form><div class="foot">نسخه مستقل نسل دوم 2.0.0</div></main>
<script>
let challenge='';
const $=id=>document.getElementById(id);
async function refresh(){ $('message').textContent=''; $('question').textContent='در حال دریافت کد امنیتی...'; try{const r=await fetch('/api/auth/human-check',{cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error||'خطا در دریافت کد');challenge=d.challenge;$('question').textContent=d.question;$('answer').value='';}catch(e){$('question').textContent='کد امنیتی در دسترس نیست';$('message').textContent=e.message;}}
$('refresh').addEventListener('click',refresh);
$('login').addEventListener('submit',async e=>{e.preventDefault();$('message').textContent='در حال بررسی...';try{const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:$('email').value,password:$('password').value,humanCheck:challenge,humanAnswer:$('answer').value})});const d=await r.json();if(!r.ok)throw Error(d.error||'ورود انجام نشد');$('message').style.color='#067647';$('message').textContent='ورود موفق: '+d.user.name+' | نشست امن فعال شد';$('password').value='';await refresh();}catch(e){$('message').style.color='#b42318';$('message').textContent=e.message;await refresh();}});
refresh();
</script></body></html>
HTML;
    exit;
}
$path = $request->path();
$method = $request->method();

try {
    if (Identity::dispatch($request, $path, $method)) { exit; }
    if (Otp::dispatch($request, $path, $method)) { exit; }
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
