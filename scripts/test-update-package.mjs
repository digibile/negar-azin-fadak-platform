#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";

const root=fs.mkdtempSync(path.join(os.tmpdir(),"naf-update-package-test-"));
const run=(args,options={})=>execFileSync("git",args,{cwd:root,encoding:"utf8",stdio:["ignore","pipe","pipe"],...options}).trim();
try{
  run(["init","-b","main"]);
  run(["config","user.name","Update Package Test"]);
  run(["config","user.email","update-package-test@example.invalid"]);
  const fixture=path.join(root,"apps/api/package-fixture.ts");
  fs.mkdirSync(path.dirname(fixture),{recursive:true});
  fs.writeFileSync(fixture,"export const releaseFixture = 'base';\n");
  run(["add","apps/api/package-fixture.ts"]);
  run(["commit","-m","fixture base"]);
  const base=run(["rev-parse","HEAD"]);
  fs.writeFileSync(fixture,"export const releaseFixture = 'updated';\n");
  run(["add","apps/api/package-fixture.ts"]);
  run(["commit","-m","fixture update"]);
  const target=run(["rev-parse","HEAD"]);
  run(["remote","add","origin",root]);
  run(["fetch","--no-tags","origin","main"]);
  const builder=fileURLToPath(new URL("./create-update-package.mjs",import.meta.url));
  const verifier=fileURLToPath(new URL("./verify-update-package.mjs",import.meta.url));
  execFileSync(process.execPath,[builder,"create","--version","0.0.1","--base",base,"--commit",target,"--note","Integrity test"],{cwd:root,stdio:"inherit"});
  const zip=path.join(root,"dist","naf-platform-0.0.1-update.zip");
  if(!fs.existsSync(zip))throw new Error("Package builder did not create its ZIP output.");
  execFileSync(process.execPath,[verifier,zip,target],{cwd:root,stdio:"inherit"});
  console.log("VERSIONED_UPDATE_PACKAGE_TEST_PASSED");
}finally{
  fs.rmSync(root,{recursive:true,force:true});
}
