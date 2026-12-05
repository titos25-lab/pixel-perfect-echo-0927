import {useEffect,useState} from "react";
export function RecordingVisualizer({stream}:{stream:MediaStream|null}){
 const [levels,setLevels]=useState<number[]>(Array(28).fill(.08));
 useEffect(()=>{
  if(!stream){setLevels(Array(28).fill(.08));return;}
  let context:AudioContext|undefined;let frame=0;let active=true;
  try{
   context=new AudioContext();const analyser=context.createAnalyser();analyser.fftSize=128;
   context.createMediaStreamSource(stream).connect(analyser);
   const data=new Uint8Array(analyser.frequencyBinCount);
   const draw=()=>{if(!active||!context)return;analyser.getByteFrequencyData(data);const next=Array.from({length:28},(_,i)=>Math.max(.08,Math.min(1,(data[Math.floor(i*data.length/28)]??0)/150)));setLevels(next);frame=requestAnimationFrame(draw);};
   void context.resume().then(draw);
  }catch{setLevels(Array.from({length:28},()=>.25));}
  return()=>{active=false;cancelAnimationFrame(frame);void context?.close();};
 },[stream]);
 return <div className="flex h-10 flex-1 items-center justify-center gap-[3px]" aria-label="Nível de áudio a ser gravado" role="img">{levels.map((v,i)=><span key={i} className="w-1 rounded-full bg-red-500 transition-[height] duration-75" style={{height:Math.max(4,v*34)}}/>)}</div>;
}
