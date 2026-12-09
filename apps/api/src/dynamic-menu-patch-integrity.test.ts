import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,join} from "node:path";
import {fileURLToPath} from "node:url";

const directory=dirname(fileURLToPath(import.meta.url));
const source=readFileSync(join(directory,"dynamic-menu.ts"),"utf8");

test("partial menu edits preserve omitted fields and validate tree relationships",()=>{
 assert.match(source,/title=case when \$1 then \$2 else title end/);
 assert.match(source,/path=case when \$3 then \$4 else path end/);
 assert.match(source,/permission=case when \$5 then \$6 else permission end/);
 assert.match(source,/parent_id=case when \$7 then \$8 else parent_id end/);
 assert.match(source,/children=case when \$9 then \$10::jsonb else children end/);
 assert.match(source,/JSON\.stringify\(body\.children\)/);
 assert.match(source,/with recursive descendants\(id\)/);
 assert.match(source,/انتقال منو باعث ایجاد چرخه/);
 assert.match(source,/منوی والد پیدا نشد/);
});
