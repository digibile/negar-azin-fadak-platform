# ماتریس هم‌ارزی API برای نسخه PHP/MySQL

این سند معیار پیگیری انتقال است. وضعیت اولیه همه گروه‌ها «در انتظار استخراج قرارداد و پیاده‌سازی» است؛ نام routerها از نقطه ورود فعلی API استخراج شده و به معنی تکمیل نسخه PHP نیست.

| حوزه | Router / نقطه ورود فعلی | الزامات هم‌ارزی |
|---|---|---|
| سلامت و هویت | `/health`, `/api/auth/*` | health، login، logout، session، CAPTCHA، OTP، CSRF |
| منوی پویا | `dynamicMenuRouter` | منوی backend-driven، مجوز و tenant |
| حسابداری | `accountingRouter`, `accountingFinanceRouter`, `accountingFinanceOperationsRouter` | سند، دفتر، گردش، تراز و کنترل decimal |
| داشبورد | `dashboardOverviewRouter`, `dashboardWorkspaceRouter` | آمار واقعی و محدودسازی دسترسی |
| سازمان و امنیت | `organizationManagementRouter`, `securityManagementRouter`, `identityRouter` | ساختار سازمان، نقش، نشست و audit |
| داده پایه و مشتری | `masterDataRouter`, `customer360Router` | CRUD مجاز، اعتبارسنجی و جداسازی tenant |
| عملیات | `smartCalendarRouter`, `businessRulesRouter`, `slaRouter` | زمان‌بندی، قواعد و SLA |
| خزانه و مالی | `financeCoreRouter`, `treasuryBankRouter`, `treasuryChecksRouter`, `walletLedgerRouter` | ledger، تراکنش، تطبیق و دقت مالی |
| فروش و تأمین | `salesRouter`, `purchasingSupplyRouter`, `inventoryRouter`, `logisticsRouter` | چرخه سفارش، موجودی و حمل |
| تنظیمات و دامنه | `centralSettingsRouter`, `domainFinanceRouter`, `domainCommerceRouter`, `domainCommunicationRouter`, `domainDocumentsRouter`, `domainOrganizationRouter` | تنظیمات و قراردادهای دامنه |
| بازارگاه | `domainMarketplaceRouter`, `merchantRouter`, `sellerSurfaceRouter`, `tenantContentRouter` | فروشنده، کالا، محتوا، tenant و سفارش |
| تسویه و پرداخت | `checkoutRouter`, `settlementRouter`, `payment-provider.ts` | idempotency، webhook، امضا و reconciliation |
| پلتفرم | `platformEnginesRouter`, `platformOperationsRouter`, `platformUpdatesRouter`, `platformExperienceRouter` | عملیات مرکزی، نسخه و رویدادها |
| اعتبار و قرارداد | `lendtechRouter`, `lendtechContractRouter` | قرارداد، اقساط، وضعیت و audit |
| تعامل و هوش | `enterpriseInteractionRouter`, `commerceIntelligenceRouter`, `aiTemplateStudioRouter`, `aiWorkshopRouter` | دسترسی، هزینه، ثبت عملیات و محدودسازی |
| فرم و محتوا | `formBuilderRouter` | schema validation، versioning و مجوز |

## وضعیت اجرا

| شناسه | مرحله | وضعیت |
|---|---|---|
| PHP-00 | inventory کامل routeها، middlewareها و permissionها | در انتظار استخراج ماشینی |
| PHP-01 | API contract fixtures و نمونه پاسخ‌ها | انجام نشده |
| PHP-02 | MySQL schema و migration runner | فقط schema پایه هویت/نشست/کپچا؛ انتقال ۱۸۳ migration انجام نشده |
| PHP-03 | هسته HTTP/PDO | پایه Request/Response/PDO و health پیاده‌سازی شده؛ پوشش routeها ناقص |
| PHP-04 | هویت و امنیت | ورود گذرواژه و OTP پایه، نشست UUID دیتابیسی، CSRF، CAPTCHA، محدودیت نرخ، نقش/مجوز، گروه/عضویت، نشست‌ها و رویدادهای ورود و ثبت رویدادهای مدیریتی هویت در audit_events؛ MFA، مدیریت روش تماس، tenant scoping کامل و parity کامل هنوز ناقص |
| PHP-05 | ماژول‌های دامنه | انجام نشده |
| PHP-06 | رابط کاربری بدون Node runtime | صفحه ورود RTL پایه؛ پنل‌ها و ماژول‌های عملیاتی منتقل نشده |
| PHP-07 | نصب‌کننده و مدیریت نسخه | نصب‌کننده مرورگری و قفل نصب پایه؛ backup/upgrade/rollback و updater کامل نشده |
| PHP-08 | آزمون parity و امنیت | انجام نشده |

