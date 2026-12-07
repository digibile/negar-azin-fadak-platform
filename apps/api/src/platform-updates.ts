import {Router,type Request,type Response,type NextFunction} from "express";
import {createWriteStream} from "node:fs";
import {Transform} from "node:stream";
import {pipeline} from "node:stream/promises";
import {execFileSync} from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {query} from "./db.js";
import {requireAuth,requirePermission,verifyPassword} from "./auth.js";
import {asyncHandler} from "./http.js";

export const platformUpdatesRouter=Router();

const ownerRepo=process.env.GITHUB_REPOSITORY||"digibile/negar-azin-fadak-platform";
const workflow=process.env.PLATFORM_UPDATE_WORKFLOW||"deploy-sookar-main.yml";
const TOKEN_SETTING_KEY="github_token";
const encryptionKey=()=>process.env.PLATFORM_SECRET_KEY||process.env.JWT_SECRET||"";
const envToken=()=>process.env.GITHUB_TOKEN||"";
let cachedDbToken:string|null|undefined;
function cryptoKey(){const source=encryptionKey();if(!source)throw Object.assign(new Error("کلید رمزنگاری تنظیمات امن سامانه تنظیم نشده است"),{status:503});return crypto.createHash("sha256").update(source).digest();}
function encryptSecret(value:string){const iv=crypto.randomBytes(12);const cipher=crypto.createCipheriv("aes-256-gcm",cryptoKey(),iv);const encrypted=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);return [iv.toString("base64url"),cipher.getAuthTag().toString("base64url"),encrypted.toString("base64url")].join(".");}
function decryptSecret(value:string){const [ivText,tagText,dataText]=value.split(".");if(!ivText||!tagText||!dataText)throw new Error("تنظیم امن GitHub نامعتبر است");const decipher=crypto.createDecipheriv("aes-256-gcm",cryptoKey(),Buffer.from(ivText,"base64url"));decipher.setAuthTag(Buffer.from(tagText,"base64url"));return Buffer.concat([decipher.update(Buffer.from(dataText,"base64url")),decipher.final()]).toString("utf8");}
async function dbToken(){if(cachedDbToken!==undefined)return cachedDbToken;try{const r=await query("select encrypted_value from platform_secure_settings where setting_key=$1",[TOKEN_SETTING_KEY]);cachedDbToken=r.rowCount?decryptSecret(r.rows[0].encrypted_value):null;}catch{cachedDbToken=null;}return cachedDbToken;}
async function token(){return (await dbToken())||envToken();}
const deployedSha=()=>process.env.DEPLOYED_SHA||"";
const apiBase="https://api.github.com";

function runTargetSha(run:any):string|null{
  const label=String(run?.display_title||run?.name||"");
  const match=label.match(/(?:Release\s+)?([0-9a-f]{40})/i);
  return match?.[1]|| (typeof run?.head_sha==="string"?run.head_sha:null);
}

async function resolveDeployedSha(githubToken:string){
  const configured=deployedSha().trim();
  if(configured)return configured;
  try{
    const data=await github(
      "/repos/"+ownerRepo+"/actions/workflows/"+encodeURIComponent(workflow)+"/runs?branch=main&status=success&per_page=20",
      {},
      githubToken
    );
    const successful=(data.workflow_runs||[])
      .filter((run:any)=>run?.conclusion==="success"&&runTargetSha(run))
      .sort((a:any,b:any)=>Date.parse(String(b.updated_at||b.created_at||0))-Date.parse(String(a.updated_at||a.created_at||0)));
    for(const run of successful){
      const jobData=await github("/repos/"+ownerRepo+"/actions/runs/"+run.id+"/jobs?per_page=100",{},githubToken);
      const steps=(jobData.jobs||[]).flatMap((job:any)=>job.steps||[]);
      const required=["Deploy with rollback","Production health and release check","Verify public HTTPS endpoint"];
      if(required.every(name=>steps.some((step:any)=>step.name===name&&step.conclusion==="success")))return runTargetSha(run);
    }
    return null;
  }catch{
    return null;
  }
}
const activeStatuses=["queued","in_progress","waiting","requested","pending"];

const headers=(githubToken:string)=>({
  Accept:"application/vnd.github+json",
  ...(githubToken?{Authorization:"Bearer "+githubToken}:{}),
  "X-GitHub-Api-Version":"2026-03-10"
});

async function github(path:string,init:RequestInit={},githubToken:string=""){
  const r=await fetch(apiBase+path,{...init,headers:{...headers(githubToken),...(init.body?{"Content-Type":"application/json"}:{}),...(init.headers||{})}});
  const body=await r.text();
  let data:any={};try{data=body?JSON.parse(body):{};}catch{data={raw:body};}
  if(!r.ok){
    const message=typeof data?.message==="string"?data.message:"خطا در ارتباط با GitHub";
    throw Object.assign(new Error(message),{status:r.status});
  }
  return data;
}

function stageStatus(status:string|null|undefined,conclusion:string|null|undefined){
  if(conclusion==="success")return "success";
  if(conclusion==="failure"||conclusion==="cancelled"||conclusion==="timed_out")return "failed";
  if(activeStatuses.includes(status||""))return status==="in_progress"?"running":"pending";
  return "pending";
}

