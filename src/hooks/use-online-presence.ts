import {createElement,useEffect,useState} from "react";
import {supabase} from "@/integrations/supabase/client";

type PresenceState=Record<string,Array<{user_id?:string;online_at?:string}>>;
export function useOnlinePresence(userId:string|undefined){
 const [online,setOnline]=useState<Set<string>>(new Set());
 useEffect(()=>{
  if(!userId)return;
  let alive=true;
  const channel=supabase.channel("agape-online-members",{config:{presence:{key:userId}}});
  const sync=()=>{if(!alive)return;const state=channel.presenceState() as PresenceState;const ids=new Set<string>();for(const [key,entries] of Object.entries(state)){if(entries.some(entry=>entry.user_id===key||!entry.user_id))ids.add(key);}setOnline(ids);};
  channel.on("presence",{event:"sync"},sync).on("presence",{event:"join"},sync).on("presence",{event:"leave"},sync).subscribe(async status=>{if(status==="SUBSCRIBED"){await channel.track({user_id:userId,online_at:new Date().toISOString()});sync();}});
  const heartbeat=window.setInterval(()=>{void channel.track({user_id:userId,online_at:new Date().toISOString()});},25000);
  return()=>{alive=false;window.clearInterval(heartbeat);void supabase.removeChannel(channel);};
 },[userId]);
 return online;
}
export function OnlineDot({online}:{online:boolean}){
 return createElement("span",{title:online?"Online":"Offline","aria-label":online?"Online":"Offline",className:`inline-block size-2.5 shrink-0 rounded-full ring-2 ring-background ${online?"bg-emerald-500":"bg-zinc-400"}`});
}
