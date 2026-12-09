"use client";

import {Suspense,useEffect,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {api} from "../../lib/api";
import AdminSidebar from "./AdminSidebar";
import AdminAppearance from "./AdminAppearance";
import GlobalAIAssistant from "./GlobalAIAssistant";

type CommandMenuNode={id:string|number;menu_key:string|null;title:string;path:string;child_items?:CommandMenuNode[]};
type CommandItem={id:string;title:string;href:string;description:string};

function CommandCenter(){
 const [open,setOpen]=useState(false),[query,setQuery]=useState("");
 const [items,setItems]=useState<CommandItem[]>([]);
 useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();setOpen(true)}if(e.key==="Escape")setOpen(false)};window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey)},[]);
 useEffect(()=>{let alive=true;
  api<{items:CommandMenuNode[]}>("/api/dashboard/menu-tree?panel=admin").then(result=>{
   const flat:CommandItem[]=[];
   const visit=(nodes:CommandMenuNode[])=>{for(const node of nodes){
    if(node.path&&node.path!=="#")flat.push({id:String(node.id),title:node.title,href:node.path,description:node.menu_key||"منوی مرکزی سازمان"});
    visit(node.child_items||[]);
   }};
   visit(result.items||[]);
   if(alive)setItems(flat);
  }).catch(()=>{if(alive)setItems([])});
  return()=>{alive=false};
 },[]);
 const filtered=items.filter(x=>!query||[x.title,x.description,x.href].join(" ").toLocaleLowerCase("fa-IR").includes(query.toLocaleLowerCase("fa-IR")));
 return <><button type="button" className="command-trigger" onClick={()=>setOpen(true)} aria-label="باز کردن جستجوی سریع"><span>⌕</span><b>جستجوی سریع در مرکز مدیریت</b><kbd>Ctrl K</kbd></button>{open&&<div className="command-overlay" role="dialog" aria-modal="true" onMouseDown={()=>setOpen(false)}><div className="command-palette" onMouseDown={e=>e.stopPropagation()}><div className="command-palette-head"><span>فرمان سریع</span><button onClick={()=>setOpen(false)} aria-label="بستن">×</button></div><input autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder="جستجو در بخش‌های مرکز مدیریت..."/><div className="command-results">{filtered.map(item=><Link key={item.id} href={item.href} onClick={()=>setOpen(false)}><span className="command-result-icon">↗</span><div><b>{item.title}</b><small>{item.description}</small></div><kbd>↵</kbd></Link>)}{!filtered.length&&<div className="command-no-result">نتیجه‌ای از منوی مرکزی دریافت نشد.</div>}</div><footer><span>ESC بستن</span><span>↑↓ پیمایش</span><span>Ctrl K جستجوی سریع</span></footer></div></div>}</>;
}

export default function AdminLayout({children}:{children:React.ReactNode}){
 const router=useRouter();
 async function logout(){try{await api("/api/auth/logout",{method:"POST"})}finally{router.replace("/login");router.refresh()}}
 return <div className="enterprise-shell"><Suspense fallback={<aside className="enterprise-sidebar" aria-hidden="true"/>}><AdminSidebar/></Suspense><main className="enterprise-main"><header className="enterprise-topbar"><div className="topbar-title"><div className="topbar-breadcrumb"><span>سازمان</span><i>›</i><b>مرکز مدیریت</b></div><h1>مرکز مدیریت نگار آذین فدک</h1><div className="topbar-context"><span>هسته مرکزی کسب‌وکار</span><span>۵۰ بخش عملیاتی</span><span>RTL · 2026</span></div></div><div className="topbar-actions"><Link href="/admin/ai-workshop" style={{display:"inline-flex",alignItems:"center",justifyContent:"center",gap:7,minHeight:38,padding:"8px 12px",borderRadius:10,background:"linear-gradient(110deg,#0f766e,#2563eb)",color:"#fff",textDecoration:"none",fontSize:12,fontWeight:900,whiteSpace:"nowrap"}}>✳ کارگاه هوشمند</Link><CommandCenter/><button className="top-icon-button" type="button" title="اعلان‌ها" aria-label="اعلان‌ها">♢<i/></button><AdminAppearance/><span className="system-state"><i/> سرویس مرکزی متصل</span><button className="top-user" type="button" title="خروج" onClick={logout}><span>ن</span><b>مدیر</b></button></div></header><div className="enterprise-context-bar"><div><span className="context-label">محیط فعال</span><strong>مرکز مدیریت سازمان</strong></div><div className="context-selects"><span>سازمان اصلی</span><span>شرکت فعال</span><span>دوره مالی جاری</span></div><Link href="/admin/updates">وضعیت انتشار ↗</Link></div>{children}</main><GlobalAIAssistant/></div>
}