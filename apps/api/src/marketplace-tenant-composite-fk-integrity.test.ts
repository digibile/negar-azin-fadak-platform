import assert from "node:assert/strict";
import testCase from "node:test";
import fs from "node:fs";

const migration=fs.readFileSync(new URL("../../../database/migrations/174_marketplace_tenant_composite_foreign_keys.sql",import.meta.url),"utf8");

testCase("marketplace order and payment composite keys include tenant ownership",()=>{
 assert.match(migration,/marketplace_orders_tenant_id_id_uq[\s\S]*on marketplace_orders\(tenant_id,id\)/);
 assert.match(migration,/marketplace_payments_tenant_order_id_uq[\s\S]*on marketplace_payments\(tenant_id,order_id,id\)/);
});

testCase("payments and order returns cannot reference an order from another tenant",()=>{
 assert.match(migration,/marketplace_payments_tenant_order_fk[\s\S]*foreign key\(tenant_id,order_id\)[\s\S]*references marketplace_orders\(tenant_id,id\)/);
 assert.match(migration,/marketplace_order_returns_tenant_order_fk[\s\S]*foreign key\(tenant_id,order_id\)[\s\S]*references marketplace_orders\(tenant_id,id\)/);
});

testCase("refund order and payment must belong to the same tenant and same order",()=>{
 assert.match(migration,/marketplace_refunds_tenant_order_fk[\s\S]*foreign key\(tenant_id,order_id\)[\s\S]*references marketplace_orders\(tenant_id,id\)/);
 assert.match(migration,/marketplace_refunds_tenant_order_payment_fk[\s\S]*foreign key\(tenant_id,order_id,payment_id\)[\s\S]*references marketplace_payments\(tenant_id,order_id,id\)/);
});

testCase("existing rows are validated before the migration commits",()=>{
 for(const constraint of ["marketplace_payments_tenant_order_fk","marketplace_order_returns_tenant_order_fk","marketplace_refunds_tenant_order_fk","marketplace_refunds_tenant_order_payment_fk"]){
  assert.match(migration,new RegExp("validate constraint "+constraint));
 }
 assert.match(migration,/begin;[\s\S]*commit;/);
});
