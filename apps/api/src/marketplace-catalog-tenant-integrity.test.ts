import assert from "node:assert/strict";
import testCase from "node:test";
import fs from "node:fs";

const migration=fs.readFileSync(new URL("../../../database/migrations/179_marketplace_catalog_tenant_integrity.sql",import.meta.url),"utf8");

testCase("organization, brand and branch references remain within one tenant",()=>{
 assert.match(migration,/brands_tenant_company_fk[\s\S]*foreign key\(tenant_id,company_id\) references companies\(tenant_id,id\)/);
 assert.match(migration,/branches_tenant_company_fk[\s\S]*foreign key\(tenant_id,company_id\) references companies\(tenant_id,id\)/);
 assert.match(migration,/branches_tenant_brand_fk[\s\S]*foreign key\(tenant_id,brand_id\) references brands\(tenant_id,id\)/);
});

testCase("stores, products and inventory cannot reference another tenant's catalog records",()=>{
 for(const name of ["stores_tenant_seller_fk","stores_tenant_brand_fk","stores_tenant_branch_fk","products_tenant_seller_fk","products_tenant_store_fk","products_tenant_brand_fk","product_inventory_tenant_product_fk","product_inventory_tenant_store_fk"]){
  assert.ok(migration.includes(name),name);
 }
 assert.equal((migration.match(/validate constraint/g)||[]).length,14);
});

testCase("orders and seller settlements enforce tenant ownership of store and seller",()=>{
 assert.match(migration,/marketplace_orders_tenant_store_fk[\s\S]*foreign key\(tenant_id,store_id\) references stores\(tenant_id,id\)/);
 assert.match(migration,/marketplace_orders_tenant_seller_fk[\s\S]*foreign key\(tenant_id,seller_id\) references sellers\(tenant_id,id\)/);
 assert.match(migration,/seller_settlements_tenant_seller_fk[\s\S]*foreign key\(tenant_id,seller_id\) references sellers\(tenant_id,id\)/);
});
