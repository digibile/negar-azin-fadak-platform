SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(190) PRIMARY KEY,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(190) NOT NULL,
  role VARCHAR(80) NOT NULL DEFAULT 'user',
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_status_role(status,role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS security_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_hash CHAR(64) NOT NULL UNIQUE,
  user_id BIGINT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL,
  last_seen_at DATETIME NULL,
  CONSTRAINT fk_security_sessions_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_security_sessions_user(user_id,expires_at)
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