platformUpdatesRouter.get("/api/platform/database-status",requireAuth,requirePermission("platform:update"),asyncHandler(async(_req,res)=>{
  const applied=await query("select version,applied_at from schema_migrations order by applied_at desc");
  const here=path.dirname(fileURLToPath(import.meta.url));
  const dir=path.resolve(here,"../../../database/migrations");
  const files=(await fs.readdir(dir)).filter(file=>file.endsWith(".sql")).sort();
  const appliedSet=new Set(applied.rows.map((row:any)=>row.version));
  const pending=files.filter(file=>!appliedSet.has(file));
  res.json({
    engine:"PostgreSQL",
    totalMigrations:files.length,
    appliedCount:appliedSet.size,
    pendingCount:pending.length,
    latestApplied:applied.rows[0]||null,
    recentApplied:applied.rows.slice(0,8),
    pendingMigrations:pending.slice(0,12)
  });
}));

platformUpdatesRouter.get("/api/platform/github-connection",requireAuth,requirePermission("platform:update"),asyncHandler(async(_req,res)=>{
  const db=await dbToken(); const current=db||envToken();
  if(!current)return res.json({configured:false,source:null,masked:null,repository:ownerRepo,workflow});
  try{const repo=await github("/repos/"+ownerRepo,{},current);const workflowInfo=await github("/repos/"+ownerRepo+"/actions/workflows/"+encodeURIComponent(workflow),{},current);res.json({configured:true,source:db?"panel":"environment",masked:current.slice(0,7)+"…"+current.slice(-4),repository:repo.full_name,workflow,workflowState:workflowInfo.state});}
  catch(error:any){res.status(error?.status===401||error?.status===403?502:500).json({configured:false,source:db?"panel":"environment",masked:current.slice(0,7)+"…"+current.slice(-4),error:error?.message||"اتصال GitHub نامعتبر است"});}
}));

platformUpdatesRouter.post("/api/platform/github-connection",requireAuth,requirePermission("platform:update"),asyncHandler(async(req,res)=>{
  const supplied=typeof req.body?.token==="string"?req.body.token.trim():"";
  if(!supplied)return res.status(400).json({error:"توکن GitHub وارد نشده است"});
  if(!/^(github_pat_[A-Za-z0-9_]+|ghp_[A-Za-z0-9]+)$/.test(supplied))return res.status(400).json({error:"فرمت توکن GitHub معتبر نیست"});
  await github("/repos/"+ownerRepo,{},supplied); await github("/repos/"+ownerRepo+"/actions/workflows/"+encodeURIComponent(workflow),{},supplied);
  await query("insert into platform_secure_settings(setting_key,encrypted_value,updated_by,updated_at) values($1,$2,$3,now()) on conflict(setting_key) do update set encrypted_value=excluded.encrypted_value,updated_by=excluded.updated_by,updated_at=now()",[TOKEN_SETTING_KEY,encryptSecret(supplied),(req as any).user?.id||null]);
  cachedDbToken=supplied; res.json({configured:true,source:"panel",masked:supplied.slice(0,7)+"…"+supplied.slice(-4),message:"اتصال GitHub با موفقیت ذخیره و بررسی شد."});
}));

platformUpdatesRouter.delete("/api/platform/github-connection",requireAuth,requirePermission("platform:update"),asyncHandler(async(_req,res)=>{await query("delete from platform_secure_settings where setting_key=$1",[TOKEN_SETTING_KEY]);cachedDbToken=null;res.json({configured:Boolean(envToken()),source:envToken()?"environment":null,message:envToken()?"توکن پنل حذف شد و اتصال به مقدار محیطی برگشت.":"توکن GitHub حذف شد."});}));

