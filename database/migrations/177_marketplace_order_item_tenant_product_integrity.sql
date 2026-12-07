begin;

-- A product reference on an order item must belong to the same tenant as
-- the order. The existing trigger from migration 176 derives tenant_id
-- from the parent order before these constraints are checked.
create unique index if not exists products_tenant_id_id_uq
  on products(tenant_id,id);

do $migration$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='marketplace_order_items'::regclass
      and conname='marketplace_order_items_tenant_product_fk'
  ) then
    alter table marketplace_order_items
      add constraint marketplace_order_items_tenant_product_fk
      foreign key(tenant_id,product_id)
      references products(tenant_id,id)
      on delete restrict not valid;
  end if;
end;
$migration$;

alter table marketplace_order_items
  validate constraint marketplace_order_items_tenant_product_fk;

commit;
