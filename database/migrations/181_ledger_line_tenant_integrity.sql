begin;

alter table ledger_lines add column if not exists tenant_id uuid;

-- Ledger entry ownership is authoritative; legacy lines are backfilled from it.
update ledger_lines l
set tenant_id=e.tenant_id
from ledger_entries e
where e.id=l.entry_id
  and l.tenant_id is distinct from e.tenant_id;

do $migration$
begin
  if exists (
    select 1
    from ledger_lines l
    left join ledger_entries e on e.id=l.entry_id
    where e.id is null or l.tenant_id is null or l.tenant_id<>e.tenant_id
  ) then
    raise exception 'ledger_lines contains orphaned or cross-tenant entry links';
  end if;
end;
$migration$;

alter table ledger_lines alter column tenant_id set not null;

create unique index if not exists ledger_accounts_tenant_id_id_uq
  on ledger_accounts(tenant_id,id);
create unique index if not exists ledger_entries_tenant_id_id_uq
  on ledger_entries(tenant_id,id);

create or replace function set_ledger_line_tenant()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
declare
  parent_tenant uuid;
begin
  select e.tenant_id into parent_tenant
  from ledger_entries e
  where e.id=new.entry_id;

  if parent_tenant is null then
    raise exception 'ledger entry % does not exist', new.entry_id;
  end if;

  if new.tenant_id is not null and new.tenant_id<>parent_tenant then
    raise exception 'ledger line tenant does not match its entry';
  end if;

  new.tenant_id:=parent_tenant;
  return new;
end;
$function$;

drop trigger if exists ledger_lines_set_tenant on ledger_lines;
create trigger ledger_lines_set_tenant
before insert or update of entry_id,tenant_id
on ledger_lines
for each row execute function set_ledger_line_tenant();

do $migration$
begin
  if not exists (select 1 from pg_constraint where conrelid='ledger_lines'::regclass and conname='ledger_lines_tenant_entry_fk') then
    alter table ledger_lines add constraint ledger_lines_tenant_entry_fk
      foreign key(tenant_id,entry_id) references ledger_entries(tenant_id,id)
      on delete cascade not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='ledger_lines'::regclass and conname='ledger_lines_tenant_account_fk') then
    alter table ledger_lines add constraint ledger_lines_tenant_account_fk
      foreign key(tenant_id,account_id) references ledger_accounts(tenant_id,id)
      on delete restrict not valid;
  end if;
end;
$migration$;

alter table ledger_lines validate constraint ledger_lines_tenant_entry_fk;
alter table ledger_lines validate constraint ledger_lines_tenant_account_fk;

create index if not exists ledger_lines_tenant_entry_lookup
  on ledger_lines(tenant_id,entry_id);
create index if not exists ledger_lines_tenant_account_lookup
  on ledger_lines(tenant_id,account_id);

commit;