platformUpdatesRouter.get("/api/platform/update-status",requireAuth,requirePermission("platform:update"),asyncHandler(async(_req,res)=>{
  const githubToken=await token();
  const [repo,branch,workflowInfo,runs]=await Promise.all([
    github("/repos/"+ownerRepo,{},githubToken),
    github("/repos/"+ownerRepo+"/branches/main",{},githubToken),
    github("/repos/"+ownerRepo+"/actions/workflows/"+encodeURIComponent(workflow),{},githubToken),
    github("/repos/"+ownerRepo+"/actions/workflows/"+encodeURIComponent(workflow)+"/runs?branch=main&per_page=10",{},githubToken)
  ]);
  const mainSha=repo.default_branch==="main"?branch.commit?.sha||null:null;
  const deployed=await resolveDeployedSha(githubToken);
  let pendingUpdates:any[]=[];
  if(deployed&&mainSha&&deployed!==mainSha){
    try{
      const compare=await github("/repos/"+ownerRepo+"/compare/"+encodeURIComponent(deployed)+"..."+encodeURIComponent(mainSha),{},githubToken);
      pendingUpdates=(compare.commits||[]).map((x:any,index:number)=>({
        order:index+1,
        sha:x.sha,
        message:String(x.commit?.message||"").split("\n")[0],
        author:x.author?.login||x.commit?.author?.name||"نامشخص",
        date:x.commit?.author?.date||null,
        ready:index===0
      }));
    }catch{}
  }
  const list=(runs.workflow_runs||[]);
  const active=list.find((x:any)=>activeStatuses.includes(x.status))||null;
  const latest=active||list[0]||null;
  let jobs:any[]=[];
  if(latest?.id){
    const jobData=await github("/repos/"+ownerRepo+"/actions/runs/"+latest.id+"/jobs?per_page=100",{},githubToken);
    jobs=await Promise.all((jobData.jobs||[]).map(async(job:any)=>{
      let steps=job.steps||[];
      try{steps=(await github("/repos/"+ownerRepo+"/actions/jobs/"+job.id+"/steps",{},githubToken)).steps||steps;}catch{}
      return {
        id:job.id,name:job.name,status:job.status,conclusion:job.conclusion,
        startedAt:job.started_at,completedAt:job.completed_at,url:job.html_url,
        steps:steps.map((s:any)=>({name:s.name,status:s.status,conclusion:s.conclusion,number:s.number,startedAt:s.started_at,completedAt:s.completed_at}))
      };
    }));
  }
  const flatSteps=jobs.flatMap(j=>j.steps);
  const total=flatSteps.length||jobs.length||1;
  const completed=flatSteps.filter((s:any)=>s.conclusion==="success").length+
    (flatSteps.length?0:jobs.filter((j:any)=>j.conclusion==="success").length);
  const failed=jobs.some(j=>stageStatus(j.status,j.conclusion)==="failed")||flatSteps.some((s:any)=>stageStatus(s.status,s.conclusion)==="failed");
  const running=jobs.some(j=>stageStatus(j.status,j.conclusion)==="running")||flatSteps.some((s:any)=>stageStatus(s.status,s.conclusion)==="running");
  let progress=Math.round(completed/total*100);
  if(running&&progress>=100)progress=99;
  if(latest?.conclusion==="success")progress=100;
  res.json({
    configured:Boolean(githubToken),
    repository:ownerRepo,workflow,workflowState:workflowInfo.state,
    deployedSha:deployed,mainSha,
    updateAvailable:Boolean(mainSha&&deployed&&mainSha!==deployed),
    targetSha:latest?runTargetSha(latest):pendingUpdates[0]?.sha||mainSha||null,
    pendingUpdates,
    nextUpdate:pendingUpdates[0]||null,
    run:latest?{id:latest.id,status:latest.status,conclusion:latest.conclusion,sha:runTargetSha(latest)||latest.head_sha,createdAt:latest.created_at,updatedAt:latest.updated_at,url:latest.html_url}:null,
    progress,failed,running,
    stages:jobs.map((j:any)=>({...j,status:stageStatus(j.status,j.conclusion),steps:j.steps.map((s:any)=>({...s,status:stageStatus(s.status,s.conclusion)}))})),
    runs:list.map((x:any)=>({id:x.id,status:x.status,conclusion:x.conclusion,sha:runTargetSha(x)||x.head_sha,createdAt:x.created_at,updatedAt:x.updated_at,url:x.html_url}))
  });
}));

platformUpdatesRouter.get("/api/platform/update-log/:jobId",requireAuth,requirePermission("platform:update"),asyncHandler(async(req,res)=>{
  const githubToken=await token();
  if(!githubToken)return res.status(503).json({error:"اتصال امن GitHub تنظیم نشده است"});
  const jobId=String(req.params.jobId||"").replace(/[^0-9]/g,"");
  if(!jobId)return res.status(400).json({error:"شناسه مرحله نامعتبر است"});
  const data=await github("/repos/"+ownerRepo+"/actions/jobs/"+jobId+"/logs",{},githubToken);
  res.type("text/plain; charset=utf-8").send(typeof data?.raw==="string"?data.raw:JSON.stringify(data,null,2));
}));

platformUpdatesRouter.post("/api/platform/update",requireAuth,requirePermission("platform:update"),asyncHandler(async(req,res)=>{
  const githubToken=await token();
  if(!githubToken)return res.status(503).json({error:"اتصال امن GitHub برای اجرای بروزرسانی مدیریتی تنظیم نشده است"});
  const main=await github("/repos/"+ownerRepo+"/branches/main",{},githubToken);
  const targetSha=String(main.commit?.sha||"");
  if(!/^[0-9a-f]{40}$/i.test(targetSha))return res.status(503).json({error:"نسخه اصلی GitHub قابل شناسایی نیست"});
  const deployed=await resolveDeployedSha(githubToken);
  if(!deployed)return res.status(503).json({error:"نسخه نصب‌شده Production قابل شناسایی نیست"});
  if(deployed===targetSha)return res.status(409).json({error:"نسخه اصلی با نسخه نصب‌شده برابر است؛ نسخه جدیدی برای ساخت وجود ندارد"});
  const runs=await github("/repos/"+ownerRepo+"/actions/workflows/"+encodeURIComponent(workflow)+"/runs?branch=main&per_page=50",{},githubToken);
  const allRuns=runs.workflow_runs||[];
  const activeRun=allRuns.find((run:any)=>activeStatuses.includes(run.status));
  if(activeRun)return res.status(409).json({error:"یک اجرای واحد از مسیر انتشار در حال اجراست؛ از اجرای موازی جلوگیری شد",runId:activeRun.id,targetSha:runTargetSha(activeRun)});
  const existingBuilds=allRuns.filter((run:any)=>runTargetSha(run)===targetSha&&run?.conclusion==="success");
  for(const run of existingBuilds){
    const jobData=await github("/repos/"+ownerRepo+"/actions/runs/"+run.id+"/jobs?per_page=100",{},githubToken);
    const steps=(jobData.jobs||[]).flatMap((job:any)=>job.steps||[]);
    const required=["Verify platform integrity","API build","Database migrations","API tests","Web build","Package exact SHA","Upload reviewable build artifact","Test versioned ZIP package builder and verifier"];
    if(required.every(name=>steps.some((step:any)=>step.name===name&&step.conclusion==="success"))){
      const deployedSteps=["Deploy with rollback","Production health and release check","Verify public HTTPS endpoint"];
      if(!deployedSteps.some(name=>steps.some((step:any)=>step.name===name&&step.conclusion==="success"))){
        return res.status(202).json({accepted:true,targetSha,message:"Build همین نسخه قبلاً موفق شده و برای بررسی و تأیید مدیر آماده است؛ ساخت تکراری اجرا نشد."});
      }
    }
  }
  await github("/repos/"+ownerRepo+"/actions/workflows/"+encodeURIComponent(workflow)+"/dispatches",{
    method:"POST",
    body:JSON.stringify({ref:"main",inputs:{target_sha:targetSha,requested_by:String((req as any).user?.id||"management-panel")}})
  },githubToken);
  res.status(202).json({accepted:true,targetSha,message:"ساخت آخرین نسخه main در مسیر واحد شروع شد؛ انتشار روی سرور تا تأیید مدیر متوقف می‌ماند."});
}));