هر ردیف فقط پس از کد، تست خودکار و بازبینی می‌تواند به «تکمیل» تغییر کند.


## پیاده‌سازی ثبت‌شده در نسل دوم

- نصب‌کننده مرورگری `install.php` با اعتبارسنجی پیش‌نیازها، اتصال PDO، ایجاد جداول پایه، ایجاد مدیر اصلی، تولید secret و قفل نصب.
- ورودی PHP با endpoint سلامت، نسخه، کپچای یک‌بارمصرف، ورود، نشست، خروج و CSRF.
- رابط ورود فارسی RTL.
- CI مستقل برای lint تمام فایل‌های PHP و آزمون MySQL واقعی شامل health، CAPTCHA، ورود، نشست و خروج.

این موارد زیرساخت اولیه‌اند و هیچ‌یک از گروه‌های دامنه بالا را به‌تنهایی معادل نسخه اصلی نمی‌کنند.


### جزئیات فاز هویت PHP

- `GET /api/identity/overview` : نمایش کاربران (برای مدیر سامانه)، نقش‌ها، مجوزها، اعطای نقش و نشست‌های قابل مشاهده.
- `POST /api/identity/roles` : ایجاد نقش جدید فقط برای مدیر سامانه.
- `PUT /api/identity/roles/{roleKey}/permissions` : جایگزینی اتمیک فهرست مجوزهای یک نقش با اعتبارسنجی مجوزها.
- `PATCH /api/identity/users/{id}` : تغییر نام کاربر؛ تغییر نقش و وضعیت فقط توسط مدیر سامانه.
- `POST /api/identity/sessions/{id}/revoke` : لغو نشست خود کاربر یا هر نشست توسط مدیر سامانه.
- آزمون CI این فاز باید پس از اجرای واقعی MySQL، مشاهده overview، ایجاد نقش و ثبت مجوز را بررسی کند. این مرحله هنوز OTP، گروه‌ها، MFA و گزارش رویدادهای ورود را پوشش نمی‌دهد.


### سازگاری شناسه‌ها

شناسه کاربران در نسخه اصلی UUID است؛ بنابراین نسخه PHP نیز از `CHAR(36)` برای `users.id` و `security_sessions.user_id` استفاده می‌کند. نصب‌کننده برای مدیر اولیه UUID v4 می‌سازد و لایه احراز هویت شناسه را به عدد تبدیل نمی‌کند. شناسه رکورد نشست همچنان کلید عددی مستقل است.


### فاز هویت و OTP در PHP

- POST /api/auth/otp/request: اعتبارسنجی موبایل ایران، CAPTCHA یک‌بارمصرف، محدودیت درخواست بر اساس شماره/IP، ارسال با کاوه‌نگار و نگهداری HMAC digest به‌جای کد خام.
- POST /api/auth/otp/verify: اعتبارسنجی کد شش‌رقمی، محدودیت تلاش IP، قفل ردیف challenge، مصرف یک‌باره کد و ایجاد نشست دیتابیسی UUID.
- تنظیم OTP_PEPPER به‌صورت تصادفی هنگام نصب تولید می‌شود؛ کلید کاوه‌نگار در تنظیمات خصوصی نصب ذخیره می‌شود.
- جدول‌های تماس تأییدشده، challengeها و تلاش‌های تأیید OTP به schema افزوده شده‌اند.
- نشست‌ها و رویدادهای ورود با ساختار امنیتی اصلی هم‌راستا شده‌اند؛ گروه‌ها و عضویت‌ها نیز به API پایه هویت اضافه شده‌اند.
- آزمون CI موارد lint، نرمال‌سازی شماره، ورودی نامعتبر OTP، نصب schema و مسیرهای نقش/گروه را بررسی می‌کند. آزمون ارسال واقعی پیامک نیازمند کلید فعال ارائه‌دهنده است و در CI انجام نمی‌شود.
- جدول `audit_events` و writer مستقل `Security/Audit.php` اضافه شده‌اند؛ ایجاد نقش، جایگزینی مجوزهای نقش، ویرایش کاربر، لغو نشست و تغییر عضویت گروه رویداد ثبت می‌کنند. رویدادها از overview هویت به‌صورت محدود به مدیر یا actor نمایش داده می‌شوند. انتساب tenant در رویدادها تا زمان اتصال TenantContext به چرخه درخواست هنوز کامل نیست.
