import {createFileRoute,redirect} from "@tanstack/react-router";
import {useEffect,useMemo,useRef,useState,type FormEvent} from "react";
import {MessageCircle,Send,Check,CheckCheck,X,ShieldAlert,Search,ArrowLeft,ShieldCheck,Smile,MoreVertical,Paperclip,Mic,Square,Phone,Video,PhoneOff} from "lucide-react";
import {Button} from "@/components/ui/button";
import {ImageEditor} from "@/components/media/image-editor";
import {RecordingVisualizer} from "@/components/media/recording-visualizer";
import {supabase} from "@/integrations/supabase/client";
import {useAuth} from "@/features/account/auth-context";
import {useOnlinePresence,OnlineDot} from "@/hooks/use-online-presence";
import {usePeerCall} from "@/hooks/use-peer-call";

export const Route=createFileRoute("/mensagens")({ssr:false,beforeLoad:async()=>{const {data}=await supabase.auth.getUser();if(!data.user)throw redirect({to:"/auth"});},head:()=>({meta:[{title:"Mensagens — ÁGAPE"},{name:"description",content:"Conversas privadas entre membros da comunidade Ágape."}]}),component:Messages});
type Req={id:string;sender_id:string;receiver_id:string;initial_message:string;status:string;updated_at?:string;created_at?:string};
type Msg={id:string;request_id:string;sender_id:string;body:string;created_at:string;read_at?:string|null;media_path?:string|null;media_type?:"image"|"audio"|null;mediaUrl?:string|null;view_once?:boolean;viewed_at?:string|null};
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
 const [body,setBody]=useState("");
 const [attachment,setAttachment]=useState<File|null>(null);
 const [editingPhoto,setEditingPhoto]=useState<File|null>(null);
 const [recordingSeconds,setRecordingSeconds]=useState(0);
 const [viewOnce,setViewOnce]=useState(false);
 const [viewingOnce,setViewingOnce]=useState<{id:string;url:string;type:"image"|"audio"}|null>(null);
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
 const endRef=useRef<HTMLDivElement|null>(null);

 async function load(){
  if(!user)return;
  const {data,error:requestError}=await supabase.from("connection_requests").select("*").or("sender_id.eq."+user.id+",receiver_id.eq."+user.id).order("updated_at",{ascending:false});
  if(requestError)throw new Error("Não foi possível carregar as conversas.");
  const list=(data??[]) as Req[];setRequests(list);
  const ids=[...new Set(list.flatMap(r=>[r.sender_id,r.receiver_id]).filter(x=>x!==user.id))];
  if(ids.length){
   const {data:members,error:memberError}=await supabase.from("member_profiles").select("user_id,display_name,photo_path").in("user_id",ids);
   if(memberError)throw new Error("Não foi possível carregar os perfis.");
   const map:Record<string,Person>={};(members??[]).forEach(p=>map[p.user_id]=p as Person);setPeople(map);
  }else setPeople({});
  if(!selected){const first=list.find(r=>r.status==="accepted");if(first)setSelected(first.id);}
 }
 useEffect(()=>{setLoading(true);void load().catch(e=>setError(e instanceof Error?e.message:"Erro ao abrir mensagens.")).finally(()=>setLoading(false));},[user?.id]);

 const active=requests.find(r=>r.id===selected);
 const partner=active?(active.sender_id===user?.id?active.receiver_id:active.sender_id):"";
 const partnerPerson=people[partner];
 const pending=requests.filter(r=>r.status==="pending"&&r.receiver_id===user?.id);
 const activeList=requests.filter(r=>r.status==="accepted");
 const filtered=useMemo(()=>activeList.filter(r=>{
  const id=r.sender_id===user?.id?r.receiver_id:r.sender_id;
  return (people[id]?.display_name??"Membro Ágape").toLowerCase().includes(search.toLowerCase());
 }),[activeList,people,search,user?.id]);

 async function loadMessages(){
  if(!active||active.status!=="accepted")return;
  const {data,error:messageError}=await supabase.from("messages").select("*").eq("request_id",active.id).order("created_at");
  if(messageError){setError("Não foi possível carregar as mensagens.");return;}
  const enriched:Msg[]=await Promise.all(((data??[]) as Msg[]).map(async m=>{if(!m.media_path||m.view_once)return m;const {data:signed}=await supabase.storage.from("agape-chat-media").createSignedUrl(m.media_path,1800);return {...m,mediaUrl:signed?.signedUrl??null};}));
  setMessages(enriched);
  if(user)await (supabase.rpc as any)("mark_conversation_messages_read",{p_request_id:active.id});
 }
 useEffect(()=>{
  setMessages([]);
  if(!active||active.status!=="accepted")return;
  void loadMessages();
  const channel=supabase.channel("agape-chat-"+active.id+"-"+crypto.randomUUID())
   .on("postgres_changes",{event:"*",schema:"public",table:"messages",filter:"request_id=eq."+active.id},()=>{void loadMessages();})
   .subscribe();
  return()=>{void supabase.removeChannel(channel);};
 },[selected,requests.length]);
 useEffect(()=>{endRef.current?.scrollIntoView({behavior:"smooth",block:"end"});},[messages.length,selected]);

 async function startRecording(){
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined"){setError("Este navegador não suporta gravação de áudio. Podes anexar um áudio já gravado.");return;}
  try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:true});
   streamRef.current=stream;audioChunksRef.current=[];recordingStartedAt.current=Date.now();setRecordingSeconds(0);
   const recorder=new MediaRecorder(stream);recorderRef.current=recorder;
   recorder.ondataavailable=event=>{if(event.data.size>0)audioChunksRef.current.push(event.data);};
   recorder.onstop=()=>{const blob=new Blob(audioChunksRef.current,{type:recorder.mimeType||"audio/webm"});const ext=(recorder.mimeType||"audio/webm").includes("mp4")?"m4a":"webm";const file=new File([blob],"nota-de-voz."+ext,{type:recorder.mimeType||"audio/webm"});if(file.size>20*1024*1024){setError("A nota de voz ultrapassa 20 MB.");}else setAttachment(file);stream.getTracks().forEach(track=>track.stop());streamRef.current=null;setRecording(false);};
   recorder.start();setRecording(true);setError("");
  }catch{setError("Não foi possível aceder ao microfone. Verifica as permissões do navegador.");}
 }
 function stopRecording(){if(recorderRef.current&&recorderRef.current.state!=="inactive")recorderRef.current.stop();}
 useEffect(()=>{if(!recording)return;const timer=window.setInterval(()=>setRecordingSeconds(Math.floor((Date.now()-recordingStartedAt.current)/1000)),250);return()=>window.clearInterval(timer);},[recording]);
 function chooseAttachment(file:File|null){if(!file)return;if(file.type.startsWith("image/"))setEditingPhoto(file);else setAttachment(file);}
 async function send(e:FormEvent){
  e.preventDefault();if(!active||!user||(!body.trim()&&!attachment)||busy)return;
  if(viewOnce&&!attachment){setError("A visualização única está disponível para fotografias e áudios anexados.");return;}
  if(attachment&&attachment.size>20*1024*1024){setError("O anexo não pode ultrapassar 20 MB.");return;}
  const text=body.trim()||(attachment?.type.startsWith("audio/")?"Mensagem de voz":"Fotografia");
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
   let mediaType:"image"|"audio"|null=null;
   if(attachment){
    mediaType=attachment.type.startsWith("audio/")?"audio":"image";
    const ext=attachment.name.split(".").pop()?.toLowerCase()||(mediaType==="audio"?"webm":"jpg");
    mediaPath=user.id+"/"+crypto.randomUUID()+"."+ext;
    const {error:uploadError}=await supabase.storage.from("agape-chat-media").upload(mediaPath,attachment,{contentType:attachment.type.split(";")[0],upsert:false});
    if(uploadError)throw new Error("Não foi possível enviar o anexo. Confirma a migração de multimédia no Supabase.");
    uploaded=true;
    const {error:insertError}=await (supabase.from("messages" as any) as any).insert({request_id:active.id,sender_id:user.id,body:text,media_path:mediaPath,media_type:mediaType,view_once:viewOnce});
    if(insertError)throw new Error("Não foi possível enviar a mensagem.");
   }else{
    const {error:err}=await supabase.from("messages").insert({request_id:active.id,sender_id:user.id,body:text});
    if(err)throw new Error("Não foi possível enviar a mensagem.");
   }
   setBody("");setAttachment(null);setViewOnce(false);await loadMessages();
  }catch(err){if(uploaded&&mediaPath)await supabase.storage.from("agape-chat-media").remove([mediaPath]);setError(err instanceof Error?err.message:"Não foi possível enviar a mensagem.");}
  setBusy(false);
 }
 async function respond(r:Req,status:"accepted"|"declined"){
  if(!user)return;
  setError("");const {error:err}=await supabase.from("connection_requests").update({status,updated_at:new Date().toISOString()}).eq("id",r.id).eq("receiver_id",user.id);
  if(err)setError("Não foi possível actualizar o pedido.");
  else{if(status==="accepted"){setSelected(r.id);setMobileChat(true);}await load();}
 }
 async function openOnce(message:Msg){
  if(!message.view_once||message.viewed_at||!message.media_path||!user||message.sender_id===user.id)return;
  const {data:signed,error:signedError}=await supabase.storage.from("agape-chat-media").createSignedUrl(message.media_path,60);
  if(signedError||!signed?.signedUrl){setError("Não foi possível abrir esta mensagem. Pode já ter sido visualizada.");return;}
  const {data:consumed,error:consumeError}=await (supabase.rpc as any)("consume_one_time_message",{p_message_id:message.id});
  if(consumeError||consumed!==true){setError("Esta mensagem já foi aberta ou expirou.");return;}
  setViewingOnce({id:message.id,url:signed.signedUrl,type:message.media_type==="audio"?"audio":"image"});
  await loadMessages();
 }
 function avatar(person?:Person){
  if(person?.photo_path)return <img src={supabase.storage.from("agape-member-photos").getPublicUrl(person.photo_path).data.publicUrl} alt="" className="size-full object-cover"/>;
  return <span className="grid size-full place-items-center bg-emerald-100 font-semibold text-emerald-950">{(person?.display_name??"M").slice(0,1).toUpperCase()}</span>;
 }
 function time(value:string){return new Date(value).toLocaleTimeString("pt-MZ",{hour:"2-digit",minute:"2-digit"});}
 return <section className="container mx-auto max-w-6xl px-3 pb-24 pt-5 sm:px-4 sm:pt-8">
  <div className="mb-5 flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-800">Ágape · Conversas</p><h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Mensagens</h1><p className="mt-1 text-sm text-muted-foreground">Conversas com propósito, respeito e privacidade.</p></div><div className="hidden items-center gap-2 rounded-full bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 sm:flex"><ShieldCheck size={15}/> Espaço privado</div></div>
  {pending.length>0&&<div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-amber-900">Novos pedidos</p><h2 className="mt-1 font-semibold text-amber-950">Pedidos para conversar</h2></div><span className="rounded-full bg-amber-200 px-2.5 py-1 text-xs font-bold text-amber-950">{pending.length}</span></div><div className="mt-3 grid gap-3 sm:grid-cols-2">{pending.map(r=><div key={r.id} className="flex items-center gap-3 rounded-xl border border-amber-100 bg-white p-3"><div className="size-11 shrink-0 overflow-hidden rounded-full">{avatar(people[r.sender_id])}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{people[r.sender_id]?.display_name??"Membro Ágape"}</p><p className="line-clamp-2 text-xs text-muted-foreground">{r.initial_message}</p></div><div className="flex shrink-0 flex-col gap-1"><Button size="sm" onClick={()=>void respond(r,"accepted")}><Check size={14}/> Aceitar</Button><Button size="sm" variant="ghost" onClick={()=>void respond(r,"declined")}><X size={14}/> Recusar</Button></div></div>)}</div></div>}
  {error&&<p role="alert" className="mb-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
  <div className="grid min-h-[620px] overflow-hidden rounded-2xl border bg-card shadow-sm md:grid-cols-[310px_minmax(0,1fr)]">
   <aside className={(mobileChat?"hidden ":"")+"border-r bg-background md:block"}>
    <div className="border-b p-4"><div className="flex items-center justify-between"><h2 className="font-semibold">As tuas conversas</h2><span className="text-xs text-muted-foreground">{activeList.length}</span></div><div className="relative mt-3"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar conversa" className="h-10 w-full rounded-xl bg-muted/70 pl-9 pr-3 text-sm outline-none ring-0 focus:bg-muted"/></div></div>
    <div className="max-h-[560px] overflow-y-auto">{filtered.map(r=>{const id=r.sender_id===user?.id?r.receiver_id:r.sender_id;const person=people[id];const activeItem=selected===r.id;return <button key={r.id} onClick={()=>{setSelected(r.id);setMobileChat(true);}} className={"flex w-full items-center gap-3 border-b px-4 py-4 text-left transition hover:bg-muted/70 "+(activeItem?"bg-emerald-50/80":"")}><div className="size-12 shrink-0 overflow-hidden rounded-full ring-1 ring-border">{avatar(person)}</div><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-semibold">{person?.display_name??"Membro Ágape"} <OnlineDot online={onlineUsers.has(id)}/></p><span className="text-[10px] text-muted-foreground">{r.updated_at?new Date(r.updated_at).toLocaleDateString("pt-MZ",{day:"2-digit",month:"short"}):""}</span></div><p className="mt-1 truncate text-xs text-muted-foreground">{r.initial_message||"Conversa iniciada"}</p><span className={"mt-1 inline-flex items-center gap-1 text-[10px] font-medium "+(onlineUsers.has(id)?"text-emerald-700":"text-muted-foreground")}><OnlineDot online={onlineUsers.has(id)}/>{onlineUsers.has(id)?"Online":"Offline"} · Match confirmado</span></div></button>;})}
     {!loading&&filtered.length===0&&<div className="px-5 py-12 text-center"><MessageCircle className="mx-auto text-muted-foreground" size={28}/><p className="mt-3 text-sm font-medium">{search?"Nenhuma conversa encontrada":"Ainda não tens conversas"}</p><p className="mt-1 text-xs text-muted-foreground">Quando houver interesse mútuo, as conversas aparecem aqui.</p></div>}
    </div>
   </aside>
   <div className={(mobileChat?"flex ":"hidden ")+"min-h-[620px] flex-col md:flex"}>
    {active&&active.status==="accepted"?<>
     <header className="flex items-center gap-3 border-b bg-background/95 px-3 py-3 sm:px-5"><Button variant="ghost" size="icon" className="md:hidden" onClick={()=>setMobileChat(false)} aria-label="Voltar às conversas"><ArrowLeft size={19}/></Button><div className="size-11 shrink-0 overflow-hidden rounded-full ring-1 ring-border">{avatar(partnerPerson)}</div><div className="min-w-0 flex-1"><p className="truncate font-semibold">{partnerPerson?.display_name??"Membro Ágape"} <OnlineDot online={onlineUsers.has(partner)}/></p><p className="flex items-center gap-1 text-xs text-emerald-800"><ShieldCheck size={12}/> {onlineUsers.has(partner)?"Online":"Offline"} · Conversa privada · Match confirmado</p></div><div className="flex items-center gap-1"><Button variant="ghost" size="icon" aria-label="Chamada de áudio" title="Ligar por áudio" onClick={()=>void beginCall("audio")} disabled={!call.ready}><Phone size={17}/></Button><Button variant="ghost" size="icon" aria-label="Videochamada" title="Videochamada" onClick={()=>void beginCall("video")} disabled={!call.ready}><Video size={18}/></Button><Button variant="ghost" size="icon" aria-label="Informações de segurança" title="Mantém uma conversa respeitosa"><MoreVertical size={18}/></Button></div></header>
     <div className="flex flex-1 flex-col gap-4 overflow-y-auto bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-50/70 via-background to-background p-4 sm:p-6">
      {call.status!=="idle"&&<div className="rounded-2xl border bg-card p-3"><div className="flex items-center justify-between gap-3"><div><p className="text-sm font-semibold">{call.status==="incoming"?"Chamada recebida":call.status==="connected"?"Chamada ligada":"A ligar…"}</p><p className="text-xs text-muted-foreground">{call.kind==="video"?"Videochamada":"Chamada de áudio"}</p></div><Button size="sm" variant="destructive" onClick={call.end}><PhoneOff size={15}/> Terminar</Button></div>{call.incoming&&<div className="mt-3 flex gap-2"><Button size="sm" onClick={()=>void call.accept()}>Atender</Button><Button size="sm" variant="outline" onClick={call.end}>Recusar</Button></div>}{call.kind==="video"&&<div className="mt-3 grid grid-cols-2 gap-2"><video ref={remoteMediaRef} autoPlay playsInline className="aspect-video w-full rounded-lg bg-black"/><video ref={localMediaRef} autoPlay muted playsInline className="aspect-video w-full rounded-lg bg-black"/></div>}{call.kind==="audio"&&<audio ref={remoteAudioRef} autoPlay/>}</div> }
      <div className="mx-auto max-w-sm rounded-2xl border bg-card/90 px-4 py-3 text-center shadow-sm"><ShieldCheck className="mx-auto text-emerald-800" size={20}/><p className="mt-2 text-xs font-semibold">Um espaço para conhecer com respeito</p><p className="mt-1 text-[11px] leading-5 text-muted-foreground">Sê autêntico, respeita os limites e não partilhes dados financeiros ou códigos pessoais.</p></div>
      {messages.map((m,i)=>{const own=m.sender_id===user?.id;const samePrevious=i>0&&messages[i-1]?.sender_id===m.sender_id;return <div key={m.id} className={"flex w-full "+(own?"justify-end":"justify-start")}><div className={"max-w-[86%] sm:max-w-[72%] "+(samePrevious?"":"pt-1")}><div className={"rounded-2xl px-4 py-3 shadow-sm "+(own?"rounded-br-md bg-emerald-800 text-white":"rounded-bl-md border bg-card text-foreground")}>{m.view_once?(own?<p className="mb-2 text-xs font-medium">{m.viewed_at?"✓ Visualização única aberta":"◉ Fotografia/áudio de visualização única enviado"}</p>:m.viewed_at?<p className="mb-2 text-xs">Esta mensagem já foi aberta.</p>:<button type="button" onClick={()=>void openOnce(m)} className="mb-2 flex items-center gap-2 rounded-xl bg-black/10 px-4 py-3 text-sm font-semibold hover:bg-black/15">◉ Abrir uma vez</button>):<>{m.media_type==="image"&&m.mediaUrl&&<img src={m.mediaUrl} alt="Imagem partilhada" className="mb-2 max-h-72 rounded-xl object-contain"/>}{m.media_type==="audio"&&m.mediaUrl&&<audio src={m.mediaUrl} controls className="mb-2 max-w-full"/>}</>}<p className="whitespace-pre-wrap break-words text-sm leading-6">{m.body}</p><p className={"mt-1 text-right text-[10px] "+(own?"text-emerald-100/80":"text-muted-foreground")}>{time(m.created_at)} {own&&<span className="ml-1 inline-flex align-middle" title={m.read_at?"Lida":"Enviada"}>{m.read_at?<CheckCheck size={12}/>:<Check size={12}/>}</span>}</p></div></div></div>;})}
      {messages.length===0&&<div className="my-auto text-center"><div className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-100 text-emerald-900"><MessageCircle size={27}/></div><h3 className="mt-4 font-semibold">Começa uma boa conversa</h3><p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">Uma pergunta sincera pode ser o início de uma história bonita.</p></div>}
      <div ref={endRef}/>
     </div>
     {editingPhoto&&<ImageEditor file={editingPhoto} onCancel={()=>setEditingPhoto(null)} onSave={edited=>{setAttachment(edited);setEditingPhoto(null);}}/>}<form onSubmit={send} className="border-t bg-background p-3 sm:p-4">{showEmojis&&<div className="mb-2 flex flex-wrap gap-2 rounded-xl border bg-card p-2">{["❤️","🙏","😊","😂","😍","🥰","👏","🙌","✨","😇","💍","💬"].map(emoji=><button type="button" key={emoji} className="rounded-lg p-1.5 text-xl hover:bg-muted" onClick={()=>setBody(v=>v+emoji)}>{emoji}</button>)}</div>}<div className="flex items-end gap-2 rounded-2xl border bg-muted/40 p-2 focus-within:border-emerald-700/50"><Button type="button" size="icon" variant="ghost" className="size-9 shrink-0" aria-label="Adicionar emoji" onClick={()=>setShowEmojis(v=>!v)}><Smile size={19}/></Button><label className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground hover:bg-muted" title="Anexar fotografia ou áudio"><Paperclip size={18}/><input type="file" accept="image/jpeg,image/png,image/webp,audio/webm,audio/mp4,audio/mpeg,audio/ogg,audio/wav,audio/x-m4a" className="sr-only" disabled={busy||recording} onChange={e=>{chooseAttachment(e.target.files?.[0]??null);e.target.value="";}}/></label><Button type="button" size="icon" variant={recording?"destructive":"ghost"} className="size-10 shrink-0" disabled={busy} onClick={()=>recording?stopRecording():void startRecording()} aria-label={recording?"Parar gravação":"Gravar nota de voz"} title={recording?"Parar gravação":"Gravar nota de voz"}>{recording?<Square size={16}/>:<Mic size={18}/>}</Button><textarea aria-label="Escrever mensagem" rows={1} className="max-h-28 min-h-10 min-w-0 flex-1 resize-y bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground" value={body} onChange={e=>setBody(e.target.value)} maxLength={4000} placeholder="Escreve uma mensagem…"/><Button type="submit" size="icon" className="size-10 shrink-0 rounded-xl bg-emerald-800 hover:bg-emerald-900" disabled={busy||(!body.trim()&&!attachment)} aria-label="Enviar mensagem">{busy?<span className="text-xs">…</span>:<Send size={17}/>}</Button></div>{recording&&<div className="mt-2 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2"><span className="size-2 animate-pulse rounded-full bg-red-500"/><span className="text-xs font-semibold tabular-nums text-red-700">{Math.floor(recordingSeconds/60)}:{String(recordingSeconds%60).padStart(2,"0")}</span><RecordingVisualizer stream={streamRef.current}/><span className="text-[10px] text-red-700">A gravar</span></div>}{attachment&&<div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-xs"><span className="truncate">{attachment.name}</span><div className="flex items-center gap-2"><label className="flex items-center gap-1.5"><input type="checkbox" checked={viewOnce} onChange={e=>setViewOnce(e.target.checked)}/> Visualização única</label><button type="button" onClick={()=>{setAttachment(null);setViewOnce(false);}} aria-label="Remover anexo"><X size={14}/></button></div></div>}<p className="mt-2 px-1 text-[10px] text-muted-foreground">Fotografias e notas de voz até 20 MB · As mensagens passam por moderação de segurança.</p></form>
    </>:<div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center"><div className="grid size-20 place-items-center rounded-3xl bg-emerald-50 text-emerald-900"><MessageCircle size={34}/></div><h2 className="mt-5 text-xl font-semibold">As conversas começam com uma conexão</h2><p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">Quando duas pessoas demonstram interesse mútuo e confirmam o Match, podem conversar aqui em privado.</p><p className="mt-5 inline-flex items-center gap-2 text-xs text-emerald-800"><ShieldCheck size={14}/> Respeito, fé e segurança em primeiro lugar</p></div>}
   </div>
  </div>
  {viewingOnce&&<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4" role="dialog" aria-modal="true" aria-label="Mensagem de visualização única"><button type="button" className="absolute right-4 top-4 rounded-full bg-white/15 px-4 py-2 text-sm text-white" onClick={()=>setViewingOnce(null)}>Fechar ✕</button><div className="max-h-[85vh] max-w-3xl">{viewingOnce.type==="image"?<img src={viewingOnce.url} alt="Mensagem de visualização única" className="max-h-[80vh] max-w-full rounded-xl object-contain"/>:<audio src={viewingOnce.url} controls autoPlay className="w-full"/>}<p className="mt-3 text-center text-xs text-white/70">Esta mensagem só pode ser aberta uma vez nesta conversa.</p></div></div>}
  <p className="mt-4 flex items-center justify-center gap-2 text-center text-xs text-muted-foreground"><ShieldAlert size={14}/> Nunca envies dinheiro a pessoas que conheceste online. Denuncia pedidos suspeitos.</p>
 </section>;
}
