import assert from "node:assert/strict";
import testCase from "node:test";
import fs from "node:fs";

const migration=fs.readFileSync(new URL("../../../database/migrations/177_marketplace_order_item_tenant_product_integrity.sql",import.meta.url),"utf8");
const checkout=fs.readFileSync(new URL("./domain-checkout.ts",import.meta.url),"utf8");
const marketplace=fs.readFileSync(new URL("./domain-marketplace.ts",import.meta.url),"utf8");

testCase("order items can reference only products owned by the same tenant",()=>{
 assert.match(migration,/create unique index if not exists products_tenant_id_id_uq[\s\S]*on products\(tenant_id,id\)/);
 assert.match(migration,/marketplace_order_items_tenant_product_fk[\s\S]*foreign key\(tenant_id,product_id\)[\s\S]*references products\(tenant_id,id\)/);
 assert.match(migration,/validate constraint marketplace_order_items_tenant_product_fk/);
});

testCase("checkout reads order items within the active tenant",()=>{
 assert.match(checkout,/where oi\.tenant_id=\$1 and oi\.order_id=\$2/);
 assert.equal((checkout.match(/marketplace_order_items where tenant_id=\$1 and order_id=\$2/g)||[]).length,3);
});

testCase("return processing reads order items within the active tenant",()=>{
 assert.match(marketplace,/marketplace_order_items where tenant_id=\$1 and order_id=\$2/);
});
