import {createFileRoute,redirect,Link} from "@tanstack/react-router";
import {useCallback,useEffect,useState} from "react";
import {Heart,RefreshCw,Play,Video,Volume2,VolumeX} from "lucide-react";
import {Button} from "@/components/ui/button";
import {supabase} from "@/integrations/supabase/client";
import {useAuth} from "@/features/account/auth-context";

export const Route=createFileRoute("/reels")({ssr:false,beforeLoad:async()=>{const {data}=await supabase.auth.getUser();if(!data.user)throw redirect({to:"/auth"});},head:()=>({meta:[{title:"Reels — Ágape"},{name:"description",content:"Vídeos curtos e momentos partilhados pela comunidade Ágape."},{property:"og:title",content:"Reels — Ágape"},{property:"og:description",content:"Descobre vídeos e momentos da comunidade cristã."}]}),component:Reels});
type Reel={id:string;user_id:string;storage_path:string;created_at:string;url:string;name:string;likes:number;liked:boolean};
function Reels(){
 const {user}=useAuth();const [items,setItems]=useState<Reel[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [muted,setMuted]=useState(true);const [busy,setBusy]=useState("");
 const load=useCallback(async()=>{
  if(!user)return;setError("");
  const {data,error:mediaError}=await supabase.from("member_media").select("id,user_id,storage_path,created_at").eq("media_type","video").order("created_at",{ascending:false}).limit(60);
  if(mediaError)throw new Error("Não foi possível carregar os vídeos.");
  const rows=data??[];if(!rows.length){setItems([]);return;}
  const ids=[...new Set(rows.map(x=>x.user_id))];const mediaIds=rows.map(x=>x.id);
  const [profiles,likes]=await Promise.all([
   supabase.from("member_profiles").select("user_id,display_name").in("user_id",ids),
   (supabase.from("reel_likes" as any) as any).select("media_id,user_id").in("media_id",mediaIds)
  ]);
  if(profiles.error)throw new Error("Não foi possível carregar os autores.");
  if(likes.error)throw new Error("As interações dos Reels ainda não estão disponíveis. Aplica a migração de Reels no Supabase.");
  const names=new Map((profiles.data??[]).map(p=>[p.user_id,p.display_name||"Membro Ágape"]));
  const counts:Record<string,number>={};const own=new Set<string>();
  (likes.data??[]).forEach((x:{media_id:string;user_id:string})=>{counts[x.media_id]=(counts[x.media_id]??0)+1;if(x.user_id===user.id)own.add(x.media_id);});
  setItems(rows.map(row=>({...row,url:supabase.storage.from("agape-member-media").getPublicUrl(row.storage_path).data.publicUrl,name:names.get(row.user_id)||"Membro Ágape",likes:counts[row.id]??0,liked:own.has(row.id)})));
 },[user?.id]);
 const refresh=useCallback(async()=>{setLoading(true);try{await load();}catch(e){setError(e instanceof Error?e.message:"Erro ao carregar Reels.");}finally{setLoading(false);}},[load]);
 useEffect(()=>{if(user)void refresh();},[user?.id,refresh]);
 useEffect(()=>{if(!user?.id)return;const channel=supabase.channel("agape-reels-"+user.id+"-"+crypto.randomUUID()).on("postgres_changes",{event:"*",schema:"public",table:"member_media"},()=>{void load();}).on("postgres_changes",{event:"*",schema:"public",table:"reel_likes"},()=>{void load();}).subscribe();return()=>{void supabase.removeChannel(channel);};},[user?.id,load]);
 async function toggleLike(item:Reel){if(!user||busy)return;setBusy(item.id);const next=!item.liked;setItems(current=>current.map(x=>x.id===item.id?{...x,liked:next,likes:Math.max(0,x.likes+(next?1:-1))}:x));const result=next?await (supabase.from("reel_likes" as any) as any).insert({media_id:item.id,user_id:user.id}):await (supabase.from("reel_likes" as any) as any).delete().eq("media_id",item.id).eq("user_id",user.id);if(result.error){setItems(current=>current.map(x=>x.id===item.id?{...x,liked:item.liked,likes:item.likes}:x));setError("Não foi possível actualizar a reacção. Confirma a migração no Supabase.");}setBusy("");}
 return <main className="container mx-auto max-w-5xl px-4 pb-24 pt-7">
  <div className="mb-5 flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Ágape · Vídeos</p><h1 className="mt-1 text-3xl font-semibold">Reels</h1><p className="mt-1 text-sm text-muted-foreground">Momentos, testemunhos e inspiração da comunidade.</p></div><Button variant="outline" size="icon" onClick={()=>void refresh()} disabled={loading} aria-label="Actualizar Reels"><RefreshCw size={17}/></Button></div>
  <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Video size={20}/></span><div><p className="text-sm font-semibold">Partilha o teu vídeo</p><p className="text-xs text-muted-foreground">Adiciona vídeos até 60 segundos na tua galeria.</p></div></div><Button asChild size="sm"><Link to="/conta">Adicionar vídeo</Link></Button></div>
  {error&&<div role="alert" className="mb-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
  {loading?<p className="py-12 text-center text-sm text-muted-foreground">A carregar vídeos…</p>:items.length===0?<div className="rounded-2xl border border-dashed px-5 py-14 text-center"><Play size={30} className="mx-auto text-muted-foreground"/><h2 className="mt-3 font-semibold">Ainda não há Reels</h2><p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">Quando os membros publicarem vídeos na galeria dos seus perfis, eles aparecerão aqui.</p><Button asChild className="mt-4"><Link to="/conta">Publicar o primeiro vídeo</Link></Button></div>:<div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map(item=><article key={item.id} className="overflow-hidden rounded-2xl border bg-card shadow-sm"><div className="relative aspect-[9/16] max-h-[620px] bg-black"><video src={item.url} controls playsInline preload="metadata" muted={muted} className="size-full object-contain" onPlay={event=>{document.querySelectorAll("video").forEach(video=>{if(video!==event.currentTarget)video.pause();});}}/><button type="button" onClick={()=>setMuted(value=>!value)} aria-label={muted?"Activar som":"Silenciar"} className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-black/60 text-white">{muted?<VolumeX size={17}/>:<Volume2 size={17}/>}</button></div><div className="flex items-center gap-3 p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.name}</p><p className="text-xs text-muted-foreground">{new Date(item.created_at).toLocaleDateString("pt-MZ")}</p></div><Button type="button" size="sm" variant={item.liked?"secondary":"outline"} disabled={busy===item.id||item.user_id===user?.id} onClick={()=>void toggleLike(item)}><Heart size={16} fill={item.liked?"currentColor":"none"}/>{item.likes}</Button></div></article>)}</div>}
  <p className="mt-6 text-center text-xs text-muted-foreground">Respeita os direitos de autor e a privacidade das pessoas que aparecem nos vídeos.</p>
 </main>;
}