platformUpdatesRouter.post("/api/platform/deploy-reviewed",requireAuth,requirePermission("platform:update"),asyncHandler(async(req,res)=>{
  const githubToken=await token();
  if(!githubToken)return res.status(503).json({error:"اتصال امن GitHub برای استقرار تأییدشده تنظیم نشده است"});
  const targetSha=typeof req.body?.targetSha==="string"?req.body.targetSha.trim():"";
  if(!/^[0-9a-f]{40}$/i.test(targetSha))return res.status(400).json({error:"شناسه نسخه بررسی‌شده معتبر نیست"});
  const deployed=await resolveDeployedSha(githubToken);
  if(!deployed)return res.status(503).json({error:"نسخه واقعاً نصب‌شده و تأییدشده قابل شناسایی نیست"});
  if(deployed===targetSha)return res.status(409).json({error:"این نسخه قبلاً روی سرور تأیید شده است"});
  const comparison=await github("/repos/"+ownerRepo+"/compare/"+encodeURIComponent(deployed)+"..."+encodeURIComponent(targetSha),{},githubToken);
  if(Number(comparison.ahead_by||0)<1||Number(comparison.behind_by||0)>0)return res.status(409).json({error:"نسخه انتخابی جلوتر از نسخه نصب‌شده نیست یا تاریخچه آن معتبر نیست"});
  const runs=await github("/repos/"+ownerRepo+"/actions/workflows/"+encodeURIComponent(workflow)+"/runs?branch=main&per_page=50",{},githubToken);
  const candidates=(runs.workflow_runs||[]).filter((run:any)=>runTargetSha(run)===targetSha&&run?.conclusion==="success");
  let reviewedRun:any=null;
  for(const run of candidates){
    const jobData=await github("/repos/"+ownerRepo+"/actions/runs/"+run.id+"/jobs?per_page=100",{},githubToken);
    const steps=(jobData.jobs||[]).flatMap((job:any)=>job.steps||[]);
    const required=["Verify platform integrity","API build","Database migrations","API tests","Web build","Package exact SHA","Upload reviewable build artifact","Test versioned ZIP package builder and verifier"];
    if(required.every(name=>steps.some((step:any)=>step.name===name&&step.conclusion==="success"))){
      const deploymentSteps=["Deploy with rollback","Production health and release check","Verify public HTTPS endpoint"];
      if(deploymentSteps.some(name=>steps.some((step:any)=>step.name===name&&step.conclusion==="success")))return res.status(409).json({error:"این نسخه قبلاً استقرار یافته است"});
      reviewedRun=run;break;
    }
  }
  if(!reviewedRun)return res.status(409).json({error:"برای همین SHA، Build، Migration، تست API و Build وب موفق و قابل بررسی پیدا نشد"});
  const activeRuns=await github("/repos/"+ownerRepo+"/actions/workflows/"+encodeURIComponent(workflow)+"/runs?branch=main&per_page=20",{},githubToken);
  const activeRun=(activeRuns.workflow_runs||[]).find((run:any)=>activeStatuses.includes(run.status));
  if(activeRun)return res.status(409).json({error:"یک اجرای دیگر در حال انجام است؛ پس از پایان آن دوباره اقدام کنید"});
  await github("/repos/"+ownerRepo+"/actions/workflows/"+encodeURIComponent(workflow)+"/dispatches",{
    method:"POST",
    body:JSON.stringify({ref:"main",inputs:{target_sha:targetSha,deploy_to_server:true,requested_by:String((req as any).user?.id||"management-panel")}})
  },githubToken);
  res.status(202).json({accepted:true,targetSha,message:"نسخه تأییدشده برای استقرار کنترل‌شده و بررسی HTTPS ارسال شد."});
}));


