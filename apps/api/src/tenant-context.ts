import {query} from "./db.js";

export type TenantContext={id:string;name:string;code:string};

function host(req:any):string{
  return typeof req.hostname==="string"?req.hostname.trim().toLowerCase().replace(/\.$/,""):"";
}

function isPlatformHost(value:string):boolean{
  const builtIn=new Set(["sookar.ir","www.sookar.ir","digibile.ir","www.digibile.ir","localhost","127.0.0.1"]);
  const configured=new Set((process.env.PLATFORM_HOSTS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean));
  return builtIn.has(value)||configured.has(value);
}

type TenantQuery=(sql:string,params?:unknown[])=>Promise<{rowCount:number|null;rows:any[]}>;

export async function resolveTenantWithQuery(req:any,user:{id:string;role:string},runQuery:TenantQuery):Promise<TenantContext|null>{
  const requested=typeof req.headers["x-tenant-id"]==="string"?req.headers["x-tenant-id"].trim():"";
  const currentHost=host(req);
  if(currentHost){
    const byDomain=await runQuery("select t.id,t.name,t.code,d.verification_status from seller_domains d join tenants t on t.id=d.tenant_id where d.hostname=$1 and t.status='active' limit 1",[currentHost]);
    if(byDomain.rowCount){
      const domain=byDomain.rows[0];
      if(domain.verification_status!=="verified") return null;
      const tenant:TenantContext={id:domain.id,name:domain.name,code:domain.code};
      // A verified seller domain is authoritative, even when a caller sends
      // an explicit tenant header. The header cannot switch the request to
      // another tenant while retaining this domain's host context.
      if(requested&&requested!==tenant.id) return null;
      if(user.role==="admin") return tenant;
      const member=await runQuery("select 1 from user_tenants where user_id=$1 and tenant_id=$2",[user.id,tenant.id]);
      return member.rowCount?tenant:null;
    }
    // Only the platform's own hosts may select a tenant or use a default.
    // Unknown hosts must not inherit tenant data, even with a valid membership header.
    if(!isPlatformHost(currentHost)) return null;
  }
  if(requested){
    const r=user.role==="admin"
      ?await runQuery("select id,name,code from tenants where id=$1 and status='active'",[requested])
      :await runQuery("select t.id,t.name,t.code from tenants t join user_tenants ut on ut.tenant_id=t.id where ut.user_id=$1 and t.id=$2 and t.status='active'",[user.id,requested]);
    return r.rowCount?r.rows[0]:null;
  }
  const r=user.role==="admin"
    ?await runQuery("select id,name,code from tenants where status='active' order by created_at limit 1")
    :await runQuery("select t.id,t.name,t.code from tenants t join user_tenants ut on ut.tenant_id=t.id where ut.user_id=$1 and t.status='active' order by ut.is_default desc,t.created_at limit 1",[user.id]);
  return r.rowCount?r.rows[0]:null;
}
export async function resolveTenant(req:any,user:{id:string;role:string}):Promise<TenantContext|null>{
  return resolveTenantWithQuery(req,user,query);
}

export async function resolvePublicTenantWithQuery(
  req:any,
  requestedCode:string|undefined,
  runQuery:TenantQuery
):Promise<TenantContext|null>{
  const currentHost=host(req);
  if(currentHost){
    const byDomain=await runQuery(
      "select t.id,t.name,t.code from seller_domains d join tenants t on t.id=d.tenant_id where d.hostname=$1 and d.verification_status='verified' and t.status='active' limit 1",
      [currentHost]
    );
    if(byDomain.rowCount) return byDomain.rows[0];

    // A tenant code is not proof that an arbitrary or unverified hostname
    // is allowed to expose that tenant's public storefront.
    if(!isPlatformHost(currentHost)) return null;
  }

  const code=(requestedCode||"").trim();
  const r=code
    ?await runQuery("select id,name,code from tenants where code=$1 and status='active'",[code])
    :await runQuery("select id,name,code from tenants where status='active' order by created_at limit 1");
  return r.rowCount?r.rows[0]:null;
}

export async function resolvePublicTenant(req:any,requestedCode?:string):Promise<TenantContext|null>{
  return resolvePublicTenantWithQuery(req,requestedCode,query);
}
