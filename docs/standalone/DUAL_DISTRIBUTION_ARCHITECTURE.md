# Sookar dual standalone distribution architecture

Status: accepted as the implementation target; packages are not yet releasable.

## Release generation 2 (2.0.0)

Both distributions are a clean, independent generation-two product release. Version 1.2 is not an installation prerequisite, runtime dependency, database prerequisite, or required upgrade source. A fresh installation must work on an empty target. Importing data from an older installation is an optional, separately guarded migration path only. The canonical release version is stored in `deployments/standalone/VERSION`; see `docs/standalone/RELEASE_VERSIONING.md`.

## User-facing deliverables

The product will have two independently installable distributions. They share product behavior and release identity, but not a runtime or database driver.

1. `sookar-node-postgres.zip`: Node.js 22, Next.js standalone web runtime, Express API, PostgreSQL 16, migration runner, environment template, Docker Compose for VPS, and a cPanel Node.js deployment guide for hosts that explicitly provide Node.js and PostgreSQL.
2. `sookar-php-mysql.zip`: PHP 8.2+ application/API, MySQL 8 or compatible MariaDB schema, PHP installer, phpMyAdmin-importable SQL, and Apache/cPanel shared-hosting support. This is a separate PHP implementation, not a wrapper around the Node API.

Both packages must support domain configuration at installation time, HTTPS-aware cookies, admin bootstrap, safe database initialization, migration tracking, health checks, and installer lock/removal after success.

## Verified source constraints

The current application is not PHP-compatible as-is:

- The API package is TypeScript/Node and imports `pg` directly.
- The API source tree contains 81 TypeScript source files.
- The database directory contains 183 PostgreSQL migration files on the reviewed captcha-fix branch.
- The current web app is Next.js 16.3.4 configured with `output: "standalone"`; it requires a Node runtime and is not a PHP shared-hosting app.
- Existing SQL uses PostgreSQL-specific types and syntax including `timestamptz`, `inet`, `to_timestamp`, positional parameters (`$1`), and PostgreSQL conflict/transaction semantics.

Therefore, merely putting the existing project into a ZIP, changing the installer extension to PHP, or exporting the PostgreSQL schema as SQL would not produce a working PHP/MySQL installation.

## Node/PostgreSQL package requirements

- Build the API and Next.js standalone output from one pinned commit.
- Include all runtime files, public/static assets, compiled API output, migration SQL, and a production Compose file.
- Never include `.env`, production secrets, development databases, or user data.
- Installer must validate Docker/Compose or documented cPanel Node/PostgreSQL prerequisites before changing anything.
- Generate a unique production secret; require explicit administrator credentials; do not ship defaults.
- Back up existing data before upgrades; migrations are ledgered and must be transactional where supported.
- Health-check web, API, and database before reporting success.
- Provide uninstall/rollback instructions that preserve uploaded media and database backups unless the operator explicitly chooses deletion.

## PHP/MySQL package requirements

This package requires a real port, not a database-driver swap:

- Implement PHP API endpoints corresponding to the existing API contracts and authorization rules.
- Port all required domain services, validation, OTP, CAPTCHA, CSRF, session, permissions, audit, payment callback, and tenant-resolution behavior.
- Convert every PostgreSQL migration into ordered MySQL/MariaDB migrations and verify constraints, indexes, transaction behavior, JSON handling, and decimal precision.
- Implement a static-compatible web delivery path for shared hosting, with PHP serving the API and application shell. No Node process may be required at runtime.
- Keep server-side financial calculations, access control, and payment verification on the server.
- Provide an importable `database/install.sql` generated from the same migration source and a versioned migration runner for future upgrades.
- Test on Apache/cPanel-style PHP-FPM and MySQL/MariaDB, including rewrite rules, file permissions, upload limits, cron, mail, and HTTPS.

## Release gate

Neither package may be labeled production-ready until its own clean-install test, upgrade test, rollback test, security checks, and smoke tests pass. A ZIP containing only installer scaffolding is not a product release.
