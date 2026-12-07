import {createFileRoute,redirect,Link} from "@tanstack/react-router";
import {useCallback,useEffect,useRef,useState} from "react";
import {Heart,RefreshCw,Play,Video,Volume2,VolumeX,Plus,UserRound,Send} from "lucide-react";
import {Button} from "@/components/ui/button";
import {supabase} from "@/integrations/supabase/client";
import {useAuth} from "@/features/account/auth-context";

export const Route=createFileRoute("/reels")({ssr:false,beforeLoad:async()=>{const {data}=await supabase.auth.getUser();if(!data.user)throw redirect({to:"/auth"});},head:()=>({meta:[{title:"Reels — Ágape"},{name:"description",content:"Vídeos curtos e momentos partilhados pela comunidade Ágape."},{property:"og:title",content:"Reels — Ágape"},{property:"og:description",content:"Descobre vídeos e momentos da comunidade cristã."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary_large_image"}]}),component:Reels});
type Reel={id:string;user_id:string;storage_path:string;created_at:string;url:string;name:string;likes:number;liked:boolean};
function Reels(){
 const viewport=useRef<HTMLDivElement>(null);const [likesAvailable,setLikesAvailable]=useState(true);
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
  setLikesAvailable(!likes.error);
  const names=new Map((profiles.data??[]).map(p=>[p.user_id,p.display_name||"Membro Ágape"]));
  const counts:Record<string,number>={};const own=new Set<string>();
  (likes.data??[]).forEach((x:{media_id:string;user_id:string})=>{counts[x.media_id]=(counts[x.media_id]??0)+1;if(x.user_id===user.id)own.add(x.media_id);});
  setItems(rows.map(row=>({...row,url:supabase.storage.from("agape-member-media").getPublicUrl(row.storage_path).data.publicUrl,name:names.get(row.user_id)||"Membro Ágape",likes:counts[row.id]??0,liked:own.has(row.id)})));
 },[user?.id]);
 const refresh=useCallback(async()=>{setLoading(true);try{await load();}catch(e){setError(e instanceof Error?e.message:"Erro ao carregar Reels.");}finally{setLoading(false);}},[load]);
 useEffect(()=>{if(user)void refresh();},[user?.id,refresh]);
 useEffect(()=>{if(!user?.id)return;const channel=supabase.channel("agape-reels-"+user.id+"-"+crypto.randomUUID()).on("postgres_changes",{event:"*",schema:"public",table:"member_media"},()=>{void load();}).on("postgres_changes",{event:"*",schema:"public",table:"reel_likes"},()=>{void load();}).subscribe();return()=>{void supabase.removeChannel(channel);};},[user?.id,load]);
 async function toggleLike(item:Reel){if(!user||busy||!likesAvailable)return;setBusy(item.id);const next=!item.liked;setItems(current=>current.map(x=>x.id===item.id?{...x,liked:next,likes:Math.max(0,x.likes+(next?1:-1))}:x));const result=next?await (supabase.from("reel_likes" as any) as any).insert({media_id:item.id,user_id:user.id}):await (supabase.from("reel_likes" as any) as any).delete().eq("media_id",item.id).eq("user_id",user.id);if(result.error){setItems(current=>current.map(x=>x.id===item.id?{...x,liked:item.liked,likes:item.likes}:x));setError("Não foi possível actualizar a reacção. Tenta novamente.");}setBusy("");}
 useEffect(()=>{const root=viewport.current;if(!root)return;const observer=new IntersectionObserver(entries=>{for(const entry of entries){const video=entry.target;if(!(video instanceof HTMLVideoElement))continue;if(entry.isIntersecting){void video.play().catch(()=>{});}else video.pause();}},{root,threshold:.65});root.querySelectorAll("video").forEach(video=>observer.observe(video));return()=>{observer.disconnect();root.querySelectorAll("video").forEach(video=>video.pause());};},[items.length,loading]);
 return <section className="reels-page">
  <div className="reels-heading"><h1>Reels</h1><div className="flex gap-2"><Button variant="ghost" size="icon" onClick={()=>void refresh()} disabled={loading} aria-label="Actualizar Reels"><RefreshCw size={19}/></Button><Button variant="ghost" size="icon" asChild><Link to="/conta" aria-label="Adicionar vídeo"><Plus size={23}/></Link></Button></div></div>
  {error&&<p role="alert" className="reels-error">{error}</p>}
  {loading?<p role="status" className="reels-empty">A carregar vídeos…</p>:items.length===0?<div className="reels-empty"><Play size={34}/><h2>Ainda não há Reels</h2><Button asChild className="mt-4"><Link to="/conta"><Video size={17}/> Publicar vídeo</Link></Button></div>:<div ref={viewport} className="reels-viewport">{items.map(item=><article key={item.id} className="reel-screen"><video src={item.url} controls loop playsInline preload="metadata" muted={muted} aria-label={"Reel de "+item.name} onPlay={event=>{document.querySelectorAll(".reel-screen video").forEach(video=>{if(video!==event.currentTarget&&video instanceof HTMLVideoElement)video.pause();});}}/><div className="reel-side-actions"><Button type="button" variant="ghost" size="icon" onClick={()=>setMuted(value=>!value)} aria-label={muted?"Activar som":"Silenciar"}>{muted?<VolumeX size={22}/>:<Volume2 size={22}/>}</Button><div><Button type="button" variant="ghost" size="icon" aria-label="Gostar do Reel" aria-pressed={item.liked} disabled={!likesAvailable||busy===item.id||item.user_id===user?.id} onClick={()=>void toggleLike(item)}><Heart size={29} fill={item.liked?"currentColor":"none"}/></Button>{likesAvailable&&<span>{item.likes}</span>}</div><Button variant="ghost" size="icon" asChild><Link to="/membro/$id" params={{id:item.user_id}} aria-label="Ver perfil"><UserRound size={26}/></Link></Button><Button variant="ghost" size="icon" asChild><Link to="/mensagens" aria-label="Abrir mensagens"><Send size={24}/></Link></Button></div><div className="reel-caption"><Link to="/membro/$id" params={{id:item.user_id}}>{item.name}</Link><p>{new Date(item.created_at).toLocaleDateString("pt-MZ")} · Ágape</p></div></article>)}</div>}
 </section>;
}
