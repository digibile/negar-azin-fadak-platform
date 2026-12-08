# Sookar standalone distributions implementation checklist

## Distribution A: Node.js + PostgreSQL

- [ ] Pin release commit and lockfile.
- [ ] Build API and Next.js standalone output in CI.
- [ ] Assemble self-contained release directory with migrations and static assets.
- [ ] Add VPS Docker Compose install/upgrade/rollback scripts.
- [ ] Add cPanel Node.js + PostgreSQL prerequisite checker and guide.
- [ ] Implement web installer or secure CLI installer with generated secrets.
- [ ] Add database backup, migration ledger, health checks, and rollback.
- [ ] Produce ZIP and SHA-256 checksum as GitHub Actions artifacts.
- [ ] Verify clean install on a fresh Linux host and on a supported cPanel Node.js host.

## Distribution B: PHP + MySQL

- [ ] Inventory every API route, middleware, service, and external integration.
- [ ] Define language-neutral API contracts and shared acceptance fixtures.
- [ ] Implement PHP 8.2+ API and domain services.
- [ ] Port authentication, CAPTCHA, OTP, CSRF, session, RBAC, tenancy, audit, and rate limits.
- [ ] Convert and validate all schema migrations for MySQL 8/MariaDB.
- [ ] Implement PHP static application delivery for shared hosting.
- [ ] Add `install.php`, environment/config wizard, and secure installer lock.
- [ ] Generate phpMyAdmin-importable `install.sql` and versioned upgrade migrations.
- [ ] Add backup/restore, health checks, and safe upgrade/rollback.
- [ ] Test fresh install and upgrade on Apache/PHP-FPM + MySQL/MariaDB shared hosting.
- [ ] Compare API contract fixtures and critical workflows against Distribution A.

## Shared release acceptance

- [ ] Same product capabilities and authorization rules; no fake or placeholder business operations.
- [ ] Domain can be changed without rebuilding the package.
- [ ] No embedded production credentials or secrets.
- [ ] Installation is idempotent and cannot be re-run after lock without an explicit recovery procedure.
- [ ] Every release includes version, commit SHA, compatibility matrix, install guide, and checksum.
- [ ] Do not call either package production-ready until all its checks pass.
