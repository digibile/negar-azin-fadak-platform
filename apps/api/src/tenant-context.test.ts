import assert from "node:assert/strict";
import test from "node:test";
import {resolveTenantWithQuery,resolvePublicTenantWithQuery} from "./tenant-context.js";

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
  if(sql.includes("from seller_domains"))return {rowCount:1,rows:[{...tenantA,verification_status:"verified"}]};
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
  if(sql.includes("from seller_domains"))return {rowCount:1,rows:[{...tenantA,verification_status:"verified"}]};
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
  if(sql.includes("from seller_domains"))return {rowCount:0,rows:[]};
  assert.deepEqual(params,["user-b","tenant-a"]);
  assert.match(sql,/join user_tenants/);
  return {rowCount:0,rows:[]};
 });
 const resolved=await resolveTenantWithQuery(
  {hostname:"sookar.ir",headers:{"x-tenant-id":"tenant-a"}},
  {id:"user-b",role:"manager"},
  stub.run
 );
 assert.equal(resolved,null);
});

test("unmapped platform host may resolve the user's own default tenant",async()=>{
 const stub=queryStub(sql=>{
  if(sql.includes("from seller_domains"))return {rowCount:0,rows:[]};
  if(sql.includes("user_tenants"))return {rowCount:1,rows:[tenantB]};
  throw new Error("Unexpected tenant query: "+sql);
 });
 const resolved=await resolveTenantWithQuery(
  {hostname:"sookar.ir",headers:{}},
  {id:"user-b",role:"manager"},
  stub.run
 );
 assert.deepEqual(resolved,tenantB);
});

test("unverified mapped seller domain is rejected without default-tenant fallback",async()=>{
 const stub=queryStub(sql=>{
  if(sql.includes("from seller_domains"))return {rowCount:1,rows:[{...tenantA,verification_status:"pending"}]};
  throw new Error("Unexpected tenant query: "+sql);
 });
 const resolved=await resolveTenantWithQuery(
  {hostname:"pending-store.example",headers:{}},
  {id:"user-a",role:"manager"},
  stub.run
 );
 assert.equal(resolved,null);
 assert.equal(stub.calls.length,1);
});

test("unknown host cannot inherit a user's default tenant",async()=>{
 const stub=queryStub(sql=>{
  if(sql.includes("from seller_domains"))return {rowCount:0,rows:[]};
  throw new Error("Unknown hosts must not trigger default tenant lookup");
 });
 const resolved=await resolveTenantWithQuery(
  {hostname:"unregistered.example",headers:{}},
  {id:"user-b",role:"manager"},
  stub.run
 );
 assert.equal(resolved,null);
 assert.equal(stub.calls.length,1);
});

test("verified seller domain cannot be overridden by another explicit tenant header",async()=>{
 const stub=queryStub(sql=>{
  if(sql.includes("from seller_domains"))return {rowCount:1,rows:[{...tenantA,verification_status:"verified"}]};
  throw new Error("A mapped domain mismatch must be rejected before membership lookup");
 });
 const resolved=await resolveTenantWithQuery(
  {hostname:"store-a.example",headers:{"x-tenant-id":"tenant-b"}},
  {id:"user-b",role:"manager"},
  stub.run
 );
 assert.equal(resolved,null);
 assert.equal(stub.calls.length,1);
});

test("unknown host cannot use an otherwise valid explicit tenant membership",async()=>{
 const stub=queryStub(sql=>{
  if(sql.includes("from seller_domains"))return {rowCount:0,rows:[]};
  throw new Error("Unknown host must be rejected before tenant selection");
 });
 const resolved=await resolveTenantWithQuery(
  {hostname:"unregistered.example",headers:{"x-tenant-id":"tenant-b"}},
  {id:"user-b",role:"manager"},
  stub.run
 );
 assert.equal(resolved,null);
 assert.equal(stub.calls.length,1);
});


test("public tenant code cannot expose a tenant through an unknown hostname",async()=>{
 const stub=queryStub(sql=>{
  if(sql.includes("from seller_domains"))return {rowCount:0,rows:[]};
  throw new Error("Untrusted host must be rejected before tenant-code lookup");
 });
 const resolved=await resolvePublicTenantWithQuery(
  {hostname:"unregistered.example",headers:{}},
  "tenant-a",
  stub.run
 );
 assert.equal(resolved,null);
 assert.equal(stub.calls.length,1);
});

test("public tenant code cannot bypass an unverified seller hostname",async()=>{
 const stub=queryStub(sql=>{
  if(sql.includes("from seller_domains"))return {rowCount:0,rows:[]};
  throw new Error("Unverified seller hostname must not reach tenant-code lookup");
 });
 const resolved=await resolvePublicTenantWithQuery(
  {hostname:"pending-store.example",headers:{}},
  "tenant-a",
  stub.run
 );
 assert.equal(resolved,null);
 assert.equal(stub.calls.length,1);
});

test("platform storefront may resolve an explicitly requested active tenant",async()=>{
 const stub=queryStub((sql,params)=>{
  if(sql.includes("from seller_domains"))return {rowCount:0,rows:[]};
  assert.deepEqual(params,["tenant-a"]);
  return {rowCount:1,rows:[tenantA]};
 });
 const resolved=await resolvePublicTenantWithQuery(
  {hostname:"sookar.ir",headers:{}},
  "tenant-a",
  stub.run
 );
 assert.deepEqual(resolved,tenantA);
 assert.equal(stub.calls.length,2);
});

test("verified seller hostname remains authoritative for public tenant resolution",async()=>{
 const stub=queryStub(sql=>{
  if(sql.includes("from seller_domains"))return {rowCount:1,rows:[tenantA]};
  throw new Error("Verified domain mapping must win without a tenant-code fallback");
 });
 const resolved=await resolvePublicTenantWithQuery(
  {hostname:"store-a.example",headers:{}},
  "tenant-b",
  stub.run
 );
 assert.deepEqual(resolved,tenantA);
 assert.equal(stub.calls.length,1);
});
