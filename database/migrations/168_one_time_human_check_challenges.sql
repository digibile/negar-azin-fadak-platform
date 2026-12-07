-- 168: database-backed, one-time human-check challenges.
-- Neither the answer nor the raw nonce is persisted or exposed to the client.
create table if not exists human_check_challenges (
  nonce_hash char(64) primary key,
  answer_hash char(64) not null,
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts >= 0 and attempts <= 5),
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_human_check_challenges_expiry
  on human_check_challenges(expires_at);

create index if not exists idx_human_check_challenges_active
  on human_check_challenges(expires_at)
  where consumed_at is null;
