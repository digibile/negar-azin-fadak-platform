import assert from "node:assert/strict";
import test from "node:test";
import {resolveTenantWithQuery} from "./tenant-context.js";

const tenantA={id:"tenant-a",name:"Tenant A",code:"tenant-a"};
const tenantB={id:"tenant-b",name:"Tenant B",code:"tenant-b"};

function queryStub(handler:(sql:string,params:unknown[])=>{rowCount:number;rows:any[]}){
 const calls:{sql:string;params:unknown[]}[]=[];
 const run=async(sql:string,params:unknown[]=[]):Promise<{rowCount:number;rows:any[]}>=>{
  calls.push({sql,params});
  return handler(sql,params);
 };
 return {run,calls};
}

test("verified custom domain denies users who are not members instead of falling back to another tenant",async()=>{
 const stub=queryStub(sql=>{
  if(sql.includes("from seller_domains"))return {rowCount:1,rows:[tenantA]};
  if(sql.includes("from user_tenants"))return {rowCount:0,rows:[]};
  throw new Error("Unexpected tenant query: "+sql);
 });
 const resolved=await resolveTenantWithQuery(
  {hostname:"store-a.example",headers:{}},
  {id:"user-b",role:"manager"},
  stub.run
 );
 assert.equal(resolved,null);
 assert.equal(stub.calls.length,2,"must not query a default tenant after a verified domain membership denial");
});

test("verified custom domain resolves only for a member of that tenant",async()=>{
 const stub=queryStub(sql=>{
  if(sql.includes("from seller_domains"))return {rowCount:1,rows:[tenantA]};
  if(sql.includes("from user_tenants"))return {rowCount:1,rows:[{ "?column?":1 }]};
  throw new Error("Unexpected tenant query: "+sql);
 });
 const resolved=await resolveTenantWithQuery(
  {hostname:"store-a.example",headers:{}},
  {id:"user-a",role:"manager"},
  stub.run
 );
 assert.deepEqual(resolved,tenantA);
});

test("explicit tenant header is checked against membership",async()=>{
 const stub=queryStub((sql,params)=>{
  assert.deepEqual(params,["user-b","tenant-a"]);
  assert.match(sql,/join user_tenants/);
  return {rowCount:0,rows:[]};
 });
 const resolved=await resolveTenantWithQuery(
  {hostname:"platform.example",headers:{"x-tenant-id":"tenant-a"}},
  {id:"user-b",role:"manager"},
  stub.run
 );
 assert.equal(resolved,null);
});

test("unmapped platform host may resolve the user's own default tenant",async()=>{
 const stub=queryStub(sql=>{
  if(sql.includes("from seller_domains"))return {rowCount:0,rows:[]};
  if(sql.includes("from user_tenants"))return {rowCount:1,rows:[tenantB]};
  throw new Error("Unexpected tenant query: "+sql);
 });
 const resolved=await resolveTenantWithQuery(
  {hostname:"platform.example",headers:{}},
  {id:"user-b",role:"manager"},
  stub.run
 );
 assert.deepEqual(resolved,tenantB);
});