// --- Versioned ZIP update packages -------------------------------------------------
// The API only stages and reviews the ZIP. Production activation is delegated to the
// existing GitHub Actions immutable-release workflow, never by patching a live container.
const UPDATE_PACKAGE_MAX_BYTES=256*1024*1024;
const UPDATE_PACKAGE_MAX_FILES=2000;
const updatePackageRoot=()=>path.resolve(process.env.PLATFORM_UPDATE_STORAGE_DIR||"/app/platform-updates","packages");
function updatePackagePath(id:string){return path.join(updatePackageRoot(),id+".zip");}
function allowedUpdatePath(p:string){
  if(!/^[A-Za-z0-9._/-]{1,240}$/.test(p)||p.startsWith("/")||p.includes("\\")||p.split("/").some(x=>!x||x==="."||x===".."))return false;
  if(["package.json","pnpm-lock.yaml","pnpm-workspace.yaml","docker-compose.production.yml","README.md","CHANGELOG.md"].includes(p))return true;
  return ["apps/api/","apps/web/","packages/","database/migrations/","scripts/","docs/architecture/",".devcontainer/",".github/workflows/","docs/operations/"].some(root=>p.startsWith(root));
}
function unzipBuffer(args:string[],maxBuffer=8*1024*1024):Buffer{
  return execFileSync("unzip",args,{encoding:null,maxBuffer,stdio:["ignore","pipe","pipe"]}) as Buffer;
}
function inspectUpdatePackage(zipPath:string){
  let entries:string[];
  try{entries=unzipBuffer(["-Z1",zipPath],8*1024*1024).toString("utf8").split(/\r?\n/).filter(Boolean);}
  catch{throw Object.assign(new Error("فهرست فایل‌های ZIP قابل خواندن نیست"),{status:400});}
  if(entries.length<2||entries.length>UPDATE_PACKAGE_MAX_FILES+1||new Set(entries).size!==entries.length)throw Object.assign(new Error("تعداد فایل‌های ZIP نامعتبر یا دارای ورودی تکراری است"),{status:400});
  if(entries.some(x=>x.endsWith("/")||x.startsWith("/")||x.includes("\\")||x.split("/").some(p=>p===".."||p===".")))throw Object.assign(new Error("مسیر ناامن در ZIP شناسایی شد"),{status:400});
  let manifest:any;
  try{manifest=JSON.parse(unzipBuffer(["-p",zipPath,"manifest.json"],2*1024*1024).toString("utf8"));}
  catch{throw Object.assign(new Error("manifest.json وجود ندارد یا معتبر نیست"),{status:400});}
  if(manifest.format_version!==1||manifest.name!=="negar-azin-fadak-platform"||manifest.source_ref!=="main")throw Object.assign(new Error("قالب، نام محصول یا شاخه منبع بسته معتبر نیست"),{status:400});
  if(!/^\d+\.\d+\.\d+$/.test(String(manifest.version||"")))throw Object.assign(new Error("شماره نسخه باید از قالب سه‌بخشی مانند 1.0.1 پیروی کند"),{status:400});
  if(!/^[a-f0-9]{40}$/i.test(String(manifest.source_commit||""))||!/^[a-f0-9]{40}$/i.test(String(manifest.base_commit||"")))throw Object.assign(new Error("شناسه نسخه مبدأ یا نسخه پایه معتبر نیست"),{status:400});
  const files=manifest.files,fileSizes=manifest.file_sizes;
  if(!files||typeof files!=="object"||Array.isArray(files)||!fileSizes||typeof fileSizes!=="object"||Array.isArray(fileSizes))throw Object.assign(new Error("فهرست فایل‌ها یا اندازه فایل‌ها در manifest موجود نیست"),{status:400});
  const names=Object.keys(files).sort();
  if(!names.length||names.length>UPDATE_PACKAGE_MAX_FILES||Object.keys(fileSizes).sort().join("\n")!==names.join("\n"))throw Object.assign(new Error("تعداد یا ساختار فهرست فایل‌های بسته نامعتبر است"),{status:400});
  let total=0;
  for(const p of names){
    const size=fileSizes[p];
    if(!allowedUpdatePath(p)||!/^[a-f0-9]{64}$/i.test(String(files[p]))||!Number.isSafeInteger(size)||size<0||size>64*1024*1024)throw Object.assign(new Error("مسیر، هش یا اندازه فایل مجاز نیست: "+p),{status:400});
    total+=size;
  }
  if(total>1024*1024*1024)throw Object.assign(new Error("حجم بازشده بسته از سقف مجاز بیشتر است"),{status:400});
  if(Array.isArray(manifest.delete)&&manifest.delete.length)throw Object.assign(new Error("حذف فایل از طریق بسته به‌روزرسانی مجاز نیست"),{status:400});
  const notes=Array.isArray(manifest.release_notes)?manifest.release_notes:[];
  if(notes.length>30||notes.some((x:any)=>typeof x!=="string"||x.length>1000))throw Object.assign(new Error("یادداشت‌های انتشار معتبر نیستند"),{status:400});
  const expected=["manifest.json",...names.map(p=>"payload/"+p)].sort();
  if(entries.slice().sort().join("\n")!==expected.join("\n"))throw Object.assign(new Error("محتوای ZIP با فهرست manifest یکسان نیست"),{status:400});
  const archiveListing=unzipBuffer(["-l",zipPath],8*1024*1024).toString("utf8");
  const archiveSizes=new Map<string,number>();
  for(const line of archiveListing.split(/\r?\n/)){
    const match=line.match(/^\s*(\d+)\s+\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s+(.+)$/);
    if(match)archiveSizes.set(match[2],Number(match[1]));
  }
  const manifestSize=archiveSizes.get("manifest.json");
  if(archiveSizes.size!==expected.length||typeof manifestSize!=="number"||manifestSize>2*1024*1024)throw Object.assign(new Error("اندازه‌های ثبت‌شده در ساختار ZIP با manifest سازگار نیست"),{status:400});
  let totalUnpacked=manifestSize;
  for(const p of names){
    if(archiveSizes.get("payload/"+p)!==fileSizes[p])throw Object.assign(new Error("اندازه فایل داخل ZIP با manifest یکسان نیست: "+p),{status:400});
    totalUnpacked+=fileSizes[p];
  }
  if(totalUnpacked>1024*1024*1024)throw Object.assign(new Error("حجم بازشده بسته از سقف یک گیگابایت بیشتر است"),{status:400});
  try{execFileSync("unzip",["-t",zipPath],{stdio:"ignore",maxBuffer:8*1024*1024});}
  catch{throw Object.assign(new Error("ساختار ZIP یا CRC فایل معتبر نیست"),{status:400});}
  return {
    version:String(manifest.version),
    package_name:String(manifest.name),
    source_commit:String(manifest.source_commit).toLowerCase(),
    base_commit:String(manifest.base_commit).toLowerCase(),
    description:String(manifest.description||"").slice(0,2000),
    release_notes:notes,
    files,
    migration_files:names.filter(p=>p.startsWith("database/migrations/"))
  };
}
function receiveUpdateZip(req:Request,res:Response,next:NextFunction){
  const contentType=String(req.headers["content-type"]||"").split(";")[0].trim().toLowerCase();
  if(contentType!=="application/zip"&&contentType!=="application/octet-stream")return res.status(415).json({error:"فایل باید با قالب ZIP ارسال شود"});
  const declared=Number(req.headers["content-length"]||0);
  if(declared>UPDATE_PACKAGE_MAX_BYTES)return res.status(413).json({error:"حجم بسته از سقف ۲۵۶ مگابایت بیشتر است"});
  void (async()=>{
    const dir=updatePackageRoot();
    await fs.mkdir(dir,{recursive:true,mode:0o700});
    const id=crypto.randomUUID();
    const temp=path.join(dir,".uploading-"+id+".zip");
    const hash=crypto.createHash("sha256");
    let size=0;
    const meter=new Transform({transform(chunk:Buffer,_encoding,callback){
      size+=chunk.length;
      if(size>UPDATE_PACKAGE_MAX_BYTES){callback(new Error("حجم بسته از سقف ۲۵۶ مگابایت بیشتر است"));return;}
      hash.update(chunk);callback(null,chunk);
    }});
    try{
      await pipeline(req,meter,createWriteStream(temp,{flags:"wx",mode:0o600}));
      if(size<100)throw Object.assign(new Error("فایل ZIP خالی یا ناقص است"),{status:400});
      (req as any).updateZipUpload={id,temp,size,sha256:hash.digest("hex")};
      next();
    }catch(error:any){
      await fs.unlink(temp).catch(()=>{});
      if(!res.headersSent)res.status(error?.message?.includes("سقف")?413:400).json({error:error?.message||"دریافت بسته ناموفق بود"});
    }
  })();
}
function requirePlatformAdmin(req:Request,res:Response,next:NextFunction){
  if((req as any).user?.role!=="admin")return res.status(403).json({error:"فقط مدیرکل سامانه مجاز به بارگذاری یا نصب نسخه است"});
  next();
}
function compareVersion(a:string,b:string){
  const aa=a.split(".").map(Number),bb=b.split(".").map(Number);
  for(let i=0;i<3;i++){if((aa[i]||0)>(bb[i]||0))return 1;if((aa[i]||0)<(bb[i]||0))return -1;}
  return 0;
}

