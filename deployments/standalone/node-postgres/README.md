# سوکار مستقل | نسل دوم 2.0.0 | Node.js + PostgreSQL

**نسخه پایه این توزیع 2.0.0 است و نصب مستقل از صفر دارد. نسخه 1.2 یا نصب قبلی برای راه‌اندازی لازم نیست.** مهاجرت داده از نسخه‌های قدیمی فقط گزینه‌ای جداگانه است و نباید در نصب تازه اجرا شود.

نسخه مرجع در `deployments/standalone/VERSION` ثبت می‌شود. سیاست انتشار: `docs/standalone/RELEASE_VERSIONING.md`.

این توزیع برای VPS یا میزبانی‌ای است که Docker Engine و Docker Compose v2 را پشتیبانی کند. این بسته نسخه PHP نیست و برای هاست اشتراکی فاقد Node/Docker مناسب نیست.

## نصب

1. ZIP را در یک مسیر جدید و خالی روی سرور استخراج کنید.
2. از ریشه بسته اجرا کنید:

```bash
chmod +x deployments/standalone/node-postgres/*.sh
./deployments/standalone/node-postgres/install.sh
```

3. دامنه HTTPS، ایمیل مدیر و گذرواژه قوی را وارد کنید.
4. reverse proxy دامنه را به پورت 3000 (یا مقدار WEB_PORT) متصل کند. مسیرهای API و health از طریق rewrite برنامه وب به سرویس API ارسال می‌شوند.

نصب‌کننده اگر فایل `.env` از قبل وجود داشته باشد متوقف می‌شود تا تنظیمات نصب قبلی را بازنویسی نکند. secretهای دیتابیس و JWT را خودش تولید می‌کند. فایل `.env` با دسترسی محدود ذخیره می‌شود.

## مدیریت

- مشاهده وضعیت: `docker compose -f docker-compose.production.yml ps`
- گزارش‌ها: `docker compose -f docker-compose.production.yml logs --tail=150`
- پشتیبان‌گیری: `./deployments/standalone/node-postgres/backup.sh`
- ارتقا از سورس نسخه جدید: پس از جایگزینی فایل‌های برنامه با بسته جدید، `./deployments/standalone/node-postgres/upgrade.sh`

پیش از هر ارتقا، اسکریپت از PostgreSQL نسخه پشتیبان می‌گیرد. بازگردانی کامل نسخه برنامه باید با نگه‌داشتن بسته قبلی انجام شود؛ بازیابی دیتابیس با `pg_restore` فقط پس از توقف سرویس API و بررسی مقصد انجام شود.

## متغیرهای محیطی

نمونه در `deployments/standalone/node-postgres/.env.example` است. برای ورود پیامکی، مقادیر OTP و کلید سرویس پیامک را فقط در فایل secret سرور قرار دهید. هیچ secret واقعی را commit نکنید.

## بررسی سلامت

- API: `curl -fsS http://127.0.0.1:4000/health`
- وب: `curl -I http://127.0.0.1:3000`

این بسته در CI ساخته و آرشیو آن بررسی می‌شود. نصب روی زیرساخت واقعی، تنظیم reverse proxy و تست بازیابی باید پیش از استفاده عملیاتی روی محیط مقصد انجام شود.
