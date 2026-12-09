begin;

create unique index if not exists accounting_parties_tenant_id_id_uq
  on accounting_parties(tenant_id,id);
create unique index if not exists accounting_bank_accounts_tenant_id_id_uq
  on accounting_bank_accounts(tenant_id,id);
create unique index if not exists accounting_receivable_payables_tenant_id_id_uq
  on accounting_receivable_payables(tenant_id,id);

do $migration$
begin
  if not exists (select 1 from pg_constraint where conrelid='accounting_parties'::regclass and conname='accounting_parties_tenant_default_account_fk') then
    alter table accounting_parties add constraint accounting_parties_tenant_default_account_fk
      foreign key(tenant_id,default_account_id) references ledger_accounts(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='accounting_bank_accounts'::regclass and conname='accounting_bank_accounts_tenant_ledger_fk') then
    alter table accounting_bank_accounts add constraint accounting_bank_accounts_tenant_ledger_fk
      foreign key(tenant_id,ledger_account_id) references ledger_accounts(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='accounting_cashboxes'::regclass and conname='accounting_cashboxes_tenant_ledger_fk') then
    alter table accounting_cashboxes add constraint accounting_cashboxes_tenant_ledger_fk
      foreign key(tenant_id,ledger_account_id) references ledger_accounts(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='accounting_receivable_payables'::regclass and conname='accounting_rp_tenant_party_fk') then
    alter table accounting_receivable_payables add constraint accounting_rp_tenant_party_fk
      foreign key(tenant_id,party_id) references accounting_parties(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='sellers'::regclass and conname='sellers_tenant_accounting_party_fk') then
    alter table sellers add constraint sellers_tenant_accounting_party_fk
      foreign key(tenant_id,accounting_party_id) references accounting_parties(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='seller_settlements'::regclass and conname='seller_settlements_tenant_payable_fk') then
    alter table seller_settlements add constraint seller_settlements_tenant_payable_fk
      foreign key(tenant_id,payable_id) references accounting_receivable_payables(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='accounting_rp_settlements'::regclass and conname='accounting_rp_settlements_tenant_payable_fk') then
    alter table accounting_rp_settlements add constraint accounting_rp_settlements_tenant_payable_fk
      foreign key(tenant_id,receivable_payable_id) references accounting_receivable_payables(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='accounting_rp_settlements'::regclass and conname='accounting_rp_settlements_tenant_bank_fk') then
    alter table accounting_rp_settlements add constraint accounting_rp_settlements_tenant_bank_fk
      foreign key(tenant_id,bank_account_id) references accounting_bank_accounts(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='accounting_rp_settlements'::regclass and conname='accounting_rp_settlements_tenant_ledger_fk') then
    alter table accounting_rp_settlements add constraint accounting_rp_settlements_tenant_ledger_fk
      foreign key(tenant_id,ledger_entry_id) references ledger_entries(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='marketplace_seller_recovery_claims'::regclass and conname='seller_recovery_tenant_recognition_ledger_fk') then
    alter table marketplace_seller_recovery_claims add constraint seller_recovery_tenant_recognition_ledger_fk
      foreign key(tenant_id,recognition_ledger_entry_id) references ledger_entries(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='marketplace_seller_recovery_claims'::regclass and conname='seller_recovery_tenant_collection_ledger_fk') then
    alter table marketplace_seller_recovery_claims add constraint seller_recovery_tenant_collection_ledger_fk
      foreign key(tenant_id,collection_ledger_entry_id) references ledger_entries(tenant_id,id)
      deferrable initially deferred not valid;
  end if;
end;
$migration$;

alter table accounting_parties validate constraint accounting_parties_tenant_default_account_fk;
alter table accounting_bank_accounts validate constraint accounting_bank_accounts_tenant_ledger_fk;
alter table accounting_cashboxes validate constraint accounting_cashboxes_tenant_ledger_fk;
alter table accounting_receivable_payables validate constraint accounting_rp_tenant_party_fk;
alter table sellers validate constraint sellers_tenant_accounting_party_fk;
alter table seller_settlements validate constraint seller_settlements_tenant_payable_fk;
alter table accounting_rp_settlements validate constraint accounting_rp_settlements_tenant_payable_fk;
alter table accounting_rp_settlements validate constraint accounting_rp_settlements_tenant_bank_fk;
alter table accounting_rp_settlements validate constraint accounting_rp_settlements_tenant_ledger_fk;
alter table marketplace_seller_recovery_claims validate constraint seller_recovery_tenant_recognition_ledger_fk;
alter table marketplace_seller_recovery_claims validate constraint seller_recovery_tenant_collection_ledger_fk;

commit;
