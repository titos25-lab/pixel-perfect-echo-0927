import {createFileRoute,redirect,Link} from "@tanstack/react-router";
import {useEffect,useState,type FormEvent} from "react";
import {HandHeart,Heart,RefreshCw,CheckCircle2,LockKeyhole} from "lucide-react";
import {Button} from "@/components/ui/button";
import {supabase} from "@/integrations/supabase/client";
import {useAuth} from "@/features/account/auth-context";

export const Route=createFileRoute("/oracao")({ssr:false,beforeLoad:async()=>{const {data}=await supabase.auth.getUser();if(!data.user)throw redirect({to:"/auth"});},head:()=>({meta:[{title:"Pedidos de oração — Ágape"},{name:"description",content:"Uma comunidade que ora e apoia os seus membros."},{property:"og:title",content:"Pedidos de oração — Ágape"},{property:"og:description",content:"Partilha pedidos de oração e apoia os membros da comunidade Ágape."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary_large_image"}]}),component:PrayerWall});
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
  const [pr,sp]=await Promise.all([
   (supabase.from("prayer_requests" as any) as any).select("id,user_id,body,is_answered,created_at").order("created_at",{ascending:false}).limit(100),
   (supabase.from("prayer_supports" as any) as any).select("prayer_request_id,user_id")
  ]);
  if(pr.error||sp.error)throw new Error("Não foi possível carregar os pedidos. Confirma se a migração de oração foi aplicada no Supabase.");
  const list=(pr.data??[]) as Prayer[];
  const count:Record<string,number>={};const own:string[]=[];
  (sp.data??[]).forEach((x:any)=>{count[x.prayer_request_id]=(count[x.prayer_request_id]??0)+1;if(x.user_id===user?.id)own.push(x.prayer_request_id);});
  const ids=[...new Set(list.map(x=>x.user_id))];
  const profileResult=ids.length?await supabase.from("member_profiles").select("user_id,display_name,photo_path").in("user_id",ids):{data:[],error:null};
  if(profileResult.error)throw new Error("Não foi possível carregar os autores.");
  const people:Record<string,Member>={};(profileResult.data??[]).forEach(p=>people[p.user_id]=p as Member);
  setItems(list);setCounts(count);setSupported(own);setMembers(people);
 }
 async function refresh(){setLoading(true);setError("");try{await load();}catch(e){setError(e instanceof Error?e.message:"Erro ao carregar.");}finally{setLoading(false);}}
 useEffect(()=>{if(user)void refresh();},[user?.id]);
 async function publish(e:FormEvent){e.preventDefault();if(!user||body.trim().length<3||busy)return;setBusy(true);setError("");setNotice("");const {error:err}=await (supabase.from("prayer_requests" as any) as any).insert({user_id:user.id,body:body.trim()});if(err)setError("Não foi possível publicar o pedido. Tenta novamente.");else{setBody("");setNotice("O teu pedido foi partilhado com a comunidade.");await load();}setBusy(false);}
 async function toggle(item:Prayer){if(!user||busy)return;setBusy(true);setError("");const result=supported.includes(item.id)?await (supabase.from("prayer_supports" as any) as any).delete().eq("prayer_request_id",item.id).eq("user_id",user.id):await (supabase.from("prayer_supports" as any) as any).insert({prayer_request_id:item.id,user_id:user.id});if(result.error)setError("Não foi possível actualizar o apoio de oração.");else await load();setBusy(false);}
 async function markAnswered(item:Prayer){if(!user||item.user_id!==user.id||busy)return;setBusy(true);const {error:err}=await (supabase.from("prayer_requests" as any) as any).update({is_answered:!item.is_answered}).eq("id",item.id).eq("user_id",user.id);if(err)setError("Não foi possível actualizar o pedido.");else await load();setBusy(false);}
 async function remove(item:Prayer){if(!user||item.user_id!==user.id||busy||!window.confirm("Eliminar este pedido de oração?"))return;setBusy(true);const {error:err}=await (supabase.from("prayer_requests" as any) as any).delete().eq("id",item.id).eq("user_id",user.id);if(err)setError("Não foi possível eliminar o pedido.");else await load();setBusy(false);}
 const myRequests=items.filter(item=>item.user_id===user?.id);
 const peoplePrayingForMe=myRequests.reduce((total,item)=>total+(counts[item.id]??0),0);
 return <section className="container mx-auto max-w-3xl px-4 pb-24 pt-7">
  <div className="mb-6"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-800">Ágape · Comunidade</p><h1 className="mt-1 text-3xl font-semibold">Pedidos de oração</h1><p className="mt-2 text-base font-semibold text-foreground">Ore por alguém. Seja a resposta de Deus em oração.</p><p className="mt-2 text-sm leading-6 text-muted-foreground">Partilha o que está no teu coração e encontra uma comunidade disposta a interceder contigo. Cada oração é uma demonstração de cuidado.</p></div>
  <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-950"><div className="flex items-start gap-3"><HandHeart size={22} className="mt-0.5 shrink-0"/><div><p className="text-sm font-semibold">Não estás sozinho(a).</p><p className="mt-1 text-xs leading-5 text-emerald-900">Os membros podem demonstrar apoio e comprometer-se a orar por ti. Evita publicar dados pessoais ou informações privadas de terceiros.</p></div></div><div className="mt-4 flex items-center justify-between gap-3 border-t border-emerald-200 pt-3"><div><p className="text-xs text-emerald-900">Pessoas a orar pelos teus pedidos</p><p className="text-2xl font-bold tabular-nums">{peoplePrayingForMe}</p></div><span className="text-right text-xs leading-5 text-emerald-900">{myRequests.length===0?"Partilha um pedido para receber oração.":myRequests.length===1?"Com base no teu pedido activo.":`Somatório dos ${myRequests.length} pedidos que partilhaste.`}</span></div></div>
  <form onSubmit={publish} className="rounded-2xl border bg-card p-4 shadow-sm"><label htmlFor="prayer-body" className="text-sm font-semibold">Partilha um pedido</label><textarea id="prayer-body" value={body} onChange={e=>setBody(e.target.value)} maxLength={1200} rows={4} placeholder="Escreve o teu pedido de oração…" className="mt-3 w-full resize-y rounded-xl border bg-background p-3 text-sm outline-none focus:ring-2 focus:ring-emerald-700/30"/><div className="mt-3 flex items-center justify-between gap-3"><span className="text-xs text-muted-foreground">{body.length}/1200</span><Button type="submit" disabled={busy||body.trim().length<3}>{busy?"A publicar…":"Partilhar pedido"}</Button></div></form>
  {notice&&<p role="status" className="mt-3 text-sm text-emerald-800">{notice}</p>}{error&&<p role="alert" className="mt-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
  <div className="mt-7 flex items-center justify-between"><h2 className="text-lg font-semibold">A comunidade está a orar</h2><Button variant="ghost" size="icon" aria-label="Actualizar pedidos" disabled={loading} onClick={()=>void refresh()}><RefreshCw size={17}/></Button></div>
  <div className="mt-4 space-y-4">{items.map(item=>{const person=members[item.user_id];const own=item.user_id===user?.id;return <article key={item.id} className="rounded-2xl border bg-card p-4 sm:p-5"><div className="flex items-center gap-3"><div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-100 font-semibold text-emerald-950">{person?.photo_path?<img src={supabase.storage.from("agape-member-photos").getPublicUrl(person.photo_path).data.publicUrl} alt="" className="size-full object-cover"/>:(person?.display_name??"M").slice(0,1).toUpperCase()}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{person?.display_name??"Membro Ágape"}{own?" · Tu":""}</p><p className="text-xs text-muted-foreground">{new Date(item.created_at).toLocaleString("pt-MZ")}</p></div>{item.is_answered&&<span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-semibold text-emerald-900"><CheckCircle2 size={12}/> Respondido</span>}</div><p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7">{item.body}</p><div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3"><Button type="button" size="sm" variant={supported.includes(item.id)?"secondary":"outline"} disabled={busy||own} onClick={()=>void toggle(item)}><Heart size={15} fill={supported.includes(item.id)?"currentColor":"none"}/>{supported.includes(item.id)?"Estás a orar":"Estou a orar"} · {counts[item.id]??0}</Button>{own&&<div className="flex gap-1"><Button type="button" size="sm" variant="ghost" onClick={()=>void markAnswered(item)} disabled={busy}>{item.is_answered?"Reabrir pedido":"Marcar respondido"}</Button><Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={()=>void remove(item)} disabled={busy}>Eliminar</Button></div>}</div></article>;})}
   {!loading&&items.length===0&&<div className="rounded-2xl border border-dashed p-10 text-center"><LockKeyhole className="mx-auto text-muted-foreground" size={28}/><p className="mt-3 font-medium">Ainda não há pedidos de oração.</p><p className="mt-1 text-sm text-muted-foreground">Sê o primeiro a partilhar um pedido com a comunidade.</p></div>}
   {loading&&<p className="py-8 text-center text-sm text-muted-foreground">A carregar pedidos…</p>}
  </div>
  <p className="mt-6 text-center text-xs text-muted-foreground">Os pedidos são visíveis apenas para membros autenticados. <Link to="/privacidade" className="underline underline-offset-2">Política de privacidade</Link>.</p>
 </section>;
}
