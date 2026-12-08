import {createHash,createHmac,randomBytes,timingSafeEqual} from "node:crypto";
import {query} from "./db.js";

const secret=()=>{
 const value=process.env.JWT_SECRET||"development-only-change-me";
 if(process.env.NODE_ENV==="production"&&(value.length<32||value==="development-only-change-me")){
  throw new Error("JWT_SECRET must be configured with at least 32 characters in production");
 }
 return value;
};
const sign=(payload:string)=>createHmac("sha256",secret()).update(payload).digest("hex");

export async function issueHumanCheck(){
 const a=1+Math.floor(Math.random()*9),b=1+Math.floor(Math.random()*9),nonce=randomBytes(24).toString("hex"),expires=Date.now()+300000;
 const payload=Buffer.from(JSON.stringify({a,b,nonce,expires})).toString("base64url");
 await query("delete from human_check_challenges where expires_at < now() - interval '1 day'");
 await query("insert into human_check_challenges(nonce_hash,expires_at) values($1,to_timestamp($2 / 1000.0))",[createHash("sha256").update(nonce).digest("hex"),expires]);
 return {challenge:payload+"."+sign(payload),question:"حاصل جمع "+a+" + "+b+" چند است؟"};
}

export async function verifyHumanCheck(token:string,answer:string){
 try{
  const parts=token.split(".");
  if(parts.length!==2)return false;
  const [payload,mac]=parts;
  if(!payload||!/^[a-f0-9]{64}$/i.test(mac))return false;
  const expected=Buffer.from(sign(payload),"hex"),provided=Buffer.from(mac,"hex");
  if(expected.length!==provided.length||!timingSafeEqual(expected,provided))return false;
  const d=JSON.parse(Buffer.from(payload,"base64url").toString("utf8")) as {a:number;b:number;nonce:string;expires:number};
  if(!/^[a-f0-9]{48}$/i.test(d.nonce)||!Number.isFinite(d.expires)||Date.now()>=d.expires)return false;
  const correct=Number(answer)===d.a+d.b;
  const result=await query(
   "update human_check_challenges set attempts=attempts+1,consumed_at=case when $2::boolean or attempts+1>=5 then now() else consumed_at end where nonce_hash=$1 and consumed_at is null and expires_at>now() and attempts<5 returning nonce_hash",
   [createHash("sha256").update(d.nonce).digest("hex"),correct]
  );
  return correct&&Boolean(result.rowCount);
 }catch{return false;}
}
