# سوکار مستقل | نسل دوم 2.0.0 | PHP + MySQL (در حال پیاده‌سازی)

**هدف این توزیع، نسخه مستقل نسل دوم 2.0.0 است؛ نه نسخه 1.2 و نه ارتقای وابسته به آن.** نصب نهایی باید روی هاست خالی و بدون Node.js/Docker ممکن باشد. انتقال اطلاعات نسخه‌های قبلی فقط اختیاری است.

نسخه مرجع در `deployments/standalone/VERSION` ثبت می‌شود. سیاست انتشار: `docs/standalone/RELEASE_VERSIONING.md`.

این مسیر برای توزیع آینده روی هاست اشتراکی Apache/cPanel با PHP 8.2+ و MySQL 8 یا MariaDB سازگار رزرو شده است.

**این پوشه هنوز یک برنامه PHP قابل نصب نیست و نباید به‌عنوان بسته نصب‌شدنی استفاده شود.** کد فعلی سامانه به TypeScript/Node.js و PostgreSQL متکی است. نصب‌کننده PHP بدون انتقال واقعی منطق برنامه، API، احراز هویت و طرح داده ساخته نخواهد شد.

معیارهای تحویل و برنامه انتقال در این اسناد نگهداری می‌شوند:

- `docs/standalone/PHP_MYSQL_PORT_PLAN.md`
- `docs/standalone/PHP_API_PARITY_MATRIX.md`
- `docs/standalone/DUAL_DISTRIBUTION_ARCHITECTURE.md`

پس از تکمیل انتقال و عبور از آزمون‌های هم‌ارزی، این پوشه شامل `install.php`، پیکربندی امن، SQL قابل import در phpMyAdmin، ارتقای نسخه و راهنمای نصب cPanel خواهد شد.
