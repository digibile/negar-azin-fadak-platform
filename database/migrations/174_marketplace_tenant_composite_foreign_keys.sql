begin;

-- Composite keys make tenant ownership part of every order/payment relationship.
-- The original single-column foreign keys remain as additional referential guards.

create unique index if not exists marketplace_orders_tenant_id_id_uq
  on marketplace_orders(tenant_id,id);

create unique index if not exists marketplace_payments_tenant_order_id_uq
  on marketplace_payments(tenant_id,order_id,id);

do $migration$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='marketplace_payments'::regclass
      and conname='marketplace_payments_tenant_order_fk'
  ) then
    alter table marketplace_payments
      add constraint marketplace_payments_tenant_order_fk
      foreign key(tenant_id,order_id)
      references marketplace_orders(tenant_id,id)
      on delete cascade not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid='marketplace_order_returns'::regclass
      and conname='marketplace_order_returns_tenant_order_fk'
  ) then
    alter table marketplace_order_returns
      add constraint marketplace_order_returns_tenant_order_fk
      foreign key(tenant_id,order_id)
      references marketplace_orders(tenant_id,id)
      on delete restrict not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid='marketplace_refunds'::regclass
      and conname='marketplace_refunds_tenant_order_fk'
  ) then
    alter table marketplace_refunds
      add constraint marketplace_refunds_tenant_order_fk
      foreign key(tenant_id,order_id)
      references marketplace_orders(tenant_id,id)
      on delete restrict not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid='marketplace_refunds'::regclass
      and conname='marketplace_refunds_tenant_order_payment_fk'
  ) then
    alter table marketplace_refunds
      add constraint marketplace_refunds_tenant_order_payment_fk
      foreign key(tenant_id,order_id,payment_id)
      references marketplace_payments(tenant_id,order_id,id)
      on delete restrict not valid;
  end if;
end;
$migration$;

-- Validate existing rows before the migration is marked complete. Any legacy
-- cross-tenant or cross-order link fails the migration instead of being hidden.
alter table marketplace_payments
  validate constraint marketplace_payments_tenant_order_fk;
alter table marketplace_order_returns
  validate constraint marketplace_order_returns_tenant_order_fk;
alter table marketplace_refunds
  validate constraint marketplace_refunds_tenant_order_fk;
alter table marketplace_refunds
  validate constraint marketplace_refunds_tenant_order_payment_fk;

commit;
