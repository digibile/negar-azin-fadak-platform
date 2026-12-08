SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(190) PRIMARY KEY,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) NOT NULL PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(190) NOT NULL,
  national_id VARCHAR(20) NULL,
  role VARCHAR(80) NOT NULL DEFAULT 'user',
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_status_role(status,role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS security_sessions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  tenant_id CHAR(36) NULL,
  ip_address VARCHAR(45) NULL,
  user_agent VARCHAR(1000) NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NULL,
  revoked_at DATETIME NULL,
  CONSTRAINT fk_security_sessions_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_security_sessions_user(user_id,expires_at),
  INDEX idx_security_sessions_tenant(tenant_id,last_seen_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS human_check_challenges (
  nonce_hash CHAR(64) NOT NULL PRIMARY KEY,
  expires_at DATETIME NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  consumed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_human_check_expiry(expires_at,consumed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migrations(version) VALUES ('0001_core_identity_security') ON DUPLICATE KEY UPDATE version=VALUES(version);


CREATE TABLE IF NOT EXISTS identity_roles (
 role_key VARCHAR(48) NOT NULL PRIMARY KEY,title VARCHAR(120) NOT NULL,description VARCHAR(500) NULL,
 is_system TINYINT(1) NOT NULL DEFAULT 0,is_active TINYINT(1) NOT NULL DEFAULT 1,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS identity_permissions (
 permission_key VARCHAR(120) NOT NULL PRIMARY KEY,title VARCHAR(160) NOT NULL,module_key VARCHAR(80) NOT NULL,
 action VARCHAR(40) NOT NULL,description VARCHAR(500) NULL,is_active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS identity_role_permissions (
 role_key VARCHAR(48) NOT NULL,permission_key VARCHAR(120) NOT NULL,granted TINYINT(1) NOT NULL DEFAULT 1,
 PRIMARY KEY(role_key,permission_key),
 CONSTRAINT fk_identity_role_permissions_role FOREIGN KEY(role_key) REFERENCES identity_roles(role_key) ON DELETE CASCADE,
 CONSTRAINT fk_identity_role_permissions_permission FOREIGN KEY(permission_key) REFERENCES identity_permissions(permission_key) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO identity_roles(role_key,title,description,is_system) VALUES
('admin','مدیر سامانه','دسترسی کامل مدیریتی',1),('viewer','مشاهده‌گر','دسترسی محدود به مشاهده',1)
ON DUPLICATE KEY UPDATE title=VALUES(title);
INSERT INTO identity_permissions(permission_key,title,module_key,action,description) VALUES
('identity.users.read','مشاهده کاربران و نشست‌ها','identity','read','مشاهده اطلاعات هویت'),
('identity.users.write','مدیریت کاربران و نشست‌ها','identity','write','تغییر اطلاعات کاربران و لغو نشست'),
('identity.roles.manage','مدیریت نقش‌ها و مجوزها','identity','manage','ساخت نقش و تنظیم مجوزها')
ON DUPLICATE KEY UPDATE title=VALUES(title);
INSERT INTO identity_role_permissions(role_key,permission_key,granted) VALUES('viewer','identity.users.read',1)
ON DUPLICATE KEY UPDATE granted=VALUES(granted);
INSERT INTO schema_migrations(version) VALUES('0002_identity_rbac') ON DUPLICATE KEY UPDATE version=VALUES(version);

CREATE TABLE IF NOT EXISTS security_login_events (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,user_id CHAR(36) NULL,tenant_id CHAR(36) NULL,
 email VARCHAR(190) NULL,ip_address VARCHAR(45) NULL,user_agent VARCHAR(1000) NULL,
 success TINYINT(1) NOT NULL,failure_reason VARCHAR(190) NULL,occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_security_login_user(user_id,occurred_at),INDEX idx_security_login_tenant(tenant_id,occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_contact_methods (
 id CHAR(36) NOT NULL PRIMARY KEY,user_id CHAR(36) NOT NULL,channel VARCHAR(20) NOT NULL,value VARCHAR(255) NOT NULL,
 is_primary TINYINT(1) NOT NULL DEFAULT 0,verified_at DATETIME NULL,status VARCHAR(20) NOT NULL DEFAULT 'active',
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 CONSTRAINT fk_user_contacts_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 UNIQUE KEY uq_user_contact(user_id,channel,value),INDEX idx_user_contacts_channel(user_id,channel,status,is_primary)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS otp_challenges (
 id CHAR(36) NOT NULL PRIMARY KEY,phone VARCHAR(20) NOT NULL,purpose VARCHAR(20) NOT NULL DEFAULT 'login',
 code_hash CHAR(64) NOT NULL,requested_ip VARCHAR(45) NULL,attempts INT NOT NULL DEFAULT 0,
 send_status VARCHAR(12) NOT NULL DEFAULT 'pending',send_info VARCHAR(190) NULL,
 expires_at DATETIME NOT NULL,resend_at DATETIME NOT NULL,consumed_at DATETIME NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_otp_phone_purpose_created(phone,purpose,created_at),INDEX idx_otp_ip_created(requested_ip,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS otp_verification_attempts (
 id CHAR(36) NOT NULL PRIMARY KEY,requested_ip VARCHAR(45) NOT NULL,phone VARCHAR(20) NOT NULL,
 attempted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,INDEX idx_otp_verify_ip_time(requested_ip,attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS identity_groups (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,tenant_id CHAR(36) NULL,group_key VARCHAR(48) NOT NULL UNIQUE,
 title VARCHAR(120) NOT NULL,description VARCHAR(500) NULL,is_active TINYINT(1) NOT NULL DEFAULT 1,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS identity_group_members (
 group_id BIGINT UNSIGNED NOT NULL,user_id CHAR(36) NOT NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(group_id,user_id),CONSTRAINT fk_identity_group_member_group FOREIGN KEY(group_id) REFERENCES identity_groups(id) ON DELETE CASCADE,
 CONSTRAINT fk_identity_group_member_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tenants (
 id CHAR(36) NOT NULL PRIMARY KEY,code VARCHAR(100) NOT NULL UNIQUE,name VARCHAR(190) NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'active',created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS user_tenants (
 user_id CHAR(36) NOT NULL,tenant_id CHAR(36) NOT NULL,is_default TINYINT(1) NOT NULL DEFAULT 0,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user_id,tenant_id),
 CONSTRAINT fk_user_tenants_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 CONSTRAINT fk_user_tenants_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
 INDEX idx_user_tenants_tenant(tenant_id,user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS seller_domains (
 id CHAR(36) NOT NULL PRIMARY KEY,tenant_id CHAR(36) NOT NULL,hostname VARCHAR(253) NOT NULL UNIQUE,
 verification_status VARCHAR(20) NOT NULL DEFAULT 'pending',
 CONSTRAINT fk_seller_domains_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
 INDEX idx_seller_domains_tenant(tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migrations(version) VALUES('0003_otp_tenancy_security') ON DUPLICATE KEY UPDATE version=VALUES(version);

CREATE TABLE IF NOT EXISTS audit_events (
 id CHAR(36) NOT NULL PRIMARY KEY,
 actor_user_id CHAR(36) NULL,
 tenant_id CHAR(36) NULL,
 action VARCHAR(120) NOT NULL,
 entity_type VARCHAR(80) NOT NULL,
 entity_id VARCHAR(190) NULL,
 metadata JSON NOT NULL,
 ip_address VARCHAR(45) NULL,
 user_agent VARCHAR(1000) NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_audit_actor_time(actor_user_id,created_at),
 INDEX idx_audit_tenant_time(tenant_id,created_at),
 INDEX idx_audit_entity(entity_type,entity_id,created_at),
 INDEX idx_audit_action_time(action,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migrations(version) VALUES('0004_audit_events') ON DUPLICATE KEY UPDATE version=VALUES(version);

INSERT INTO schema_migrations(version) VALUES('0005_tenant_scoped_identity_groups') ON DUPLICATE KEY UPDATE version=VALUES(version);


CREATE TABLE IF NOT EXISTS menu_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  menu_key VARCHAR(120) NULL UNIQUE,
  parent_id BIGINT UNSIGNED NULL,
  title VARCHAR(190) NOT NULL,
  path VARCHAR(500) NOT NULL,
  icon VARCHAR(120) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  permission VARCHAR(120) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  children JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_menu_items_parent FOREIGN KEY(parent_id) REFERENCES menu_items(id) ON DELETE RESTRICT,
  INDEX idx_menu_items_parent_sort(parent_id,is_active,sort_order),
  INDEX idx_menu_items_permission(permission,is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS menu_item_panels (
  menu_item_id BIGINT UNSIGNED NOT NULL,
  panel_code VARCHAR(80) NOT NULL,
  is_shared TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  is_visible TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY(menu_item_id,panel_code),
  CONSTRAINT fk_menu_item_panels_item FOREIGN KEY(menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE,
  INDEX idx_menu_item_panels_panel(panel_code,is_visible,sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO identity_roles(role_key,title,description,is_system) VALUES
('manager','مدیر اجرایی','مدیریت عملیات سازمانی',1)
ON DUPLICATE KEY UPDATE title=VALUES(title);

INSERT INTO identity_permissions(permission_key,title,module_key,action,description) VALUES
('menus:manage','مدیریت منوها','menus','manage','ساختار و چیدمان منوی مرکزی سازمان'),
('modules:command-center:read','مشاهده پنل مدیریت','command-center','read','مشاهده پنل مدیریت'),
('modules:governance:read','مشاهده سازمان‌ها','governance','read','مشاهده ساختار سازمانی'),
('modules:identity:read','مشاهده هویت و دسترسی','identity','read','مشاهده کاربران و دسترسی‌ها'),
('modules:customer-360:read','مشاهده مشتریان','customer-360','read','مشاهده پرونده مشتری'),
('modules:smart-calendar:read','مشاهده تقویم','smart-calendar','read','مشاهده تقویم هوشمند'),
('modules:business-rules:read','مشاهده قوانین','business-rules','read','مشاهده قواعد کسب‌وکار'),
('modules:sla:read','مشاهده تعهدات خدمت','sla','read','مشاهده SLA'),
('modules:accounting-finance:read','مشاهده حسابداری و مالی','accounting-finance','read','مشاهده پنل مالی'),
('modules:09-commerce-stores:read','مشاهده تجارت و فروشگاه‌ها','09-commerce-stores','read','مشاهده تجارت و فروشگاه‌ها')
ON DUPLICATE KEY UPDATE title=VALUES(title),module_key=VALUES(module_key),action=VALUES(action),is_active=1;

INSERT INTO identity_role_permissions(role_key,permission_key,granted)
SELECT r.role_key,p.permission_key,1
FROM identity_roles r
JOIN identity_permissions p ON p.permission_key IN (
  'menus:manage','modules:command-center:read','modules:governance:read','modules:identity:read',
  'modules:customer-360:read','modules:smart-calendar:read','modules:business-rules:read',
  'modules:sla:read','modules:accounting-finance:read','modules:09-commerce-stores:read'
)
WHERE r.role_key='admin'
ON DUPLICATE KEY UPDATE granted=1;

INSERT INTO identity_role_permissions(role_key,permission_key,granted)
SELECT 'manager',p.permission_key,1
FROM identity_permissions p
WHERE p.permission_key IN (
  'modules:command-center:read','modules:governance:read','modules:identity:read',
  'modules:customer-360:read','modules:smart-calendar:read','modules:business-rules:read',
  'modules:sla:read','modules:accounting-finance:read','modules:09-commerce-stores:read'
)
ON DUPLICATE KEY UPDATE granted=1;

INSERT INTO identity_role_permissions(role_key,permission_key,granted)
SELECT 'viewer',p.permission_key,1
FROM identity_permissions p
WHERE p.permission_key IN (
  'modules:command-center:read','modules:governance:read','modules:identity:read',
  'modules:customer-360:read','modules:smart-calendar:read','modules:business-rules:read',
  'modules:sla:read','modules:accounting-finance:read','modules:09-commerce-stores:read'
)
ON DUPLICATE KEY UPDATE granted=1;

INSERT INTO menu_items(menu_key,title,path,sort_order,permission,children,is_active,parent_id) VALUES
('01-dashboard','پنل مدیریت','/admin',1,'modules:command-center:read','[]',1,NULL),
('02-organizations','پنل سازمان‌ها و شرکت‌ها','/modules/?code=02-organizations',2,'modules:governance:read','[]',1,NULL),
('03-users-access','پنل کاربران، نقش‌ها و دسترسی‌ها','/modules/?code=03-users-access',3,'modules:identity:read','[]',1,NULL),
('04-customers-360','پنل مشتریان و پرونده ۳۶۰','/modules/?code=04-customers-360',4,'modules:customer-360:read','[]',1,NULL),
('05-smart-calendar','پنل تقویم هوشمند','/modules/?code=05-smart-calendar',5,'modules:smart-calendar:read','[]',1,NULL),
('06-business-rules','پنل قوانین کسب‌وکار','/modules/?code=06-business-rules',6,'modules:business-rules:read','[]',1,NULL),
('07-sla','پنل مدیریت SLA','/modules/?code=07-sla',7,'modules:sla:read','[]',1,NULL),
('08-accounting-finance','پنل حسابداری و مالی','/modules/?code=08-accounting-finance',8,'modules:accounting-finance:read','[]',1,NULL),
('09-commerce-stores','پنل تجارت و فروشگاه‌ها','/modules/?code=09-commerce-stores',9,'modules:09-commerce-stores:read','[]',1,NULL),
('10-domains','پنل مدیریت دامنه‌ها','/modules/?code=09-commerce-stores&panel=domains',10,NULL,'[]',1,NULL),
('11-merchants','پنل پذیرندگان','/modules/?code=09-commerce-stores&panel=acceptors',11,NULL,'[]',1,NULL),
('12-sellers','پنل فروشندگان','/modules/?code=09-commerce-stores&panel=sellers',12,NULL,'[]',1,NULL),
('13-payments-settlement','پنل پرداخت و تسویه','/modules/?code=10-wallet-ledger&panel=payments',13,NULL,'[]',1,NULL),
('14-form-builder','پنل فرم‌ساز','/modules/?code=16-page-builder&panel=form',14,NULL,'[]',1,NULL),
('15-menu-builder','پنل منوساز','/modules/?code=16-page-builder&panel=menu',15,NULL,'[]',1,NULL),
('16-page-builder','پنل صفحه‌ساز','/modules/?code=16-page-builder',16,NULL,'[]',1,NULL),
('17-frontend-management','پنل مدیریت فرانت‌اند','/modules/?code=16-page-builder&panel=frontend',17,NULL,'[]',1,NULL),
('18-notifications','پنل اعلان‌ها','/modules/?code=18-notifications',18,NULL,'[]',1,NULL),
('19-documents-governance','پنل مستندات و حاکمیت اسناد','/modules/?code=19-documents-governance',19,NULL,'[]',1,NULL),
('20-system-settings','پنل تنظیمات و مدیریت سامانه','/modules/?code=20-system-settings',20,NULL,'[]',1,NULL),
('21-purchasing-supply','تأمین و خرید','/modules/?code=21-purchasing-supply',21,NULL,'[]',1,NULL),
('22-sales-revenue','فروش و درآمد','/modules/?code=22-sales-revenue',22,NULL,'[]',1,NULL),
('23-inventory-warehouse','انبار و موجودی','/modules/?code=23-inventory-warehouse',23,NULL,'[]',1,NULL),
('24-production','تولید','/modules/?code=24-production',24,NULL,'[]',1,NULL),
('25-costing','بهای تمام‌شده','/modules/?code=25-costing',25,NULL,'[]',1,NULL),
('26-treasury-bank','خزانه و بانک','/modules/?code=26-treasury-bank',26,NULL,'[]',1,NULL),
('27-receivables','دریافتنی‌ها','/modules/?code=27-receivables',27,NULL,'[]',1,NULL),
('28-payables','پرداختنی‌ها','/modules/?code=28-payables',28,NULL,'[]',1,NULL),
('29-wallet-ledger','کیف پول و دفترکل','/modules/?code=29-wallet-ledger',29,NULL,'[]',1,NULL),
('30-projects-cost-centers','پروژه‌ها و مراکز هزینه','/modules/?code=30-projects-cost-centers',30,NULL,'[]',1,NULL),
('31-fixed-assets','دارایی‌های ثابت','/modules/?code=31-fixed-assets',31,NULL,'[]',1,NULL),
('32-tax-e-invoicing','مالیات و صورتحساب الکترونیکی','/modules/?code=32-tax-e-invoicing',32,NULL,'[]',1,NULL),
('33-budget-financial-control','بودجه و کنترل مالی','/modules/?code=33-budget-financial-control',33,NULL,'[]',1,NULL),
('34-financial-commitments','تعهدات مالی','/modules/?code=34-financial-commitments',34,NULL,'[]',1,NULL),
('35-credit-financing','اعتبار و تأمین مالی','/modules/?code=35-credit-financing',35,NULL,'[]',1,NULL),
('36-loans','تسهیلات','/modules/?code=36-loans',36,NULL,'[]',1,NULL),
('37-collateral-guarantees','وثایق و تضمین‌ها','/modules/?code=37-collateral-guarantees',37,NULL,'[]',1,NULL),
('38-collections','وصول مطالبات','/modules/?code=38-collections',38,NULL,'[]',1,NULL),
('39-human-resources','منابع انسانی','/modules/?code=39-human-resources',39,NULL,'[]',1,NULL),
('40-ai-finance','هوش مصنوعی مالی','/modules/?code=40-ai-finance',40,NULL,'[]',1,NULL),
('41-ai-documents-ocr','هوش مصنوعی اسناد و OCR','/modules/?code=41-ai-documents-ocr',41,NULL,'[]',1,NULL),
('42-audit-internal-control','حسابرسی و کنترل داخلی','/modules/?code=42-audit-internal-control',42,NULL,'[]',1,NULL),
('43-communication-hub','مرکز ارتباطات','/modules/?code=43-communication-hub',43,NULL,'[]',1,NULL),
('44-marketing-content','بازاریابی و محتوا','/modules/?code=44-marketing-content',44,NULL,'[]',1,NULL),
('45-search-analytics','جستجو و تحلیل','/modules/?code=45-search-analytics',45,NULL,'[]',1,NULL),
('46-unified-applications','درخواست‌های یکپارچه','/modules/?code=46-unified-applications',46,NULL,'[]',1,NULL),
('47-contracts-legal','قراردادها و امور حقوقی','/modules/?code=47-contracts-legal',47,NULL,'[]',1,NULL),
('48-shipping-delivery','ارسال و تحویل','/modules/?code=48-shipping-delivery',48,NULL,'[]',1,NULL),
('49-reconciliation','تطبیق و مغایرت‌گیری','/modules/?code=49-reconciliation',49,NULL,'[]',1,NULL),
('50-release-health','نسخه و سلامت سامانه','/modules/?code=50-release-health',50,NULL,'[]',1,NULL)
ON DUPLICATE KEY UPDATE title=VALUES(title),path=VALUES(path),sort_order=VALUES(sort_order),permission=VALUES(permission),is_active=1,updated_at=UTC_TIMESTAMP();

UPDATE menu_items child
JOIN menu_items parent ON parent.menu_key = CASE child.menu_key
  WHEN '21-purchasing-supply' THEN '09-commerce-stores'
  WHEN '22-sales-revenue' THEN '09-commerce-stores'
  WHEN '23-inventory-warehouse' THEN '09-commerce-stores'
  WHEN '24-production' THEN '02-organizations'
  WHEN '25-costing' THEN '08-accounting-finance'
  WHEN '26-treasury-bank' THEN '08-accounting-finance'
  WHEN '27-receivables' THEN '08-accounting-finance'
  WHEN '28-payables' THEN '08-accounting-finance'
  WHEN '29-wallet-ledger' THEN '13-payments-settlement'
  WHEN '30-projects-cost-centers' THEN '02-organizations'
  WHEN '31-fixed-assets' THEN '08-accounting-finance'
  WHEN '32-tax-e-invoicing' THEN '08-accounting-finance'
  WHEN '33-budget-financial-control' THEN '08-accounting-finance'
  WHEN '34-financial-commitments' THEN '08-accounting-finance'
  WHEN '35-credit-financing' THEN '08-accounting-finance'
  WHEN '36-loans' THEN '08-accounting-finance'
  WHEN '37-collateral-guarantees' THEN '08-accounting-finance'
  WHEN '38-collections' THEN '08-accounting-finance'
  WHEN '39-human-resources' THEN '02-organizations'
  WHEN '40-ai-finance' THEN '08-accounting-finance'
  WHEN '41-ai-documents-ocr' THEN '19-documents-governance'
  WHEN '42-audit-internal-control' THEN '19-documents-governance'
  WHEN '43-communication-hub' THEN '18-notifications'
  WHEN '44-marketing-content' THEN '04-customers-360'
  WHEN '45-search-analytics' THEN '01-dashboard'
  WHEN '46-unified-applications' THEN '20-system-settings'
  WHEN '47-contracts-legal' THEN '19-documents-governance'
  WHEN '48-shipping-delivery' THEN '09-commerce-stores'
  WHEN '49-reconciliation' THEN '13-payments-settlement'
  WHEN '50-release-health' THEN '20-system-settings'
  ELSE NULL END
SET child.parent_id=parent.id,child.updated_at=UTC_TIMESTAMP()
WHERE child.menu_key BETWEEN '21-purchasing-supply' AND '50-release-health';

INSERT INTO schema_migrations(version) VALUES('0006_backend_driven_menu') ON DUPLICATE KEY UPDATE version=VALUES(version);


CREATE TABLE IF NOT EXISTS organizations (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  code VARCHAR(100) NOT NULL,
  name VARCHAR(190) NOT NULL,
  organization_type VARCHAR(40) NOT NULL DEFAULT 'company',
  national_id VARCHAR(80) NULL,
  registration_no VARCHAR(80) NULL,
  economic_code VARCHAR(80) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_organizations_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  UNIQUE KEY uq_organizations_tenant_code(tenant_id,code),
  INDEX idx_organizations_tenant_status(tenant_id,status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS organization_entities (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  organization_id CHAR(36) NULL,
  parent_id CHAR(36) NULL,
  entity_type VARCHAR(30) NOT NULL,
  code VARCHAR(80) NOT NULL,
  name VARCHAR(200) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  address VARCHAR(500) NULL,
  phone VARCHAR(40) NULL,
  manager_name VARCHAR(190) NULL,
  metadata JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_org_entities_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_org_entities_organization FOREIGN KEY(organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_org_entities_parent FOREIGN KEY(parent_id) REFERENCES organization_entities(id) ON DELETE RESTRICT,
  CONSTRAINT chk_org_entities_type CHECK(entity_type IN ('holding','company','branch','unit','department')),
  INDEX idx_org_entities_tenant_parent(tenant_id,parent_id),
  INDEX idx_org_entities_tenant_type(tenant_id,entity_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS organization_centers (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  organization_id CHAR(36) NULL,
  center_type VARCHAR(20) NOT NULL,
  code VARCHAR(80) NOT NULL,
  name VARCHAR(200) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  parent_id CHAR(36) NULL,
  metadata JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_org_centers_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_org_centers_organization FOREIGN KEY(organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_org_centers_parent FOREIGN KEY(parent_id) REFERENCES organization_centers(id) ON DELETE RESTRICT,
  CONSTRAINT chk_org_centers_type CHECK(center_type IN ('cost','revenue','profit')),
  UNIQUE KEY uq_org_centers_tenant_type_code(tenant_id,center_type,code),
  INDEX idx_org_centers_tenant_parent(tenant_id,parent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS organization_ownership (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  owner_entity_id CHAR(36) NOT NULL,
  owned_entity_id CHAR(36) NOT NULL,
  ownership_percent DECIMAL(7,4) NOT NULL,
  ownership_type VARCHAR(20) NOT NULL DEFAULT 'direct',
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_org_ownership_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_org_ownership_owner FOREIGN KEY(owner_entity_id) REFERENCES organization_entities(id) ON DELETE CASCADE,
  CONSTRAINT fk_org_ownership_owned FOREIGN KEY(owned_entity_id) REFERENCES organization_entities(id) ON DELETE CASCADE,
  CONSTRAINT chk_org_ownership_percent CHECK(ownership_percent>=0 AND ownership_percent<=100),
  UNIQUE KEY uq_org_ownership_pair(tenant_id,owner_entity_id,owned_entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS organization_settings (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  organization_id CHAR(36) NULL,
  setting_key VARCHAR(120) NOT NULL,
  setting_value JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_org_settings_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_org_settings_organization FOREIGN KEY(organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  UNIQUE KEY uq_org_settings(tenant_id,organization_id,setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migrations(version) VALUES('0007_organization_management') ON DUPLICATE KEY UPDATE version=VALUES(version);


CREATE TABLE IF NOT EXISTS accounting_books (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  code VARCHAR(80) NOT NULL,
  title VARCHAR(190) NOT NULL,
  book_mode VARCHAR(20) NOT NULL DEFAULT 'hybrid',
  currency VARCHAR(8) NOT NULL DEFAULT 'IRR',
  fiscal_year INT NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_accounting_books_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT chk_accounting_books_mode CHECK(book_mode IN ('official','internal','hybrid')),
  UNIQUE KEY uq_accounting_books_tenant_code(tenant_id,code),
  INDEX idx_accounting_books_tenant_status(tenant_id,status,is_default)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ledger_accounts (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  code VARCHAR(100) NOT NULL,
  name VARCHAR(190) NOT NULL,
  account_type VARCHAR(40) NOT NULL DEFAULT 'general',
  account_mode VARCHAR(20) NOT NULL DEFAULT 'hybrid',
  book_id CHAR(36) NULL,
  external_code VARCHAR(100) NULL,
  parent_id CHAR(36) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  account_level INT NULL,
  account_nature VARCHAR(30) NULL,
  normal_balance VARCHAR(10) NULL,
  is_postable TINYINT(1) NOT NULL DEFAULT 1,
  is_control_account TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  description TEXT NOT NULL,
  analytic_required TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ledger_accounts_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_ledger_accounts_book FOREIGN KEY(book_id) REFERENCES accounting_books(id) ON DELETE SET NULL,
  CONSTRAINT fk_ledger_accounts_parent FOREIGN KEY(parent_id) REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
  CONSTRAINT chk_ledger_accounts_mode CHECK(account_mode IN ('official','internal','hybrid')),
  UNIQUE KEY uq_ledger_accounts_tenant_code(tenant_id,code),
  INDEX idx_ledger_accounts_book(tenant_id,book_id,account_mode),
  INDEX idx_ledger_accounts_parent(tenant_id,parent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accounting_fiscal_periods (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  book_id CHAR(36) NOT NULL,
  code VARCHAR(80) NOT NULL,
  title VARCHAR(190) NOT NULL,
  starts_on DATE NOT NULL,
  ends_on DATE NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  closed_at DATETIME NULL,
  closed_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_accounting_periods_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_accounting_periods_book FOREIGN KEY(book_id) REFERENCES accounting_books(id) ON DELETE RESTRICT,
  CONSTRAINT fk_accounting_periods_closed_by FOREIGN KEY(closed_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_accounting_periods_status CHECK(status IN ('open','closed','locked')),
  CONSTRAINT chk_accounting_periods_dates CHECK(ends_on>=starts_on),
  UNIQUE KEY uq_accounting_periods_tenant_book_code(tenant_id,book_id,code),
  INDEX idx_accounting_periods_lookup(tenant_id,book_id,status,starts_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accounting_cost_centers (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  code VARCHAR(80) NOT NULL,
  title VARCHAR(190) NOT NULL,
  parent_id CHAR(36) NULL,
  center_type VARCHAR(20) NOT NULL DEFAULT 'cost',
  manager_user_id CHAR(36) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_accounting_cost_centers_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_accounting_cost_centers_parent FOREIGN KEY(parent_id) REFERENCES accounting_cost_centers(id) ON DELETE RESTRICT,
  CONSTRAINT fk_accounting_cost_centers_manager FOREIGN KEY(manager_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_accounting_cost_centers_type CHECK(center_type IN ('cost','revenue','profit')),
  CONSTRAINT chk_accounting_cost_centers_status CHECK(status IN ('active','inactive')),
  UNIQUE KEY uq_accounting_cost_centers_tenant_code(tenant_id,code),
  INDEX idx_accounting_cost_centers_parent(tenant_id,parent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accounting_documents (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  book_id CHAR(36) NOT NULL,
  period_id CHAR(36) NULL,
  document_no VARCHAR(100) NOT NULL,
  document_date DATE NOT NULL,
  document_type VARCHAR(40) NOT NULL DEFAULT 'journal',
  description TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  source_type VARCHAR(80) NOT NULL DEFAULT 'manual',
  source_id VARCHAR(120) NULL,
  source_module VARCHAR(80) NOT NULL DEFAULT 'manual',
  source_document_id CHAR(36) NULL,
  is_automatic TINYINT(1) NOT NULL DEFAULT 0,
  reversal_of_id CHAR(36) NULL,
  created_by CHAR(36) NULL,
  approved_by CHAR(36) NULL,
  posted_by CHAR(36) NULL,
  posted_at DATETIME NULL,
  posting_message TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_accounting_documents_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_accounting_documents_book FOREIGN KEY(book_id) REFERENCES accounting_books(id) ON DELETE RESTRICT,
  CONSTRAINT fk_accounting_documents_period FOREIGN KEY(period_id) REFERENCES accounting_fiscal_periods(id) ON DELETE RESTRICT,
  CONSTRAINT fk_accounting_documents_reversal FOREIGN KEY(reversal_of_id) REFERENCES accounting_documents(id) ON DELETE SET NULL,
  CONSTRAINT fk_accounting_documents_created_by FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_accounting_documents_approved_by FOREIGN KEY(approved_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_accounting_documents_posted_by FOREIGN KEY(posted_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_accounting_documents_status CHECK(status IN ('draft','submitted','approved','posted','void')),
  UNIQUE KEY uq_accounting_documents_tenant_book_no(tenant_id,book_id,document_no),
  INDEX idx_accounting_documents_period(tenant_id,period_id,status,document_date),
  INDEX idx_accounting_documents_source(tenant_id,source_module,source_document_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accounting_document_lines (
  id CHAR(36) NOT NULL PRIMARY KEY,
  document_id CHAR(36) NOT NULL,
  line_no INT NOT NULL,
  account_id CHAR(36) NOT NULL,
  cost_center_id CHAR(36) NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  debit DECIMAL(20,2) NOT NULL DEFAULT 0,
  credit DECIMAL(20,2) NOT NULL DEFAULT 0,
  dimensions JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_accounting_document_lines_document FOREIGN KEY(document_id) REFERENCES accounting_documents(id) ON DELETE CASCADE,
  CONSTRAINT fk_accounting_document_lines_account FOREIGN KEY(account_id) REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
  CONSTRAINT fk_accounting_document_lines_center FOREIGN KEY(cost_center_id) REFERENCES accounting_cost_centers(id) ON DELETE SET NULL,
  CONSTRAINT chk_accounting_document_lines_debit CHECK(debit>=0),
  CONSTRAINT chk_accounting_document_lines_credit CHECK(credit>=0),
  CONSTRAINT chk_accounting_document_lines_side CHECK((debit>0 AND credit=0) OR (credit>0 AND debit=0)),
  UNIQUE KEY uq_accounting_document_lines_no(document_id,line_no),
  INDEX idx_accounting_document_lines_account(account_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accounting_finance_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(120) NULL,
  action VARCHAR(80) NOT NULL,
  actor_user_id CHAR(36) NULL,
  before_data JSON NULL,
  after_data JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_accounting_audit_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_accounting_audit_actor FOREIGN KEY(actor_user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_accounting_audit_lookup(tenant_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO identity_permissions(permission_key,title,module_key,action,description) VALUES
('accounting-finance.read','مشاهده حسابداری و مالی','08-accounting-finance','read','مشاهده دفاتر، حساب‌ها، اسناد و گزارش‌ها'),
('accounting-finance.write','مدیریت حسابداری و مالی','08-accounting-finance','write','مدیریت حساب‌ها، دوره‌ها و اسناد مالی')
ON DUPLICATE KEY UPDATE title=VALUES(title),module_key=VALUES(module_key),action=VALUES(action),description=VALUES(description),is_active=1;

INSERT INTO identity_role_permissions(role_key,permission_key,granted)
SELECT r.role_key,p.permission_key,1
FROM identity_roles r
JOIN identity_permissions p ON p.permission_key='accounting-finance.read'
WHERE r.role_key IN ('admin','manager','viewer')
ON DUPLICATE KEY UPDATE granted=1;

INSERT INTO identity_role_permissions(role_key,permission_key,granted)
SELECT r.role_key,p.permission_key,1
FROM identity_roles r
JOIN identity_permissions p ON p.permission_key='accounting-finance.write'
WHERE r.role_key IN ('admin','manager')
ON DUPLICATE KEY UPDATE granted=1;

INSERT INTO schema_migrations(version) VALUES('0008_accounting_finance_core') ON DUPLICATE KEY UPDATE version=VALUES(version);


CREATE TABLE IF NOT EXISTS security_policies (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  policy_key VARCHAR(120) NOT NULL,
  title VARCHAR(190) NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  config JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_security_policies_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  UNIQUE KEY uq_security_policies_tenant_key(tenant_id,policy_key),
  INDEX idx_security_policies_enabled(tenant_id,enabled)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO identity_permissions(permission_key,title,module_key,action,description) VALUES
('users:manage','مدیریت امنیت کاربران','17-security','manage','مدیریت کاربران، نشست‌ها و سیاست‌های امنیتی')
ON DUPLICATE KEY UPDATE title=VALUES(title),module_key=VALUES(module_key),action=VALUES(action),description=VALUES(description),is_active=1;

INSERT INTO identity_role_permissions(role_key,permission_key,granted)
SELECT role_key,'users:manage',1 FROM identity_roles WHERE role_key IN ('admin','manager')
ON DUPLICATE KEY UPDATE granted=1;

INSERT INTO schema_migrations(version) VALUES('0009_security_management') ON DUPLICATE KEY UPDATE version=VALUES(version);


CREATE TABLE IF NOT EXISTS master_data_sets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  data_key VARCHAR(80) NOT NULL,
  title VARCHAR(190) NOT NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  is_system TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_master_data_sets_key(data_key),
  INDEX idx_master_data_sets_active(is_active,title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS master_data_codes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  namespace VARCHAR(100) NOT NULL,
  code VARCHAR(100) NOT NULL,
  title VARCHAR(190) NOT NULL,
  value JSON NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_master_data_codes_namespace_code(namespace,code),
  INDEX idx_master_data_codes_active(namespace,is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS master_units (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  unit_key VARCHAR(80) NOT NULL,
  title VARCHAR(190) NOT NULL,
  symbol VARCHAR(40) NULL,
  unit_type VARCHAR(80) NOT NULL,
  factor DECIMAL(20,8) NOT NULL DEFAULT 1,
  base_unit_key VARCHAR(80) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_master_units_key(unit_key),
  INDEX idx_master_units_type(unit_type,is_active,title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS master_data_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  data_set_id BIGINT UNSIGNED NOT NULL,
  item_key VARCHAR(80) NOT NULL,
  title VARCHAR(190) NOT NULL,
  code VARCHAR(100) NULL,
  parent_id BIGINT UNSIGNED NULL,
  sort_order INT NOT NULL DEFAULT 0,
  metadata JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_master_data_items_set FOREIGN KEY(data_set_id) REFERENCES master_data_sets(id) ON DELETE CASCADE,
  CONSTRAINT fk_master_data_items_parent FOREIGN KEY(parent_id) REFERENCES master_data_items(id) ON DELETE RESTRICT,
  UNIQUE KEY uq_master_data_items_set_key(data_set_id,item_key),
  INDEX idx_master_data_items_set_sort(data_set_id,is_active,sort_order,title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS master_data_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  entity_type VARCHAR(40) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  action VARCHAR(40) NOT NULL,
  actor_user_id CHAR(36) NULL,
  before_data JSON NULL,
  after_data JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_master_data_audit_actor FOREIGN KEY(actor_user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_master_data_audit_lookup(entity_type,entity_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO identity_permissions(permission_key,title,module_key,action,description) VALUES
('master-data.read','مشاهده داده‌های پایه','05-master-data','read','مشاهده مجموعه‌ها، کدها، واحدها و آیتم‌های مرجع'),
('master-data.write','مدیریت داده‌های پایه','05-master-data','write','ایجاد و ویرایش مجموعه‌ها، کدها، واحدها و آیتم‌های مرجع')
ON DUPLICATE KEY UPDATE title=VALUES(title),module_key=VALUES(module_key),action=VALUES(action),description=VALUES(description),is_active=1;

INSERT INTO identity_role_permissions(role_key,permission_key,granted)
SELECT r.role_key,p.permission_key,1 FROM identity_roles r
JOIN identity_permissions p ON p.permission_key='master-data.read'
WHERE r.role_key IN ('admin','manager','viewer')
ON DUPLICATE KEY UPDATE granted=1;

INSERT INTO identity_role_permissions(role_key,permission_key,granted)
SELECT r.role_key,p.permission_key,1 FROM identity_roles r
JOIN identity_permissions p ON p.permission_key='master-data.write'
WHERE r.role_key IN ('admin','manager')
ON DUPLICATE KEY UPDATE granted=1;

INSERT INTO schema_migrations(version) VALUES('0010_master_data_core') ON DUPLICATE KEY UPDATE version=VALUES(version);


CREATE TABLE IF NOT EXISTS crm_customers (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  customer_no VARCHAR(100) NOT NULL,
  customer_type VARCHAR(30) NOT NULL DEFAULT 'individual',
  full_name VARCHAR(190) NOT NULL,
  national_id VARCHAR(80) NULL,
  mobile VARCHAR(40) NULL,
  email VARCHAR(190) NULL,
  birth_date DATE NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  notes TEXT NOT NULL,
  created_by CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_crm_customers_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_crm_customers_created_by FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_crm_customers_status CHECK(status IN ('active','inactive','blocked','prospect')),
  UNIQUE KEY uq_crm_customers_tenant_no(tenant_id,customer_no),
  UNIQUE KEY uq_crm_customers_tenant_national(tenant_id,national_id),
  INDEX idx_crm_customers_tenant_status(tenant_id,status),
  INDEX idx_crm_customers_tenant_name(tenant_id,full_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_customer_identities (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id CHAR(36) NOT NULL,
  document_type VARCHAR(80) NOT NULL,
  document_number VARCHAR(120) NULL,
  first_name VARCHAR(120) NULL,
  last_name VARCHAR(120) NULL,
  father_name VARCHAR(120) NULL,
  gender VARCHAR(30) NULL,
  birth_place VARCHAR(190) NULL,
  address VARCHAR(500) NULL,
  postal_code VARCHAR(30) NULL,
  metadata JSON NOT NULL,
  verified_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_crm_customer_identities_customer FOREIGN KEY(customer_id) REFERENCES crm_customers(id) ON DELETE CASCADE,
  INDEX idx_crm_customer_identities_customer(customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_customer_interactions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  customer_id CHAR(36) NOT NULL,
  channel VARCHAR(80) NOT NULL,
  subject VARCHAR(190) NOT NULL,
  body TEXT NOT NULL,
  occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actor_user_id CHAR(36) NULL,
  metadata JSON NOT NULL,
  CONSTRAINT fk_crm_interactions_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_crm_interactions_customer FOREIGN KEY(customer_id) REFERENCES crm_customers(id) ON DELETE CASCADE,
  CONSTRAINT fk_crm_interactions_actor FOREIGN KEY(actor_user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_crm_interactions_customer(customer_id,occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_customer_purchases (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  customer_id CHAR(36) NOT NULL,
  external_ref VARCHAR(120) NULL,
  description VARCHAR(500) NOT NULL,
  amount DECIMAL(20,2) NOT NULL DEFAULT 0,
  status VARCHAR(30) NOT NULL DEFAULT 'completed',
  purchased_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  metadata JSON NOT NULL,
  CONSTRAINT fk_crm_purchases_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_crm_purchases_customer FOREIGN KEY(customer_id) REFERENCES crm_customers(id) ON DELETE CASCADE,
  INDEX idx_crm_purchases_customer(customer_id,purchased_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_customer_financial_snapshots (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  customer_id CHAR(36) NOT NULL,
  receivable DECIMAL(20,2) NOT NULL DEFAULT 0,
  payable DECIMAL(20,2) NOT NULL DEFAULT 0,
  credit_limit DECIMAL(20,2) NOT NULL DEFAULT 0,
  credit_used DECIMAL(20,2) NOT NULL DEFAULT 0,
  snapshot_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_crm_financial_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_crm_financial_customer FOREIGN KEY(customer_id) REFERENCES crm_customers(id) ON DELETE CASCADE,
  INDEX idx_crm_financial_customer(customer_id,snapshot_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_customer_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tenant_id CHAR(36) NOT NULL,
  customer_id CHAR(36) NULL,
  action VARCHAR(80) NOT NULL,
  actor_user_id CHAR(36) NULL,
  before_data JSON NULL,
  after_data JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_crm_audit_tenant FOREIGN KEY(tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_crm_audit_customer FOREIGN KEY(customer_id) REFERENCES crm_customers(id) ON DELETE SET NULL,
  CONSTRAINT fk_crm_audit_actor FOREIGN KEY(actor_user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_crm_audit_customer(customer_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO identity_permissions(permission_key,title,module_key,action,description) VALUES
('customer-360.read','مشاهده پرونده مشتری','04-customer-360','read','مشاهده پرونده، تعاملات و سوابق مشتری'),
('customer-360.write','مدیریت پرونده مشتری','04-customer-360','write','ثبت و ویرایش مشتری، هویت، تعامل و سوابق')
ON DUPLICATE KEY UPDATE title=VALUES(title),module_key=VALUES(module_key),action=VALUES(action),description=VALUES(description),is_active=1;

INSERT INTO identity_role_permissions(role_key,permission_key,granted)
SELECT r.role_key,p.permission_key,1 FROM identity_roles r
JOIN identity_permissions p ON p.permission_key='customer-360.read'
WHERE r.role_key IN ('admin','manager','viewer')
ON DUPLICATE KEY UPDATE granted=1;

INSERT INTO identity_role_permissions(role_key,permission_key,granted)
SELECT r.role_key,p.permission_key,1 FROM identity_roles r
JOIN identity_permissions p ON p.permission_key='customer-360.write'
WHERE r.role_key IN ('admin','manager')
ON DUPLICATE KEY UPDATE granted=1;

INSERT INTO schema_migrations(version) VALUES('0011_customer_360') ON DUPLICATE KEY UPDATE version=VALUES(version);
