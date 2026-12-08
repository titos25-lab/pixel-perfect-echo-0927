import {createFileRoute,redirect,Link,useRouterState} from "@tanstack/react-router";
import {useEffect,useState,type FormEvent,type ChangeEvent} from "react";
import {Heart,MessageCircle,Send,Newspaper,ImagePlus,X,RefreshCw,Trash2,Compass,Plus,Camera} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import {ImageEditor} from "@/components/media/image-editor";
import {supabase} from "@/integrations/supabase/client";
import {useAuth} from "@/features/account/auth-context";
import {StoriesExperience} from "@/features/agape/stories-experience";
import {canPublish,feedPhotoError,feedStoragePath,feedPhotoBucket} from "@/features/agape/feed-data";

export const Route=createFileRoute("/feed")({ssr:false,beforeLoad:async()=>{try{const {data,error}=await supabase.auth.getUser();if(error||!data.user)throw redirect({to:"/auth"});}catch(error){if(error&&typeof error==="object"&&"to" in error)throw error;console.error("[Ágape Feed] Não foi possível validar a sessão:",error);throw redirect({to:"/auth"});}},head:()=>({meta:[{title:"Feed — Ágape"},{name:"description",content:"Fotografias, conversas e publicações da comunidade Ágape."},{property:"og:title",content:"Feed — Ágape"},{property:"og:description",content:"Partilha momentos e acompanha a comunidade Ágape."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary_large_image"}]}),component:Feed});
type Post={id:string;author_id:string;body:string;image_url:string|null;created_at:string;photoUrl?:string|null};
type Member={user_id:string;display_name:string;denomination:string;photo_path:string|null};
type Comment={id:string;post_id:string;author_id:string;body:string;created_at:string};
type CouplePost={id:string;couple_label:string;body:string;created_at:string};
type Reaction={id:string;post_id:string;user_id:string;reaction:"love"|"pray"|"haha"|"wow"|"sad"|"applause"};
const reactionOptions=[{key:"love",emoji:"❤️",label:"Adoro"},{key:"pray",emoji:"🙏",label:"Amém"},{key:"haha",emoji:"😂",label:"Haha"},{key:"wow",emoji:"😮",label:"Uau"},{key:"sad",emoji:"😢",label:"Triste"},{key:"applause",emoji:"👏",label:"Apoio"}] as const;

function Feed(){
 const composerHash=useRouterState({select:state=>state.location.hash});
 const {user}=useAuth();
 const [posts,setPosts]=useState<Post[]>([]);
 const [couplePosts,setCouplePosts]=useState<CouplePost[]>([]);
 const [members,setMembers]=useState<Record<string,Member>>({});
 const [body,setBody]=useState("");const [photo,setPhoto]=useState<File|null>(null);const [editingPhoto,setEditingPhoto]=useState<File|null>(null);const [preview,setPreview]=useState("");
 const [comments,setComments]=useState<Record<string,Comment[]>>({});const [drafts,setDrafts]=useState<Record<string,string>>({});
 const [editingComment,setEditingComment]=useState<Comment|null>(null);const [editingCommentBody,setEditingCommentBody]=useState("");const [reactionDialogPost,setReactionDialogPost]=useState<string|null>(null);const [postReactions,setPostReactions]=useState<Record<string,{user_id:string;reaction:string}[]>>({});
 const [likes,setLikes]=useState<Record<string,number>>({});const [liked,setLiked]=useState<string[]>([]);const [reactions,setReactions]=useState<Record<string,Record<string,number>>>({});const [myReactions,setMyReactions]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false);const [loading,setLoading]=useState(true);const [loadingMore,setLoadingMore]=useState(false);const [hasMore,setHasMore]=useState(true);const [actionBusy,setActionBusy]=useState("");
 const [composerOpen,setComposerOpen]=useState(false);
 const [error,setError]=useState("");const [notice,setNotice]=useState("");const [showEmojis,setShowEmojis]=useState(false);
 async function load(append=false){
  const offset=append?posts.length:0;
  const [postResult,coupleResult]=await Promise.all([
   supabase.from("posts").select("id,author_id,body,image_url,created_at").order("created_at",{ascending:false}).range(offset,offset+49),
   supabase.from("couple_posts").select("id,couple_label,body,created_at").order("created_at",{ascending:false}).limit(20)
  ]);
  if(postResult.error)throw new Error("Não foi possível carregar as publicações. Actualiza o feed.");
  if(coupleResult.error)console.warn("[Ágape Feed] Não foi possível carregar as jornadas:",coupleResult.error.message);
  const rawPosts=postResult.data??[];
  setHasMore(rawPosts.length===50);
  const storagePosts=rawPosts.map(p=>({post:p,path:feedStoragePath(p.image_url)}));
  const storagePaths=storagePosts.flatMap(item=>item.path?[item.path]:[]);
  const signedByPath:Record<string,string>={};
  if(storagePaths.length){
   const {data:signed,error:signedError}=await supabase.storage.from(feedPhotoBucket).createSignedUrls(storagePaths,3600);
   if(signedError)console.warn("[Ágape Feed] Não foi possível gerar URLs das fotografias:",signedError.message);
   (signed??[]).forEach((item,index)=>{const path=storagePaths[index];if(item.signedUrl&&path)signedByPath[path]=item.signedUrl;});
  }
  const list:Post[]=storagePosts.map(({post,path})=>({...post,photoUrl:path?(signedByPath[path]??null):post.image_url}));
  const grouped:Record<string,Comment[]>={};const count:Record<string,number>={};const own:string[]=[];const reactionCount:Record<string,Record<string,number>>={};const ownReactions:Record<string,string>={};const reactionsByPost:Record<string,{user_id:string;reaction:string}[]>={};const people:Record<string,Member>={};
  if(list.length){
   const ids=list.map(p=>p.id);
   const [commentResult,likeResult,reactionResult]=await Promise.all([
    supabase.from("post_comments").select("*").in("post_id",ids).order("created_at"),
    supabase.from("post_likes").select("post_id,user_id").in("post_id",ids),
    supabase.from("post_reactions").select("post_id,user_id,reaction").in("post_id",ids)
   ]);
   if(commentResult.error)console.warn("[Ágape Feed] Comentários indisponíveis:",commentResult.error.message);
   if(likeResult.error)console.warn("[Ágape Feed] Gostos indisponíveis:",likeResult.error.message);
   if(reactionResult.error)console.warn("[Ágape Feed] Reacções indisponíveis:",reactionResult.error.message);
   (commentResult.data??[]).forEach(c=>{grouped[c.post_id]=[...(grouped[c.post_id]??[]),c];});
   (likeResult.data??[]).forEach(x=>{count[x.post_id]=(count[x.post_id]??0)+1;reactionsByPost[x.post_id]=[...(reactionsByPost[x.post_id]??[]),{user_id:x.user_id,reaction:"like"}];if(x.user_id===user?.id)own.push(x.post_id);});
   (reactionResult.data??[]).forEach(x=>{const counts=reactionCount[x.post_id]??{};counts[x.reaction]=(counts[x.reaction]??0)+1;reactionCount[x.post_id]=counts;reactionsByPost[x.post_id]=[...(reactionsByPost[x.post_id]??[]),{user_id:x.user_id,reaction:x.reaction}];if(x.user_id===user?.id)ownReactions[x.post_id]=x.reaction;});
   const authorIds=[...new Set([...list.map(p=>p.author_id),...(commentResult.data??[]).map(c=>c.author_id),...(reactionResult.data??[]).map(r=>r.user_id),...(likeResult.data??[]).map(r=>r.user_id)])];
   const memberResult=await supabase.from("member_profiles").select("user_id,display_name,denomination,photo_path").in("user_id",authorIds);
   if(memberResult.error)console.warn("[Ágape Feed] Perfis dos autores indisponíveis:",memberResult.error.message);
   (memberResult.data??[]).forEach(p=>{people[p.user_id]=p;});
  }
  setPosts(current=>append?[...current,...list]:list);setCouplePosts(coupleResult.data??[]);
  setComments(current=>append?{...current,...grouped}:grouped);
  setLikes(current=>append?{...current,...count}:count);setLiked(current=>append?[...new Set([...current,...own])]:own);
  setReactions(current=>append?{...current,...reactionCount}:reactionCount);setMyReactions(current=>append?{...current,...ownReactions}:ownReactions);setPostReactions(current=>append?{...current,...reactionsByPost}:reactionsByPost);setMembers(current=>append?{...current,...people}:people);
 }
 async function refresh(showLoading=true){if(showLoading)setLoading(true);setError("");try{await load(false);}catch(err){setError(err instanceof Error?err.message:"Não foi possível carregar o feed.");}finally{if(showLoading)setLoading(false);}}
 async function loadMore(){if(loadingMore||loading||!hasMore)return;setLoadingMore(true);try{await load(true);}catch(err){setError(err instanceof Error?err.message:"Não foi possível carregar mais publicações.");}finally{setLoadingMore(false);}}
 useEffect(()=>{if(user)void refresh();},[user?.id]);
 useEffect(()=>{if(!user?.id)return;
  // Register every Realtime callback before subscribe(); otherwise early events can be missed.
  let refreshTimer:ReturnType<typeof setTimeout>|undefined;
  const scheduleBackgroundRefresh=()=>{if(refreshTimer)clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{void refresh(false);},350);};
  const channel=supabase.channel("agape-feed-"+user.id+"-"+crypto.randomUUID())
   .on("postgres_changes",{event:"*",schema:"public",table:"posts"},scheduleBackgroundRefresh)
   .on("postgres_changes",{event:"*",schema:"public",table:"couple_posts"},scheduleBackgroundRefresh)
   .on("postgres_changes",{event:"*",schema:"public",table:"post_comments"},scheduleBackgroundRefresh)
   .on("postgres_changes",{event:"*",schema:"public",table:"post_likes"},scheduleBackgroundRefresh)
   .on("postgres_changes",{event:"*",schema:"public",table:"post_reactions"},scheduleBackgroundRefresh)
   .on("postgres_changes",{event:"*",schema:"public",table:"member_profiles"},scheduleBackgroundRefresh)
   .subscribe((status)=>{
    if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.warn("[Ágape Feed] Realtime indisponível:",status);
   });
  return ()=>{if(refreshTimer)clearTimeout(refreshTimer);void supabase.removeChannel(channel);};
 },[user?.id]);
 useEffect(()=>{if(!photo){setPreview("");return;}const url=URL.createObjectURL(photo);setPreview(url);return()=>URL.revokeObjectURL(url);},[photo]);
 function choosePhoto(e:ChangeEvent<HTMLInputElement>){const file=e.target.files?.[0];e.target.value="";if(!file)return;const issue=feedPhotoError(file);if(issue){setError(issue);return;}setError("");setNotice("");setEditingPhoto(file);}
 async function publish(e:FormEvent){
  e.preventDefault();if(!user||busy||!canPublish(body,Boolean(photo)))return;
  setBusy(true);setError("");setNotice("");let uploadedPath:string|undefined;let inserted=false;
  try{
   let imageUrl:string|null=null;
   if(photo){
    const ext=photo.type==="image/png"?"png":photo.type==="image/webp"?"webp":"jpg";
    uploadedPath=user.id+"/"+crypto.randomUUID()+"."+ext;
    const {error}=await supabase.storage.from(feedPhotoBucket).upload(uploadedPath,photo,{contentType:photo.type});
    if(error)throw new Error("Não foi possível enviar a fotografia. Tenta novamente.");
    imageUrl="storage:"+uploadedPath;
   }
   const {error}=await supabase.from("posts").insert({author_id:user.id,body:body.trim(),image_url:imageUrl});
   if(error)throw new Error("Não foi possível guardar a publicação. Tenta novamente.");
   inserted=true;setBody("");setPhoto(null);setNotice("Publicação guardada.");await load();
  }catch(err){if(uploadedPath&&!inserted)await supabase.storage.from(feedPhotoBucket).remove([uploadedPath]);setError(err instanceof Error?err.message:"Não foi possível publicar. Tenta novamente.");}
  finally{setBusy(false);}
 }
 async function toggleLike(id:string){
  if(!user||actionBusy)return;
  const wasLiked=liked.includes(id);
  setLiked(current=>wasLiked?current.filter(postId=>postId!==id):[...current,id]);
  setLikes(current=>({...current,[id]:Math.max(0,(current[id]??0)+(wasLiked?-1:1))}));
  setError("");
  try{
   const result=wasLiked?await supabase.from("post_likes").delete().eq("post_id",id).eq("user_id",user.id):await supabase.from("post_likes").insert({post_id:id,user_id:user.id});
   if(result.error)throw new Error("Não foi possível actualizar o gosto.");
  }catch(err){
   setLiked(current=>wasLiked?[...current,id]:current.filter(postId=>postId!==id));
   setLikes(current=>({...current,[id]:Math.max(0,(current[id]??0)+(wasLiked?1:-1))}));
   setError(err instanceof Error?err.message:"Tenta novamente.");
  }
 }
 async function toggleReaction(postId:string,reaction:string){
  if(!user||actionBusy)return;
  const previous=myReactions[postId];
  const next=previous===reaction?undefined:reaction;
  setMyReactions(current=>{const copy={...current};if(next)copy[postId]=next;else delete copy[postId];return copy;});
  setReactions(current=>{
   const counts={...(current[postId]??{})};
   if(previous)counts[previous]=Math.max(0,(counts[previous]??0)-1);
   if(next)counts[next]=(counts[next]??0)+1;
   return {...current,[postId]:counts};
  });
  setError("");
  try{
   const result=next
    ?await supabase.from("post_reactions").upsert({post_id:postId,user_id:user.id,reaction:next},{onConflict:"post_id,user_id"})
    :await supabase.from("post_reactions").delete().eq("post_id",postId).eq("user_id",user.id);
   if(result.error)throw new Error("Não foi possível guardar a reacção.");
  }catch(err){
   setMyReactions(current=>{const copy={...current};if(previous)copy[postId]=previous;else delete copy[postId];return copy;});
   setReactions(current=>{
    const counts={...(current[postId]??{})};
    if(next)counts[next]=Math.max(0,(counts[next]??0)-1);
    if(previous)counts[previous]=(counts[previous]??0)+1;
    return {...current,[postId]:counts};
   });
   setError(err instanceof Error?err.message:"Tenta novamente.");
  }
 }
 async function comment(postId:string){
  const draft=drafts[postId]?.trim();if(!user||!draft||actionBusy)return;setActionBusy(postId);setError("");
  try{const {error}=await supabase.from("post_comments").insert({post_id:postId,author_id:user.id,body:draft});if(error)throw new Error("Não foi possível comentar. Tenta novamente.");setDrafts(old=>({...old,[postId]:""}));await load();}catch(err){setError(err instanceof Error?err.message:"Tenta novamente.");}finally{setActionBusy("");}
 }
 async function saveComment(){
  if(!user||!editingComment||!editingCommentBody.trim()||actionBusy)return;
  if(editingComment.author_id!==user.id)return;
  setActionBusy(editingComment.id);setError("");
  try{const {error}=await supabase.from("post_comments").update({body:editingCommentBody.trim()}).eq("id",editingComment.id).eq("author_id",user.id);if(error)throw new Error("Não foi possível editar o comentário. Verifica as permissões da base de dados.");setEditingComment(null);setEditingCommentBody("");await load();}
  catch(err){setError(err instanceof Error?err.message:"Não foi possível editar o comentário.");}finally{setActionBusy("");}
 }
 async function removeComment(comment:Comment,post:Post){
  if(!user||actionBusy)return;
  const canModerate=post.author_id===user.id;const isOwn=comment.author_id===user.id;
  if(!canModerate&&!isOwn)return;
  if(!window.confirm(isOwn?"Apagar o teu comentário?":"Apagar este comentário da tua publicação?"))return;
  setActionBusy(comment.id);setError("");
  try{const {error}=await supabase.from("post_comments").delete().eq("id",comment.id);if(error)throw new Error("Não foi possível apagar o comentário. Verifica as permissões da base de dados.");setComments(current=>({...current,[post.id]:(current[post.id]??[]).filter(item=>item.id!==comment.id)}));}
  catch(err){setError(err instanceof Error?err.message:"Não foi possível apagar o comentário.");}finally{setActionBusy("");}
 }
 async function removePost(post:Post){
  if(!user||post.author_id!==user.id||actionBusy||!window.confirm("Remover esta publicação?"))return;
  setActionBusy(post.id);setError("");try{const {error}=await supabase.from("posts").delete().eq("id",post.id).eq("author_id",user.id);if(error)throw error;const path=feedStoragePath(post.image_url);if(path)await supabase.storage.from(feedPhotoBucket).remove([path]);setNotice("Publicação removida.");await load();}catch{setError("Não foi possível remover a publicação.");}finally{setActionBusy("");}
 }
 useEffect(()=>{if(composerHash==="composer")setComposerOpen(true);},[composerHash]);
 return <section className="container mx-auto social-feed px-4 pb-24">
  <div className="mb-4 flex items-center justify-between gap-3"><div><h1 className="social-feed-title">Para ti</h1></div><div className="flex gap-2"><Button variant="outline" size="sm" asChild><Link to="/descobrir"><Compass size={16}/> Pessoas</Link></Button><Button variant="outline" size="icon" aria-label="Actualizar feed" disabled={loading} onClick={()=>void refresh()}><RefreshCw size={17} className={loading?"animate-spin motion-reduce:animate-none":""}/></Button></div></div>
  <StoriesExperience compact/>
  {editingPhoto&&<ImageEditor file={editingPhoto} onCancel={()=>setEditingPhoto(null)} onSave={edited=>{setPhoto(edited);setEditingPhoto(null);}}/>}<div id="composer" className="scroll-mt-24"><Button variant="outline" className="feed-compose-trigger" onClick={()=>setComposerOpen(value=>!value)} aria-expanded={composerOpen}><Plus size={19}/> Partilhar um momento <Camera size={19}/></Button></div><form onSubmit={publish} className={"feed-composer scroll-mt-24 "+(!composerOpen?"hidden":"")}>
   <label htmlFor="post-body" className="text-sm font-semibold">Nova publicação</label>
   <textarea id="post-body" disabled={busy} className="mt-3 min-h-24 w-full rounded-md border bg-card p-3 text-sm" maxLength={3000} value={body} onChange={e=>setBody(e.target.value)} placeholder="O que gostarias de partilhar? Adiciona uma frase, versículo ou reflexão…"/><div className="mt-2 flex flex-wrap items-center gap-2"><Button type="button" size="sm" variant="outline" onClick={()=>setShowEmojis(v=>!v)}>😊 Emojis</Button>{showEmojis&&["❤️","🙏","😊","😂","😍","🥰","👏","🙌","✨","😇","💍","💬","🕊️","📖"].map(emoji=><button type="button" key={emoji} className="rounded-lg p-1 text-xl hover:bg-muted" onClick={()=>setBody(v=>v+emoji)}>{emoji}</button>)}</div>
   {preview&&<div className="relative mt-3 overflow-hidden rounded-lg bg-muted"><img src={preview} alt="Pré-visualização da publicação" className="max-h-[420px] w-full object-contain"/><Button type="button" aria-label="Remover fotografia" disabled={busy} onClick={()=>setPhoto(null)} variant="secondary" size="icon" className="absolute right-2 top-2"><X size={17}/></Button></div>}
   <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Button type="button" variant="outline" disabled={busy} asChild><label><ImagePlus size={17}/> Adicionar foto<input aria-label="Fotografia da publicação" disabled={busy} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto}/></label></Button><span className="text-xs text-muted-foreground">{body.length}/3000</span></div><Button type="submit" disabled={busy||!canPublish(body,Boolean(photo))}>{busy?"A publicar…":"Publicar"}<Send size={15}/></Button></div>
   <p className="mt-2 text-xs text-muted-foreground">JPG, PNG ou WebP · até 15 MB</p>
  </form>
  {notice&&<p role="status" className="mt-3 text-sm text-positive">{notice}</p>}
  {error&&<p role="alert" className="mt-3 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
  <div className="mt-5 space-y-4">
   {couplePosts.map(p=><article key={p.id} className="border-l-2 border-positive bg-positive-soft p-5"><p className="text-xs font-semibold uppercase text-positive">Nossa Jornada</p><h2 className="mt-1 font-semibold">{p.couple_label}</h2><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7">{p.body}</p><p className="mt-3 text-xs text-muted-foreground">{new Date(p.created_at).toLocaleString("pt-MZ")}</p></article>)}
   {posts.map(p=>{const member=members[p.author_id];return <article key={p.id} className="feed-post">
    <div className="flex items-center gap-3 p-4"><Link to="/membro/$id" params={{id:p.author_id}} aria-label="Ver perfil do autor" className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-positive-soft font-semibold text-positive">{member?.photo_path?<img src={supabase.storage.from("agape-member-photos").getPublicUrl(member.photo_path).data.publicUrl} alt="" className="size-10 object-cover"/>:(member?.display_name??"M").slice(0,1).toUpperCase()}</Link><div className="min-w-0"><p className="break-words text-sm font-semibold">{member?.display_name??"Membro Ágape"}</p><p className="feed-post-meta">{member?.denomination??"Comunidade cristã"} · {new Date(p.created_at).toLocaleString("pt-MZ")}</p></div>{p.author_id===user?.id&&<Button className="ml-auto shrink-0" variant="ghost" size="icon" aria-label="Remover publicação" disabled={Boolean(actionBusy)} onClick={()=>void removePost(p)}><Trash2 size={16}/></Button>}</div>
    {p.photoUrl&&<img src={p.photoUrl} alt="Fotografia da publicação" loading="lazy" className="aspect-auto max-h-[720px] w-full bg-muted object-contain" decoding="async"/>}
    {p.body&&<p className="whitespace-pre-wrap break-words px-4 pt-4 text-sm leading-7">{p.body}</p>}
    <div className="px-4 pb-4 pt-4"><div className="border-t pt-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-medium text-muted-foreground">Reage a esta publicação</span><span className="text-xs text-muted-foreground"><button type="button" className="underline decoration-dotted underline-offset-2 hover:text-foreground" onClick={()=>setReactionDialogPost(p.id)}>{Object.values(reactions[p.id]??{}).reduce((a,b)=>a+b,0)} reacções</button> · {comments[p.id]?.length??0} comentários</span></div><div className="mt-2 flex flex-wrap items-center gap-1">{reactionOptions.map(option=><button key={option.key} type="button" title={option.label} aria-label={option.label+", "+(reactions[p.id]?.[option.key]??0)} aria-pressed={myReactions[p.id]===option.key} disabled={Boolean(actionBusy)} onClick={()=>void toggleReaction(p.id,option.key)} className={"inline-flex items-center gap-1 rounded-full px-2.5 py-2 text-sm transition hover:bg-muted disabled:opacity-50 "+(myReactions[p.id]===option.key?"bg-positive-soft ring-1 ring-positive":"bg-muted/40")}><span className="text-lg">{option.emoji}</span><span className="text-xs tabular-nums">{reactions[p.id]?.[option.key]??0}</span></button>)}<Button variant="ghost" size="sm" aria-pressed={liked.includes(p.id)} disabled={Boolean(actionBusy)} onClick={()=>void toggleLike(p.id)} className={liked.includes(p.id)?"ml-auto text-positive":"ml-auto text-muted-foreground"}><Heart size={16} fill={liked.includes(p.id)?"currentColor":"none"}/>{likes[p.id]??0}</Button></div><div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><MessageCircle size={16}/>{comments[p.id]?.length??0} comentários</div></div>
     <div className="mt-3 space-y-2">{(comments[p.id]??[]).map(c=><div key={c.id} className="flex items-start gap-2 rounded-md bg-muted/50 px-3 py-2 text-sm"><div className="min-w-0 flex-1 break-words"><strong>{members[c.author_id]?.display_name??"Membro"}:</strong> {c.body}</div>{(c.author_id===user?.id||p.author_id===user?.id)&&<div className="flex shrink-0 items-center gap-1"><button type="button" className="text-xs font-medium text-primary hover:underline" onClick={()=>{setEditingComment(c);setEditingCommentBody(c.body);}}>Editar</button><button type="button" aria-label="Apagar comentário" className="text-xs font-medium text-destructive hover:underline" disabled={Boolean(actionBusy)} onClick={()=>void removeComment(c,p)}>Apagar</button></div>}</div>)}</div>
     <div className="mt-3 flex gap-2"><input aria-label="Comentário" className="min-w-0 flex-1 rounded-md border bg-background px-3 text-sm" value={drafts[p.id]??""} onChange={e=>setDrafts(old=>({...old,[p.id]:e.target.value}))} maxLength={1500} placeholder="Escreve um comentário…"/><Button size="sm" variant="outline" disabled={Boolean(actionBusy)||!drafts[p.id]?.trim()} onClick={()=>void comment(p.id)}>Comentar</Button></div>
    </div>
   </article>;})}
   {loading&&<p role="status" className="py-8 text-center text-muted-foreground">A carregar publicações…</p>}
   {!loading&&!error&&posts.length===0&&<div className="py-10 text-center"><Newspaper className="mx-auto text-muted-foreground" size={30}/><p className="mt-3 font-medium">Ainda não há publicações.</p></div>}
   {!loading&&posts.length>0&&hasMore&&<div className="flex justify-center py-4"><Button variant="outline" onClick={()=>void loadMore()} disabled={loadingMore}>{loadingMore?"A carregar…":"Carregar mais publicações"}</Button></div>}
   {!loading&&posts.length>0&&!hasMore&&<p className="py-4 text-center text-xs text-muted-foreground">Chegaste ao fim das publicações.</p>}
  </div>
  <Dialog open={Boolean(reactionDialogPost)} onOpenChange={open=>{if(!open)setReactionDialogPost(null);}}><DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-md"><DialogHeader><DialogTitle>Quem reagiu</DialogTitle></DialogHeader><div className="space-y-3">{(reactionDialogPost?postReactions[reactionDialogPost]??[]:[]).map((item,index)=>{const person=members[item.user_id];const option=reactionOptions.find(entry=>entry.key===item.reaction);return <div key={item.user_id+"-"+index} className="flex items-center gap-3"><div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-positive-soft font-semibold text-positive">{person?.photo_path?<img src={supabase.storage.from("agape-member-photos").getPublicUrl(person.photo_path).data.publicUrl} alt="" className="size-full object-cover"/>:(person?.display_name??"M").slice(0,1).toUpperCase()}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{person?.display_name??"Membro Ágape"}</p><p className="text-xs text-muted-foreground">{person?.denomination??"Comunidade cristã"}</p></div><span className="text-xl" title={option?.label}>{option?.emoji??"❤️"}</span></div>;})}{reactionDialogPost&&!(postReactions[reactionDialogPost]?.length)&&<p className="py-6 text-center text-sm text-muted-foreground">Ainda não há reacções nesta publicação.</p>}</div></DialogContent></Dialog>
  <Dialog open={Boolean(editingComment)} onOpenChange={open=>{if(!open){setEditingComment(null);setEditingCommentBody("");}}}><DialogContent><DialogHeader><DialogTitle>Editar comentário</DialogTitle></DialogHeader><textarea autoFocus maxLength={1500} value={editingCommentBody} onChange={event=>setEditingCommentBody(event.target.value)} className="min-h-24 w-full rounded-md border bg-background p-3 text-sm"/><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={()=>setEditingComment(null)}>Cancelar</Button><Button type="button" disabled={!editingCommentBody.trim()||Boolean(actionBusy)} onClick={()=>void saveComment()}>{actionBusy?"A guardar…":"Guardar alterações"}</Button></div></DialogContent></Dialog>
 </section>;
}
