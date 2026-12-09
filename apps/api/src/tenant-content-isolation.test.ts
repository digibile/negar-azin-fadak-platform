import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import test from "node:test";

const directory=dirname(fileURLToPath(import.meta.url));
const server=readFileSync(join(directory,"server.ts"),"utf8");
const router=readFileSync(join(directory,"tenant-content.ts"),"utf8");

test("content forms and pages are exposed only through tenant-scoped routes",()=>{
 assert.match(server,/app\.use\("\/api\/content",tenantContentRouter\)/);
 assert.doesNotMatch(server,/app\.(?:get|post|put|patch|delete)\("\/api\/content\/(?:forms|pages)(?:\/|")/);
 assert.doesNotMatch(server,/\b(?:formSchema|pageSchema)\b/);

 for(const route of [
  'router.get("/forms"',
  'router.post("/forms"',
  'router.put("/forms/:id"',
  'router.get("/pages"',
  'router.post("/pages"',
  'router.put("/pages/:id"'
 ]) assert.ok(router.includes(route),`Missing tenant-scoped route: ${route}`);

 assert.equal((router.match(/where tenant_id=\$1/g)||[]).length,2,"form/page list queries must filter by tenant");
 assert.equal((router.match(/and tenant_id=\$6/g)||[]).length,2,"form/page updates must filter by tenant");
 assert.equal((router.match(/insert into (?:form_definitions|page_definitions)\(tenant_id,/g)||[]).length,2,"form/page creates must assign the resolved tenant");
});
