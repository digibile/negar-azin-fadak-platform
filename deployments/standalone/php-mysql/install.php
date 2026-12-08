<?php
declare(strict_types=1);

session_name('sookar_install_v2');
session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>!empty($_SERVER['HTTPS']),'httponly'=>true,'samesite'=>'Strict']);
if (session_status() !== PHP_SESSION_ACTIVE) session_start();

$root = __DIR__;
$lock = $root . '/var/installed.lock';
$configPath = $root . '/var/config.php';
$error = '';
$done = false;
$installMutex = null;

// Installer credentials must never be submitted over plain HTTP.
$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
if (!$isHttps) {
    page('اتصال امن لازم است', '<h1>اتصال امن لازم است</h1><p>برای جلوگیری از افشای گذرواژه پایگاه داده و مدیر، نصب فقط از طریق HTTPS انجام می‌شود.</p>');
}

function h(string $value): string { return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function page(string $title, string $body): never {
    echo '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'.h($title).'</title><style>
    *{box-sizing:border-box}body{margin:0;background:#f3f5f8;color:#182230;font-family:Tahoma,Arial,sans-serif;line-height:1.9}.wrap{max-width:760px;margin:5vh auto;padding:24px}.card{background:#fff;border:1px solid #e4e8ef;border-radius:18px;padding:28px;box-shadow:0 12px 40px #1822300b}h1{font-size:25px;margin:0 0 8px}.muted{color:#667085}.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}label{display:block;font-weight:700;margin:12px 0 5px}input{width:100%;padding:12px;border:1px solid #cfd6e2;border-radius:9px;font:inherit}button{margin-top:22px;border:0;border-radius:9px;background:#0f766e;color:white;padding:13px 22px;font:inherit;font-weight:700;cursor:pointer}.notice{padding:12px 14px;border-radius:9px;background:#eff8ff;margin:18px 0}.error{background:#fff1f0;color:#9b1c1c}.success{background:#ecfdf3;color:#067647}@media(max-width:600px){.grid{grid-template-columns:1fr}.wrap{margin:0;padding:12px}.card{padding:18px}}
    </style><body><main class="wrap"><section class="card">'.$body.'</section></main></body></html>';
    exit;
}

if (is_file($lock) || is_file($configPath)) {
    page('سوکار نصب شده است', '<h1>سوکار قبلاً نصب شده است</h1><p class="muted">برای امنیت، نصب‌کننده قفل شده است. فایل install.php را از فضای عمومی حذف کنید.</p>');
}
if (empty($_SESSION['install_token'])) $_SESSION['install_token'] = bin2hex(random_bytes(32));

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    try {
        if (!hash_equals((string)$_SESSION['install_token'], (string)($_POST['token'] ?? ''))) throw new RuntimeException('درخواست نصب معتبر نیست؛ صفحه را تازه‌سازی کنید.');
        if (!is_dir($root.'/var') && !mkdir($root.'/var', 0750, true)) throw new RuntimeException('ساخت پوشه var ممکن نیست.');
        $installMutex = fopen($root.'/var/installing.lock', 'c');
        if ($installMutex === false || !flock($installMutex, LOCK_EX | LOCK_NB)) throw new RuntimeException('فرایند نصب دیگری در حال اجرا است؛ چند لحظه بعد دوباره تلاش کنید.');
        if (is_file($lock) || is_file($configPath)) throw new RuntimeException('این سامانه قبلاً نصب شده و نصب مجدد مسدود است.');
        $host = trim((string)($_POST['db_host'] ?? ''));
        $port = (int)($_POST['db_port'] ?? 3306);
        $name = trim((string)($_POST['db_name'] ?? ''));
        $user = trim((string)($_POST['db_user'] ?? ''));
        $pass = (string)($_POST['db_password'] ?? '');
        $smsKey = trim((string)($_POST['kavenegar_api_key'] ?? ''));
        $smsSender = trim((string)($_POST['kavenegar_sender'] ?? ''));
        $email = strtolower(trim((string)($_POST['admin_email'] ?? '')));
        $adminPass = (string)($_POST['admin_password'] ?? '');
        $adminName = trim((string)($_POST['admin_name'] ?? 'مدیر سامانه'));
        if ($host === '' || $name === '' || $user === '' || $port < 1 || $port > 65535) throw new RuntimeException('اطلاعات اتصال پایگاه داده کامل نیست.');
        if (!preg_match('/^[A-Za-z0-9._:-]{1,255}$/D', $host)) throw new RuntimeException('نام میزبان پایگاه داده نامعتبر است.');
        if (!preg_match('/^[A-Za-z0-9_$-]{1,64}$/D', $name)) throw new RuntimeException('نام پایگاه داده نامعتبر است.');
        if (strlen($user) > 128 || str_contains($user, "\0")) throw new RuntimeException('نام کاربر پایگاه داده نامعتبر است.');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) throw new RuntimeException('ایمیل مدیر معتبر نیست.');
        if (strlen($adminPass) < 12) throw new RuntimeException('گذرواژه مدیر باید حداقل ۱۲ نویسه باشد.');
        if (strlen($adminName) < 2) throw new RuntimeException('نام مدیر معتبر نیست.');
        if (!extension_loaded('pdo_mysql')) throw new RuntimeException('افزونه PDO MySQL روی هاست فعال نیست.');
        $dsn = "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4";
        $pdo = new PDO($dsn, $user, $pass, [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES=>false]);
        $existingTables = (int)$pdo->query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE'")->fetchColumn();
        if ($existingTables !== 0) throw new RuntimeException('پایگاه داده باید خالی باشد؛ برای جلوگیری از تغییر اطلاعات قبلی، نصب متوقف شد. یک پایگاه داده تازه بسازید.');
        $sql = file_get_contents($root.'/database/install.sql');
        if ($sql === false) throw new RuntimeException('فایل ساختار پایگاه داده پیدا نشد.');
        foreach (preg_split('/;\s*(?:\r?\n|$)/', trim($sql)) as $statement) {
            $statement = trim($statement);
            if ($statement !== '') $pdo->exec($statement);
        }
        $algo = defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT;
        $hash = password_hash($adminPass, $algo);
        if (!is_string($hash) || $hash === '') throw new RuntimeException('ساخت گذرواژه مدیر ناموفق بود.');
        $uuidBytes = random_bytes(16);
        $uuidBytes[6] = chr((ord($uuidBytes[6]) & 0x0f) | 0x40);
        $uuidBytes[8] = chr((ord($uuidBytes[8]) & 0x3f) | 0x80);
        $adminId = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($uuidBytes), 4));
        $stmt = $pdo->prepare("INSERT INTO users(id,email,password_hash,full_name,role,status) VALUES(?,?,?,?,'admin','active') ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),full_name=VALUES(full_name),role='admin',status='active'");
        $stmt->execute([$adminId, $email, $hash, $adminName]);

        $tenantBytes = random_bytes(16);
        $tenantBytes[6] = chr((ord($tenantBytes[6]) & 0x0f) | 0x40);
        $tenantBytes[8] = chr((ord($tenantBytes[8]) & 0x3f) | 0x80);
        $tenantId = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($tenantBytes), 4));
        $pdo->prepare("INSERT INTO tenants(id,code,name,status) VALUES(?,'naf-iran','پلتفرم بیزینس نگار آذین فدک ایران','active')")
            ->execute([$tenantId]);
        $pdo->prepare('INSERT INTO user_tenants(user_id,tenant_id,is_default) VALUES(?,?,1)')
            ->execute([$adminId,$tenantId]);

        $organizationBytes = random_bytes(16);
        $organizationBytes[6] = chr((ord($organizationBytes[6]) & 0x0f) | 0x40);
        $organizationBytes[8] = chr((ord($organizationBytes[8]) & 0x3f) | 0x80);
        $organizationId = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($organizationBytes), 4));
        $organizationName = 'پلتفرم بیزینس نگار آذین فدک ایران';
        $pdo->prepare("INSERT INTO organizations(id,tenant_id,code,name,organization_type,status) VALUES(?,?,'naf-iran',?,'company','active')")
            ->execute([$organizationId,$tenantId,$organizationName]);

        $entityBytes = random_bytes(16);
        $entityBytes[6] = chr((ord($entityBytes[6]) & 0x0f) | 0x40);
        $entityBytes[8] = chr((ord($entityBytes[8]) & 0x3f) | 0x80);
        $entityId = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($entityBytes), 4));
        $pdo->prepare("INSERT INTO organization_entities(id,tenant_id,organization_id,entity_type,code,name,status,metadata) VALUES(?,?,?,'company','naf-iran',?,'active','{}')")
            ->execute([$entityId,$tenantId,$organizationId,$organizationName]);

        $bookBytes = random_bytes(16);
        $bookBytes[6] = chr((ord($bookBytes[6]) & 0x0f) | 0x40);
        $bookBytes[8] = chr((ord($bookBytes[8]) & 0x3f) | 0x80);
        $bookId = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bookBytes), 4));
        $fiscalYear = (int)gmdate('Y');
        $pdo->prepare("INSERT INTO accounting_books(id,tenant_id,code,title,book_mode,currency,fiscal_year,is_default,status) VALUES(?,?,'main','دفتر اصلی','hybrid','IRR',?,1,'active')")
            ->execute([$bookId,$tenantId,$fiscalYear]);

        $periodBytes = random_bytes(16);
        $periodBytes[6] = chr((ord($periodBytes[6]) & 0x0f) | 0x40);
        $periodBytes[8] = chr((ord($periodBytes[8]) & 0x3f) | 0x80);
        $periodId = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($periodBytes), 4));
        $pdo->prepare('INSERT INTO accounting_fiscal_periods(id,tenant_id,book_id,code,title,starts_on,ends_on,status) VALUES(?,?,?,?,?,?,?,?)')
            ->execute([$periodId,$tenantId,$bookId,(string)$fiscalYear,'دوره مالی '.$fiscalYear,$fiscalYear.'-01-01',$fiscalYear.'-12-31','open']);

        $config = [
            'app'=>['name'=>'سوکار','version'=>'2.0.0','secret'=>bin2hex(random_bytes(48)),'otp_pepper'=>bin2hex(random_bytes(32)),'timezone'=>'Asia/Tehran'],
            'sms'=>['kavenegar_api_key'=>$smsKey,'kavenegar_sender'=>$smsSender],
            'database'=>['host'=>$host,'port'=>$port,'name'=>$name,'user'=>$user,'password'=>$pass],
        ];
        $export = "<?php\ndeclare(strict_types=1);\nreturn " . var_export($config, true) . ";\n";
        $tmp = $configPath.'.tmp';
        if (file_put_contents($tmp, $export, LOCK_EX) === false) throw new RuntimeException('ذخیره تنظیمات ناموفق بود.');
        chmod($tmp, 0640);
        if (!rename($tmp, $configPath)) throw new RuntimeException('ثبت نهایی تنظیمات ناموفق بود.');
        file_put_contents($lock, "installed_at=".gmdate('c')."\nversion=2.0.0\n", LOCK_EX);
        chmod($lock, 0640);
        $done = true;
        unset($pass, $adminPass);
        if (is_resource($installMutex)) { flock($installMutex, LOCK_UN); fclose($installMutex); $installMutex = null; }
        @unlink($root.'/var/installing.lock');
    } catch (Throwable $e) {
        if (is_resource($installMutex)) { flock($installMutex, LOCK_UN); fclose($installMutex); $installMutex = null; }
        error_log('[sookar-installer] ' . $e::class . ': ' . $e->getMessage());
        $error = $e instanceof PDOException
            ? 'اتصال یا ساخت پایگاه داده ناموفق بود. میزبان، نام دیتابیس، کاربر و دسترسی‌ها را بررسی کنید.'
            : $e->getMessage();
    }
}

