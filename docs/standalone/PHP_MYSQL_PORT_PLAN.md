# برنامه انتقال واقعی سوکار به PHP + MySQL

وضعیت: طراحی و ممیزی؛ هنوز پیاده‌سازی PHP آغاز/تکمیل نشده است.

## خط مبنا

- API فعلی: TypeScript + Express 5 و 81 فایل TypeScript در ممیزی شاخه مبنا.
- پایگاه داده: PostgreSQL و 183 migration در ممیزی اولیه.
- وب: Next.js 16.3.4 با خروجی standalone؛ در زمان اجرا به Node.js نیاز دارد.
- اتصال داده مستقیماً از طریق بسته `pg` انجام می‌شود.
- SQL موجود از `$1`، `timestamptz`، `inet`، `now()`، castهای PostgreSQL، آرایه‌ها، JSONB و قفل‌های تراکنشی استفاده می‌کند.

## تصمیم معماری

نسخه PHP باید یک پیاده‌سازی مستقل و هم‌ارز باشد؛ نه PHP proxy به Node، نه PHP installer برای Docker و نه تبدیل مکانیکی فایل‌های SQL.

- PHP 8.2+ با PDO و MySQL 8 / MariaDB نسخه‌ای که در CI تثبیت می‌شود.
- لایه HTTP با routing، validation، middleware و پاسخ‌های سازگار با قرارداد API فعلی.
- لایه دامنه مستقل از PDO و HTTP تا منطق مالی/تجاری قابل آزمون باشد.
- احراز هویت، CAPTCHA، OTP، CSRF، session، RBAC، tenancy، audit و rate-limit در سمت سرور.
- رابط کاربری قابل سرو روی Apache بدون اجرای Node؛ مسیر UI باید یا با خروجی استاتیک سازگار شود یا به شکل مستقل PHP-rendered ارائه گردد.
- محاسبات مالی، اعتبارسنجی پرداخت و مجوزها هرگز به مرورگر منتقل نشوند.

## فازهای اجرا و معیار خروج

### فاز 0: استخراج قرارداد و نقشه وابستگی
- فهرست تمام routeها، متدها، middlewareها، permissionها و payloadها.
- فهرست serviceها و اتصال‌های خارجی (پیامک، درگاه پرداخت، فایل، ایمیل، worker و cron).
- شناسایی endpointهای عمومی/خصوصی و رفتار خطا.
- ثبت نمونه ورودی/خروجی و تست‌های مرجع بدون داده شخصی.
- خروجی: ماتریس API و traceability هر route تا سرویس و جدول.

### فاز 1: طرح داده MySQL
- تبدیل 183 migration به migrationهای نسخه‌دار MySQL، با حفظ ترتیب و وابستگی.
- تبدیل نوع‌ها: timestamptz به datetime(6) با سیاست timezone روشن؛ inet به مقدار متنی/نوع مناسب همراه validation؛ JSONB به JSON؛ sequence/identity به auto_increment.
- بازنویسی upsert، partial index، filtered aggregate، array operators، advisory/row locks و SQLهای اختصاصی PostgreSQL.
- تعیین collation و charset برابر utf8mb4، timezone UTC، precision مالی DECIMAL و قواعد FK.
- تست round-trip داده و تست constraintها در MySQL و MariaDB هدف.
- خروجی: migration runner، schema install SQL و fixtureهای داده ساختگی.

### فاز 2: هسته PHP
- config از environment خارج از document root.
- PDO با prepared statements و مدیریت تراکنش.
- router، request/response، validation، exception mapping و logging.
- migration ledger و قفل اجرای migration برای جلوگیری از اجرای هم‌زمان.
- health endpoint و readiness endpoint.

### فاز 3: هویت و امنیت
- login با ایمیل/موبایل/کد ملی مطابق قرارداد موجود.
- hash امن گذرواژه، session rotation، cookie flags، CSRF و logout.
- CAPTCHA یک‌بارمصرف و rate-limit سمت سرور.
- OTP با digest/pepper، انقضا، سقف تلاش، resend cooldown و adapter پیامک.
- RBAC، permissionهای ماژول، tenant isolation و ثبت رخدادهای امنیتی.
- تست‌های منفی برای replay، brute force، CSRF، session fixation و دسترسی بین tenantها.

### فاز 4: دامنه و عملیات
- انتقال ماژول‌ها بر اساس dependency graph و اولویت قابلیت‌های موجود.
- هر endpoint باید به سرویس واقعی و repository متصل باشد؛ پاسخ ثابت یا داده نمایشی پذیرفته نیست.
- عملیات مالی با decimal دقیق، تراکنش، idempotency و audit.
- پرداخت و webhook با امضای معتبر، جلوگیری از replay و ثبت وضعیت.
- workerها با cron/queue سازگار با هاست، بدون وابستگی به process دائمی Node.

### فاز 5: رابط کاربری هاست اشتراکی
- بررسی وابستگی‌های UI فعلی به Next server components، server actions، middleware و rewrites.
- انتخاب راهکار نهایی: export استاتیک در صورت سازگاری کامل یا بازنویسی لایه نمایش به PHP.
- تمام routeها، فایل‌ها و assetها باید روی Apache با rewrite محدود و fallback امن کار کنند.
- هیچ route یا منوی موازی و hard-coded جایگزین API فعلی نشود.

### فاز 6: نصب و نگهداری
- `install.php` با بررسی نسخه PHP، extensionها، دسترسی پوشه‌ها، اتصال DB و دامنه.
- فایل config خارج از document root در صورت امکان؛ در غیر این صورت deny rules اجباری.
- ساخت admin فقط با اطلاعات ورودی مالک؛ حذف/قفل installer پس از موفقیت.
- SQL قابل import در phpMyAdmin از همان migration source تولید شود.
- backup/restore، upgrade، rollback، lock نسخه و health diagnostics.
- cron installer و مستندات cPanel.

### فاز 7: آزمون هم‌ارزی و انتشار
- اجرای fixtureهای یکسان روی Node/PostgreSQL و PHP/MySQL و مقایسه پاسخ‌ها.
- آزمون workflowهای login، CAPTCHA، OTP، مدیریت نقش، tenant، اسناد، سفارش، پرداخت، کیف پول و عملیات مالی.
- آزمون نصب تمیز، ارتقا از نسخه قبل، rollback و بازیابی backup.
- اسکن dependency، secret، SAST و تست امنیتی.
- انتشار فقط پس از عبور کامل از gateها.

## قواعد جلوگیری از رگرسیون

1. Node/PostgreSQL مرجع رفتار فعلی تا زمان پذیرش رسمی نسخه PHP است.
2. هیچ migration یا endpoint در نسخه Node برای سهولت port تغییر نمی‌کند مگر با تست رگرسیون و review.
3. هر قابلیت با شناسه قرارداد مشترک در ماتریس parity ثبت می‌شود.
4. قابلیت ناقص در PHP به‌صورت صریح NOT IMPLEMENTED می‌ماند؛ پاسخ موفق ساختگی ممنوع است.
5. نصب PHP هرگز روی نسخه عملیاتی سوکار انجام نمی‌شود؛ ابتدا محیط تست جداگانه.
