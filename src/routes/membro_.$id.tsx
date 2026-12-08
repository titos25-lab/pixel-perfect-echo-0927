import {createFileRoute,redirect} from "@tanstack/react-router";
import {useEffect,useState} from "react";
import {MapPin,MessageCircle,Heart,Flag,ShieldCheck,Ban} from "lucide-react";
import {Button} from "@/components/ui/button";
import {supabase} from "@/integrations/supabase/client";
import {useAuth} from "@/features/account/auth-context";
import {feedPhotoBucket,feedStoragePath} from "@/features/agape/feed-data";

export const Route=createFileRoute("/membro_/$id")({ssr:false,beforeLoad:async()=>{const {data}=await supabase.auth.getUser();if(!data.user)throw redirect({to:"/auth"});},head:()=>({meta:[{title:"Perfil — AGAPE"},{name:"description",content:"Conhece o perfil e os interesses de um membro da comunidade Ágape."},{property:"og:title",content:"Perfil — AGAPE"},{property:"og:description",content:"Conhece o perfil e os interesses de um membro da comunidade Ágape."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary_large_image"}]}),component:MemberPage});
type Member={user_id:string;display_name:string;age:number|null;height_cm:number|null;has_children:boolean;children_count:number|null;country:string;province:string;neighborhood:string;occupation:string;denomination:string;church_name:string;ministry_area:string;location:string;bio:string;relationship_goal:string;photo_path:string|null;is_verified:boolean};
type GalleryPost={id:string;image_url:string;created_at:string;photoUrl:string};

function MemberPage(){
 const {id}=Route.useParams();
 const {user}=useAuth();
 const [member,setMember]=useState<Member|null>(null);
 const [notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false);
 const [gallery,setGallery]=useState<GalleryPost[]>([]);
 const [galleryLoading,setGalleryLoading]=useState(true);
 const [galleryLikes,setGalleryLikes]=useState<Record<string,number>>({});
 const [myGalleryLikes,setMyGalleryLikes]=useState<string[]>([]);
 const [reactionBusy,setReactionBusy]=useState("");

 async function loadGallery(){
  setGalleryLoading(true);
  const {data,error}=await supabase.from("posts").select("id,image_url,created_at").eq("author_id",id).not("image_url","is",null).order("created_at",{ascending:false});
  if(error){setGallery([]);setGalleryLoading(false);return;}
  const rows=data??[];
  const paths=rows.map(post=>feedStoragePath(post.image_url)).filter((path):path is string=>Boolean(path));
  const signedByPath:Record<string,string>={};
  if(paths.length){
   const {data:signed,error:signedError}=await supabase.storage.from(feedPhotoBucket).createSignedUrls(paths,3600);
   if(signedError)console.warn("[Ágape Perfil] Não foi possível gerar URLs da galeria:",signedError.message);
   (signed??[]).forEach((item,index)=>{const path=paths[index];if(item.signedUrl&&path)signedByPath[path]=item.signedUrl;});
  }
  const items=rows.map(post=>{const path=feedStoragePath(post.image_url);return {...post,photoUrl:path?(signedByPath[path]??""):post.image_url??""};}).filter(post=>Boolean(post.photoUrl));
  const postIds=items.map(post=>post.id);const counts:Record<string,number>={};const own:string[]=[];
  if(postIds.length){const {data:reactions,error:reactionError}=await supabase.from("post_reactions").select("post_id,user_id,reaction").in("post_id",postIds).eq("reaction","love");if(reactionError)console.warn("[Ágape Perfil] Reacções indisponíveis:",reactionError.message);(reactions??[]).forEach(reaction=>{counts[reaction.post_id]=(counts[reaction.post_id]??0)+1;if(reaction.user_id===user?.id)own.push(reaction.post_id);});}
  setGalleryLikes(counts);setMyGalleryLikes(own);setGallery(items);
  setGalleryLoading(false);
 }

 useEffect(()=>{
  let active=true;
  async function loadMember(){
   const {data}=await supabase.from("member_profiles").select("*").eq("user_id",id).maybeSingle();
   if(active)setMember(data as Member|null);
  }
  void loadMember();
  void loadGallery();
  const channel=supabase.channel("profile-post-gallery-"+id+"-"+crypto.randomUUID()).on("postgres_changes",{event:"*",schema:"public",table:"posts",filter:"author_id=eq."+id},()=>{void loadGallery();}).subscribe();
  return ()=>{active=false;void supabase.removeChannel(channel);};
 },[id,user?.id]);

 async function toggleGalleryLike(postId:string){if(!user||reactionBusy)return;const wasLiked=myGalleryLikes.includes(postId);setReactionBusy(postId);setMyGalleryLikes(current=>wasLiked?current.filter(id=>id!==postId):[...current,postId]);setGalleryLikes(current=>({...current,[postId]:Math.max(0,(current[postId]??0)+(wasLiked?-1:1))}));const result=wasLiked?await supabase.from("post_reactions").delete().eq("post_id",postId).eq("user_id",user.id):await supabase.from("post_reactions").upsert({post_id:postId,user_id:user.id,reaction:"love"},{onConflict:"post_id,user_id"});if(result.error){setMyGalleryLikes(current=>wasLiked?[...current,postId]:current.filter(id=>id!==postId));setGalleryLikes(current=>({...current,[postId]:Math.max(0,(current[postId]??0)+(wasLiked?1:-1))}));setNotice("Não foi possível guardar a reacção. Tenta novamente.");}setReactionBusy("");}
 async function connect(){if(!user||!member||member.user_id===user.id)return;setBusy(true);const {data:existing}=await supabase.from("connection_requests").select("id,status").eq("sender_id",user.id).eq("receiver_id",member.user_id).in("status",["pending","accepted"]).maybeSingle();if(existing){setNotice(existing.status==="accepted"?"Já existe uma conexão com este membro.":"Já enviaste um pedido de conversa a este membro.");setBusy(false);return;}const {error}=await supabase.from("connection_requests").insert({sender_id:user.id,receiver_id:member.user_id,initial_message:"Olá! Gostei do teu perfil e gostaria de te conhecer melhor. Se estiveres confortável, podemos conversar."});setNotice(error?"Não foi possível enviar o pedido. Tenta novamente.":"Gostaste deste perfil! Pedido de conversa enviado.");setBusy(false);}
 async function report(){if(!user||!member)return;const category=window.prompt("Motivo: assédio, perfil falso, fraude ou conteúdo impróprio");if(!category)return;const details=window.prompt("Explica brevemente (opcional)")??"";const {error}=await supabase.from("reports").insert({reporter_id:user.id,reported_user_id:member.user_id,category,details});setNotice(error?"Não foi possível enviar a denúncia.":"Denúncia enviada para análise.");}
 async function block(){if(!user||!member)return;const {error}=await supabase.from("user_blocks").insert({blocker_id:user.id,blocked_id:member.user_id});if(error)setNotice("Não foi possível bloquear este perfil.");else setNotice("Perfil bloqueado. Deixará de aparecer nas tuas descobertas.");}
 if(!member)return <div className="container mx-auto px-4 py-16 text-center">A carregar perfil…</div>;
 const photo=member.photo_path?supabase.storage.from("agape-member-photos").getPublicUrl(member.photo_path).data.publicUrl:"";
 return <section className="container mx-auto max-w-3xl px-4 py-10"><article className="overflow-hidden rounded-3xl border bg-card"><div className="grid min-h-64 place-items-center bg-gradient-to-br from-amber-50 to-emerald-50">{photo?<img src={photo} alt={member.display_name} className="max-h-[440px] w-full object-cover"/>:<div className="grid size-28 place-items-center rounded-full bg-white text-5xl font-semibold text-amber-900">{member.display_name.slice(0,1)}</div>}</div><div className="p-6 sm:p-8"><h1 className="text-3xl font-semibold">{member.display_name} {member.is_verified&&<ShieldCheck className="inline text-emerald-700" size={22}/>}</h1><p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"><MapPin size={15}/>{member.age??"Idade não indicada"} anos · {member.location} · {member.occupation||"Ocupação não indicada"}</p><div className="mt-4 flex flex-wrap gap-2"><span className="rounded-full bg-muted px-3 py-1 text-xs">{member.denomination||"Cristão"}</span><span className="rounded-full bg-muted px-3 py-1 text-xs">{member.relationship_goal}</span></div><h2 className="mt-7 font-semibold">Sobre mim</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{member.bio||"Ainda não adicionou uma apresentação."}</p><div className="mt-6 grid gap-3 sm:grid-cols-2"><div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Estatura</p><p className="mt-1 text-sm">{member.height_cm?(member.height_cm/100).toFixed(2)+" m":"Não indicada"}</p></div><div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Filhos</p><p className="mt-1 text-sm">{member.has_children?(member.children_count??"—")+" filho(s)":"Não tem filhos"}</p></div><div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Localização</p><p className="mt-1 text-sm">{[member.neighborhood,member.province,member.country].filter(Boolean).join(", ")||member.location}</p></div><div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Igreja</p><p className="mt-1 text-sm">{member.church_name||"Não partilhada"}</p></div><div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Área de serviço</p><p className="mt-1 text-sm">{member.ministry_area||"Não indicada"}</p></div></div>
 <section className="mt-8"><div className="flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">Galeria de {member.display_name}</h2><span className="text-xs text-muted-foreground">{gallery.length} fotografia(s)</span></div><p className="mt-1 text-sm text-muted-foreground">Fotografias que este membro publicou no Feed.</p>{galleryLoading?<p className="mt-4 text-sm text-muted-foreground">A carregar galeria…</p>:gallery.length===0?<p className="mt-4 rounded-xl bg-muted/40 p-5 text-center text-sm text-muted-foreground">Ainda não há fotografias publicadas.</p>:<div className="mt-4 grid grid-cols-3 gap-1 sm:gap-2">{gallery.map(item=><div key={item.id} className="profile-media-tile"><a href={item.photoUrl} target="_blank" rel="noreferrer" className="block h-full w-full"><img src={item.photoUrl} alt={"Fotografia publicada por "+member.display_name} loading="lazy" className="aspect-square w-full object-cover transition-transform hover:scale-[1.03]"/></a><Button type="button" size="sm" variant="secondary" disabled={reactionBusy===item.id} aria-pressed={myGalleryLikes.includes(item.id)} aria-label={myGalleryLikes.includes(item.id)?"Retirar gosto da fotografia":"Gostar da fotografia"} onClick={()=>void toggleGalleryLike(item.id)} className="absolute bottom-2 left-2 h-8 gap-1 rounded-full bg-black/65 px-3 text-xs text-white hover:bg-black/80"><Heart size={14} fill={myGalleryLikes.includes(item.id)?"currentColor":"none"}/>{galleryLikes[item.id]??0}</Button></div>)}</div>}</section>
 {notice&&<p className="mt-4 rounded-lg bg-muted p-3 text-sm">{notice}</p>}<div className="mt-7 flex flex-wrap gap-2"><Button onClick={()=>void connect()} disabled={busy||member.user_id===user?.id}><Heart size={16} fill="currentColor"/> Gostei · pedir conversa</Button><Button variant="outline" onClick={()=>void connect()} disabled={busy||member.user_id===user?.id}><MessageCircle size={16}/> Pedir conversa</Button><Button variant="outline" onClick={()=>void report()} disabled={member.user_id===user?.id}><Flag size={16}/> Denunciar</Button><Button variant="ghost" onClick={()=>void block()} disabled={member.user_id===user?.id}><Ban size={16}/> Bloquear</Button></div></div></article></section>;
}
