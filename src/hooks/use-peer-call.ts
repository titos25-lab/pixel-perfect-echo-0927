import {useCallback,useEffect,useRef,useState} from "react";
import {supabase} from "@/integrations/supabase/client";

type CallKind="audio"|"video";
type CallStatus="idle"|"calling"|"incoming"|"connected";
type Signal={description?:RTCSessionDescriptionInit;candidate?:RTCIceCandidateInit;kind?:CallKind;from?:string};

export function usePeerCall(roomId:string,userId?:string){
 const [status,setStatus]=useState<CallStatus>("idle");
 const [ready,setReady]=useState(false);
 const [kind,setKind]=useState<CallKind>("audio");
 const [remoteStream,setRemoteStream]=useState<MediaStream|null>(null);
 const [localStream,setLocalStream]=useState<MediaStream|null>(null);
 const [incoming,setIncoming]=useState<CallKind|null>(null);
 const [micMuted,setMicMuted]=useState(false);
 const [cameraOff,setCameraOff]=useState(false);
 const channelRef=useRef<ReturnType<typeof supabase.channel>|null>(null);
 const peerRef=useRef<RTCPeerConnection|null>(null);
 const localRef=useRef<MediaStream|null>(null);
 const queuedIce=useRef<RTCIceCandidateInit[]>([]);
 const offerRef=useRef<RTCSessionDescriptionInit|null>(null);
 const disconnectTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const answerTimer=useRef<ReturnType<typeof setTimeout>|null>(null);

 const send=useCallback(async(event:string,payload:Signal)=>{
  const channel=channelRef.current;
  if(!channel)throw new Error("A ligação de chamadas não está disponível. Abre novamente a conversa.");
  const result=await channel.send({type:"broadcast",event,payload});
  if(result!=="ok")throw new Error("Não foi possível estabelecer a ligação. Verifica a tua internet e tenta novamente.");
 },[]);

 const cleanup=useCallback(async(notify=false)=>{
  if(disconnectTimer.current)clearTimeout(disconnectTimer.current);
  if(answerTimer.current)clearTimeout(answerTimer.current);
  disconnectTimer.current=null;answerTimer.current=null;
  if(notify&&userId){try{await send("call-end",{from:userId});}catch(error){console.warn("[Ágape call] Could not send call-end",error);}}
  peerRef.current?.close();peerRef.current=null;
  localRef.current?.getTracks().forEach(track=>track.stop());localRef.current=null;
  setLocalStream(null);setRemoteStream(null);setIncoming(null);setStatus("idle");
  setMicMuted(false);setCameraOff(false);queuedIce.current=[];offerRef.current=null;
 },[send,userId]);

 const makePeer=useCallback((stream:MediaStream)=>{
  const turnUrl=import.meta.env["VITE_TURN_URL"] as string|undefined;
  const turnUser=import.meta.env["VITE_TURN_USERNAME"] as string|undefined;
  const turnCredential=import.meta.env["VITE_TURN_CREDENTIAL"] as string|undefined;
  const iceServers:RTCIceServer[]=[
   {urls:"stun:stun.l.google.com:19302"},
   {urls:"stun:stun1.l.google.com:19302"}
  ];
  if(turnUrl){
   const urls=turnUrl.split(",").map(url=>url.trim()).filter(Boolean);
   if(urls.length)iceServers.push({urls,...(turnUser?{username:turnUser}:{}),...(turnCredential?{credential:turnCredential}:{})});
  }
  const pc=new RTCPeerConnection({iceServers});
  peerRef.current=pc;
  stream.getTracks().forEach(track=>pc.addTrack(track,stream));
  pc.ontrack=event=>{
   const remote=event.streams[0]??new MediaStream([event.track]);
   setRemoteStream(remote);
  };
  pc.onicecandidate=event=>{
   if(event.candidate&&userId)void send("call-ice",{candidate:event.candidate.toJSON(),from:userId}).catch(error=>console.warn("[Ágape call] ICE signal failed",error));
  };
  pc.onconnectionstatechange=()=>{
   if(pc.connectionState==="connected"){
    if(disconnectTimer.current)clearTimeout(disconnectTimer.current);
    disconnectTimer.current=null;
    if(answerTimer.current)clearTimeout(answerTimer.current);
    answerTimer.current=null;
    setStatus("connected");
   }else if(pc.connectionState==="disconnected"){
    if(!disconnectTimer.current)disconnectTimer.current=setTimeout(()=>{
     if(peerRef.current===pc&&pc.connectionState!=="connected")void cleanup(false);
    },12000);
   }else if(pc.connectionState==="failed"||pc.connectionState==="closed"){
    void cleanup(false);
   }
  };
  return pc;
 },[cleanup,send,userId]);

 useEffect(()=>{
  if(!roomId||!userId)return;
  const channel=supabase.channel("agape-call-"+roomId,{config:{broadcast:{self:false}}});
  channelRef.current=channel;
  channel.on("broadcast",{event:"call-offer"},({payload})=>{
   if(payload?.from!==userId&&payload?.description){
    offerRef.current=payload.description;
    const nextKind=payload?.kind==="video"?"video":"audio";
    setKind(nextKind);setIncoming(nextKind);setStatus("incoming");
   }
  });
  channel.on("broadcast",{event:"call-answer"},async({payload})=>{
   if(payload?.from===userId||!payload?.description)return;
   const pc=peerRef.current;if(!pc)return;
   try{
    await pc.setRemoteDescription(payload.description);
    for(const candidate of queuedIce.current.splice(0))await pc.addIceCandidate(candidate);
   }catch(error){console.error("[Ágape call] Could not apply answer",error);void cleanup(false);}
  });
  channel.on("broadcast",{event:"call-ice"},async({payload})=>{
   if(payload?.from===userId||!payload?.candidate)return;
   const pc=peerRef.current;
   if(!pc?.remoteDescription){queuedIce.current.push(payload.candidate);return;}
   try{await pc.addIceCandidate(payload.candidate);}catch(error){console.warn("[Ágape call] ICE candidate ignored",error);}
  });
  channel.on("broadcast",{event:"call-end"},({payload})=>{
   if(payload?.from!==userId)void cleanup(false);
  });
  void channel.subscribe(state=>setReady(state==="SUBSCRIBED"));
  return()=>{
   setReady(false);void cleanup(false);void supabase.removeChannel(channel);
   if(channelRef.current===channel)channelRef.current=null;
  };
 },[roomId,userId,cleanup]);

 const start=useCallback(async(nextKind:CallKind)=>{
  try{
   if(!userId)throw new Error("Inicia sessão para fazer uma chamada.");
   if(!ready)throw new Error("A ligação de chamadas ainda está a preparar-se. Aguarda um instante.");
   if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw new Error("As chamadas precisam de uma ligação segura (HTTPS) e de um navegador compatível.");
   if(peerRef.current)await cleanup(false);
   setKind(nextKind);
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:nextKind==="video"?{width:{ideal:1280},height:{ideal:720},frameRate:{ideal:24,max:30}}:false});
   localRef.current=stream;setLocalStream(stream);
   const pc=makePeer(stream);
   const offer=await pc.createOffer();
   await pc.setLocalDescription(offer);
   setStatus("calling");
   await send("call-offer",{description:pc.localDescription??offer,kind:nextKind,from:userId});
   answerTimer.current=setTimeout(()=>{if(peerRef.current===pc&&pc.connectionState!=="connected")void cleanup(true);},45000);
  }catch(error){
   console.error("[Ágape call]",error);await cleanup(false);
   throw new Error(error instanceof Error?error.message:"Não foi possível iniciar a chamada. Verifica as permissões do microfone e da câmara.");
  }
 },[cleanup,makePeer,send,userId,ready]);

 const accept=useCallback(async()=>{
  if(!incoming||!userId)return;
  try{
   if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw new Error("As chamadas precisam de HTTPS e de um navegador compatível.");
   const nextKind=incoming;setKind(nextKind);
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:nextKind==="video"?{width:{ideal:1280},height:{ideal:720},frameRate:{ideal:24,max:30}}:false});
   localRef.current=stream;setLocalStream(stream);
   const pc=makePeer(stream);
   if(!offerRef.current)throw new Error("A chamada já não está disponível. Pede à pessoa para ligar novamente.");
   await pc.setRemoteDescription(offerRef.current);
   for(const candidate of queuedIce.current.splice(0))await pc.addIceCandidate(candidate);
   const answer=await pc.createAnswer();await pc.setLocalDescription(answer);
   await send("call-answer",{description:pc.localDescription??answer,from:userId});
   setIncoming(null);setStatus("calling");
  }catch(error){
   console.error("[Ágape call]",error);await cleanup(true);
  }
 },[incoming,makePeer,send,userId,cleanup]);

 const toggleMicrophone=useCallback(()=>{
  const next=!micMuted;
  localRef.current?.getAudioTracks().forEach(track=>{track.enabled=!next;});
  setMicMuted(next);
 },[micMuted]);
 const toggleCamera=useCallback(()=>{
  const next=!cameraOff;
  localRef.current?.getVideoTracks().forEach(track=>{track.enabled=!next;});
  setCameraOff(next);
 },[cameraOff]);
 const end=useCallback(()=>cleanup(true),[cleanup]);
 return {status,kind,incoming,localStream,remoteStream,ready,micMuted,cameraOff,start,accept,end,toggleMicrophone,toggleCamera};
}
