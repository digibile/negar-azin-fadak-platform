import assert from "node:assert/strict";
import test from "node:test";
import {buildAssistantContext} from "./ai-workshop.js";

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
