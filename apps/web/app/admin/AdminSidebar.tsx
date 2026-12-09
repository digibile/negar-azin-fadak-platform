"use client";

import Link from "next/link";
import {useEffect,useMemo,useState} from "react";
import {usePathname,useSearchParams} from "next/navigation";
import {api} from "../../lib/api";
import styles from "./AdminSidebar.module.css";

type MenuNode={
 id:string|number;
 menu_key:string|null;
 parent_id:string|number|null;
 title:string;
 path:string;
 icon?:string|null;
 sort_order:number;
 permission:string|null;
 children?:string[];
 child_items?:MenuNode[];
 is_shared?:boolean;
};
type MenuResponse={items:MenuNode[]};

function SearchIcon(){return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8"/><path d="m16 16 4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>}
function ChevronIcon(){return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
function HomeIcon(){return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3.5 10 8.5-7 8.5 7v10.5a1 1 0 0 1-1 1h-5.5v-6h-4v6H4.5a1 1 0 0 1-1-1V10Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/></svg>}
function CloseIcon(){return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>}

function normalize(nodes:MenuNode[]):MenuNode[]{return [...nodes].sort((a,b)=>a.sort_order-b.sort_order||String(a.id).localeCompare(String(b.id)))}
function routePath(path:string|undefined):string{
 if(!path||path==="#")return "";
 try{return new URL(path,"http://menu.local").pathname.replace(/\/$/,"")||"/"}catch{return ""}
}
function routeMatches(route:string,currentPath:string,currentSearch:string):boolean{
 if(routePath(route)!==currentPath)return false;
 const expected=new URL(route,"http://menu.local").searchParams;
 if(![...expected.keys()].length)return true;
 const actual=new URLSearchParams(currentSearch);
 return [...expected.entries()].every(([key,value])=>actual.getAll(key).includes(value));
}
function hasPath(node:MenuNode,path:string,search:string):boolean{
 if(routeMatches(node.path,path,search))return true;
 return (node.child_items||[]).some(child=>hasPath(child,path,search));
}
function filterMenuNodes(nodes:MenuNode[],query:string):MenuNode[]{
 return normalize(nodes).flatMap(node=>{
  const children=filterMenuNodes(node.child_items||[],query);
  const own=[node.title,node.menu_key||"",node.path||"",String(node.sort_order)].join(" ").toLocaleLowerCase("fa-IR").includes(query);
  if(!own&&!children.length)return [];
  return [{...node,child_items:own?normalize(node.child_items||[]):children}];
 });
}
function flattenTitles(nodes:MenuNode[]):string[]{return nodes.flatMap(node=>[node.title,...flattenTitles(node.child_items||[])])}

function TreeNode({node,pathname,search,closeMobile,depth}:{node:MenuNode;pathname:string;search:string;closeMobile:()=>void;depth:number}){
 const [expanded,setExpanded]=useState(false);
 const children=normalize(node.child_items||[]);
 const href=node.path&&node.path!=="#"?node.path:"";
 const active=(!!href&&routeMatches(href,pathname,search))||children.some(x=>hasPath(x,pathname,search));
 useEffect(()=>{if(active)setExpanded(true)},[active]);
 return <div className={styles["tree-child-node"]+" "+(active?styles["child-active"]:"")}>
  <div className={styles["tree-child-head"]}>
   <span className={styles["master-child-index"]}>{String(Math.floor(node.sort_order/10)||node.sort_order).padStart(2,"0")}</span>
   {href?<Link href={href} onClick={closeMobile}>{node.title}</Link>:<span aria-disabled="true">{node.title}</span>}
   {children.length>0&&<button type="button" className={styles["master-chevron-button"]} onClick={()=>setExpanded(x=>!x)} aria-expanded={expanded} aria-label={(expanded?"بستن ":"باز کردن ")+node.title}><span className={styles["master-chevron"]}><ChevronIcon/></span></button>}
  </div>
  {expanded&&children.length>0&&<div className={styles["tree-grandchildren"]}>
   {children.map(child=><TreeNode key={child.id} node={child} pathname={pathname} search={search} closeMobile={closeMobile} depth={depth+1}/>)}
  </div>}
 </div>;
}

export default function AdminSidebar(){
 const pathname=usePathname();
 const search=useSearchParams().toString();
 const [menuItems,setMenuItems]=useState<MenuNode[]>([]);
 const [query,setQuery]=useState("");
 const [error,setError]=useState("");
 const [open,setOpen]=useState<Record<string,boolean>>({});
 const [mobileOpen,setMobileOpen]=useState(false);
 const [updateAvailable,setUpdateAvailable]=useState(false);

 useEffect(()=>{
  let alive=true;
  api<MenuResponse>("/api/dashboard/menu-tree?panel=admin")
   .then(tree=>{if(alive)setMenuItems(normalize(tree.items||[]))})
   .catch(e=>{if(alive)setError(e instanceof Error?e.message:"خطا در دریافت ساختار منوی مرکزی")});
  api<{updateAvailable?:boolean}>("/api/platform/update-status")
   .then(x=>{if(alive)setUpdateAvailable(Boolean(x.updateAvailable))}).catch(()=>{});
  const timer=window.setInterval(async()=>{
   try{const x=await api<{updateAvailable?:boolean}>("/api/platform/update-status");if(alive)setUpdateAvailable(Boolean(x.updateAvailable))}catch{}
  },30000);
  return()=>{alive=false;window.clearInterval(timer)};
 },[]);

 const filtered=useMemo(()=>{
  const q=query.trim().toLocaleLowerCase("fa-IR");
  const source=q?filterMenuNodes(menuItems,q):normalize(menuItems);
  return source.map(item=>({
   code:item.menu_key||String(item.id),
   number:item.menu_key?.match(/^\d{2}/)?.[0]||String(item.sort_order).padStart(2,"0"),
   title:item.title,
   route:item.path&&item.path!=="#"?item.path:"",
   children:normalize(item.child_items||[])
  }));
 },[menuItems,query]);

 useEffect(()=>{
  const activeKeys:Record<string,boolean>={};
  for(const item of filtered){
   const active=(!!item.route&&routeMatches(item.route,pathname,search))||item.children.some(x=>hasPath(x,pathname,search));
   if(active)activeKeys[item.code]=true;
  }
  setOpen(v=>({...v,...activeKeys}));
 },[pathname,search,filtered]);

 function toggle(id:string){setOpen(v=>({...v,[id]:!v[id]}))}
 function closeMobile(){if(window.innerWidth<=900)setMobileOpen(false)}

 return <>
  <button type="button" className={styles["mobile-menu-toggle"]} onClick={()=>setMobileOpen(true)} aria-label="باز کردن منوی مرکزی"><span>☰</span><b>منوی سازمان</b></button>
  {mobileOpen&&<button type="button" className={styles["mobile-menu-overlay"]} onClick={()=>setMobileOpen(false)} aria-label="بستن منو"/>}
  <aside className={styles["enterprise-sidebar"]+" "+(mobileOpen?styles["mobile-open"]:"")} aria-label="منوی مرکزی سازمان">
   <div className={styles["enterprise-brand"]}>
    <div className={styles["brand-symbol"]} aria-hidden="true">ن</div>
    <div className={styles["enterprise-brand-copy"]}><strong>مرکز مدیریت نگار آذین فدک</strong><span>منوی مرکزی سازمان · نسخه ۲۰۲۶</span></div>
    <button type="button" className={styles["mobile-close"]} onClick={()=>setMobileOpen(false)} aria-label="بستن منو"><CloseIcon/></button>
   </div>
   <div className={styles["sidebar-command"]}>
    <Link className={styles["sidebar-command-main"]+(pathname==="/admin"?" "+styles["active"]:"")} href="/admin" onClick={closeMobile}>
     <span className={styles["sidebar-command-icon"]}><HomeIcon/></span><div><b>مرکز فرماندهی</b><small>نمای کلی و وضعیت سامانه</small></div>
    </Link>
    <label className={styles["sidebar-search"]}><span><SearchIcon/></span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="جستجوی منو و زیرمنو..." aria-label="جستجوی منو"/>{query&&<button type="button" aria-label="پاک کردن جستجو" onClick={()=>setQuery("")}>×</button>}</label>
   </div>
   <div className={styles["sidebar-caption"]}><span>منوی مرکزی سازمان</span></div>
   {error&&<div className={styles["sidebar-menu-error"]}>{error}</div>}
   <nav className={styles["master-nav"]}>
    {filtered.map(item=>{
     const expanded=Boolean(query)||Boolean(open[item.code]);
     const current=!!item.route&&routePath(item.route)===pathname;
     return <section className={styles["master-item"]+" "+(current?styles["is-current"]:"")+" "+(expanded?styles["is-open"]:"")} key={item.code}>
      <div className={styles["master-header"]}>
       <span className={styles["master-open"]}>{item.number}</span>
       {item.route?<Link className={styles["master-title-button"]} href={item.route} onClick={closeMobile}>
        <span className={styles["master-copy"]}><strong>{item.title}</strong><small>{item.children.length} قابلیت ثبت‌شده در منوی مرکزی</small></span>
       </Link>:<span className={styles["master-title-button"]}><span className={styles["master-copy"]}><strong>{item.title}</strong><small>مسیر پنل تعریف نشده است</small></span></span>}
       {item.children.length>0?<button type="button" className={styles["master-chevron-button"]} onClick={()=>toggle(item.code)} aria-expanded={expanded} aria-label={(expanded?"بستن ":"باز کردن ")+item.title}><span className={styles["master-chevron"]}><ChevronIcon/></span></button>:<span className={styles["master-chevron-button"]+" "+styles["empty-chevron"]}/>}
      </div>
      {expanded&&item.children.length>0&&<div className={styles["master-children"]}>
       {item.children.map(child=><TreeNode key={child.id} node={child} pathname={pathname} search={search} closeMobile={closeMobile} depth={0}/>)}
      </div>}
     </section>;
    })}
    {!filtered.length&&!error&&<div className={styles["sidebar-menu-error"]}>نتیجه‌ای در منوی مرکزی پیدا نشد.</div>}
    {!menuItems.length&&!error&&<div className={styles["sidebar-menu-error"]}>در حال دریافت منوی مرکزی از پایگاه داده...</div>}
   </nav>
   <footer className={styles["sidebar-footer"]}>
    <Link href="/admin/templates" onClick={closeMobile}><span>▦</span><div><b>کتابخانه مرکزی قالب‌ها</b><small>قالب پایه، فروشگاه، لندتک و پرداخت</small></div></Link>
    <Link href="/admin/editors" onClick={closeMobile}><span>✦</span><div><b>ویرایشگرهای سامانه</b><small>صفحه، فرم و منو</small></div></Link>
    <Link className={updateAvailable?styles["update-available"]:""} href="/admin/updates" onClick={closeMobile}><span>↻</span><div><b>نسخه و بروزرسانی {updateAvailable&&<em>نسخه جدید</em>}</b><small>{updateAvailable?"نسخه جدید GitHub آماده نصب است":"بررسی نسخه و نصب امن از GitHub"}</small></div></Link>
    <small className={styles["sidebar-version"]}>پنل‌های سازمانی · زیرمنوهای پایگاه داده · درخت چندلایه · RTL · Responsive</small>
   </footer>
  </aside>
 </>;
}
