import assert from "node:assert/strict";
import testCase from "node:test";
import fs from "node:fs";

const migration=fs.readFileSync(new URL("../../../database/migrations/175_accounting_finance_audit_stream.sql",import.meta.url),"utf8");
const api=fs.readFileSync(new URL("./accounting-finance.ts",import.meta.url),"utf8");

testCase("accounting audit stream provides the columns used by the API",()=>{
 for(const token of ["tenant_id uuid not null","entity_type text not null","entity_id uuid not null","action text not null","actor_user_id uuid","before_data jsonb","after_data jsonb","created_at timestamptz"]){
  assert.ok(migration.includes(token), "missing schema field: "+token);
 }
});

testCase("accounting audit stream is tenant-scoped and indexed for entity history",()=>{
 assert.match(migration,/tenant_id uuid not null references tenants\(id\)/);
 assert.match(migration,/accounting_finance_audit_lookup[\s\S]*on accounting_finance_audit\(tenant_id,entity_type,entity_id,created_at desc\)/);
 assert.match(migration,/accounting_finance_audit_actor[\s\S]*on accounting_finance_audit\(tenant_id,actor_user_id,created_at desc\)/);
});

testCase("accounting API audit writes match the migration contract",()=>{
 assert.match(api,/insert into accounting_finance_audit\(tenant_id,entity_type,entity_id,action,actor_user_id,before_data,after_data\)/);
});
