import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createHumanCheckService,type HumanCheckQuery} from "./human-check.js";

process.env.JWT_SECRET??="human-check-test-secret-with-at-least-32-characters";

type Row={answerHash:string;expiresAt:number;attempts:number;consumed:boolean};
function createFixture(){
 const rows=new Map<string,Row>();
 const execute:HumanCheckQuery=async(sql,params=[])=>{
  if(sql.startsWith("insert into human_check_challenges")){
   const [hash,answerHash,expires]=params as [string,string,string];
   rows.set(hash,{answerHash,expiresAt:new Date(expires).getTime(),attempts:0,consumed:false});
   return {rowCount:1,rows:[]};
  }
  if(sql.startsWith("update human_check_challenges")){
   const [hash,answerHash]=params as [string,string];
   const row=rows.get(String(hash));
   if(!row||row.consumed||row.expiresAt<=Date.now()||row.attempts>=5)return {rowCount:0,rows:[]};
   const correct=row.answerHash===answerHash;
   row.attempts++;
   if(correct||row.attempts>=5)row.consumed=true;
   return {rowCount:1,rows:[{correct}]};
  }
  throw new Error("Unexpected SQL in human-check test");
 };
 return {service:createHumanCheckService(execute),rows};
}
function unpack(token:string){
 const payload=token.split(".")[0];
 return JSON.parse(Buffer.from(payload,"base64url").toString("utf8")) as {nonce:string;expires:number};
}
function answerFor(question:string){
 const match=question.match(/(\d+)\s*\+\s*(\d+)/);
 assert.ok(match,"question should contain two operands");
 return String(Number(match[1])+Number(match[2]));
}

test("issues an opaque persisted challenge and accepts its correct answer once",async()=>{
 const {service}=createFixture();
 const challenge=await service.issueHumanCheck();
 assert.match(challenge.question,/حاصل جمع/);
 assert.ok(challenge.challenge.includes("."));
 const payload=unpack(challenge.challenge);
 assert.deepEqual(Object.keys(payload).sort(),["expires","nonce"]);
 const answer=answerFor(challenge.question);
 assert.equal(await service.verifyHumanCheck(challenge.challenge,answer),true);
 assert.equal(await service.verifyHumanCheck(challenge.challenge,answer),false);
});

test("normalizes Persian and Arabic-Indic answer digits",async()=>{
 const {service}=createFixture();
 const challenge=await service.issueHumanCheck();
 const answer=answerFor(challenge.question);
 const persian=answer.replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
 assert.equal(await service.verifyHumanCheck(challenge.challenge,persian),true);
});

test("rejects malformed, tampered, and expired challenges",async()=>{
 const {service,rows}=createFixture();
 assert.equal(await service.verifyHumanCheck("not-a-token","2"),false);
 const challenge=await service.issueHumanCheck();
 const [payload,signature]=challenge.challenge.split(".");
 assert.equal(await service.verifyHumanCheck(payload+"."+("0".repeat(signature.length)),answerFor(challenge.question)),false);
 const data=unpack(challenge.challenge);
 const hash=createHash("sha256").update(data.nonce).digest("hex");
 const row=rows.get(hash);
 assert.ok(row);
 row!.expiresAt=Date.now()-1;
 assert.equal(await service.verifyHumanCheck(challenge.challenge,answerFor(challenge.question)),false);
});

test("counts failed answers and consumes the challenge after five attempts",async()=>{
 const {service,rows}=createFixture();
 const challenge=await service.issueHumanCheck();
 const data=unpack(challenge.challenge);
 const hash=createHash("sha256").update(data.nonce).digest("hex");
 for(let i=0;i<5;i++)assert.equal(await service.verifyHumanCheck(challenge.challenge,"99"),false);
 assert.equal(rows.get(hash)?.attempts,5);
 assert.equal(rows.get(hash)?.consumed,true);
 assert.equal(await service.verifyHumanCheck(challenge.challenge,answerFor(challenge.question)),false);
});

test("allows only one successful verification under concurrent requests",async()=>{
 const {service}=createFixture();
 const challenge=await service.issueHumanCheck();
 const answer=answerFor(challenge.question);
 const results=await Promise.all([
  service.verifyHumanCheck(challenge.challenge,answer),
  service.verifyHumanCheck(challenge.challenge,answer)
 ]);
 assert.equal(results.filter(Boolean).length,1);
});

test("fails closed when the database is unavailable",async()=>{
 const fixture=createFixture();
 const challenge=await fixture.service.issueHumanCheck();
 const failing:HumanCheckQuery=async()=>{throw new Error("database unavailable");};
 const service=createHumanCheckService(failing);
 await assert.rejects(()=>service.issueHumanCheck(),/database unavailable/);
 await assert.rejects(()=>service.verifyHumanCheck(challenge.challenge,answerFor(challenge.question)),/database unavailable/);
});
