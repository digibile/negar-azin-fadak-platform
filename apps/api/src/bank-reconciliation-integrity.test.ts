import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";

const operations=fs.readFileSync(new URL("./accounting-finance-operations.ts",import.meta.url),"utf8");
const reconciliationMigration=fs.readFileSync(new URL("../../../database/migrations/165_accounting_bank_statement_line_reconciliation.sql",import.meta.url),"utf8");
const tenantGuardMigration=fs.readFileSync(new URL("../../../database/migrations/184_bank_reconciliation_tenant_guard.sql",import.meta.url),"utf8");

test("ignored bank statement rows do not block reconciliation completion",()=>{
 assert.ok(operations.includes('tx.reconciliation_status!=="ignored"'));
 assert.ok(operations.includes('unmatchedCount:transactions.rows.filter((v:any)=>v.reconciliation_status!=="ignored"'));
});

test("line-level matches update the canonical treasury transaction state",()=>{
 const matchStart=operations.indexOf('router.post("/api/accounting-finance/bank-reconciliations/:id/matches"');
 const statusStart=operations.indexOf('router.patch("/api/accounting-finance/bank-reconciliations/:id/status"',matchStart);
 const route=operations.slice(matchStart,statusStart);
 assert.ok(route.includes('update treasury_bank_transactions set reconciliation_status=\'matched\''));
 assert.ok(route.includes('tx.reconciliation_status==="ignored"'));
});

test("reconciliation status changes lock the parent record inside a transaction",()=>{
 const statusStart=operations.indexOf('router.patch("/api/accounting-finance/bank-reconciliations/:id/status"');
 const route=operations.slice(statusStart);
 const begin=route.indexOf('await client.query("begin")');
 const lock=route.indexOf("for update",begin);
 const update=route.indexOf('update accounting_bank_reconciliations set status=',lock);
 const commit=route.indexOf('await client.query("commit")',update);
 assert.ok(begin>=0&&lock>begin&&update>lock&&commit>update);
});


test("statement reconciliation prevents reuse of bank rows and accounting lines",()=>{
 assert.ok(reconciliationMigration.includes("unique(tenant_id,treasury_transaction_id)"));
 assert.ok(reconciliationMigration.includes("unique(tenant_id,accounting_document_line_id)"));
});

test("database trigger enforces tenant, account, date, direction and amount for bank matches",()=>{
 for(const marker of ["validate_accounting_bank_reconciliation_match","new.tenant_id","treasury_bank_account_id","statement_date","document_status<>'posted'","matched_amount","transaction_row.direction='credit'","reconciliation_status='ignored'"]){
  assert.ok(tenantGuardMigration.includes(marker),marker);
 }
});
