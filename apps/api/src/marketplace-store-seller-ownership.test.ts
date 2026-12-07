import assert from "node:assert/strict";
import testCase from "node:test";
import fs from "node:fs";

const migration=fs.readFileSync(new URL("../../../database/migrations/180_marketplace_store_seller_ownership.sql",import.meta.url),"utf8");

testCase("product store and seller must identify the same tenant-owned store",()=>{
 assert.match(migration,/products_tenant_store_seller_fk[\s\S]*foreign key\(tenant_id,seller_id,store_id\)[\s\S]*references stores\(tenant_id,seller_id,id\)/);
 assert.match(migration,/alter table products validate constraint products_tenant_store_seller_fk/);
});

testCase("order store and seller must identify the same tenant-owned store",()=>{
 assert.match(migration,/marketplace_orders_tenant_store_seller_fk[\s\S]*foreign key\(tenant_id,seller_id,store_id\)[\s\S]*references stores\(tenant_id,seller_id,id\)/);
 assert.match(migration,/alter table marketplace_orders validate constraint marketplace_orders_tenant_store_seller_fk/);
});
