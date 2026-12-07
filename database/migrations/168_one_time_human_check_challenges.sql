-- 168: one-time, expiring human-check challenges with bounded failed attempts.
create table if not exists human_check_challenges (
  nonce_hash char(64) primary key,
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts >= 0 and attempts <= 5),
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_human_check_challenges_expiry
  on human_check_challenges(expires_at);
