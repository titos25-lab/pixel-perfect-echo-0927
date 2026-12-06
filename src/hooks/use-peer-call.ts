import {useCallback,useEffect,useRef,useState} from "react";
import {supabase} from "@/integrations/supabase/client";

type CallKind="audio"|"video";
type Signal={description?:RTCSessionDescriptionInit;candidate?:RTCIceCandidateInit;kind?:CallKind;from?:string};
export function usePeerCall(roomId:string,userId?:string){
 const [status,setStatus]=useState<"idle"|"calling"|"incoming"|"connected">("idle");
 const [ready,setReady]=useState(false);
 const [kind,setKind]=useState<CallKind>("audio");
 const [remoteStream,setRemoteStream]=useState<MediaStream|null>(null);
 const [localStream,setLocalStream]=useState<MediaStream|null>(null);
 const [incoming,setIncoming]=useState<CallKind|null>(null);
 const channelRef=useRef<ReturnType<typeof supabase.channel>|null>(null);
 const peerRef=useRef<RTCPeerConnection|null>(null);
 const localRef=useRef<MediaStream|null>(null);
 const queuedIce=useRef<RTCIceCandidateInit[]>([]);
 const offerRef=useRef<RTCSessionDescriptionInit|null>(null);
 const send=useCallback((event:string,payload:Signal)=>channelRef.current?.send({type:"broadcast",event,payload}),[]);
 const cleanup=useCallback(async(notify=false)=>{
  if(notify&&userId)await send("call-end",{from:userId});
  peerRef.current?.close();peerRef.current=null;
  localRef.current?.getTracks().forEach(t=>t.stop());localRef.current=null;
  setLocalStream(null);setRemoteStream(null);setIncoming(null);setStatus("idle");queuedIce.current=[];offerRef.current=null;
 },[send,userId]);
 const makePeer=useCallback((stream:MediaStream)=>{
  const turnUrl=import.meta.env["VITE_TURN_URL"] as string|undefined;
  const turnUser=import.meta.env["VITE_TURN_USERNAME"] as string|undefined;
  const turnCredential=import.meta.env["VITE_TURN_CREDENTIAL"] as string|undefined;
  const iceServers:RTCIceServer[]=[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}];
  if(turnUrl)iceServers.push({urls:turnUrl,...(turnUser?{username:turnUser}:{}),...(turnCredential?{credential:turnCredential}:{})});
  const pc=new RTCPeerConnection({iceServers});
  peerRef.current=pc;stream.getTracks().forEach(track=>pc.addTrack(track,stream));
  pc.ontrack=event=>{const [remote]=event.streams;if(remote)setRemoteStream(remote);};
  pc.onicecandidate=event=>{if(event.candidate&&userId)void send("call-ice",{candidate:event.candidate.toJSON(),from:userId});};
  pc.onconnectionstatechange=()=>{if(pc.connectionState==="connected")setStatus("connected");if(["failed","disconnected","closed"].includes(pc.connectionState))void cleanup(false);};
  return pc;
 },[cleanup,send,userId]);
 useEffect(()=>{
  if(!roomId||!userId)return;
  const channel=supabase.channel("agape-call-"+roomId,{config:{broadcast:{self:false}}});
  channelRef.current=channel;
  channel.on("broadcast",{event:"call-offer"},({payload})=>{if(payload?.from!==userId){offerRef.current=payload?.description??null;setIncoming(payload?.kind==="video"?"video":"audio");setStatus("incoming");}});
  channel.on("broadcast",{event:"call-answer"},async({payload})=>{if(payload?.from===userId||!payload?.description)return;const pc=peerRef.current;if(!pc)return;await pc.setRemoteDescription(payload.description);for(const candidate of queuedIce.current.splice(0))await pc.addIceCandidate(candidate);});
  channel.on("broadcast",{event:"call-ice"},async({payload})=>{if(payload?.from===userId||!payload?.candidate)return;const pc=peerRef.current;if(!pc?.remoteDescription){queuedIce.current.push(payload.candidate);return;}try{await pc.addIceCandidate(payload.candidate);}catch(error){console.warn("[Ágape call] ICE candidate ignored",error);}});
  channel.on("broadcast",{event:"call-end"},({payload})=>{if(payload?.from!==userId)void cleanup(false);});
  void channel.subscribe(state=>setReady(state==="SUBSCRIBED"));
  return()=>{setReady(false);void cleanup(false);void supabase.removeChannel(channel);channelRef.current=null;};
 },[roomId,userId,cleanup]);
 const start=useCallback(async(nextKind:CallKind)=>{
  try{if(!userId)return;if(!ready)throw new Error("A ligação de chamadas ainda está a preparar-se.");setKind(nextKind);const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:nextKind==="video"});localRef.current=stream;setLocalStream(stream);const pc=makePeer(stream);const offer=await pc.createOffer();await pc.setLocalDescription(offer);setStatus("calling");await send("call-offer",{description:offer,kind:nextKind,from:userId});}
  catch(error){console.error("[Ágape call]",error);await cleanup(false);throw new Error(error instanceof Error?error.message:"Não foi possível iniciar a chamada. Verifica as permissões do microfone/câmara.");}
 },[cleanup,makePeer,send,userId,ready]);
 const accept=useCallback(async()=>{
  if(!incoming||!userId)return;
  try{const nextKind=incoming;setKind(nextKind);const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:nextKind==="video"});localRef.current=stream;setLocalStream(stream);const pc=makePeer(stream);if(!offerRef.current)throw new Error("A chamada já não está disponível.");await pc.setRemoteDescription(offerRef.current);for(const candidate of queuedIce.current.splice(0))await pc.addIceCandidate(candidate);const answer=await pc.createAnswer();await pc.setLocalDescription(answer);await send("call-answer",{description:answer,from:userId});setIncoming(null);setStatus("calling");
  }catch(error){console.error("[Ágape call]",error);await cleanup(true);}
 },[incoming,makePeer,send,userId,cleanup]);
 const end=useCallback(()=>cleanup(true),[cleanup]);
 return {status,kind,incoming,localStream,remoteStream,ready,start,accept,end};
}