platformUpdatesRouter.post("/api/platform/packages/upload",requireAuth,requirePlatformAdmin,requirePermission("platform:update"),receiveUpdateZip,asyncHandler(async(req,res)=>{
  const upload=(req as any).updateZipUpload;
  if(!upload)return res.status(400).json({error:"فایل بسته دریافت نشد"});
  let finalPath="";
  try{
    const meta=inspectUpdatePackage(upload.temp);
    const existing=await query("select version,status from platform_update_packages");
    const highest=existing.rows.reduce((v:string,row:any)=>compareVersion(row.version,v)>0?row.version:v,"0.0.0");
    if(compareVersion(meta.version,highest)<=0)throw Object.assign(new Error("شماره نسخه باید از آخرین نسخه ثبت‌شده بزرگ‌تر باشد"),{status:409});
    const id=upload.id;
    finalPath=updatePackagePath(id);
    await fs.rename(upload.temp,finalPath);
    const inserted=await query(
      "insert into platform_update_packages(id,version,package_name,source_commit,base_commit,description,release_notes,file_manifest,migration_files,sha256,size_bytes,file_count,status,uploaded_by) values($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,$11,$12,'uploaded',$13) returning id,version,source_commit,base_commit,description,release_notes,file_manifest,migration_files,sha256,size_bytes,file_count,deploy_to_digibile,status,uploaded_at",
      [id,meta.version,meta.package_name,meta.source_commit,meta.base_commit,meta.description,JSON.stringify(meta.release_notes),JSON.stringify(meta.files),meta.migration_files,upload.sha256,upload.size,Object.keys(meta.files).length,(req as any).user?.id||null]
    );
    res.status(201).json({package:inserted.rows[0],message:"بسته دریافت و ساختار آن بررسی شد؛ هنوز هیچ تغییری روی سامانه نصب نشده است."});
  }catch(error:any){
    await fs.unlink(upload.temp).catch(()=>{});
    if(finalPath)await fs.unlink(finalPath).catch(()=>{});
    if(error?.code==="23505")return res.status(409).json({error:"این نسخه یا شناسه منبع قبلاً ثبت شده است"});
    res.status(error?.status||400).json({error:error?.message||"بررسی بسته ناموفق بود"});
  }
}));

