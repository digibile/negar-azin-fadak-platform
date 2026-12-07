import assert from "node:assert/strict";
import testCase from "node:test";
import fs from "node:fs";

const migration=fs.readFileSync(new URL("../../../database/migrations/178_marketplace_settlement_tenant_integrity.sql",import.meta.url),"utf8");

testCase("seller settlement items cannot link across tenant boundaries",()=>{
 assert.match(migration,/seller_settlement_items_tenant_settlement_fk[\s\S]*foreign key\(tenant_id,settlement_id\)[\s\S]*references seller_settlements\(tenant_id,id\)/);
 assert.match(migration,/seller_settlement_items_tenant_order_fk[\s\S]*foreign key\(tenant_id,order_id\)[\s\S]*references marketplace_orders\(tenant_id,id\)/);
});

testCase("seller recovery claims enforce tenant ownership for seller, settlement, order and refund",()=>{
 assert.match(migration,/seller_recovery_claims_tenant_seller_fk[\s\S]*foreign key\(tenant_id,seller_id\)[\s\S]*references sellers\(tenant_id,id\)/);
 assert.match(migration,/seller_recovery_claims_tenant_settlement_fk[\s\S]*foreign key\(tenant_id,settlement_id\)[\s\S]*references seller_settlements\(tenant_id,id\)/);
 assert.match(migration,/seller_recovery_claims_tenant_order_fk[\s\S]*foreign key\(tenant_id,order_id\)[\s\S]*references marketplace_orders\(tenant_id,id\)/);
 assert.match(migration,/seller_recovery_claims_tenant_order_refund_fk[\s\S]*foreign key\(tenant_id,order_id,refund_id\)[\s\S]*references marketplace_refunds\(tenant_id,order_id,id\)/);
 assert.equal((migration.match(/validate constraint/g)||[]).length,6);
});
