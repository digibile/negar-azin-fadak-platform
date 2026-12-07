export type ModuleRecordField = {
 field_key:string;
 title:string;
 field_type:"text"|"textarea"|"number"|"date"|"datetime"|"boolean"|"select";
 required:boolean;
 options?:{options?:unknown};
};

export type ModuleRecordValidationResult =
 | {ok:true;title:string;status:string;data:Record<string,unknown>}
 | {ok:false;error:string};

const isEmpty=(value:unknown)=>value===undefined||value===null||(typeof value==="string"&&value.trim()==="");

function validDate(value:string,datetime:boolean){
 if(datetime)return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$/.test(value)&&Number.isFinite(Date.parse(value));
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const parsed=new Date(value+"T00:00:00.000Z");
 return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;
}

export function validateModuleRecordInput(input:{
 title:unknown;
 status:unknown;
 data:unknown;
 fields:ModuleRecordField[];
}):ModuleRecordValidationResult{
 if(typeof input.title!=="string"||!input.title.trim()||input.title.trim().length>200)
  return {ok:false,error:"عنوان رکورد باید بین ۱ تا ۲۰۰ نویسه باشد."};
 if(typeof input.status!=="string"||!input.status.trim()||input.status.trim().length>60)
  return {ok:false,error:"وضعیت رکورد معتبر نیست."};
 if(!input.data||typeof input.data!=="object"||Array.isArray(input.data))
  return {ok:false,error:"ساختار داده‌های رکورد باید یک شیء معتبر باشد."};

 const source=input.data as Record<string,unknown>;
 const fields=new Map(input.fields.map(field=>[field.field_key,field]));
 const unknown=Object.keys(source).filter(key=>!fields.has(key));
 if(unknown.length)return {ok:false,error:"فیلدهای تعریف‌نشده ارسال شده‌اند: "+unknown.slice(0,5).join("، ")};

 const data:Record<string,unknown>={};
 for(const field of input.fields){
  const value=source[field.field_key];
  if(isEmpty(value)){
   if(field.required)return {ok:false,error:"فیلد الزامی «"+field.title+"» تکمیل نشده است."};
   data[field.field_key]=field.field_type==="boolean"?false:null;
   continue;
  }
  switch(field.field_type){
   case "text":
   case "textarea":{
    if(typeof value!=="string")return {ok:false,error:"مقدار فیلد «"+field.title+"» باید متن باشد."};
    const max=field.field_type==="textarea"?20000:1000;
    if(value.length>max)return {ok:false,error:"طول فیلد «"+field.title+"» بیش از حد مجاز است."};
    data[field.field_key]=value;
    break;
   }
   case "number":{
    const numeric=typeof value==="number"?value:typeof value==="string"&&value.trim()?Number(value):Number.NaN;
    if(!Number.isFinite(numeric))return {ok:false,error:"مقدار فیلد «"+field.title+"» باید عدد معتبر باشد."};
    data[field.field_key]=numeric;
    break;
   }
   case "date":
   case "datetime":{
    if(typeof value!=="string"||!validDate(value,field.field_type==="datetime"))
     return {ok:false,error:"تاریخ فیلد «"+field.title+"» معتبر نیست."};
    data[field.field_key]=value;
    break;
   }
   case "boolean":{
    if(typeof value!=="boolean")return {ok:false,error:"مقدار فیلد «"+field.title+"» باید روشن یا خاموش باشد."};
    data[field.field_key]=value;
    break;
   }
   case "select":{
    if(typeof value!=="string")return {ok:false,error:"مقدار فیلد «"+field.title+"» معتبر نیست."};
    const choices=Array.isArray(field.options?.options)?field.options?.options.filter((x):x is string=>typeof x==="string"):[];
    if(choices.length&&!choices.includes(value))return {ok:false,error:"گزینه انتخاب‌شده برای «"+field.title+"» معتبر نیست."};
    data[field.field_key]=value;
    break;
   }
   default:
    return {ok:false,error:"نوع فیلد «"+field.title+"» در سامانه پشتیبانی نمی‌شود."};
  }
 }
 return {ok:true,title:input.title.trim(),status:input.status.trim(),data};
}
