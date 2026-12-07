import assert from "node:assert/strict";
import testCase from "node:test";
import fs from "node:fs";

const migration=fs.readFileSync(new URL("../../../database/migrations/176_marketplace_order_item_tenant_integrity.sql",import.meta.url),"utf8");
const checkout=fs.readFileSync(new URL("./domain-checkout.ts",import.meta.url),"utf8");
const marketplace=fs.readFileSync(new URL("./domain-marketplace.ts",import.meta.url),"utf8");

testCase("legacy order items are backfilled and invalid ownership blocks migration",()=>{
 assert.match(migration,/update marketplace_order_items oi[\s\S]*set tenant_id=o\.tenant_id[\s\S]*from marketplace_orders o/);
 assert.match(migration,/oi\.tenant_id<>o\.tenant_id/);
 assert.match(migration,/alter column tenant_id set not null/);
});

testCase("new order items inherit tenant from the authoritative order and reject mismatches",()=>{
 assert.match(migration,/create or replace function set_marketplace_order_item_tenant/);
 assert.match(migration,/new\.tenant_id<>parent_tenant/);
 assert.match(migration,/before insert or update of order_id,tenant_id/);
});

testCase("order items are constrained to the same tenant as their parent order",()=>{
 assert.match(migration,/marketplace_order_items_tenant_order_fk[\s\S]*foreign key\(tenant_id,order_id\)[\s\S]*references marketplace_orders\(tenant_id,id\)/);
 assert.match(migration,/validate constraint marketplace_order_items_tenant_order_fk/);
});

testCase("checkout and return flows use the protected order-item relation",()=>{
 assert.match(checkout,/insert into marketplace_order_items\(order_id,product_id,quantity,unit_price,line_total\)/);
 assert.match(marketplace,/select \* from marketplace_order_items where tenant_id=\\$1 and order_id=\$1/);
});
