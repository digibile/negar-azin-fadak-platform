import test from "node:test";
import assert from "node:assert/strict";
import {validateModuleRecordInput,type ModuleRecordField} from "./module-record-validation.js";

const fields:ModuleRecordField[]=[
 {field_key:"employee_code",title:"کد پرسنلی",field_type:"text",required:true},
 {field_key:"salary",title:"حقوق پایه",field_type:"number",required:true},
 {field_key:"start_date",title:"تاریخ شروع",field_type:"date",required:false},
 {field_key:"active",title:"فعال",field_type:"boolean",required:false},
 {field_key:"department",title:"واحد",field_type:"select",required:true,options:{options:["مالی","تجارت"]}},
 {field_key:"notes",title:"توضیحات",field_type:"textarea",required:false}
];

test("validates required schema fields and normalizes numeric values",()=>{
 const result=validateModuleRecordInput({title:"  پرونده کارمند  ",status:"active",fields,data:{
  employee_code:"E-100",salary:"125000000",start_date:"2026-12-07",active:false,department:"مالی",notes:"ثبت آزمایشی"
 }});
 assert.equal(result.ok,true);
 if(!result.ok)return;
 assert.equal(result.title,"پرونده کارمند");
 assert.equal(result.data.salary,125000000);
 assert.equal(result.data.active,false);
});

test("rejects missing required fields",()=>{
 const result=validateModuleRecordInput({title:"پرونده",status:"active",fields,data:{employee_code:"E-100",salary:0,department:""}});
 assert.equal(result.ok,false);
 if(!result.ok)assert.match(result.error,/واحد/);
});

test("rejects unknown fields instead of persisting unregistered data",()=>{
 const result=validateModuleRecordInput({title:"پرونده",status:"active",fields,data:{employee_code:"E-100",salary:100,department:"مالی",is_admin:true}});
 assert.equal(result.ok,false);
 if(!result.ok)assert.match(result.error,/تعریف‌نشده/);
});

test("rejects invalid select choices, dates and non-finite numbers",()=>{
 const invalidSelect=validateModuleRecordInput({title:"پرونده",status:"active",fields,data:{employee_code:"E-100",salary:100,department:"مدیریت"}});
 assert.equal(invalidSelect.ok,false);
 const invalidDate=validateModuleRecordInput({title:"پرونده",status:"active",fields,data:{employee_code:"E-100",salary:100,department:"مالی",start_date:"2026-02-31"}});
 assert.equal(invalidDate.ok,false);
 const invalidNumber=validateModuleRecordInput({title:"پرونده",status:"active",fields,data:{employee_code:"E-100",salary:Number.NaN,department:"مالی"}});
 assert.equal(invalidNumber.ok,false);
});

test("allows empty optional values and normalizes them to null",()=>{
 const result=validateModuleRecordInput({title:"پرونده",status:"active",fields,data:{employee_code:"E-100",salary:0,department:"تجارت",start_date:"",notes:""}});
 assert.equal(result.ok,true);
 if(!result.ok)return;
 assert.equal(result.data.start_date,null);
 assert.equal(result.data.active,false);
});