if ($done) {
    page('نصب سوکار کامل شد', '<h1>نصب سوکار نسل دوم انجام شد</h1><div class="notice success">پایگاه داده ساخته شد، مدیر اصلی ثبت شد و قفل نصب فعال شد.</div><p>برای امنیت، فایل <strong>install.php</strong> را حذف کنید و دسترسی پوشه <strong>var</strong> را محدود نگه دارید.</p><p><a href="/">ورود به سامانه</a></p>');
}
$alert = $error !== '' ? '<div class="notice error">'.h($error).'</div>' : '';
page('نصب آسان سوکار 2.0.0', '<h1>نصب آسان سوکار</h1><p class="muted">نسخه مستقل 2.0.0 برای PHP و MySQL. نیازی به Node.js یا Docker نیست.</p>'.$alert.'
<div class="notice">پیش‌نیاز: PHP 8.2 یا بالاتر، افزونه PDO MySQL، MySQL 8 یا MariaDB سازگار و دسترسی نوشتن در پوشه var. ابتدا یک پایگاه داده و کاربر در DirectAdmin/cPanel بسازید.</div>
<form method="post" autocomplete="off"><input type="hidden" name="token" value="'.h((string)$_SESSION['install_token']).'">
<h3>اتصال پایگاه داده</h3><div class="grid">
<div><label>میزبان</label><input name="db_host" value="localhost" required></div>
<div><label>پورت</label><input name="db_port" type="number" value="3306" required></div>
<div><label>نام پایگاه داده</label><input name="db_name" required></div>
<div><label>نام کاربر پایگاه داده</label><input name="db_user" required></div>
</div><label>گذرواژه پایگاه داده</label><input name="db_password" type="password" autocomplete="new-password">
<hr><h3>درگاه پیامک (اختیاری)</h3><label>کلید API کاوه‌نگار</label><input name="kavenegar_api_key" type="password" autocomplete="new-password"><label>شماره فرستنده (در صورت نیاز)</label><input name="kavenegar_sender" autocomplete="off"><p class="muted">برای فعال شدن ورود پیامکی، کلید معتبر کاوه‌نگار را وارد کنید. کلید به‌صورت خصوصی در پوشه var ذخیره می‌شود.</p>
<hr><h3>مدیر اصلی سامانه</h3><label>نام مدیر</label><input name="admin_name" value="مدیر سامانه" required>
<label>ایمیل ورود</label><input name="admin_email" type="email" required>
<label>گذرواژه مدیر (حداقل ۱۲ نویسه)</label><input name="admin_password" type="password" minlength="12" autocomplete="new-password" required>
<button type="submit">نصب سوکار 2.0.0</button></form>');
