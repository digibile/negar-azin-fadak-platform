begin;

create unique index if not exists sellers_tenant_id_id_uq
  on sellers(tenant_id,id);
create unique index if not exists seller_settlements_tenant_id_id_uq
  on seller_settlements(tenant_id,id);
create unique index if not exists marketplace_refunds_tenant_order_id_id_uq
  on marketplace_refunds(tenant_id,order_id,id);

do $migration$
begin
  if not exists (select 1 from pg_constraint where conrelid='seller_settlement_items'::regclass and conname='seller_settlement_items_tenant_settlement_fk') then
    alter table seller_settlement_items
      add constraint seller_settlement_items_tenant_settlement_fk
      foreign key(tenant_id,settlement_id)
      references seller_settlements(tenant_id,id)
      on delete cascade not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='seller_settlement_items'::regclass and conname='seller_settlement_items_tenant_order_fk') then
    alter table seller_settlement_items
      add constraint seller_settlement_items_tenant_order_fk
      foreign key(tenant_id,order_id)
      references marketplace_orders(tenant_id,id)
      on delete restrict not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='marketplace_seller_recovery_claims'::regclass and conname='seller_recovery_claims_tenant_seller_fk') then
    alter table marketplace_seller_recovery_claims
      add constraint seller_recovery_claims_tenant_seller_fk
      foreign key(tenant_id,seller_id)
      references sellers(tenant_id,id)
      on delete restrict not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='marketplace_seller_recovery_claims'::regclass and conname='seller_recovery_claims_tenant_settlement_fk') then
    alter table marketplace_seller_recovery_claims
      add constraint seller_recovery_claims_tenant_settlement_fk
      foreign key(tenant_id,settlement_id)
      references seller_settlements(tenant_id,id)
      on delete restrict not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='marketplace_seller_recovery_claims'::regclass and conname='seller_recovery_claims_tenant_order_fk') then
    alter table marketplace_seller_recovery_claims
      add constraint seller_recovery_claims_tenant_order_fk
      foreign key(tenant_id,order_id)
      references marketplace_orders(tenant_id,id)
      on delete restrict not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='marketplace_seller_recovery_claims'::regclass and conname='seller_recovery_claims_tenant_order_refund_fk') then
    alter table marketplace_seller_recovery_claims
      add constraint seller_recovery_claims_tenant_order_refund_fk
      foreign key(tenant_id,order_id,refund_id)
      references marketplace_refunds(tenant_id,order_id,id)
      on delete restrict not valid;
  end if;
end;
$migration$;

alter table seller_settlement_items validate constraint seller_settlement_items_tenant_settlement_fk;
alter table seller_settlement_items validate constraint seller_settlement_items_tenant_order_fk;
alter table marketplace_seller_recovery_claims validate constraint seller_recovery_claims_tenant_seller_fk;
alter table marketplace_seller_recovery_claims validate constraint seller_recovery_claims_tenant_settlement_fk;
alter table marketplace_seller_recovery_claims validate constraint seller_recovery_claims_tenant_order_fk;
alter table marketplace_seller_recovery_claims validate constraint seller_recovery_claims_tenant_order_refund_fk;

commit;
