"use client";

import Link from "next/link";
import {useEffect,useMemo,useState} from "react";
import {api} from "../../lib/api";

type ModuleItem={id:number;code:string;title:string;core:string;lifecycle:string;record_count:number;route?:string|null;description?:string|null};
type MenuNode={id:string|number;menu_key:string|null;parent_id:string|number|null;title:string;path:string;sort_order:number;permission:string|null;child_items?:MenuNode[]};
type MenuResponse={items:MenuNode[]};

const PANEL_DESCRIPTIONS:Record<string,string>={
 "01-dashboard":"وضعیت کل سامانه، شاخص‌ها و فرمان‌های مدیریتی",
 "02-organizations":"هلدینگ، شرکت، شعب، واحدها و ساختار سازمانی",
 "03-users-access":"حساب‌ها، نقش‌ها، مجوزها و امنیت ورود",
 "04-customers-360":"پرونده یکپارچه مشتری، ارتباطات و خدمات",
 "05-smart-calendar":"تقویم سازمانی، تعطیلات و زمان‌بندی",
 "06-business-rules":"قواعد کسب‌وکار، گردش کار و اتوماسیون",
 "07-sla":"سطح خدمت، تعهدات و پایش عملکرد",
 "08-accounting-finance":"حسابداری، خزانه، بودجه و کنترل مالی",
 "09-commerce-stores":"کالاها، فروشگاه‌ها، سفارش و زنجیره تأمین",
 "10-domains":"دامنه‌های سازمانی، فروشگاهی و گواهی اتصال",
 "11-merchants":"پذیرندگان، قراردادها و تسویه",
 "12-sellers":"فروشندگان، فروشگاه، کمیسیون و تسویه",
 "13-payments-settlement":"درگاه‌ها، پرداخت، بازپرداخت و دفترکل",
 "14-form-builder":"تعریف فرم، فیلد، اعتبارسنجی و انتشار",
 "15-menu-builder":"منوی مرکزی، ترتیب، جایگاه و مجوزها",
 "16-page-builder":"صفحه‌ها، بلوک‌ها، قالب و انتشار",
 "17-frontend-management":"قالب ظاهری، Header، Footer و ترجمه",
 "18-notifications":"پیامک، ایمیل، اعلان درون‌سامانه و صف ارسال",
 "19-documents-governance":"زونکن دیجیتال، OCR، گردش اسناد و ممیزی",
 "20-system-settings":"یکپارچه‌سازی، API، نگهداری و سلامت سامانه"
};

function normalize(nodes:MenuNode[]){return [...nodes].sort((a,b)=>a.sort_order-b.sort_order||String(a.id).localeCompare(String(b.id)))}
function routeOf(path:string){return path&&path!=="#"?path:""}