platformUpdatesRouter.get("/api/platform/packages",requireAuth,requirePermission("platform:update"),asyncHandler(async(_req,res)=>{
  const githubToken=await token();
  const packages=await query("select id,version,package_name,source_commit,base_commit,description,release_notes,file_manifest,migration_files,sha256,size_bytes,file_count,deploy_to_digibile,status,uploaded_at,install_requested_at,completed_at,failure_reason from platform_update_packages order by uploaded_at desc limit 30");
  if(githubToken){
    try{
      const deployed=await resolveDeployedSha(githubToken);
      for(const item of packages.rows){
        if(item.status!=="installing")continue;
        const runs=await github("/repos/"+ownerRepo+"/actions/runs?head_sha="+encodeURIComponent(String(item.source_commit).trim())+"&per_page=10",{},githubToken);
        const run=(runs.workflow_runs||[]).filter((x:any)=>x.event==="workflow_dispatch"&&Date.parse(String(x.created_at||0))>=Date.parse(String(item.install_requested_at||item.uploaded_at))).sort((a:any,b:any)=>Date.parse(String(b.created_at||0))-Date.parse(String(a.created_at||0)))[0];
        if(!run||activeStatuses.includes(String(run.status||"")))continue;
        if(["failure","cancelled","timed_out"].includes(String(run.conclusion||""))){
          await query("update platform_update_packages set status='failed',completed_at=now(),failure_reason=$2 where id=$1",[item.id,"ساخت، استقرار یا بررسی سلامت نسخه در GitHub Actions ناموفق شد؛ گزارش اجرا را بررسی کنید."]);
          continue;
        }
        if(run.conclusion==="success"){
          const jobData=await github("/repos/"+ownerRepo+"/actions/runs/"+run.id+"/jobs?per_page=100",{},githubToken);
          const jobs=jobData.jobs||[];
          const deployJob=jobs.find((job:any)=>job.name==="deploy");
          const digibileJob=jobs.find((job:any)=>job.name==="publish-digibile-template");
          const steps=deployJob?.steps||[];
          const required=["Deploy with rollback","Production health and release check","Verify public HTTPS endpoint"];
          const deploymentVerified=required.every(name=>steps.some((step:any)=>step.name===name&&step.conclusion==="success"));
          const digibileVerified=!item.deploy_to_digibile||digibileJob?.conclusion==="success";
          if(deploymentVerified&&digibileVerified&&deployed&&String(item.source_commit).trim()===deployed){
            await query("update platform_update_packages set status='applied',completed_at=coalesce(completed_at,now()),failure_reason=null where id=$1",[item.id]);
            await fs.unlink(updatePackagePath(item.id)).catch(()=>{});
          }else{
            await query("update platform_update_packages set status='failed',completed_at=now(),failure_reason=$2 where id=$1",[item.id,"اجرای Workflow بدون تأیید کامل Release، HTTPS و SHA فعال پایان یافت."]);
          }
        }
      }
    }catch{}
  }
  const fresh=await query("select id,version,package_name,source_commit,base_commit,description,release_notes,file_manifest,migration_files,sha256,size_bytes,file_count,deploy_to_digibile,status,uploaded_at,install_requested_at,completed_at,failure_reason from platform_update_packages order by uploaded_at desc limit 30");
  res.json({items:fresh.rows});
}));
platformUpdatesRouter.post("/api/platform/packages/:id/install",requireAuth,requirePlatformAdmin,requirePermission("platform:update"),asyncHandler(async(req,res)=>{
  const id=String(req.params.id||"");
  if(!/^[0-9a-f-]{36}$/i.test(id))return res.status(400).json({error:"شناسه بسته معتبر نیست"});
  const found=await query("select * from platform_update_packages where id=$1",[id]);
  if(!found.rowCount)return res.status(404).json({error:"بسته به‌روزرسانی پیدا نشد"});
  const pkg=found.rows[0];
  const currentPassword=String(req.body?.currentPassword||"");
  if(currentPassword.length<8)return res.status(400).json({error:"برای نصب نسخه، رمز عبور فعلی مدیر را وارد کنید"});
  const passwordRow=await query("select password_hash from users where id=$1 and status='active'",[(req as any).user?.id]);
  if(!passwordRow.rowCount||!(await verifyPassword(currentPassword,passwordRow.rows[0].password_hash)))return res.status(403).json({error:"تأیید رمز عبور مدیر ناموفق بود"});
  if(pkg.status==="applied")return res.status(409).json({error:"این نسخه قبلاً نصب شده است"});
  if(pkg.status==="installing")return res.status(409).json({error:"این نسخه در حال نصب است"});
  const githubToken=await token();
  if(!githubToken)return res.status(503).json({error:"اتصال امن GitHub برای ساخت و استقرار نسخه تنظیم نشده است"});
  const deployed=await resolveDeployedSha(githubToken);
  if(!deployed)return res.status(503).json({error:"نسخه فعلی سرور از مسیر انتشار قابل شناسایی نیست"});
  if(String(pkg.base_commit).trim()!==deployed)return res.status(409).json({error:"این بسته بر اساس نسخه دیگری ساخته شده است؛ بسته تجمعی را از SHA نسخه فعلی سرور بسازید."});
  const comparison=await github("/repos/"+ownerRepo+"/compare/"+encodeURIComponent(deployed)+"..."+encodeURIComponent(String(pkg.source_commit).trim()),{},githubToken);
  if(Number(comparison.ahead_by||0)<1||Number(comparison.behind_by||0)>0)return res.status(409).json({error:"نسخه داخل بسته جلوتر از نسخه نصب‌شده نیست یا در تاریخچه main قرار ندارد"});
  const runs=await github("/repos/"+ownerRepo+"/actions/workflows/"+encodeURIComponent(workflow)+"/runs?branch=main&per_page=30",{},githubToken);
  if((runs.workflow_runs||[]).some((run:any)=>activeStatuses.includes(run.status)))return res.status(409).json({error:"یک اجرای دیگر در مسیر انتشار فعال است؛ پس از پایان آن دوباره اقدام کنید"});
  const deployToDigibile=req.body?.deployToDigibile===true;
  const claimed=await query("update platform_update_packages set status='installing',deploy_to_digibile=$2,install_requested_at=now(),completed_at=null,failure_reason=null where id=$1 and status in ('uploaded','failed') returning id",[id,deployToDigibile]);
  if(!claimed.rowCount)return res.status(409).json({error:"وضعیت بسته تغییر کرده است؛ صفحه را تازه‌سازی کنید"});
  const oneTimeToken=crypto.randomBytes(32).toString("base64url");
  try{
    await query("insert into platform_update_package_tokens(package_id,token_hash,expires_at) values($1,$2,now()+interval '90 minutes')",[id,crypto.createHash("sha256").update(oneTimeToken).digest("hex")]);
    await github("/repos/"+ownerRepo+"/actions/workflows/"+encodeURIComponent(workflow)+"/dispatches",{
      method:"POST",
      body:JSON.stringify({ref:"main",inputs:{
        target_sha:String(pkg.source_commit).trim(),
        deploy_to_server:true,
        deploy_to_digibile:deployToDigibile,
        requested_by:String((req as any).user?.id||"management-panel"),
        update_package_id:id,
        update_package_token:oneTimeToken
      }})
    },githubToken);
    res.status(202).json({accepted:true,packageId:id,targetSha:String(pkg.source_commit).trim(),message:"بسته تأیید شد و ساخت Release مستقل آغاز شد؛ نسخه فعلی تا موفقیت بررسی سلامت حفظ می‌شود."});
  }catch(error){
    await query("delete from platform_update_package_tokens where package_id=$1 and consumed_at is null",[id]).catch(()=>{});
    await query("update platform_update_packages set status='uploaded',install_requested_at=null where id=$1",[id]).catch(()=>{});
    throw error;
  }
}));

