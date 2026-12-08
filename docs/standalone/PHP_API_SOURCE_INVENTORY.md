# PHP/MySQL انتقال: موجودی واقعی API مبنا

این فهرست از importها و mountهای فعلی `apps/api/src/server.ts` در شاخه انتقال استخراج شده است. وجود نام یک router در این فهرست به معنی انتقال آن به PHP نیست؛ هر مورد تا زمان پیاده‌سازی، تست و مقایسه قرارداد، «منتقل‌نشده» محسوب می‌شود.

## هسته و داشبورد
- `dynamicMenuRouter` — `dynamic-menu.ts`
- `dashboardOverviewRouter` — `dashboard-overview.ts`
- `dashboardWorkspaceRouter` — `dashboard-workspace.ts`
- `identityRouter` — `identity.ts`
- `organizationManagementRouter` — `organization-management.ts`
- `securityManagementRouter` — `security-management.ts`

## داده پایه و عملیات سازمان
- `masterDataRouter` — `master-data.ts`
- `customer360Router` — `customer-360.ts`
- `smartCalendarRouter` — `smart-calendar.ts`
- `businessRulesRouter` — `business-rules.ts`
- `slaRouter` — `sla.ts`
- `centralSettingsRouter` — `central-settings.ts`

## مالی، حسابداری و خزانه
- `accountingRouter` — `accounting.ts`
- `accountingFinanceRouter` — `accounting-finance.ts`
- `accountingFinanceOperationsRouter` — `accounting-finance-operations.ts`
- `financeCoreRouter` — `finance-core.ts`
- `treasuryBankRouter` — `treasury-bank.ts`
- `treasuryChecksRouter` — `treasury-checks.ts`
- `walletLedgerRouter` — `wallet-ledger.ts`
- `domainFinanceRouter` — `domain-finance.ts`

## تجارت، بازارگاه و زنجیره تأمین
- `domainCommerceRouter` — `domain-commerce.ts`
- `domainMarketplaceRouter` — `domain-marketplace.ts`
- `merchantRouter` — `merchant-management.ts`
- `sellerSurfaceRouter` — `seller-surface.ts`
- `tenantContentRouter` — `tenant-content.ts`
- `checkoutRouter` — `domain-checkout.ts`
- `settlementRouter` — `domain-settlement.ts`
- `salesRouter` — `sales-revenue.ts`
- `purchasingSupplyRouter` — `purchasing-supply.ts`
- `inventoryRouter` — `inventory.ts`
- `logisticsRouter` — `logistics.ts`

## اسناد، ارتباطات و پلتفرم
- `domainCommunicationRouter` — `domain-communication.ts`
- `domainDocumentsRouter` — `domain-documents.ts`
- `domainOrganizationRouter` — `domain-organization.ts`
- `domainCommandPlatformRouter` — `domain-command-platform.ts`
- `platformEnginesRouter` — `platform-engines.ts`
- `platformOperationsRouter` — `platform-operations.ts`
- `platformUpdatesRouter` — `platform-updates.ts`
- `platformExperienceRouter` — `platform-experience.ts`

## اعتبار، تعامل و هوش مصنوعی
- `lendtechRouter` — `lendtech.ts`
- `lendtechContractRouter` — `lendtech-contract-documents.ts`
- `enterpriseInteractionRouter` — `enterprise-interaction.ts`
- `commerceIntelligenceRouter` — `commerce-intelligence.ts`
- `formBuilderRouter` — `form-builder.ts`
- `aiTemplateStudioRouter` — `ai-template-studio.ts`
- `aiWorkshopRouter` — `ai-workshop.ts`

