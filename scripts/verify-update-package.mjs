#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import {execFileSync} from "node:child_process";

function unzip(args,maxBuffer=64*1024*1024) {
  return execFileSync("unzip",args,{encoding:null,maxBuffer});
}
function allowed(p) {
  if(!/^[A-Za-z0-9._/-]{1,240}$/.test(p)||p.startsWith("/")||p.includes("\\")||p.split("/").some(x=>!x||x==="."||x==="..")) return false;
  if(["package.json","pnpm-lock.yaml","pnpm-workspace.yaml","docker-compose.production.yml","docker-compose.codespaces.yml","README.md","CHANGELOG.md","vercel.json",".github/CODEOWNERS"].includes(p)) return true;
  return ["apps/api/","apps/web/","packages/","database/migrations/","scripts/","docs/architecture/",".devcontainer/",".github/workflows/","docs/operations/"].some(root=>p.startsWith(root));
}
function fail(message){console.error("UPDATE_PACKAGE_REJECTED: "+message);process.exit(2);}
const [zip,targetSha]=process.argv.slice(2);
if(!zip||!/^([a-f0-9]{40})$/i.test(targetSha||"")) fail("ZIP path and exact 40-character target SHA are required.");
if(!fs.existsSync(zip)) fail("Uploaded ZIP is missing.");
let entries;
try { entries=unzip(["-Z1",zip],8*1024*1024).toString("utf8").split(/\r?\n/).filter(Boolean); } catch { fail("Cannot list ZIP entries."); }
if(new Set(entries).size!==entries.length) fail("Duplicate ZIP entries are forbidden.");
if(entries.some(x=>x.endsWith("/")||x.startsWith("/")||x.includes("\\")||x.split("/").some(p=>p===".."||p==="."))) fail("Unsafe ZIP entry path.");
let manifest;
try { manifest=JSON.parse(unzip(["-p",zip,"manifest.json"],2*1024*1024).toString("utf8")); } catch { fail("manifest.json is missing or invalid."); }
if(manifest.format_version!==1||manifest.name!=="negar-azin-fadak-platform"||manifest.source_ref!=="main") fail("Unsupported package format or product name.");
if(!/^\d+\.\d+\.\d+$/.test(String(manifest.version||""))) fail("Invalid semantic version.");
if(String(manifest.source_commit||"").toLowerCase()!==targetSha.toLowerCase()) fail("Package source_commit does not match the requested deployment SHA.");
if(!/^([a-f0-9]{40})$/i.test(String(manifest.base_commit||""))) fail("Invalid base_commit.");
if(!Array.isArray(manifest.release_notes)||manifest.release_notes.length>30||manifest.release_notes.some(x=>typeof x!=="string"||x.length>1000)) fail("Invalid release notes.");
if(Array.isArray(manifest.delete)&&manifest.delete.length) fail("File deletions are not permitted in ZIP updates.");
const files=manifest.files;
const fileSizes=manifest.file_sizes;
if(!files||typeof files!=="object"||Array.isArray(files)||!fileSizes||typeof fileSizes!=="object"||Array.isArray(fileSizes)) fail("Manifest file map or size map is missing.");
const names=Object.keys(files).sort();
if(names.length<1||names.length>2000) fail("Invalid number of package files.");
for(const p of names) if(!allowed(p)||! /^[a-f0-9]{64}$/i.test(String(files[p]))||!Number.isSafeInteger(fileSizes[p])||fileSizes[p]<0||fileSizes[p]>64*1024*1024) fail("Invalid path, SHA-256, or size in manifest: "+p);
if(Object.keys(fileSizes).sort().join("\n")!==names.join("\n")||names.reduce((sum,p)=>sum+fileSizes[p],0)>1024*1024*1024) fail("Manifest payload size limits exceeded.");
const expected=["manifest.json",...names.map(p=>"payload/"+p)].sort();
if(entries.slice().sort().join("\n")!==expected.join("\n")) fail("ZIP entries do not exactly match manifest files.");
const archiveListing=unzip(["-l",zip],8*1024*1024).toString("utf8");
const archiveSizes=new Map();
for(const line of archiveListing.split(/\r?\n/)){
  const match=line.match(/^\s*(\d+)\s+\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s+(.+)$/);
  if(match) archiveSizes.set(match[2],Number(match[1]));
}
if(archiveSizes.size!==expected.length||!Number.isSafeInteger(archiveSizes.get("manifest.json"))||archiveSizes.get("manifest.json")>2*1024*1024) fail("Archive directory sizes do not match the manifest envelope.");
let totalUnpacked=archiveSizes.get("manifest.json");
for(const p of names){
  if(archiveSizes.get("payload/"+p)!==fileSizes[p]) fail("ZIP central-directory size mismatch: "+p);
  totalUnpacked+=fileSizes[p];
}
if(totalUnpacked>1024*1024*1024) fail("ZIP expands beyond the 1 GiB safety limit.");
try { unzip(["-t",zip],8*1024*1024); } catch { fail("ZIP CRC or archive structure check failed."); }
try { execFileSync("git",["merge-base","--is-ancestor",manifest.base_commit,targetSha],{stdio:"ignore"}); } catch { fail("Package base commit is not an ancestor of target commit."); }
const changes=execFileSync("git",["diff","--name-status",manifest.base_commit,targetSha],{encoding:"utf8"}).trim().split(/\r?\n/).filter(Boolean);
const unsupported=changes.filter(line=>/^(?:D|R\d*|C\d*)\t/.test(line));
if(unsupported.length) fail("Target commit deletes or renames files; ZIP updater does not perform implicit deletions.");
const changed=execFileSync("git",["diff","--name-only","--diff-filter=AMT",manifest.base_commit,targetSha],{encoding:"utf8"}).trim().split(/\r?\n/).filter(Boolean).sort();
if(changed.join("\n")!==names.join("\n")) fail("Manifest does not cover the exact changed-file set between base_commit and source_commit.");
for(const p of names) {
  const payload=unzip(["-p",zip,"payload/"+p],128*1024*1024);
  const digest=crypto.createHash("sha256").update(payload).digest("hex");
  if(digest!==String(files[p]).toLowerCase()||payload.length!==fileSizes[p]) fail("Payload hash or size mismatch: "+p);
  const source=fs.readFileSync(p);
  const sourceHash=crypto.createHash("sha256").update(source).digest("hex");
  if(sourceHash!==digest) fail("Payload differs from checked-out source commit: "+p);
  if(p.startsWith("database/migrations/")) {
    const sql=payload.toString("utf8");
    if(/\b(?:DROP\s+TABLE|TRUNCATE(?:\s+TABLE)?|DELETE\s+FROM|DROP\s+COLUMN|DROP\s+DATABASE)\b/i.test(sql)) fail("Destructive migration requires a separately reviewed migration plan: "+p);
  }
}
console.log("UPDATE_PACKAGE_VALID");
console.log("UPDATE_PACKAGE_VERSION="+manifest.version);
console.log("UPDATE_PACKAGE_SOURCE_SHA="+targetSha);
console.log("UPDATE_PACKAGE_BASE_SHA="+manifest.base_commit);
console.log("UPDATE_PACKAGE_FILES="+names.length);
console.log("UPDATE_PACKAGE_MIGRATIONS="+names.filter(x=>x.startsWith("database/migrations/")).length);
