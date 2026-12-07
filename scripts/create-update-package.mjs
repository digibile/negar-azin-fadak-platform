#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {execFileSync} from "node:child_process";

function run(command,args,options={}) {
  return execFileSync(command,args,{encoding:"utf8",stdio:["ignore","pipe","pipe"],...options}).trim();
}
function arg(name, fallback="") {
  const i=process.argv.indexOf(name);
  return i>=0 ? String(process.argv[i+1]||"") : fallback;
}
function allowed(p) {
  if(!/^[A-Za-z0-9._/-]{1,240}$/.test(p)||p.startsWith("/")||p.includes("\\")||p.split("/").some(x=>!x||x==="."||x==="..")) return false;
  if(["package.json","pnpm-lock.yaml","pnpm-workspace.yaml","docker-compose.production.yml","docker-compose.codespaces.yml","README.md","CHANGELOG.md","vercel.json",".github/CODEOWNERS"].includes(p)) return true;
  return ["apps/api/","apps/web/","packages/","database/migrations/","scripts/","docs/architecture/",".devcontainer/",".github/workflows/","docs/operations/"].some(root=>p.startsWith(root));
}
function create() {
  const version=arg("--version");
  const base=arg("--base");
  const commit=arg("--commit","HEAD");
  const notes=process.argv.flatMap((x,i)=>x==="--note"&&process.argv[i+1]?[process.argv[i+1]]:[]);
  if(!/^\\d+\\.\\d+\\.\\d+$/.test(version)||!/^([a-f0-9]{40})$/i.test(base)) {
    throw new Error("Usage: node scripts/create-update-package.mjs create --version 1.0.1 --base <deployed-sha> [--commit <sha>] [--note <text>]");
  }
  run("git",["fetch","--no-tags","origin","main"]);
  const sourceCommit=run("git",["rev-parse",commit]);
  const baseCommit=run("git",["rev-parse",base]);
  run("git",["merge-base","--is-ancestor",baseCommit,sourceCommit]);
  run("git",["merge-base","--is-ancestor",sourceCommit,"origin/main"]);
  const changes=run("git",["diff","--name-status",baseCommit,sourceCommit]).split("\\n").filter(Boolean);
  const unsupported=changes.filter(line=>/^(?:D|R\\d*|C\\d*)\\t/.test(line));
  if(unsupported.length) throw new Error("ZIP update packages do not delete or rename files: "+unsupported.join(", "));
  const changed=run("git",["diff","--name-only","--diff-filter=AMT",baseCommit,sourceCommit]).split("\\n").filter(Boolean).sort();
  if(!changed.length||changed.length>2000) throw new Error("The changed-file count must be between 1 and 2000.");
  for(const p of changed) if(!allowed(p)) throw new Error("File is outside the update package allowlist: "+p);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"naf-update-"));
  try {
    const payload=path.join(tmp,"payload");
    fs.mkdirSync(payload,{recursive:true});
    const files={};
    const fileSizes={};
    let totalBytes=0;
    for(const p of changed) {
      const bytes=execFileSync("git",["show",sourceCommit+":"+p],{maxBuffer:128*1024*1024});
      if(bytes.length>64*1024*1024) throw new Error("File exceeds the 64 MiB package limit: "+p);
      totalBytes+=bytes.length;
      if(totalBytes>1024*1024*1024) throw new Error("Uncompressed package exceeds the 1 GiB limit.");
      const dest=path.join(payload,p);
      fs.mkdirSync(path.dirname(dest),{recursive:true});
      fs.writeFileSync(dest,bytes,{mode:0o600});
      files[p]=crypto.createHash("sha256").update(bytes).digest("hex");
      fileSizes[p]=bytes.length;
    }
    const manifest={
      format_version:1,
      name:"negar-azin-fadak-platform",
      version,
      description:arg("--description","به‌روزرسانی سامانه یکپارچه مدیریت کسب‌وکار نگار آذین فدک"),
      created_at:new Date().toISOString(),
      source_ref:"main",
      source_commit:sourceCommit,
      base_commit:baseCommit,
      release_notes:notes,
      files,
      file_sizes:fileSizes,
      delete:[]
    };
    fs.writeFileSync(path.join(tmp,"manifest.json"),JSON.stringify(manifest,null,2)+"\\n");
    const outDir=path.resolve("dist");
    fs.mkdirSync(outDir,{recursive:true});
    const zip=path.join(outDir,"naf-platform-"+version+"-update.zip");
    if(fs.existsSync(zip)) fs.unlinkSync(zip);
    if(fs.existsSync(zip+".sha256")) fs.unlinkSync(zip+".sha256");
    run("zip",["-q","-D","-r",zip,"manifest.json","payload"],{cwd:tmp});
    const zipSize=fs.statSync(zip).size;
    if(zipSize>256*1024*1024){fs.unlinkSync(zip);throw new Error("Compressed ZIP exceeds the 256 MiB upload limit.");}
    const hash=crypto.createHash("sha256").update(fs.readFileSync(zip)).digest("hex");
    fs.writeFileSync(zip+".sha256",hash+"  "+path.basename(zip)+"\\n");
    console.log(JSON.stringify({zip,sha256:hash,version,source_commit:sourceCommit,base_commit:baseCommit,file_count:changed.length,migrations:changed.filter(x=>x.startsWith("database/migrations/"))},null,2));
  } finally {
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
try {
  if(process.argv[2]!=="create") throw new Error("Use: node scripts/create-update-package.mjs create --version ...");
  create();
} catch(error) {
  console.error(error instanceof Error?error.message:String(error));
  process.exitCode=1;
}
