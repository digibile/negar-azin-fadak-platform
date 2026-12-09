import assert from "node:assert/strict";
import testCase from "node:test";
import fs from "node:fs";

const migration=fs.readFileSync(new URL("../../../database/migrations/182_accounting_relationship_tenant_integrity.sql",import.meta.url),"utf8");

testCase("accounting parties, bank accounts and payables reference tenant-owned ledger accounts and parties",()=>{
 for(const name of ["accounting_parties_tenant_default_account_fk","accounting_bank_accounts_tenant_ledger_fk","accounting_cashboxes_tenant_ledger_fk","accounting_rp_tenant_party_fk","sellers_tenant_accounting_party_fk","seller_settlements_tenant_payable_fk"]){
  assert.ok(migration.includes(name),name);
 }
});

testCase("bank settlement records and seller recovery ledger references remain tenant-scoped",()=>{
 for(const name of ["accounting_rp_settlements_tenant_payable_fk","accounting_rp_settlements_tenant_bank_fk","accounting_rp_settlements_tenant_ledger_fk","seller_recovery_tenant_recognition_ledger_fk","seller_recovery_tenant_collection_ledger_fk"]){
  assert.ok(migration.includes(name),name);
 }
 assert.equal((migration.match(/validate constraint/g)||[]).length,11);
});
