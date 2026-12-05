import {useCallback,useEffect,useRef,useState} from "react";
import {supabase} from "@/integrations/supabase/client";

type CallKind="audio"|"video";
type Signal={description?:RTCSessionDescriptionInit;candidate?:RTCIceCandidateInit;kind?:CallKind;from?:string};
export function usePeerCall(roomId:string,userId?:string){
 const [status,setStatus]=useState<"idle"|"calling"|"incoming"|"connected">("idle");
 const [kind,setKind]=useState<CallKind>("audio");
 const [remoteStream,setRemoteStream]=useState<MediaStream|null>(null);
 const [localStream,setLocalStream]=useState<MediaStream|null>(null);
 const [incoming,setIncoming]=useState<CallKind|null>(null);
 const channelRef=useRef<ReturnType<typeof supabase.channel>|null>(null);
 const peerRef=useRef<RTCPeerConnection|null>(null);
 const localRef=useRef<MediaStream|null>(null);
 const queuedIce=useRef<RTCIceCandidateInit[]>([]);
 const send=useCallback((event:string,payload:Signal)=>channelRef.current?.send({type:"broadcast",event,payload}),[]);
 const cleanup=useCallback(async(notify=false)=>{
  if(notify)await send("call-end",{from:userId});
  peerRef.current?.close();peerRef.current=null;
  localRef.current?.getTracks().forEach(t=>t.stop());localRef.current=null;
  setLocalStream(null);setRemoteStream(null);setIncoming(null);setStatus("idle");queuedIce.current=[];
 },[send,userId]);
 const makePeer=useCallback((stream:MediaStream)=>{
  const pc=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}]});
  peerRef.current=pc;stream.getTracks().forEach(track=>pc.addTrack(track,stream));
  pc.ontrack=event=>{const [remote]=event.streams;if(remote)setRemoteStream(remote);};
  pc.onicecandidate=event=>{if(event.candidate)void send("call-ice",{candidate:event.candidate.toJSON(),from:userId});};
  pc.onconnectionstatechange=()=>{if(pc.connectionState==="connected")setStatus("connected");if(["failed","disconnected","closed"].includes(pc.connectionState))void cleanup(false);};
  return pc;
 },[cleanup,send,userId]);
 useEffect(()=>{
  if(!roomId||!userId)return;
  const channel=supabase.channel("agape-call-"+roomId,{config:{broadcast:{self:false}}});
  channelRef.current=channel;
  channel.on("broadcast",{event:"call-offer"},({payload})=>{if(payload?.from!==userId){setIncoming(payload?.kind==="video"?"video":"audio");setStatus("incoming");}});
  channel.on("broadcast",{event:"call-answer"},async({payload})=>{if(payload?.from===userId||!payload?.description)return;const pc=peerRef.current;if(!pc)return;await pc.setRemoteDescription(payload.description);for(const candidate of queuedIce.current.splice(0))await pc.addIceCandidate(candidate);});
  channel.on("broadcast",{event:"call-ice"},async({payload})=>{if(payload?.from===userId||!payload?.candidate)return;const pc=peerRef.current;if(!pc?.remoteDescription){queuedIce.current.push(payload.candidate);return;}try{await pc.addIceCandidate(payload.candidate);}catch(error){console.warn("[Ágape call] ICE candidate ignored",error);}});
  channel.on("broadcast",{event:"call-end"},({payload})=>{if(payload?.from!==userId)void cleanup(false);});
  void channel.subscribe();
  return()=>{void cleanup(false);void supabase.removeChannel(channel);channelRef.current=null;};
 },[roomId,userId,cleanup]);
 const start=useCallback(async(nextKind:CallKind)=>{
  try{setKind(nextKind);const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:nextKind==="video"});localRef.current=stream;setLocalStream(stream);const pc=makePeer(stream);const offer=await pc.createOffer();await pc.setLocalDescription(offer);setStatus("calling");await send("call-offer",{description:offer,kind:nextKind,from:userId});}
  catch(error){console.error("[Ágape call]",error);await cleanup(false);throw new Error("Não foi possível iniciar a chamada. Verifica as permissões do microfone/câmara.");}
 },[cleanup,makePeer,send,userId]);
 const accept=useCallback(async()=>{
  if(!incoming)return;
  try{const nextKind=incoming;const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:nextKind==="video"});localRef.current=stream;setLocalStream(stream);const pc=makePeer(stream);const channel=channelRef.current;if(!channel)throw new Error("Canal de chamada indisponível.");
   // The offer is requested again by the caller after the receiver signals readiness.
   await send("call-ready",{kind:nextKind,from:userId});setStatus("connected");
  }catch(error){console.error("[Ágape call]",error);await cleanup(true);}
 },[incoming,makePeer,send,userId,cleanup]);
 useEffect(()=>{
  const channel=channelRef.current;if(!channel)return;
  const handler=async({payload}:any)=>{
   if(payload?.from===userId||!payload?.description||!localRef.current)return;
   const pc=peerRef.current;if(!pc)return;
   await pc.setRemoteDescription(payload.description);
   const answer=await pc.createAnswer();await pc.setLocalDescription(answer);
   await send("call-answer",{description:answer,from:userId});
  };
  channel.on("broadcast",{event:"call-offer"},handler);
 },[send,userId,roomId]);
 const end=useCallback(()=>cleanup(true),[cleanup]);
 return {status,kind,incoming,localStream,remoteStream,start,accept,end};
}
