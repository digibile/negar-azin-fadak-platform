begin;

-- A product or order may reference a store in the same tenant but still name
-- a different seller. Enforce the store's actual seller as part of the FK.
create unique index if not exists stores_tenant_seller_id_id_uq
  on stores(tenant_id,seller_id,id);

do $migration$
begin
  if not exists (select 1 from pg_constraint where conrelid='products'::regclass and conname='products_tenant_store_seller_fk') then
    alter table products add constraint products_tenant_store_seller_fk
      foreign key(tenant_id,seller_id,store_id)
      references stores(tenant_id,seller_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='marketplace_orders'::regclass and conname='marketplace_orders_tenant_store_seller_fk') then
    alter table marketplace_orders add constraint marketplace_orders_tenant_store_seller_fk
      foreign key(tenant_id,seller_id,store_id)
      references stores(tenant_id,seller_id,id)
      deferrable initially deferred not valid;
  end if;
end;
$migration$;

alter table products validate constraint products_tenant_store_seller_fk;
alter table marketplace_orders validate constraint marketplace_orders_tenant_store_seller_fk;

commit;
