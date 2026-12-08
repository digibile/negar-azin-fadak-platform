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
use Sookar\Security\Menu;
use Sookar\Security\Organization;
use Sookar\Security\AccountingFinance;
use Sookar\Security\SecurityManagement;
use Sookar\Security\MasterData;
use Sookar\Security\Customer360;

$request = Request::fromGlobals();
$pathForUi = $request->path();
if ($request->method() === 'GET' && $pathForUi === '/') {
    if (Auth::user()) {
        header('Content-Type: text/html; charset=utf-8');
        readfile(__DIR__ . '/dashboard.html');
        exit;
    }
    header('Content-Type: text/html; charset=utf-8');
    echo <<<'HTML'
<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ورود به سوکار</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:linear-gradient(145deg,#eef4f4,#f6f7fb);font-family:Tahoma,Arial,sans-serif;color:#17212b}.panel{width:min(440px,calc(100% - 28px));background:white;border:1px solid #e4e9ef;border-radius:22px;padding:30px;box-shadow:0 24px 70px #142b3b12}.brand{font-size:28px;font-weight:800;color:#0f766e}.sub{color:#667085;margin:6px 0 24px}label{display:block;font-weight:700;margin:14px 0 6px}input{width:100%;padding:13px;border:1px solid #cfd7e2;border-radius:10px;font:inherit}button{width:100%;margin-top:20px;padding:13px;border:0;border-radius:10px;background:#0f766e;color:white;font:inherit;font-weight:700;cursor:pointer}.captcha{display:flex;align-items:center;gap:8px}.captcha input{flex:1}.captcha button{width:auto;margin:0;padding:10px 14px}.msg{margin-top:14px;color:#b42318;min-height:24px}.foot{font-size:12px;color:#98a2b3;margin-top:22px}.modes{display:flex;gap:8px;margin:12px 0 18px}.modes button{flex:1;width:auto;margin:0;background:#e8eef0;color:#344054}.modes button.active{background:#0f766e;color:#fff}.captcha{margin-top:8px}.otp-code[hidden],form[hidden]{display:none}
</style></head>
<body><main class="panel"><div class="brand">سوکار</div><div class="sub">سامانه یکپارچه مدیریت کسب‌وکار</div>
<div class="modes"><button type="button" id="modePassword" class="active">ورود با گذرواژه</button><button type="button" id="modeOtp">ورود با پیامک</button></div>
<form id="login">
<label for="email">ایمیل</label><input id="email" type="email" autocomplete="username" required>
<label for="password">گذرواژه</label><input id="password" type="password" autocomplete="current-password" required>
<label id="question">در حال دریافت کد امنیتی...</label><div class="captcha"><input id="answer" inputmode="numeric" required aria-label="پاسخ کد امنیتی"><button type="button" id="refresh">تازه‌سازی</button></div>
<button type="submit">ورود به سامانه</button><div class="msg" id="message" role="status"></div>
</form>
<form id="otpForm" hidden>
<label for="phone">شماره موبایل</label><input id="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="09123456789" required>
<label id="otpQuestion">در حال دریافت کد امنیتی...</label><div class="captcha"><input id="otpAnswer" inputmode="numeric" required aria-label="پاسخ کد امنیتی پیامکی"><button type="button" id="otpRefresh">تازه‌سازی</button></div>
<button type="button" id="sendOtp">ارسال کد ورود</button>
<div class="otp-code" id="otpCodeWrap" hidden><label for="otpCode">کد شش‌رقمی پیامک‌شده</label><input id="otpCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6"><button type="button" id="verifyOtp">تأیید و ورود</button></div>
<div class="msg" id="otpMessage" role="status"></div>
</form>
<div class="foot">نسخه مستقل نسل دوم 2.0.0</div></main>
<script>
let passwordChallenge='',otpChallenge='';
const $=id=>document.getElementById(id);
async function loadCaptcha(questionId,answerId){
  $(questionId).textContent='در حال دریافت کد امنیتی...';
  try{const r=await fetch('/api/auth/human-check',{cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error||'خطا در دریافت کد');$(answerId).value='';$(questionId).textContent=d.question;return d.challenge;}
  catch(e){$(questionId).textContent='کد امنیتی در دسترس نیست';return '';}
}
async function refreshPasswordCaptcha(){passwordChallenge=await loadCaptcha('question','answer');}
async function refreshOtpCaptcha(){otpChallenge=await loadCaptcha('otpQuestion','otpAnswer');}
function setMode(mode){
  const otp=mode==='otp';$('login').hidden=otp;$('otpForm').hidden=!otp;
  $('modePassword').classList.toggle('active',!otp);$('modeOtp').classList.toggle('active',otp);
  if(otp&&!otpChallenge)refreshOtpCaptcha();
}
$('modePassword').addEventListener('click',()=>setMode('password'));
$('modeOtp').addEventListener('click',()=>setMode('otp'));
$('refresh').addEventListener('click',refreshPasswordCaptcha);
$('otpRefresh').addEventListener('click',refreshOtpCaptcha);
$('login').addEventListener('submit',async e=>{
  e.preventDefault();$('message').textContent='در حال بررسی...';
  try{const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:$('email').value,password:$('password').value,humanCheck:passwordChallenge,humanAnswer:$('answer').value})});const d=await r.json();if(!r.ok)throw Error(d.error||'ورود انجام نشد');$('message').style.color='#067647';$('message').textContent='ورود موفق؛ در حال انتقال به مرکز مدیریت...';$('password').value='';location.href='/';}
  catch(e){$('message').style.color='#b42318';$('message').textContent=e.message;await refreshPasswordCaptcha();}
});
$('sendOtp').addEventListener('click',async()=>{
  $('otpMessage').style.color='#b42318';$('otpMessage').textContent='در حال ارسال درخواست...';
  try{const r=await fetch('/api/auth/otp/request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:$('phone').value,humanCheck:otpChallenge,humanAnswer:$('otpAnswer').value})});const d=await r.json();if(!r.ok)throw Error(d.error||'ارسال کد انجام نشد');$('otpMessage').style.color='#067647';$('otpMessage').textContent=d.message||'درخواست ثبت شد';$('otpCodeWrap').hidden=false;$('otpCode').focus();await refreshOtpCaptcha();}
  catch(e){$('otpMessage').textContent=e.message;await refreshOtpCaptcha();}
});
$('verifyOtp').addEventListener('click',async()=>{
  $('otpMessage').style.color='#475467';$('otpMessage').textContent='در حال بررسی کد...';
  try{const r=await fetch('/api/auth/otp/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:$('phone').value,code:$('otpCode').value})});const d=await r.json();if(!r.ok)throw Error(d.error||'تأیید کد انجام نشد');$('otpMessage').style.color='#067647';$('otpMessage').textContent='ورود پیامکی موفق؛ در حال انتقال به مرکز مدیریت...';$('otpCode').value='';location.href='/';}
  catch(e){$('otpMessage').style.color='#b42318';$('otpMessage').textContent=e.message;}
});
refreshPasswordCaptcha();
</script>
</body></html>
HTML;
    exit;
}
$path = $request->path();
$method = $request->method();

try {
    if (Menu::dispatch($request, $path, $method)) { exit; }
    if (Organization::dispatch($request, $path, $method)) { exit; }
    if (AccountingFinance::dispatch($request, $path, $method)) { exit; }
    if (SecurityManagement::dispatch($request, $path, $method)) { exit; }
    if (MasterData::dispatch($request, $path, $method)) { exit; }
    if (Customer360::dispatch($request, $path, $method)) { exit; }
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
        $user = Auth::login((string)($body['email'] ?? ''), (string)($body['password'] ?? ''), $request);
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