export default function Admin(){
 const [me,setMe]=useState<any>(null);
 const [modules,setModules]=useState<ModuleItem[]>([]);
 const [menuItems,setMenuItems]=useState<MenuNode[]>([]);
 const [health,setHealth]=useState<{status?:string;database?:string}>({});
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true);
 const [q,setQ]=useState("");

 useEffect(()=>{let alive=true;
  (async()=>{
   try{
    const [session,catalog,tree,h]=await Promise.allSettled([
     api<any>("/api/auth/me"),
     api<any>("/api/platform/modules"),
     api<MenuResponse>("/api/dashboard/menu-tree?panel=admin"),
     fetch("/health",{credentials:"include",cache:"no-store"}).then(x=>x.ok?x.json():{})
    ]);
    if(!alive)return;
    if(session.status==="fulfilled")setMe(session.value.user);
    if(catalog.status==="fulfilled")setModules(catalog.value.items||[]);
    if(tree.status==="fulfilled")setMenuItems(normalize(tree.value.items||[]));
    else setError("دریافت منوی مرکزی از پایگاه داده ناموفق بود.");
    if(h.status==="fulfilled")setHealth(h.value);
    if(session.status==="rejected"&&catalog.status==="rejected")setError("نشست یا سرویس مرکزی در دسترس نیست.");
   }catch(e){
    if(alive)setError(e instanceof Error?e.message:"خطا در دریافت اطلاعات مرکز مدیریت");
   }finally{if(alive)setLoading(false)}
  })();
  return()=>{alive=false};
 },[]);

 const totals=useMemo(()=>({
  records:modules.reduce((n,m)=>n+(m.record_count||0),0),
  active:modules.filter(m=>m.lifecycle==="active"||m.lifecycle==="operational").length,
  cores:new Set(modules.map(m=>m.core)).size
 }),[modules]);
 const moduleByCode=useMemo(()=>new Map(modules.map(m=>[m.code,m])),[modules]);
 const panels=useMemo(()=>{
  const needle=q.trim().toLocaleLowerCase("fa-IR");
  const source=normalize(menuItems);
  return source.filter(panel=>{
   if(!needle)return true;
   const children=normalize(panel.child_items||[]);
   return [panel.menu_key||"",panel.title,PANEL_DESCRIPTIONS[panel.menu_key||""]||"",...children.map(x=>x.title)].join(" ").toLocaleLowerCase("fa-IR").includes(needle);
  });
 },[menuItems,q]);

 return <main className="admin-dashboard canonical-dashboard" dir="rtl">
  <section className="dashboard-hero">
   <div className="dashboard-hero-copy">
    <span className="hero-kicker">مرکز فرماندهی · نگار آذین فدک · نسخه ۲۰۲۶</span>
    <h1>مرکز مدیریت سازمان</h1>
    <p>یک داشبورد واحد برای پنل‌های اصلی سازمان. عنوان، ترتیب و مسیر هر پنل مستقیماً از منوی مرکزی پایگاه داده دریافت می‌شود.</p>
    <div className="dashboard-identity"><span className="identity-dot"/><b>{me?.fullName||me?.email||"کاربر مدیریتی"}</b><span>فضای مدیریت</span></div>
    <nav className="dashboard-quick-actions" aria-label="دسترسی سریع">
     <Link href="/admin" className="dashboard-quick-action dashboard-quick-action-primary"><span aria-hidden="true">▦</span><span><b>پیشخوان مدیریت</b><small>بازگشت به داشبورد مرکزی</small></span><i aria-hidden="true">←</i></Link>
     <Link href="/" target="_blank" rel="noopener noreferrer" className="dashboard-quick-action"><span aria-hidden="true">↗</span><span><b>مشاهده سایت اصلی</b><small>sookar.ir · باز شدن در زبانه جدید</small></span><i aria-hidden="true">↗</i></Link>
     <Link href="/store" target="_blank" rel="noopener noreferrer" className="dashboard-quick-action"><span aria-hidden="true">▣</span><span><b>مشاهده فروشگاه</b><small>صفحه اصلی کالاها و دسته‌بندی‌ها</small></span><i aria-hidden="true">↗</i></Link>
    </nav>
   </div>
   <div className="dashboard-hero-side">
    <div className="hero-status"><i className={health.database==="ok"?"online":""}/><span>پایگاه داده</span><b>{health.database==="ok"?"متصل":"در حال بررسی"}</b></div>
    <div className="hero-clock">ساختار مرکزی · {menuItems.length.toLocaleString("fa-IR")} پنل<br/><small>زیرمنوها از منوی مرکزی سازمان</small></div>
   </div>
  </section>

  {error&&<div className="error dashboard-error" role="alert">{error}</div>}

  <section className="executive-kpis">
   <article><span>پنل‌های اصلی</span><b>{menuItems.length.toLocaleString("fa-IR")}</b><small>از API منوی مرکزی</small></article>
   <article><span>ماژول‌های دریافتی</span><b>{modules.length.toLocaleString("fa-IR")}</b><small>از API مرکزی</small></article>
   <article><span>ماژول‌های فعال</span><b>{totals.active.toLocaleString("fa-IR")}</b><small>طبق وضعیت ثبت‌شده</small></article>
   <article><span>رکوردهای عملیاتی</span><b>{totals.records.toLocaleString("fa-IR")}</b><small>طبق شمارش API</small></article>
  </section>

  <section className="dashboard-toolbar">
   <div><span className="section-kicker">CENTRAL MENU · 2026</span><h2>پنل‌های مرکزی سازمان</h2><p>انتخاب هر پنل یا زیرمنو، شما را به مسیر ثبت‌شده در پایگاه داده می‌برد.</p></div>
   <label className="dashboard-search"><span>⌕</span><input value={q} onChange={e=>setQ(e.target.value)} placeholder="جستجوی پنل یا زیرمنو..." aria-label="جستجوی پنل یا زیرمنو"/></label>
  </section>

  <section className="canonical-panel-grid">
   {panels.map(panel=>{
    const key=panel.menu_key||String(panel.id);
    const module=moduleByCode.get(key);
    const route=routeOf(panel.path);
    const children=normalize(panel.child_items||[]);
    return <article className="canonical-panel-card" key={key}>
     <header className="canonical-panel-head">
      <span className="canonical-panel-number">{key.match(/^\d{2}/)?.[0]||String(panel.sort_order).padStart(2,"0")}</span>
      <div className="canonical-panel-heading"><h3>{panel.title}</h3><p>{PANEL_DESCRIPTIONS[key]||"دسترسی یکپارچه به قابلیت‌های این پنل"}</p></div>
      <span className={"canonical-panel-status "+(module?(module.lifecycle==="active"||module.lifecycle==="operational"?"is-active":"is-idle"):"is-unknown")}>{module?(module.lifecycle==="active"||module.lifecycle==="operational"?"فعال":"ثبت‌شده"):"پنل مرجع"}</span>
     </header>
     <div className="canonical-panel-links">
      {children.slice(0,5).map((child,index)=>{
       const href=routeOf(child.path);
       return href?<Link href={href} key={child.id}><span>{String(index+1).padStart(2,"0")}</span><b>{child.title}</b><i>↗</i></Link>:<span key={child.id}><span>{String(index+1).padStart(2,"0")}</span><b>{child.title}</b></span>;
      })}
      {children.length>5&&<div className="canonical-panel-more">+{(children.length-5).toLocaleString("fa-IR")} زیرمنوی دیگر در منوی مرکزی</div>}
     </div>
     <footer><span>{children.length.toLocaleString("fa-IR")} زیرمنو</span>{route?<Link href={route}>ورود به پنل <b>←</b></Link>:<span>مسیر پنل تعریف نشده</span>}</footer>
    </article>;
   })}
   {!panels.length&&<div className="dashboard-empty large">{loading?"در حال دریافت منوی مرکزی از پایگاه داده...":"پنلی برای نمایش از API دریافت نشد."}</div>}
  </section>
  {!loading&&modules.length===0&&<div className="dashboard-empty large">کاتالوگ وضعیت ماژول‌ها از API دریافت نشد. وضعیت سرویس مرکزی باید بررسی شود.</div>}
 </main>;
}
