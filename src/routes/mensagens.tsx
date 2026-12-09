import {createFileRoute,redirect} from "@tanstack/react-router";
import {useEffect,useMemo,useRef,useState,type FormEvent} from "react";
import {MessageCircle,Send,Check,CheckCheck,X,ShieldAlert,Search,ArrowLeft,ShieldCheck,Smile,Mic,Square,Phone,Video,PhoneOff,Camera,CameraOff,MicOff,Trash2,LoaderCircle} from "lucide-react";
import {Button} from "@/components/ui/button";
import {ImageEditor} from "@/components/media/image-editor";
import {RecordingVisualizer} from "@/components/media/recording-visualizer";
import {VoiceMessagePlayer} from "@/components/media/voice-message-player";
import {supabase} from "@/integrations/supabase/client";
import {useAuth} from "@/features/account/auth-context";
import {useOnlinePresence,OnlineDot} from "@/hooks/use-online-presence";
import {chatMediaKind,chatMediaError,chatMediaMime,chatMediaTypes,recordingMime} from "@/features/agape/chat-media";
import {usePeerCall} from "@/hooks/use-peer-call";

export const Route=createFileRoute("/mensagens")({ssr:false,beforeLoad:async()=>{const {data}=await supabase.auth.getUser();if(!data.user)throw redirect({to:"/auth"});},head:()=>({meta:[{title:"Mensagens — ÁGAPE"},{name:"description",content:"Conversas privadas entre membros da comunidade Ágape."},{property:"og:title",content:"Mensagens — Ágape"},{property:"og:description",content:"Partilha mensagens, fotografias, vídeos e notas de voz nas tuas conversas privadas."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary_large_image"}]}),component:Messages});
type Req={id:string;sender_id:string;receiver_id:string;initial_message:string;status:string;updated_at?:string;created_at?:string};
type Msg={id:string;request_id:string;sender_id:string;body:string;created_at:string;read_at?:string|null;media_path?:string|null;media_type?:"image"|"audio"|"video"|null;mediaUrl?:string|null};
type Person={user_id:string;display_name:string;photo_path?:string|null};

function Messages(){
 const {user}=useAuth();
 const onlineUsers=useOnlinePresence(user?.id);
 const [requests,setRequests]=useState<Req[]>([]);
 const [people,setPeople]=useState<Record<string,Person>>({});
 const [selected,setSelected]=useState("");
 const call=usePeerCall(selected,user?.id);
 const remoteMediaRef=useRef<HTMLVideoElement|null>(null);
 const remoteAudioRef=useRef<HTMLAudioElement|null>(null);
 const localMediaRef=useRef<HTMLVideoElement|null>(null);
 const [showEmojis,setShowEmojis]=useState(false);
 useEffect(()=>{if(remoteMediaRef.current)remoteMediaRef.current.srcObject=call.remoteStream;if(remoteAudioRef.current)remoteAudioRef.current.srcObject=call.remoteStream;if(localMediaRef.current)localMediaRef.current.srcObject=call.localStream;},[call.remoteStream,call.localStream]);
 async function beginCall(kind:"audio"|"video"){try{setError("");await call.start(kind);}catch(e){setError(e instanceof Error?e.message:"Não foi possível iniciar a chamada.");}}
 const [messages,setMessages]=useState<Msg[]>([]);
 const [latestByRequest,setLatestByRequest]=useState<Record<string,Msg>>({});
 const [unreadByRequest,setUnreadByRequest]=useState<Record<string,number>>({});
 const messageInputRef=useRef<HTMLTextAreaElement|null>(null);
 const [body,setBody]=useState("");
 const [attachment,setAttachment]=useState<File|null>(null);
 const [editingPhoto,setEditingPhoto]=useState<File|null>(null);
 const [recordingSeconds,setRecordingSeconds]=useState(0);
 const [previewUrl,setPreviewUrl]=useState("");
 const [viewingPhoto,setViewingPhoto]=useState<string|null>(null);
 const cancelledRecording=useRef(false);
 const recordingPress=useRef(false);
 const conversationRef=useRef(selected);
 conversationRef.current=selected;
 const [recording,setRecording]=useState(false);
 const recorderRef=useRef<MediaRecorder|null>(null);
 const streamRef=useRef<MediaStream|null>(null);
 const audioChunksRef=useRef<Blob[]>([]);
 const recordingStartedAt=useRef(0);
 const [search,setSearch]=useState("");
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [mobileChat,setMobileChat]=useState(false);
 const messageListRef=useRef<HTMLDivElement|null>(null);
 const shouldAutoScrollRef=useRef(true);

 async function load(){
  if(!user)return;
  const {data,error:requestError}=await supabase.from("connection_requests").select("*").or("sender_id.eq."+user.id+",receiver_id.eq."+user.id).order("updated_at",{ascending:false});
  if(requestError)throw new Error("Não foi possível carregar as conversas.");
  const list=(data??[]) as Req[];setRequests(list);
  const conversationIds=list.filter(r=>r.status==="accepted").map(r=>r.id);
  if(conversationIds.length){
   const {data:recent}=await supabase.from("messages").select("id,request_id,sender_id,body,created_at,read_at,media_type").in("request_id",conversationIds).order("created_at",{ascending:false});
   const latest:Record<string,Msg>={};const unread:Record<string,number>={};
   (recent??[]).forEach((message:any)=>{if(!latest[message.request_id])latest[message.request_id]=message as Msg;if(message.sender_id!==user.id&&!message.read_at)unread[message.request_id]=(unread[message.request_id]??0)+1;});
   setLatestByRequest(latest);setUnreadByRequest(unread);
  }else{setLatestByRequest({});setUnreadByRequest({});}
  const ids=[...new Set(list.flatMap(r=>[r.sender_id,r.receiver_id]).filter(x=>x!==user.id))];
  if(ids.length){
   const {data:members,error:memberError}=await supabase.from("member_profiles").select("user_id,display_name,photo_path").in("user_id",ids);
   if(memberError)throw new Error("Não foi possível carregar os perfis.");
   const map:Record<string,Person>={};(members??[]).forEach(p=>map[p.user_id]=p as Person);setPeople(map);
  }else setPeople({});
  if(!selected||!list.some(r=>r.id===selected&&r.status==="accepted")){const first=list.find(r=>r.status==="accepted");setSelected(first?.id??"");}
 }
 useEffect(()=>{setLoading(true);void load().catch(e=>setError(e instanceof Error?e.message:"Erro ao abrir mensagens.")).finally(()=>setLoading(false));},[user?.id]);

 const active=requests.find(r=>r.id===selected);
 const partner=active?(active.sender_id===user?.id?active.receiver_id:active.sender_id):"";
 const partnerPerson=people[partner];
 const pending=requests.filter(r=>r.status==="pending"&&r.receiver_id===user?.id);
 const activeList=useMemo(()=>{
  const byPartner=new Map<string,Req>();
  for(const request of requests){
   if(request.status!=="accepted")continue;
   const otherId=request.sender_id===user?.id?request.receiver_id:request.sender_id;
   const current=byPartner.get(otherId);
   const activity=(item:Req)=>new Date(latestByRequest[item.id]?.created_at??item.updated_at??item.created_at??0).getTime();
   if(!current||activity(request)>activity(current))byPartner.set(otherId,request);
  }
  return [...byPartner.values()].sort((a,b)=>
   new Date(latestByRequest[b.id]?.created_at??b.updated_at??b.created_at??0).getTime()-
   new Date(latestByRequest[a.id]?.created_at??a.updated_at??a.created_at??0).getTime()
  );
 },[requests,latestByRequest,user?.id]);
 const filtered=useMemo(()=>activeList.filter(r=>{
  const id=r.sender_id===user?.id?r.receiver_id:r.sender_id;
  return (people[id]?.display_name??"Membro Ágape").toLowerCase().includes(search.toLowerCase());
 }),[activeList,people,search,user?.id,latestByRequest]);

 async function loadMessages(){
  if(!active||active.status!=="accepted")return;
  const {data,error:messageError}=await supabase.from("messages").select("*").eq("request_id",active.id).order("created_at");
  if(messageError){setError("Não foi possível carregar as mensagens.");return;}
  const rawMessages=(data??[]) as Msg[];
  const mediaPaths=rawMessages.flatMap(message=>message.media_path?[message.media_path]:[]);
  const signedByPath:Record<string,string>={};
  if(mediaPaths.length){
   const {data:signed,error:signedError}=await supabase.storage.from("agape-chat-media").createSignedUrls(mediaPaths,3600);
   if(signedError)console.warn("[Ágape Chat] Não foi possível gerar URLs dos anexos:",signedError.message);
   (signed??[]).forEach((item,index)=>{const path=mediaPaths[index];if(item.signedUrl&&path)signedByPath[path]=item.signedUrl;});
  }
  const enriched:Msg[]=rawMessages.map(message=>({...message,mediaUrl:message.media_path?(signedByPath[message.media_path]??null):null}));
  if(conversationRef.current!==active.id)return;
  setMessages(enriched);
  if(enriched.length)setLatestByRequest(current=>({...current,[active.id]:enriched[enriched.length-1]}));
  if(user){await supabase.rpc("mark_conversation_messages_read",{p_request_id:active.id});setUnreadByRequest(current=>({...current,[active.id]:0}));}
 }
 useEffect(()=>{
  setMessages([]);setAttachment(null);setEditingPhoto(null);setBody("");setViewingPhoto(null);
  cancelledRecording.current=true;stopRecording();
  if(!active||active.status!=="accepted")return;
  void loadMessages();
  const inboxChannel=supabase.channel("agape-inbox-"+user?.id+"-"+crypto.randomUUID())
   .on("postgres_changes",{event:"*",schema:"public",table:"messages"},()=>{void load();})
   .subscribe();
  const channel=supabase.channel("agape-chat-"+active.id+"-"+crypto.randomUUID())
   .on("postgres_changes",{event:"*",schema:"public",table:"messages",filter:"request_id=eq."+active.id},()=>{void loadMessages();})
   .subscribe();
  return()=>{void supabase.removeChannel(channel);void supabase.removeChannel(inboxChannel);};
 },[selected,requests.length]);
 useEffect(()=>{
  const list=messageListRef.current;
  if(!list||!shouldAutoScrollRef.current)return;
  list.scrollTop=list.scrollHeight;
 },[messages.length,selected]);

 async function startRecording(){
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined"){setError("Este navegador não suporta gravação de áudio. Podes anexar um áudio já gravado.");return;}
  try{
   const room=selected;const stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(conversationRef.current!==room||!recordingPress.current){stream.getTracks().forEach(track=>track.stop());return;}
   cancelledRecording.current=false;
   streamRef.current=stream;audioChunksRef.current=[];recordingStartedAt.current=Date.now();setRecordingSeconds(0);
   const mime=recordingMime(type=>MediaRecorder.isTypeSupported(type));
   const recorder=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);recorderRef.current=recorder;
   recorder.ondataavailable=event=>{if(event.data.size>0)audioChunksRef.current.push(event.data);};
   recorder.onstop=()=>{const mime=recorder.mimeType||"audio/webm";const ext=mime.includes("mp4")?"m4a":mime.includes("ogg")?"ogg":"webm";const file=new File(audioChunksRef.current,"nota-de-voz."+ext,{type:mime});const issue=chatMediaError(file);if(!cancelledRecording.current){if(issue)setError(issue);else setAttachment(file);}stream.getTracks().forEach(track=>track.stop());streamRef.current=null;recorderRef.current=null;setRecording(false);};
   recorder.onerror=()=>{stream.getTracks().forEach(track=>track.stop());streamRef.current=null;setRecording(false);setError("A gravação falhou. Tenta novamente.");};
   recorder.start();setRecording(true);setError("");
  }catch{streamRef.current?.getTracks().forEach(track=>track.stop());streamRef.current=null;setError("Não foi possível aceder ao microfone. Verifica as permissões do navegador.");}
 }
 function stopRecording(){if(recorderRef.current&&recorderRef.current.state!=="inactive")recorderRef.current.stop();}
 useEffect(()=>{if(!recording)return;const timer=window.setInterval(()=>setRecordingSeconds(Math.floor((Date.now()-recordingStartedAt.current)/1000)),250);return()=>window.clearInterval(timer);},[recording]);
 useEffect(()=>{if(!attachment){setPreviewUrl("");return;}const url=URL.createObjectURL(attachment);setPreviewUrl(url);return()=>URL.revokeObjectURL(url);},[attachment]);
 useEffect(()=>()=>{cancelledRecording.current=true;const recorder=recorderRef.current;if(recorder){recorder.onstop=null;if(recorder.state!=="inactive")recorder.stop();}streamRef.current?.getTracks().forEach(track=>track.stop());},[]);
 function cancelRecording(){recordingPress.current=false;cancelledRecording.current=true;stopRecording();}
 function chooseAttachment(file:File|null){if(!file)return;const issue=chatMediaError(file);if(issue){setError(issue);return;}setError("");const kind=chatMediaKind(file.type,file.name);const ext=file.name.split(".").pop()?.toLowerCase();const isHeic=ext==="heic"||ext==="heif"||file.type.toLowerCase()==="image/heic"||file.type.toLowerCase()==="image/heif";if(kind==="image"&&!isHeic)setEditingPhoto(file);else setAttachment(file);}
 async function send(e:FormEvent){
  e.preventDefault();if(!active||!user||(!body.trim()&&!attachment)||busy||recording)return;
  if(attachment){const issue=chatMediaError(attachment);if(issue){setError(issue);return;}}
  const text=body.trim()||(chatMediaKind(attachment?.type??"",attachment?.name??"")==="audio"?"Mensagem de voz":chatMediaKind(attachment?.type??"",attachment?.name??"")==="video"?"Vídeo":"Fotografia");
  setBusy(true);setError("");let mediaPath:string|null=null;let uploaded=false;
  // Keep chat available if the moderation Edge Function is temporarily unavailable.
  // Apply a conservative local safety check as a fallback; server moderation remains preferred.
  const localBlocked=[
   /\b(vou|vamos|quero)\s+(te\s+)?(matar|assassinar|violar)\b/i,
   /\b(mata|matem|assassina|assassinem)\s+(essa|este|essas|estes)?\s*(pessoa|gente|grupo)\b/i,
   /\b(suicida-te|comete\s+suicidio|deves\s+morrer|mereces\s+morrer)\b/i,
   /\b(abusar\s+sexualmente|violentar\s+sexualmente|explorar\s+sexualmente)\b/i,
   /\b(heil\s+hitler|gas\s+the\s+jews)\b/i,
  ];
  const normalizedText=text.normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  let moderation:any=null;
  try{
   const result=await supabase.functions.invoke("moderate-content",{body:{text,content_type:"private_message"}});
   if(result.error)throw result.error;
   moderation=result.data;
  }catch{
   moderation={flagged:localBlocked.some(pattern=>pattern.test(normalizedText)),moderation_method:"local-fallback"};
  }
  if(moderation?.flagged||localBlocked.some(pattern=>pattern.test(normalizedText))){
   setError("Esta mensagem não está de acordo com os princípios da comunidade Ágape.");
   setBusy(false);
   return;
  }
  try{
   let mediaType:"image"|"audio"|"video"|null=null;
   if(attachment){
    mediaType=chatMediaKind(attachment.type,attachment.name);
    const ext=attachment.name.split(".").pop()?.toLowerCase()||(mediaType==="audio"?"webm":"jpg");
    mediaPath=user.id+"/"+crypto.randomUUID()+"."+ext;
    const contentType=chatMediaMime(attachment.type,attachment.name);
    if(!contentType)throw new Error("Não foi possível identificar o formato do ficheiro. Guarda a fotografia como JPG ou PNG e tenta novamente.");
    const {error:uploadError}=await supabase.storage.from("agape-chat-media").upload(mediaPath,attachment,{contentType,upsert:false});
    if(uploadError){
     const reason=uploadError.message.toLowerCase();
     if(reason.includes("mime")||reason.includes("content-type"))throw new Error("O Supabase ainda não aceita este formato. Aplica a migração mais recente do armazenamento do chat.");
     if(reason.includes("row-level security")||reason.includes("policy"))throw new Error("O Supabase bloqueou o acesso ao armazenamento do chat. Verifica as políticas de upload.");
     if(reason.includes("payload")||reason.includes("size"))throw new Error("O ficheiro ultrapassa o limite de 20 MB.");
     throw new Error("Falha ao carregar o anexo: "+uploadError.message);
    }
    uploaded=true;
    const {error:insertError}=await supabase.from("messages").insert({request_id:active.id,sender_id:user.id,body:text,media_path:mediaPath,media_type:mediaType});
    if(insertError)throw new Error("Não foi possível enviar a mensagem.");
   }else{
    const {error:err}=await supabase.from("messages").insert({request_id:active.id,sender_id:user.id,body:text});
    if(err)throw new Error("Não foi possível enviar a mensagem.");
   }
   setBody("");if(messageInputRef.current)messageInputRef.current.style.height="40px";setAttachment(null);shouldAutoScrollRef.current=true;await loadMessages();
  }catch(err){if(uploaded&&mediaPath)await supabase.storage.from("agape-chat-media").remove([mediaPath]);setError(err instanceof Error?err.message:"Não foi possível enviar a mensagem.");}
  setBusy(false);
 }
 async function respond(r:Req,status:"accepted"|"declined"){
  if(!user)return;
  setError("");const {error:err}=await supabase.from("connection_requests").update({status,updated_at:new Date().toISOString()}).eq("id",r.id).eq("receiver_id",user.id);
  if(err)setError("Não foi possível actualizar o pedido.");
  else{if(status==="accepted"){setSelected(r.id);setMobileChat(true);}await load();}
 }
 function avatar(person?:Person){
  if(person?.photo_path)return <img src={supabase.storage.from("agape-member-photos").getPublicUrl(person.photo_path).data.publicUrl} alt="" className="size-full object-cover"/>;
  return <span className="grid size-full place-items-center bg-accent font-semibold text-primary">{(person?.display_name??"M").slice(0,1).toUpperCase()}</span>;
 }
 function time(value:string){return new Date(value).toLocaleTimeString("pt-MZ",{hour:"2-digit",minute:"2-digit"});}
 return <section className={"chat-page container mx-auto max-w-6xl px-3 pb-24 pt-5 sm:px-4 sm:pt-8 "+(mobileChat?"chat-page-active":"")}>
  <div className={"chat-page-title mb-5 flex items-center justify-between gap-3 "+(mobileChat?"hidden":"")}><div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Ágape · Conversas</p><h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Mensagens</h1><p className="mt-1 text-sm text-muted-foreground">Conversas com propósito, respeito e privacidade.</p></div><div className="hidden items-center gap-2 rounded-full bg-accent px-3 py-2 text-xs font-medium text-primary sm:flex"><ShieldCheck size={15}/> Espaço privado</div></div>
  {pending.length>0&&!mobileChat&&<div className="mb-5 rounded-2xl border border-border bg-accent p-4 sm:p-5"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-foreground">Novos pedidos</p><h2 className="mt-1 font-semibold text-foreground">Pedidos para conversar</h2></div><span className="rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-foreground">{pending.length}</span></div><div className="mt-3 grid gap-3 sm:grid-cols-2">{pending.map(r=><div key={r.id} className="flex items-center gap-3 rounded-xl border border-border bg-background p-3"><div className="size-11 shrink-0 overflow-hidden rounded-full">{avatar(people[r.sender_id])}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{people[r.sender_id]?.display_name??"Membro Ágape"}</p><p className="line-clamp-2 text-xs text-muted-foreground">{r.initial_message}</p></div><div className="flex shrink-0 flex-col gap-1"><Button size="sm" onClick={()=>void respond(r,"accepted")}><Check size={14}/> Aceitar</Button><Button size="sm" variant="ghost" onClick={()=>void respond(r,"declined")}><X size={14}/> Recusar</Button></div></div>)}</div></div>}
  {error&&<p role="alert" className="chat-global-error mb-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
  <div className="chat-layout grid overflow-hidden rounded-lg border bg-card md:grid-cols-[310px_minmax(0,1fr)]">
   <aside className={(mobileChat?"hidden ":"")+"border-r bg-background md:block"}>
    <div className="border-b p-4"><div className="flex items-center justify-between"><h2 className="font-semibold">As tuas conversas</h2><span className="text-xs text-muted-foreground">{activeList.length}</span></div><div className="relative mt-3"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar conversa" className="h-10 w-full rounded-xl bg-muted/70 pl-9 pr-3 text-sm outline-none ring-0 focus:bg-muted"/></div></div>
    <div className="max-h-[560px] overflow-y-auto">{filtered.map(r=>{const id=r.sender_id===user?.id?r.receiver_id:r.sender_id;const person=people[id];const activeItem=selected===r.id;return <button key={r.id} onClick={()=>{shouldAutoScrollRef.current=true;setSelected(r.id);setMobileChat(true);}} className={"flex w-full items-center gap-3 border-b px-4 py-4 text-left transition hover:bg-muted/70 "+(activeItem?"bg-accent":"")}><div className="size-12 shrink-0 overflow-hidden rounded-full ring-1 ring-border">{avatar(person)}</div><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-semibold">{person?.display_name??"Membro Ágape"} <OnlineDot online={onlineUsers.has(id)}/></p><span className="text-[10px] text-muted-foreground">{r.updated_at?new Date(r.updated_at).toLocaleDateString("pt-MZ",{day:"2-digit",month:"short"}):""}</span></div><p className="mt-1 truncate text-xs text-muted-foreground">{latestByRequest[r.id]?.media_type==="image"?"📷 Fotografia":latestByRequest[r.id]?.media_type==="audio"?"🎤 Nota de voz":latestByRequest[r.id]?.media_type==="video"?"🎬 Vídeo":latestByRequest[r.id]?.body||r.initial_message||"Conversa iniciada"}</p><div className="mt-1 flex items-center justify-between gap-2"><span className={"inline-flex items-center gap-1 text-[10px] font-medium "+(onlineUsers.has(id)?"text-primary":"text-muted-foreground")}><OnlineDot online={onlineUsers.has(id)}/>{onlineUsers.has(id)?"Online":"Offline"}</span>{(unreadByRequest[r.id]??0)>0&&<span className="grid min-h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">{unreadByRequest[r.id]>99?"99+":unreadByRequest[r.id]}</span>}</div></div></button>;})}
     {!loading&&filtered.length===0&&<div className="px-5 py-12 text-center"><MessageCircle className="mx-auto text-muted-foreground" size={28}/><p className="mt-3 text-sm font-medium">{search?"Nenhuma conversa encontrada":"Ainda não tens conversas"}</p><p className="mt-1 text-xs text-muted-foreground">Visita o perfil de alguém e envia uma mensagem directamente para começar uma conversa.</p></div>}
    </div>
   </aside>
   <div className={(mobileChat?"flex ":"hidden ")+"chat-conversation min-h-0 flex-col md:flex"}>
    {active&&active.status==="accepted"?<>
     <header className="flex items-center gap-3 border-b bg-background/95 px-3 py-3 sm:px-5"><Button variant="ghost" size="icon" className="md:hidden" onClick={()=>setMobileChat(false)} aria-label="Voltar às conversas"><ArrowLeft size={19}/></Button><div className="size-11 shrink-0 overflow-hidden rounded-full ring-1 ring-border">{avatar(partnerPerson)}</div><div className="min-w-0 flex-1"><p className="truncate font-semibold">{partnerPerson?.display_name??"Membro Ágape"} <OnlineDot online={onlineUsers.has(partner)}/></p><p className="flex items-center gap-1 text-xs text-primary"><ShieldCheck size={12}/> {onlineUsers.has(partner)?"Online":"Offline"} · Mensagens directas</p></div><div className="flex items-center gap-1"><Button variant="ghost" size="icon" aria-label="Chamada de áudio" title="Ligar por áudio" onClick={()=>void beginCall("audio")} disabled={!call.ready}><Phone size={17}/></Button><Button variant="ghost" size="icon" aria-label="Videochamada" title="Videochamada" onClick={()=>void beginCall("video")} disabled={!call.ready}><Video size={18}/></Button></div></header>
     <div ref={messageListRef} onScroll={event=>{const el=event.currentTarget;shouldAutoScrollRef.current=el.scrollHeight-el.scrollTop-el.clientHeight<140;}} className="chat-message-list flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-y-contain bg-background p-3 sm:p-6">
      {call.status!=="idle"&&<div className="rounded-2xl border bg-card p-3"><div className="flex items-center justify-between gap-3"><div><p className="text-sm font-semibold">{call.status==="incoming"?"Chamada recebida":call.status==="connected"?"Chamada ligada":"A ligar…"}</p><p className="text-xs text-muted-foreground">{call.kind==="video"?"Videochamada":"Chamada de áudio"}</p></div><Button size="sm" variant="destructive" onClick={call.end}><PhoneOff size={15}/> Terminar</Button></div>{call.incoming&&<div className="mt-3 flex gap-2"><Button size="sm" onClick={()=>void call.accept()}>Atender</Button><Button size="sm" variant="outline" onClick={call.end}>Recusar</Button></div>}{call.kind==="video"&&<div className="mt-3 grid grid-cols-2 gap-2"><video ref={remoteMediaRef} autoPlay playsInline className="aspect-video w-full rounded-lg bg-black object-cover"/><video ref={localMediaRef} autoPlay muted playsInline className="aspect-video w-full rounded-lg bg-black object-cover"/></div>}{call.kind==="audio"&&<audio ref={remoteAudioRef} autoPlay playsInline/>}{call.status!=="incoming"&&<div className="mt-3 flex flex-wrap items-center gap-2"><Button type="button" size="sm" variant={call.micMuted?"destructive":"outline"} onClick={call.toggleMicrophone}>{call.micMuted?<MicOff size={15}/>:<Mic size={15}/>} {call.micMuted?"Activar microfone":"Silenciar"}</Button>{call.kind==="video"&&<Button type="button" size="sm" variant={call.cameraOff?"destructive":"outline"} onClick={call.toggleCamera}>{call.cameraOff?<CameraOff size={15}/>:<Camera size={15}/>} {call.cameraOff?"Ligar câmara":"Desligar câmara"}</Button>}</div>}</div> }
      {messages.map((m,i)=>{const own=m.sender_id===user?.id;const samePrevious=i>0&&messages[i-1]?.sender_id===m.sender_id;return <div key={m.id} className={"flex w-full "+(own?"justify-end":"justify-start")}><div className={"max-w-[86%] sm:max-w-[72%] "+(samePrevious?"":"pt-1")}><div className={"rounded-2xl shadow-sm "+(m.media_type==="image"&&m.mediaUrl?"chat-image-message":"px-4 py-3")+(own?" rounded-br-md bg-primary text-primary-foreground":" rounded-bl-md border bg-card text-foreground")}>{m.media_type==="image"&&m.mediaUrl&&<Button variant="ghost" className="mb-2 h-auto max-w-full overflow-hidden p-0" aria-label="Abrir fotografia" onClick={()=>setViewingPhoto(m.mediaUrl??null)}><img src={m.mediaUrl} alt="Imagem partilhada" loading="lazy" className="chat-message-photo block max-h-[min(65dvh,620px)] max-w-full object-cover"/></Button>}{m.media_type==="audio"&&m.mediaUrl&&<VoiceMessagePlayer key={m.id+":"+m.mediaUrl} src={m.mediaUrl}/>}{m.media_type==="video"&&m.mediaUrl&&<video src={m.mediaUrl} controls playsInline preload="metadata" className="mb-2 max-h-80 w-full rounded-lg"/>}{(!m.media_path||!["Fotografia","Mensagem de voz","Vídeo"].includes(m.body))&&<p className="whitespace-pre-wrap break-words text-sm leading-6">{m.body}</p>}<p className={"mt-1 text-right text-[10px] "+(own?"text-primary-foreground/80":"text-muted-foreground")}>{time(m.created_at)} {own&&<span className="ml-1 inline-flex align-middle" title={m.read_at?"Lida":"Enviada"}>{m.read_at?<CheckCheck size={12}/>:<Check size={12}/>}</span>}</p></div></div></div>;})}
      {messages.length===0&&<div className="my-auto text-center"><div className="mx-auto grid size-16 place-items-center rounded-full bg-accent text-primary"><MessageCircle size={27}/></div><h3 className="mt-4 font-semibold">Começa uma boa conversa</h3><p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">Uma pergunta sincera pode ser o início de uma história bonita.</p></div>}
     </div>
     {editingPhoto&&<ImageEditor file={editingPhoto} onCancel={()=>setEditingPhoto(null)} onSave={edited=>{setAttachment(edited);setEditingPhoto(null);}}/>}<form onSubmit={send} className="chat-composer shrink-0 border-t bg-background p-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:p-4">{attachment&&<div className="mb-3 flex min-w-0 items-center gap-3 rounded-lg border p-2">{chatMediaKind(attachment.type,attachment.name)==="image"?<img src={previewUrl} alt="Fotografia pronta a enviar" className="size-20 rounded-md object-cover"/>:chatMediaKind(attachment.type,attachment.name)==="video"?<video src={previewUrl} controls playsInline className="max-h-40 min-w-0 max-w-[70%] rounded-md"/>:<audio src={previewUrl} controls className="min-w-0 flex-1"/>}<Button type="button" variant="ghost" size="icon" disabled={busy} aria-label="Remover anexo" onClick={()=>setAttachment(null)}><X size={18}/></Button></div>}{showEmojis&&<div className="mb-2 flex flex-wrap gap-2 rounded-xl border bg-card p-2">{["❤️","🙏","😊","😂","😍","🥰","👏","🙌","✨","😇","💍","💬"].map(emoji=><button type="button" key={emoji} className="rounded-lg p-1.5 text-xl hover:bg-muted" onClick={()=>setBody(v=>v+emoji)}>{emoji}</button>)}</div>}<div className="chat-input flex flex-wrap items-end gap-1 rounded-3xl border bg-background p-2 focus-within:border-primary"><Button type="button" size="icon" variant="ghost" className="size-9 shrink-0" aria-label="Adicionar emoji" onClick={()=>setShowEmojis(v=>!v)}><Smile size={19}/></Button><Button type="button" variant="ghost" size="icon" className="size-9 shrink-0" disabled={busy||recording} asChild><label title="Anexar fotografia, vídeo ou áudio"><Camera size={20}/><input aria-label="Anexar fotografia, vídeo ou áudio" type="file" accept={Object.values(chatMediaTypes).flat().join(",")+",.heic,.heif,.mov,.m4v"} className="sr-only" disabled={busy||recording} onChange={e=>{chooseAttachment(e.target.files?.[0]??null);e.target.value="";}}/></label></Button><Button type="button" size="icon" variant={recording?"destructive":"ghost"} className="size-10 shrink-0 touch-none select-none" disabled={busy||Boolean(attachment)} onPointerDown={event=>{event.preventDefault();if(!recording){recordingPress.current=true;void startRecording();}}} onPointerUp={()=>{recordingPress.current=false;if(recording)stopRecording();}} onPointerLeave={()=>{if(recordingPress.current){recordingPress.current=false;if(recording)stopRecording();}}} onPointerCancel={cancelRecording} onContextMenu={event=>event.preventDefault()} aria-label={recording?"Soltar para terminar gravação":"Manter premido para gravar nota de voz"} title={recording?"Solta para terminar":"Mantém premido para gravar"}>{recording?<Square size={16}/>:<Mic size={18}/>}</Button><textarea ref={messageInputRef} onKeyDown={event=>{if(event.key==="Enter"&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();if(body.trim()||attachment)void send(event as unknown as FormEvent);}}} aria-label="Escrever mensagem" rows={1} className="chat-textarea max-h-28 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground" value={body} onChange={e=>{setBody(e.target.value);e.currentTarget.style.height="auto";e.currentTarget.style.height=Math.min(e.currentTarget.scrollHeight,112)+"px";}} maxLength={4000} placeholder="Escreve uma mensagem…"/><Button type="submit" size="icon" className="size-10 shrink-0 rounded-xl bg-primary hover:bg-primary" disabled={busy||recording||(!body.trim()&&!attachment)} aria-label="Enviar mensagem">{busy?<LoaderCircle className="animate-spin" size={18}/>:<Send size={17}/>}</Button></div>{recording&&<div className="mt-2 flex items-center gap-3 rounded-xl border border-destructive/20 bg-destructive/10 px-3 py-2"><span className="size-2 animate-pulse rounded-full bg-destructive/100"/><span className="text-xs font-semibold tabular-nums text-destructive">{Math.floor(recordingSeconds/60)}:{String(recordingSeconds%60).padStart(2,"0")}</span><RecordingVisualizer stream={streamRef.current}/><span className="text-xs text-destructive">A gravar</span><Button type="button" size="icon" variant="ghost" aria-label="Cancelar gravação" onClick={cancelRecording}><Trash2 size={16}/></Button></div>}</form>
    </>:<div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center"><div className="grid size-20 place-items-center rounded-3xl bg-accent text-primary"><MessageCircle size={34}/></div><h2 className="mt-5 text-xl font-semibold">Começa uma conversa</h2><p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">Podes visitar qualquer perfil e enviar uma primeira mensagem sem esperar por um pedido ou confirmação de Match.</p><p className="mt-5 inline-flex items-center gap-2 text-xs text-primary"><ShieldCheck size={14}/> Respeito, fé e segurança em primeiro lugar</p></div>}
   </div>
  </div>
  {viewingPhoto&&<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black p-0" role="dialog" aria-modal="true" aria-label="Fotografia partilhada" onClick={()=>setViewingPhoto(null)}><Button type="button" variant="secondary" size="icon" aria-label="Fechar fotografia" className="absolute right-4 top-4" onClick={()=>setViewingPhoto(null)}><X size={20}/></Button><img src={viewingPhoto} alt="Fotografia partilhada" className="h-full w-full object-contain"/></div>}
  <p className="mt-4 flex items-center justify-center gap-2 text-center text-xs text-muted-foreground"><ShieldAlert size={14}/> Nunca envies dinheiro a pessoas que conheceste online. Denuncia pedidos suspeitos.</p>
 </section>;
}
