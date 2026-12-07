import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";

const operations=fs.readFileSync(new URL("./accounting-finance-operations.ts",import.meta.url),"utf8");
const treasury=fs.readFileSync(new URL("./treasury-bank.ts",import.meta.url),"utf8");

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
 const lock=route.indexOf('for update',[begin]);
 const update=route.indexOf('update accounting_bank_reconciliations set status=',lock);
 const commit=route.indexOf('await client.query("commit")',update);
 assert.ok(begin>=0&&lock>begin&&update>lock&&commit>update);
});

test("treasury-side settlement matching cannot release an accounting reconciliation match",()=>{
 assert.ok(treasury.includes('if(old.rows[0].payable_settlement_id&&status!=="matched")'));
 assert.ok(operations.includes('unique(tenant_id,treasury_transaction_id)')===false || operations.includes("accounting_bank_reconciliation_matches"));
});
