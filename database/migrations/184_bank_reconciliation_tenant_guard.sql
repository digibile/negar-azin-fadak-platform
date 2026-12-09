begin;

-- Enforce the tenant and accounting-bank relationship at the database boundary,
-- not only in the HTTP handler.
create or replace function validate_accounting_bank_reconciliation_match()
returns trigger
language plpgsql
as $$
declare
  reconciliation_row record;
  transaction_row record;
  document_line_row record;
begin
  select r.id,r.tenant_id,r.status,r.statement_date,r.treasury_bank_account_id,
         ab.ledger_account_id
    into reconciliation_row
    from accounting_bank_reconciliations r
    join accounting_bank_accounts ab
      on ab.id=r.bank_account_id and ab.tenant_id=r.tenant_id
   where r.id=new.reconciliation_id and r.tenant_id=new.tenant_id;

  if not found then
    raise exception 'bank reconciliation does not belong to match tenant';
  end if;
  if reconciliation_row.status not in ('draft','in_review') then
    raise exception 'bank reconciliation is locked';
  end if;
  if reconciliation_row.treasury_bank_account_id is null then
    raise exception 'bank reconciliation has no linked treasury account';
  end if;

  select tx.id,tx.tenant_id,tx.bank_account_id,tx.transaction_date,
         tx.amount,tx.direction,tx.reconciliation_status
    into transaction_row
    from treasury_bank_transactions tx
   where tx.id=new.treasury_transaction_id and tx.tenant_id=new.tenant_id;

  if not found then
    raise exception 'treasury transaction does not belong to match tenant';
  end if;
  if transaction_row.bank_account_id<>reconciliation_row.treasury_bank_account_id
     or transaction_row.transaction_date>reconciliation_row.statement_date then
    raise exception 'treasury transaction is outside reconciliation scope';
  end if;
  if transaction_row.reconciliation_status='ignored' then
    raise exception 'ignored treasury transaction cannot be matched';
  end if;
  if transaction_row.amount<>new.matched_amount then
    raise exception 'matched amount must equal the full treasury transaction amount';
  end if;

  select dl.id,dl.account_id,dl.debit,dl.credit,d.tenant_id,
         d.status document_status,d.document_date
    into document_line_row
    from accounting_document_lines dl
    join accounting_documents d on d.id=dl.document_id
   where dl.id=new.accounting_document_line_id and d.tenant_id=new.tenant_id;

  if not found then
    raise exception 'accounting document line does not belong to match tenant';
  end if;
  if document_line_row.document_status<>'posted'
     or document_line_row.document_date>reconciliation_row.statement_date
     or document_line_row.account_id<>reconciliation_row.ledger_account_id then
    raise exception 'accounting line is not a posted line for the reconciled bank account';
  end if;

  if transaction_row.direction='credit' then
    if document_line_row.debit<>new.matched_amount or document_line_row.credit<>0 then
      raise exception 'bank credit must match an equal debit accounting line';
    end if;
  else
    if document_line_row.credit<>new.matched_amount or document_line_row.debit<>0 then
      raise exception 'bank debit must match an equal credit accounting line';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_accounting_bank_reconciliation_match
  on accounting_bank_reconciliation_matches;

create trigger trg_validate_accounting_bank_reconciliation_match
before insert or update on accounting_bank_reconciliation_matches
for each row execute function validate_accounting_bank_reconciliation_match();

commit;
