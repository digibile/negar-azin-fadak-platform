begin;

-- Composite parent keys let PostgreSQL enforce tenant ownership across the
-- complete catalog/order graph, not merely inside API request handlers.
create unique index if not exists companies_tenant_id_id_uq on companies(tenant_id,id);
create unique index if not exists brands_tenant_id_id_uq on brands(tenant_id,id);
create unique index if not exists branches_tenant_id_id_uq on branches(tenant_id,id);
create unique index if not exists stores_tenant_id_id_uq on stores(tenant_id,id);
create unique index if not exists products_tenant_id_id_uq on products(tenant_id,id);

do $migration$
begin
  if not exists (select 1 from pg_constraint where conrelid='brands'::regclass and conname='brands_tenant_company_fk') then
    alter table brands add constraint brands_tenant_company_fk
      foreign key(tenant_id,company_id) references companies(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='branches'::regclass and conname='branches_tenant_company_fk') then
    alter table branches add constraint branches_tenant_company_fk
      foreign key(tenant_id,company_id) references companies(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='branches'::regclass and conname='branches_tenant_brand_fk') then
    alter table branches add constraint branches_tenant_brand_fk
      foreign key(tenant_id,brand_id) references brands(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='stores'::regclass and conname='stores_tenant_seller_fk') then
    alter table stores add constraint stores_tenant_seller_fk
      foreign key(tenant_id,seller_id) references sellers(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='stores'::regclass and conname='stores_tenant_brand_fk') then
    alter table stores add constraint stores_tenant_brand_fk
      foreign key(tenant_id,brand_id) references brands(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='stores'::regclass and conname='stores_tenant_branch_fk') then
    alter table stores add constraint stores_tenant_branch_fk
      foreign key(tenant_id,branch_id) references branches(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='products'::regclass and conname='products_tenant_seller_fk') then
    alter table products add constraint products_tenant_seller_fk
      foreign key(tenant_id,seller_id) references sellers(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='products'::regclass and conname='products_tenant_store_fk') then
    alter table products add constraint products_tenant_store_fk
      foreign key(tenant_id,store_id) references stores(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='products'::regclass and conname='products_tenant_brand_fk') then
    alter table products add constraint products_tenant_brand_fk
      foreign key(tenant_id,brand_id) references brands(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='product_inventory'::regclass and conname='product_inventory_tenant_product_fk') then
    alter table product_inventory add constraint product_inventory_tenant_product_fk
      foreign key(tenant_id,product_id) references products(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='product_inventory'::regclass and conname='product_inventory_tenant_store_fk') then
    alter table product_inventory add constraint product_inventory_tenant_store_fk
      foreign key(tenant_id,store_id) references stores(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='marketplace_orders'::regclass and conname='marketplace_orders_tenant_store_fk') then
    alter table marketplace_orders add constraint marketplace_orders_tenant_store_fk
      foreign key(tenant_id,store_id) references stores(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='marketplace_orders'::regclass and conname='marketplace_orders_tenant_seller_fk') then
    alter table marketplace_orders add constraint marketplace_orders_tenant_seller_fk
      foreign key(tenant_id,seller_id) references sellers(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='seller_settlements'::regclass and conname='seller_settlements_tenant_seller_fk') then
    alter table seller_settlements add constraint seller_settlements_tenant_seller_fk
      foreign key(tenant_id,seller_id) references sellers(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
end;
$migration$;

alter table brands validate constraint brands_tenant_company_fk;
alter table branches validate constraint branches_tenant_company_fk;
alter table branches validate constraint branches_tenant_brand_fk;
alter table stores validate constraint stores_tenant_seller_fk;
alter table stores validate constraint stores_tenant_brand_fk;
alter table stores validate constraint stores_tenant_branch_fk;
alter table products validate constraint products_tenant_seller_fk;
alter table products validate constraint products_tenant_store_fk;
alter table products validate constraint products_tenant_brand_fk;
alter table product_inventory validate constraint product_inventory_tenant_product_fk;
alter table product_inventory validate constraint product_inventory_tenant_store_fk;
alter table marketplace_orders validate constraint marketplace_orders_tenant_store_fk;
alter table marketplace_orders validate constraint marketplace_orders_tenant_seller_fk;
alter table seller_settlements validate constraint seller_settlements_tenant_seller_fk;

commit;
