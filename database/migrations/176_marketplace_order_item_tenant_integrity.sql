begin;

alter table marketplace_order_items
  add column if not exists tenant_id uuid;

-- Backfill ownership from the authoritative parent order.
update marketplace_order_items oi
set tenant_id=o.tenant_id
from marketplace_orders o
where o.id=oi.order_id
  and oi.tenant_id is distinct from o.tenant_id;

do $migration$
begin
  if exists (
    select 1
    from marketplace_order_items oi
    left join marketplace_orders o on o.id=oi.order_id
    where o.id is null or oi.tenant_id is null or oi.tenant_id<>o.tenant_id
  ) then
    raise exception 'marketplace_order_items contains orphaned or cross-tenant order links';
  end if;
end;
$migration$;

alter table marketplace_order_items
  alter column tenant_id set not null;

create unique index if not exists marketplace_order_items_tenant_order_id_uq
  on marketplace_order_items(tenant_id,order_id,id);

create or replace function set_marketplace_order_item_tenant()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
declare
  parent_tenant uuid;
begin
  select o.tenant_id into parent_tenant
  from marketplace_orders o
  where o.id=new.order_id;

  if parent_tenant is null then
    raise exception 'marketplace order % does not exist', new.order_id;
  end if;

  if new.tenant_id is not null and new.tenant_id<>parent_tenant then
    raise exception 'marketplace order item tenant does not match its order';
  end if;

  new.tenant_id:=parent_tenant;
  return new;
end;
$function$;

drop trigger if exists marketplace_order_items_set_tenant on marketplace_order_items;
create trigger marketplace_order_items_set_tenant
before insert or update of order_id,tenant_id
on marketplace_order_items
for each row execute function set_marketplace_order_item_tenant();

do $migration$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='marketplace_order_items'::regclass
      and conname='marketplace_order_items_tenant_order_fk'
  ) then
    alter table marketplace_order_items
      add constraint marketplace_order_items_tenant_order_fk
      foreign key(tenant_id,order_id)
      references marketplace_orders(tenant_id,id)
      on delete cascade not valid;
  end if;
end;
$migration$;

alter table marketplace_order_items
  validate constraint marketplace_order_items_tenant_order_fk;

commit;
