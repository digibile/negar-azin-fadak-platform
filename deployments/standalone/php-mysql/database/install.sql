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

