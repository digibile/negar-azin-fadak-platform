import assert from "node:assert/strict";
import testCase from "node:test";
import fs from "node:fs";

const migration=fs.readFileSync(new URL("../../../database/migrations/181_ledger_line_tenant_integrity.sql",import.meta.url),"utf8");

testCase("legacy ledger lines inherit tenant ownership from their ledger entry",()=>{
 assert.match(migration,/update ledger_lines l[\s\S]*set tenant_id=e\.tenant_id[\s\S]*from ledger_entries e/);
 assert.match(migration,/alter table ledger_lines alter column tenant_id set not null/);
 assert.match(migration,/create trigger ledger_lines_set_tenant[\s\S]*before insert or update of entry_id,tenant_id/);
});

testCase("ledger lines cannot connect an entry and account from different tenants",()=>{
 assert.match(migration,/ledger_lines_tenant_entry_fk[\s\S]*foreign key\(tenant_id,entry_id\) references ledger_entries\(tenant_id,id\)/);
 assert.match(migration,/ledger_lines_tenant_account_fk[\s\S]*foreign key\(tenant_id,account_id\) references ledger_accounts\(tenant_id,id\)/);
 assert.equal((migration.match(/validate constraint/g)||[]).length,2);
});
