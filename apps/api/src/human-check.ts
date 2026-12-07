import {createHash,createHmac,randomBytes,randomInt,timingSafeEqual} from "node:crypto";
import {query} from "./db.js";

type QueryResultLike={rowCount:number|null;rows:unknown[]};
export type HumanCheckQuery=(sql:string,params?:unknown[])=>Promise<QueryResultLike>;

const secret=()=>{
 const value=process.env.JWT_SECRET||"development-only-change-me";
 if(process.env.NODE_ENV==="production"&&value.length<32)throw new Error("JWT_SECRET must contain at least 32 characters in production");
 return value;
};
const sign=(payload:string)=>createHmac("sha256",secret()).update(payload).digest();
const hashNonce=(nonce:string)=>createHash("sha256").update(nonce).digest("hex");
const hashAnswer=(nonce:string,answer:string)=>createHmac("sha256",secret()).update(nonce+":"+answer).digest("hex");
const normalizeDigits=(value:string)=>value
 .replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
 .replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

export function createHumanCheckService(execute:HumanCheckQuery=query){
 async function issueHumanCheck(){
  const a=randomInt(1,10),b=randomInt(1,10),nonce=randomBytes(24).toString("hex"),expires=Date.now()+5*60*1000;
  const payload=Buffer.from(JSON.stringify({nonce,expires})).toString("base64url");
  const answerHash=hashAnswer(nonce,String(a+b));
  await execute(
   "insert into human_check_challenges(nonce_hash,answer_hash,expires_at) values($1,$2,$3)",
   [hashNonce(nonce),answerHash,new Date(expires).toISOString()]
  );
  return {challenge:payload+"."+sign(payload).toString("hex"),question:"حاصل جمع "+a+" + "+b+" چند است؟"};
 }

 async function verifyHumanCheck(token:string,answer:string){
  if(typeof token!=="string"||token.length>2048||typeof answer!=="string")return false;
  const parts=token.split(".");
  if(parts.length!==2||!parts[0]||!/^[a-f0-9]{64}$/i.test(parts[1]))return false;
  const [payload,mac]=parts;
  const expected=sign(payload),provided=Buffer.from(mac,"hex");
  if(provided.length!==expected.length||!timingSafeEqual(expected,provided))return false;

  let data:{nonce:string;expires:number};
  try{
   data=JSON.parse(Buffer.from(payload,"base64url").toString("utf8")) as {nonce:string;expires:number};
  }catch{return false;}
  if(!/^[a-f0-9]{48}$/i.test(data.nonce)||!Number.isFinite(data.expires)||Date.now()>=data.expires)return false;

  const normalized=normalizeDigits(answer.trim()).slice(0,64);
  const result=await execute(
   "update human_check_challenges set attempts=attempts+1,consumed_at=case when answer_hash=$2 or attempts+1>=5 then now() else consumed_at end where nonce_hash=$1 and consumed_at is null and expires_at>now() and attempts<5 returning (answer_hash=$2) as correct",
   [hashNonce(data.nonce),hashAnswer(data.nonce,normalized)]
  );
  const row=result.rows[0] as {correct?:boolean}|undefined;
  return Boolean(result.rowCount&&row?.correct);
 }
 return {issueHumanCheck,verifyHumanCheck};
}

const humanCheckService=createHumanCheckService();
export const issueHumanCheck=humanCheckService.issueHumanCheck;
export const verifyHumanCheck=humanCheckService.verifyHumanCheck;
