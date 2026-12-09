-- Durable idempotency and recovery metadata for marketplace refund operations.
alter table marketplace_refunds
 add column if not exists provider_idempotency_key text,
 add column if not exists last_attempt_at timestamptz,
 add column if not exists last_error text,
 add column if not exists completed_at timestamptz;

-- A payment may have at most one in-flight refund. The existing refunded-only
-- unique index remains responsible for completed refunds.
create unique index if not exists uq_marketplace_refund_pending_payment
 on marketplace_refunds(tenant_id,payment_id) where status='pending';

-- Stable provider key survives retries and process restarts.
create unique index if not exists uq_marketplace_refund_provider_idempotency
 on marketplace_refunds(tenant_id,provider_idempotency_key)
 where provider_idempotency_key is not null;

create index if not exists idx_marketplace_refunds_recovery
 on marketplace_refunds(tenant_id,status,last_attempt_at)
 where status='pending';