// One-time, short-lived download endpoint used only by the dispatched GitHub workflow.
platformUpdatesRouter.get("/api/platform/packages/:id/download",asyncHandler(async(req,res)=>{
  const id=String(req.params.id||"");
  const supplied=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if(!/^[0-9a-f-]{36}$/i.test(id)||! /^[A-Za-z0-9_-]{40,80}$/.test(supplied))return res.status(401).json({error:"مجوز دریافت بسته معتبر نیست"});
  const digest=crypto.createHash("sha256").update(supplied).digest("hex");
  const claimed=await query("update platform_update_package_tokens set consumed_at=now() where package_id=$1 and token_hash=$2 and consumed_at is null and expires_at>now() returning id",[id,digest]);
  if(!claimed.rowCount)return res.status(401).json({error:"مجوز دریافت بسته منقضی یا مصرف شده است"});
  const tokenId=claimed.rows[0].id;
  const pkg=await query("select version,status from platform_update_packages where id=$1",[id]);
  if(!pkg.rowCount||pkg.rows[0].status!=="installing")return res.status(404).json({error:"بسته در وضعیت دریافت قرار ندارد"});
  const file=updatePackagePath(id);
  try{await fs.access(file);}catch{
    await query("update platform_update_package_tokens set consumed_at=null where id=$1",[tokenId]).catch(()=>{});
    return res.status(404).json({error:"فایل بسته روی سرور پیدا نشد"});
  }
  res.setHeader("Cache-Control","no-store, private");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.type("application/zip").download(file,"naf-platform-"+pkg.rows[0].version+"-update.zip",async(error)=>{
    if(error){
      await query("update platform_update_package_tokens set consumed_at=null where id=$1",[tokenId]).catch(()=>{});
      if(!res.headersSent)res.status(500).json({error:"ارسال بسته به محیط ساخت ناموفق بود"});
    }
  });
}));