## وضعیت PHP در همین شاخه
- نصب‌کننده مرورگری و schema پایه MySQL: پیاده‌سازی شده و آزمون CI پایه موفق است.
- PDO، HTTP Request/Response، health، ورود با گذرواژه، نشست، CSRF و کپچای یک‌بارمصرف: پیاده‌سازی پایه شده و آزمون CI پایه موفق است.
- `dynamicMenuRouter` و منوساز: API درخت منوی backend-driven، ۲۰ ریشه استاندارد و ۳۰ زیرمنو، فیلتر مجوز، CRUD آیتم‌ها، جابه‌جایی و تنظیمات نمای پنل در `Security/Menu.php` پیاده‌سازی شده؛ آزمون CI ساختار درخت و ایجاد/حذف آیتم را روی MySQL بررسی می‌کند. آزمون کامل ماتریس مجوزها و هم‌ارزی تمام عملیات هنوز باقی است.
- `organizationManagementRouter`: APIهای محدوده‌محور سازمان، موجودیت‌ها، مراکز، مالکیت و تنظیمات در `Security/Organization.php` پیاده‌سازی شده‌اند؛ آزمون MySQL ساخت، خواندن، حذف و محدودسازی tenant را بررسی می‌کند.
- `securityManagementRouter`: نمای امنیت، کاربران محدوده، نشست‌ها، رویدادهای ورود، لغو نشست، ویرایش کاربر و سیاست‌های امنیتی در `Security/SecurityManagement.php` پیاده‌سازی شده‌اند؛ آزمون MySQL سیاست‌ها، تغییر کاربر و رد دسترسی نقش مشاهده‌گر را بررسی می‌کند.
- `masterDataRouter`: مجموعه‌های داده، آیتم‌ها، کدهای مرجع، واحدهای اندازه‌گیری و ممیزی تغییرات در `Security/MasterData.php` پیاده‌سازی شده‌اند؛ آزمون MySQL ساخت/ویرایش مجموعه و آیتم و ثبت کد و واحد را بررسی می‌کند.
- `accountingFinanceRouter`: دفتر و دوره مالی، کدینگ حساب‌ها، مراکز مالی، اسناد دوطرفه، گردش ارسال/تأیید/قطعی‌سازی و گزارش تراز در `Security/AccountingFinance.php` پیاده‌سازی شده‌اند؛ آزمون MySQL توازن بدهکار/بستانکار و رد سند نامتوازن را بررسی می‌کند. اتصال کامل سایر عملیات مالی و ماژول‌های اعتباری هنوز باقی است.
- داشبورد PHP: ورود موفق به داشبورد فارسی هدایت می‌شود؛ منو از API دریافت می‌شود و نماهای سازمان، هویت و منوساز به API واقعی متصل هستند. پوشش کامل رابط کاربری سایر پنل‌ها هنوز باقی است.
- OTP پایه، MFA، RBAC کامل، tenant isolation، audit جامع، تمام routerهای بالا، رابط پنل‌ها، backup/restore و upgrade/rollback: هنوز هم‌ارزی کامل ندارند.
- زیرساخت اولیه audit در PHP اضافه شده است: `audit_events` و `Security/Audit.php`؛ ایجاد نقش، جایگزینی مجوزها، ویرایش کاربر، لغو نشست و تغییر عضویت گروه ثبت می‌شوند. آزمون MySQL/HTTP در CI ایجاد رویدادهای ایجاد نقش و گروه و تغییر مجوز نقش را بررسی می‌کند. این هنوز audit جامع همه عملیات یا tenant scoping کامل نیست.
- بسته ZIP تولیدشده فعلی Node/PostgreSQL است؛ این موضوع نباید با آماده بودن بسته PHP اشتباه گرفته شود.

## ترتیب انتقال و معیار پذیرش
1. هویت و امنیت: OTP، RBAC، tenant context، audit و rate limit.
2. منوی پویا و سازمان: حفظ قرارداد منوی backend-driven و دسترسی‌ها.
3. دفترکل و عملیات مالی: DECIMAL دقیق، تراکنش اتمیک، idempotency و reconciliation.
4. بازارگاه و پرداخت: سفارش، موجودی، تسویه، webhook امضاشده و جلوگیری از replay.
5. اعتبار و قراردادها: چرخه درخواست، تصمیم، قرارداد، اقساط و وصول.
6. اسناد، گردش‌کار، گزارش و تنظیمات.
7. رابط مدیریتی مستقل از Node و ابزار نصب/ارتقا/بازیابی.

هیچ موردی فقط با ساخت endpoint نمایشی یا پاسخ ثابت «تکمیل» نمی‌شود. پذیرش هر گروه نیازمند تست رفتاری، تست دسترسی و fixture مشترک با نسخه مرجع است.
