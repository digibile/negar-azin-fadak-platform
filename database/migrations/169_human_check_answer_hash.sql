-- 169: keep challenge answers private and support databases that already applied migration 168.
create table if not exists human_check_challenges (
  nonce_hash char(64) primary key,
  answer_hash char(64) not null,
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts >= 0 and attempts <= 5),
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table human_check_challenges
  add column if not exists answer_hash char(64);

-- Invalidate any legacy challenges created before answer hashes existed.
update human_check_challenges
set answer_hash=repeat('0',64),
    consumed_at=coalesce(consumed_at,now())
where answer_hash is null;

alter table human_check_challenges
  alter column answer_hash set not null;

create index if not exists idx_human_check_challenges_expiry
  on human_check_challenges(expires_at);

create index if not exists idx_human_check_challenges_active
  on human_check_challenges(expires_at)
  where consumed_at is null;
