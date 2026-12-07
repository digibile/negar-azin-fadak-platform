import assert from "node:assert/strict";
import test from "node:test";
import {buildAssistantContext,isAllowedGeneratedSourcePath} from "./ai-workshop.js";

test("assistant context is built from trusted stored history plus the current user message",()=>{
 const history=[{role:"user" as const,content:"پرسش قبلی"},{role:"assistant" as const,content:"پاسخ قبلی"}];
 assert.deepEqual(buildAssistantContext(history,"پرسش جدید"),[
  ...history,
  {role:"user",content:"پرسش جدید"}
 ]);
});

test("assistant context retains only the latest sixteen messages",()=>{
 const history=Array.from({length:18},(_,i)=>({role:(i%2?"assistant":"user") as "user"|"assistant",content:"پیام "+i}));
 const result=buildAssistantContext(history,"پیام جاری");
 assert.equal(result.length,16);
 assert.equal(result[0].content,"پیام 3");
 assert.equal(result[15].content,"پیام جاری");
 assert.equal(result[15].role,"user");
});

const web="apps/web/app/ai-generated/demo/";
const api="apps/api/src/ai-generated/demo/";

test("generated source validation accepts supported extensions in the allowed web folder",()=>{
 for(const extension of ["tsx","ts","css","py"]){
  assert.equal(isAllowedGeneratedSourcePath(web+"index."+extension,"Next.js + TypeScript",web,api),true);
 }
});

test("generated source validation rejects unsupported extensions and paths outside allowed folders",()=>{
 assert.equal(isAllowedGeneratedSourcePath(web+"index.json","Next.js + TypeScript",web,api),false);
 assert.equal(isAllowedGeneratedSourcePath("apps/web/app/admin/page.tsx","Next.js + TypeScript",web,api),false);
 assert.equal(isAllowedGeneratedSourcePath("/"+web+"page.tsx","Next.js + TypeScript",web,api),false);
});

test("generated source validation rejects traversal segments",()=>{
 assert.equal(isAllowedGeneratedSourcePath(web+"../admin/page.tsx","Next.js + TypeScript",web,api),false);
});

test("Python FastAPI source is restricted to the generated API folder",()=>{
 assert.equal(isAllowedGeneratedSourcePath(api+"service.py","Python + FastAPI",web,api),true);
 assert.equal(isAllowedGeneratedSourcePath(web+"page.tsx","Python + FastAPI",web,api),false);
});
