-- Versioned, reviewed ZIP updates. The ZIP is only a transport envelope; deployment still
-- builds an immutable release from the exact source commit and uses the existing rollback path.
create table if not exists platform_update_packages (
  id uuid primary key,
  version text not null unique,
  package_name text not null,
  source_commit char(40) not null,
  base_commit char(40) not null,
  description text not null default '',
  release_notes jsonb not null default '[]'::jsonb,
  file_manifest jsonb not null,
  migration_files text[] not null default '{}',
  sha256 char(64) not null,
  size_bytes bigint not null check (size_bytes > 0),
  file_count integer not null check (file_count > 0),
  status text not null default 'uploaded'
    check (status in ('uploaded','installing','applied','failed')),
  uploaded_by uuid references users(id) on delete set null,
  uploaded_at timestamptz not null default now(),
  install_requested_at timestamptz,
  completed_at timestamptz,
  failure_reason text
);
create index if not exists idx_platform_update_packages_status
  on platform_update_packages(status, uploaded_at desc);
create index if not exists idx_platform_update_packages_source
  on platform_update_packages(source_commit, uploaded_at desc);

create table if not exists platform_update_package_tokens (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references platform_update_packages(id) on delete cascade,
  token_hash char(64) not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_platform_update_package_tokens_expiry
  on platform_update_package_tokens(expires_at)
  where consumed_at is null;

alter table platform_update_packages
  add column if not exists deploy_to_digibile boolean not null default false;
