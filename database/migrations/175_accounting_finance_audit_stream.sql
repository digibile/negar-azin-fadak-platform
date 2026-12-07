begin;

-- The accounting API already writes this dedicated audit stream. Keep it
-- separate from finance_audit_events, whose binder lifecycle is document-vault
-- specific, while preserving the API's existing column contract.
create table if not exists accounting_finance_audit (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  entity_type text not null,
  entity_id uuid not null,
  action text not null,
  actor_user_id uuid references users(id) on delete set null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists accounting_finance_audit_lookup
  on accounting_finance_audit(tenant_id,entity_type,entity_id,created_at desc);

create index if not exists accounting_finance_audit_actor
  on accounting_finance_audit(tenant_id,actor_user_id,created_at desc);

commit;
