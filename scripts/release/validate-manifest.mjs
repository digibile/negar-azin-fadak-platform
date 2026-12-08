#!/usr/bin/env node
import fs from "node:fs";
const file=process.argv[2];
if(!file){console.error("Usage: node scripts/release/validate-manifest.mjs <manifest.json>");process.exit(2);}
const fail=m=>{console.error("INVALID:",m);process.exit(1);};
let m;try{m=JSON.parse(fs.readFileSync(file,"utf8"));}catch(e){fail("Cannot parse manifest: "+e.message);}
const semver=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;
if(m.schemaVersion!==1||m.product!=="negar-azin-fadak-platform")fail("Unknown schema or product");
if(typeof m.release?.version!=="string"||!semver.test(m.release.version))fail("Invalid SemVer release.version");
for(const k of ["name","date","buildId"])if(typeof m.release[k]!=="string"||!m.release[k])fail("Missing release."+k);
if(!["development","beta","stable","security"].includes(m.release.channel))fail("Invalid release channel");
for(const k of ["files","delete","migrations"])if(!Array.isArray(m.payload?.[k]))fail("payload."+k+" must be an array");
for(const p of [...m.payload.files,...m.payload.delete,...m.payload.migrations])if(typeof p!=="string"||!p||p.startsWith("/")||p.includes("\\\\")||p.split("/").some(x=>x===".."||x==="."))fail("Unsafe path: "+p);
if(m.integrity?.algorithm!=="sha256"||m.integrity?.checksumsFile!=="checksums.txt")fail("SHA-256 checksums.txt required");
if(m.rollback?.automaticDatabaseDownMigrationsAllowed!==false)fail("Automatic DB down migrations forbidden");
console.log("Manifest structure valid. Compatibility, signature and runtime safety are not proven by this check.");
