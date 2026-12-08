#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {spawnSync} from "node:child_process";
const [manifestFile,outDir]=process.argv.slice(2);
if(!manifestFile||!outDir){console.error("Usage: node scripts/release/package-update.mjs <manifest.json> <output-dir>");process.exit(2);}
const check=spawnSync(process.execPath,["scripts/release/validate-manifest.mjs",manifestFile],{stdio:"inherit"});
if(check.status!==0)process.exit(check.status??1);
const root=process.cwd(),m=JSON.parse(fs.readFileSync(manifestFile,"utf8"));
fs.mkdirSync(outDir,{recursive:true});
const stage=fs.mkdtempSync(path.join(outDir,".naf-update-"));
const resolveSafe=p=>{if(path.isAbsolute(p)||p.split(/[\\/]/).includes("..")||p.includes("\\\\"))throw Error("Unsafe path "+p);const v=path.resolve(root,p);if(!v.startsWith(root+path.sep))throw Error("Path escapes repository");return v;};
try{
 const sums=[];fs.mkdirSync(path.join(stage,"files"),{recursive:true});
 for(const rel of m.payload.files){
  const src=resolveSafe(rel);if(!fs.existsSync(src)||!fs.statSync(src).isFile())throw Error("Missing regular file: "+rel);
  if(/(^|\/)(\.env($|\.)|node_modules|\.next|uploads?|media|backups?|logs?|\.git)(\/|$)|(^|\/)(id_rsa|.*\.pem|.*\.key)$/i.test(rel))throw Error("Forbidden payload path: "+rel);
  const dest=path.join(stage,"files",rel);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(src,dest);
  sums.push(crypto.createHash("sha256").update(fs.readFileSync(src)).digest("hex")+"  files/"+rel);
 }
 fs.writeFileSync(path.join(stage,"manifest.json"),JSON.stringify(m,null,2)+"\n");
 fs.writeFileSync(path.join(stage,"release-notes.md"),String(m.releaseNotes||("Release "+m.release.version))+"\n");
 fs.writeFileSync(path.join(stage,"checksums.txt"),sums.join("\n")+(sums.length?"\n":""));
 const out=path.resolve(outDir,"negar-azin-fadak-update-"+m.release.version+".zip");
 const z=spawnSync("zip",["-qr",out,"."],{cwd:stage,stdio:"inherit"});if(z.status!==0)throw Error("zip utility missing or failed");
 console.log("Created",out,"with",m.payload.files.length,"payload files.");
 console.log("Package creation is not installation; verify compatibility, backup, signature and health checks before applying.");
}catch(e){console.error("Package failed:",e.message);process.exitCode=1;}finally{fs.rmSync(stage,{recursive:true,force:true});}
