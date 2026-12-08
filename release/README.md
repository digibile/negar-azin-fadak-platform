# مدیریت نسخه، انتشار و نصب

منبع نسخه محصول `release/version.json` است. نسخه ریشه `package.json` برای سازگاری ابزارهای Node باقی می‌ماند و باید در CI با نسخه مرکزی تطبیق داده شود.

## فایل‌ها
- `version.json`: نسخه مرکزی
- `CHANGELOG.md`: تاریخچه تغییرات
- `update-manifest.schema.json`: قرارداد Manifest
- `update-manifest.example.json`: نمونه غیرقابل استفاده برای ارتقای واقعی
- `INSTALLATION-GUIDE.md`: راهنمای پایه نصب
- `../scripts/release/`: ابزار اعتبارسنجی و بسته‌بندی

## فرمان‌ها
```bash
node scripts/release/validate-manifest.mjs release/update-manifest.example.json
node scripts/release/package-update.mjs release/update-manifest.example.json ./dist
```

نمونه Manifest عمداً payload خالی دارد. ابزار بسته‌ساز فقط فایل‌های صریحاً فهرست‌شده را بسته‌بندی می‌کند؛ اجرای ارتقا یا نصب برنامه را انجام نمی‌دهد.

## اصول امنیتی
- Secret، فایل .env، node_modules، .next، لاگ، Backup، فایل آپلود و داده کاربران وارد بسته نمی‌شوند.
- قبل از ارتقا باید سازگاری، فضای دیسک، checksum/امضا و Backup بررسی شود.
- Rollback کد با Rollback دیتابیس متفاوت است. اجرای خودکار down migration مخرب ممنوع است.
- cPanel فقط در میزبان دارای Node.js و PostgreSQL سازگار پشتیبانی می‌شود. PHP به‌تنهایی به معنی سازگاری نیست.

## مراحل تکامل
1. قرارداد نسخه و Manifest و بسته‌بندی.
2. CI تست و تولید artifact.
3. API امن و پنل تاریخچه نسخه‌ها.
4. عامل ارتقا با قفل، Backup، تأیید انسانی، Health Check و فعال‌سازی اتمیک.
5. نصب‌کننده‌های cPanel و DirectAdmin پس از آزمون میزبان واقعی.
6. PDF تصویردار بر اساس نصب آزمایش‌شده.

هیچ مرحله‌ای پیش از پیاده‌سازی و تست واقعی، تکمیل‌شده اعلام نشود.
