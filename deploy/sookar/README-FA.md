# راهنمای نصب مستقل سوکار

این راهنما برای نصب نسخه موجود در مخزن اصلی `digibile/negar-azin-fadak-platform` است. نصب از Docker Compose تولیدی استفاده می‌کند و قرار نیست نسخه دوم موازی از برنامه بسازد.

## نکته مهم درباره دامنه

مقدار `PUBLIC_ORIGIN` باید دقیقاً دامنه‌ای باشد که قرار است این نصب روی آن سرویس بدهد. در نمونه پیش‌فرض `https://sookar.ir` است. اگر دامنه عملیاتی متفاوت است، قبل از نصب آن را در فایل `.env` اصلاح کنید. این نصب‌کننده تنظیم nginx یا DirectAdmin را تغییر نمی‌دهد.

## پیش‌نیازها

- Linux با Docker Engine و افزونه Docker Compose v2
- دسترسی کاربر اجراکننده به Docker
- حداقل ۴ گیگابایت فضای آزاد؛ ۸ گیگابایت یا بیشتر توصیه می‌شود
- دسترسی شبکه برای دریافت imageهای پایه
- دامنه و TLS معتبر برای انتشار عمومی

## نصب

از ریشه مخزن اجرا کنید:

```bash
git clone https://github.com/digibile/negar-azin-fadak-platform.git
cd negar-azin-fadak-platform
chmod 700 deploy/sookar/install.sh
./deploy/sookar/install.sh
```

در اجرای نخست، نصب‌کننده فایل `.env` را با مجوز ۶۰۰ می‌سازد و رمزهای تصادفی برای PostgreSQL، کلید نشست و رمز مدیر اولیه تولید می‌کند. فایل موجود `.env` هرگز بازنویسی نمی‌شود.

رمز مدیر اولیه را فقط در نشست امن سرور بخوانید:

```bash
awk -F= '/^ADMIN_PASSWORD=/{print $2}' .env
```

این خروجی را در چت، تیکت یا گزارش عمومی قرار ندهید. پس از ورود، رمز مدیر را تغییر دهید.

## بررسی پس از نصب

```bash
docker compose -p naf-sookar -f docker-compose.production.yml --env-file .env ps
docker compose -p naf-sookar -f docker-compose.production.yml --env-file .env logs --tail=150 api web postgres
curl -sS -I http://127.0.0.1:3100/
curl -sS -i http://127.0.0.1:4000/health
```

اگر مسیر سلامت API در نسخه جاری متفاوت است، پاسخ 404 به‌تنهایی به معنی ازکارافتادن API نیست؛ لاگ و مسیرهای health تعریف‌شده در کد را بررسی کنید.

## اتصال دامنه در DirectAdmin

نصب‌کننده عمداً nginx و تنظیمات DirectAdmin را دست‌کاری نمی‌کند. پس از تأیید سلامت وب روی پورت ۳۱۰۰، تنظیم reverse proxy دامنه را جداگانه و با حفظ نسخه قبلی تنظیم کنید. قبل از reload، صحت پیکربندی nginx را با `nginx -t` بررسی کنید.

## پشتیبان‌گیری و بازگشت

پیش از هر ارتقا یا اجرای migration، از دیتابیس و فایل‌های رسانه‌ای نسخه پشتیبان خارج از volume بگیرید. volumeهای Docker را حذف نکنید. دستورات `docker compose down -v`، `docker volume prune` و حذف دستی volumeها برای نصب یا ارتقا مجاز نیستند.

برای مشاهده نام volumeهای این پروژه:

```bash
docker volume ls --filter name=naf-sookar
```

## محدودیت امنیتی و انتشار

- این نصب‌کننده رمزها را در Git ثبت نمی‌کند؛ فایل `.env` باید خارج از Git بماند.
- هیچ استقرار خودکاری روی سرور از طریق push انجام نمی‌شود.
- اجرای workflow با گزینه استقرار خاموش، فقط Build و بررسی را انجام می‌دهد.
- تغییرات دامنه، firewall، TLS و DirectAdmin خارج از دامنه این نصب‌کننده است.
- این اسکریپت داده یا volume را پاک نمی‌کند؛ با این حال اجرای migrationهای برنامه می‌تواند ساختار دیتابیس را تغییر دهد. قبل از اجرای آن، backup معتبر الزامی است.
