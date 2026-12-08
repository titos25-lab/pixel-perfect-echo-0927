import {createFileRoute,redirect,Link} from "@tanstack/react-router";
import {useEffect,useState,type FormEvent} from "react";
import {Heart,RefreshCw,CheckCircle2,HandHeart,Trash2} from "lucide-react";
import {Button} from "@/components/ui/button";
import {supabase} from "@/integrations/supabase/client";
import {useAuth} from "@/features/account/auth-context";

export const Route=createFileRoute("/oracao")({ssr:false,beforeLoad:async()=>{const {data}=await supabase.auth.getUser();if(!data.user)throw redirect({to:"/auth"});},head:()=>({meta:[{title:"Oração — Ágape"},{name:"description",content:"Um espaço simples para partilhar pedidos e orar uns pelos outros."}]}),component:PrayerWall});
type Prayer={id:string;user_id:string;body:string;is_answered:boolean;created_at:string};
type Member={user_id:string;display_name:string;photo_path:string|null};
function PrayerWall(){
 const {user}=useAuth();
 const [items,setItems]=useState<Prayer[]>([]);
 const [members,setMembers]=useState<Record<string,Member>>({});
 const [supported,setSupported]=useState<string[]>([]);
 const [counts,setCounts]=useState<Record<string,number>>({});
 const [body,setBody]=useState("");
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 async function load(){
  const {data:pr,error:prError}=await (supabase.from("prayer_requests" as any) as any).select("id,user_id,body,is_answered,created_at").order("created_at",{ascending:false}).limit(100);
  if(prError)throw new Error("Não foi possível carregar os pedidos de oração. Tenta novamente.");
  const list=(pr??[]) as Prayer[];
  const {data:sp,error:spError}=await (supabase.from("prayer_supports" as any) as any).select("prayer_request_id,user_id");
  const count:Record<string,number>={};const own:string[]=[];
  if(!spError)(sp??[]).forEach((x:any)=>{count[x.prayer_request_id]=(count[x.prayer_request_id]??0)+1;if(x.user_id===user?.id)own.push(x.prayer_request_id);});
  const ids=[...new Set(list.map(x=>x.user_id))];
  const profileResult=ids.length?await supabase.from("member_profiles").select("user_id,display_name,photo_path").in("user_id",ids):{data:[],error:null};
  const people:Record<string,Member>={};(profileResult.data??[]).forEach(p=>people[p.user_id]=p as Member);
  setItems(list);setCounts(count);setSupported(own);setMembers(people);
 }
 async function refresh(){setLoading(true);setError("");try{await load();}catch(e){setError(e instanceof Error?e.message:"Ocorreu um erro.");}finally{setLoading(false);}}
 useEffect(()=>{if(user)void refresh();},[user?.id]);
 async function publish(e:FormEvent){e.preventDefault();if(!user||body.trim().length<3||busy)return;setBusy(true);setError("");setNotice("");const {error:err}=await (supabase.from("prayer_requests" as any) as any).insert({user_id:user.id,body:body.trim()});if(err)setError("Não foi possível publicar. Tenta novamente.");else{setBody("");setNotice("Pedido publicado.");await load();}setBusy(false);}
 async function toggle(item:Prayer){if(!user||busy)return;setBusy(true);setError("");const result=supported.includes(item.id)?await (supabase.from("prayer_supports" as any) as any).delete().eq("prayer_request_id",item.id).eq("user_id",user.id):await (supabase.from("prayer_supports" as any) as any).insert({prayer_request_id:item.id,user_id:user.id});if(result.error)setError("Não foi possível actualizar a oração.");else await load();setBusy(false);}
 async function markAnswered(item:Prayer){if(!user||item.user_id!==user.id||busy)return;setBusy(true);const {error:err}=await (supabase.from("prayer_requests" as any) as any).update({is_answered:!item.is_answered}).eq("id",item.id).eq("user_id",user.id);if(err)setError("Não foi possível actualizar o pedido.");else await load();setBusy(false);}
 async function remove(item:Prayer){if(!user||item.user_id!==user.id||busy||!window.confirm("Eliminar este pedido de oração?"))return;setBusy(true);const {error:err}=await (supabase.from("prayer_requests" as any) as any).delete().eq("id",item.id).eq("user_id",user.id);if(err)setError("Não foi possível eliminar.");else await load();setBusy(false);}
 return <main className="container mx-auto max-w-2xl px-4 pb-24 pt-6">
  <header className="mb-5"><p className="text-xs font-semibold uppercase tracking-wider text-primary">Ágape · Comunidade</p><h1 className="mt-1 text-2xl font-bold">Mural de oração</h1><p className="mt-1 text-sm text-muted-foreground">Partilha o que está no teu coração. Estamos aqui para orar uns pelos outros.</p></header>
  <form onSubmit={publish} className="mb-5 rounded-2xl border bg-card p-4">
   <div className="flex items-start gap-3">
    <div className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><HandHeart size={20}/></div>
    <div className="min-w-0 flex-1">
     <textarea aria-label="Escreve o teu pedido de oração" value={body} onChange={e=>setBody(e.target.value)} maxLength={1200} rows={3} placeholder="O que gostarias de colocar em oração?" className="w-full resize-none border-0 bg-transparent p-0 text-base leading-7 outline-none placeholder:text-muted-foreground focus:ring-0"/>
     <div className="mt-3 flex items-center justify-between border-t pt-3"><span className="text-xs text-muted-foreground">{body.length}/1200</span><Button type="submit" size="sm" disabled={busy||body.trim().length<3}>{busy?"A publicar…":"Publicar"}</Button></div>
    </div>
   </div>
  </form>
  {notice&&<p role="status" className="mb-3 text-sm text-emerald-700">{notice}</p>}
  {error&&<p role="alert" className="mb-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
  <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">Pedidos da comunidade</h2><Button variant="ghost" size="icon" aria-label="Actualizar mural" disabled={loading} onClick={()=>void refresh()}><RefreshCw size={16}/></Button></div>
  <div className="divide-y rounded-2xl border bg-card">
   {items.map(item=>{const person=members[item.user_id];const own=item.user_id===user?.id;return <article key={item.id} className="p-4">
    <div className="flex items-center gap-3">
     <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-muted font-semibold">{person?.photo_path?<img src={supabase.storage.from("agape-member-photos").getPublicUrl(person.photo_path).data.publicUrl} alt="" className="size-full object-cover"/>:(person?.display_name??"M").slice(0,1).toUpperCase()}</div>
     <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{person?.display_name??"Membro Ágape"}{own?" · Tu":""}</p><p className="text-xs text-muted-foreground">{new Date(item.created_at).toLocaleString("pt-MZ")}</p></div>
     {item.is_answered&&<span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-medium text-emerald-800"><CheckCircle2 size={12}/> Oração respondida</span>}
    </div>
    <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7">{item.body}</p>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
     <Button type="button" size="sm" variant="ghost" className="px-2" disabled={busy||own} onClick={()=>void toggle(item)}><Heart size={16} fill={supported.includes(item.id)?"currentColor":"none"}/>{supported.includes(item.id)?"Estás a orar":"Vou orar"} <span className="text-muted-foreground">{counts[item.id]??0}</span></Button>
     {own&&<div className="flex items-center gap-1"><Button type="button" size="sm" variant="ghost" onClick={()=>void markAnswered(item)} disabled={busy}>{item.is_answered?"Reabrir":"Marcar respondido"}</Button><Button type="button" size="icon" variant="ghost" aria-label="Eliminar pedido" className="text-destructive" onClick={()=>void remove(item)} disabled={busy}><Trash2 size={15}/></Button></div>}
    </div>
   </article>;})}
   {!loading&&items.length===0&&<div className="px-5 py-12 text-center"><HandHeart size={28} className="mx-auto text-muted-foreground"/><p className="mt-3 text-sm font-medium">Ainda não há pedidos.</p><p className="mt-1 text-sm text-muted-foreground">Sê a primeira pessoa a partilhar. A comunidade está aqui para ti.</p></div>}
   {loading&&<p className="py-10 text-center text-sm text-muted-foreground">A carregar o mural…</p>}
  </div>
  <p className="mt-4 text-center text-xs text-muted-foreground">Um espaço de respeito, cuidado e oração entre membros. <Link to="/privacidade" className="underline underline-offset-2">Privacidade</Link></p>
 </main>;
}
