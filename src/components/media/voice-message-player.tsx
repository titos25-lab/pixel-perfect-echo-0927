import {useEffect,useRef,useState} from "react";
import {Pause,Play} from "lucide-react";

export function VoiceMessagePlayer({src}:{src:string}){
  const audio=useRef<HTMLAudioElement|null>(null);
  const [playing,setPlaying]=useState(false);
  const [duration,setDuration]=useState(0);
  const [current,setCurrent]=useState(0);
  const [speed,setSpeed]=useState(1);\n  const [failed,setFailed]=useState(false);\n  const [ready,setReady]=useState(false);
  useEffect(()=>{if(audio.current)audio.current.playbackRate=speed;},[speed]);
  useEffect(()=>{setPlaying(false);setCurrent(0);setDuration(0);setFailed(false);setReady(false);if(audio.current){audio.current.pause();audio.current.currentTime=0;audio.current.load();}},[src]);
  const format=(value:number)=>{if(!Number.isFinite(value))return "0:00";const seconds=Math.floor(value);return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");};
  async function toggle(){const player=audio.current;if(!player)return;if(playing){player.pause();setPlaying(false);}else{try{if(failed){setFailed(false);player.load();}await player.play();setPlaying(true);}catch{setPlaying(false);setFailed(true);}}}
  function seek(value:number){const player=audio.current;if(!player)return;player.currentTime=value;setCurrent(value);}
  return <div className="mb-2 flex min-w-0 items-center gap-2 rounded-xl bg-black/5 p-2 dark:bg-white/10">
    <audio ref={audio} src={src} preload="auto" playsInline onLoadedMetadata={event=>{setDuration(Number.isFinite(event.currentTarget.duration)?event.currentTarget.duration:0);event.currentTarget.playbackRate=speed;setReady(true);}} onDurationChange={event=>{if(Number.isFinite(event.currentTarget.duration))setDuration(event.currentTarget.duration);}} onCanPlay={()=>setReady(true)} onTimeUpdate={event=>setCurrent(event.currentTarget.currentTime)} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)} onError={()=>{setFailed(true);setPlaying(false);}}/>
    <button type="button" onClick={()=>void toggle()} aria-label={playing?"Pausar mensagem de voz":"Reproduzir mensagem de voz"} className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">{playing?<Pause size={17}/>:<Play size={17} className="ml-0.5"/>}</button>
    <div className="min-w-0 flex-1">\n      {failed&&<p role="status" className="mb-1 text-[11px] text-destructive">Não foi possível reproduzir este áudio. Toca para tentar novamente.</p>}
      <div className="mb-1 flex items-center gap-1" aria-hidden="true">{Array.from({length:24},(_,index)=><span key={index} className="h-5 flex-1 rounded-full bg-primary/35" style={{height:(7+((index*13+5)%17))+"px",opacity:index/24<=current/Math.max(duration,1)?1:.55}}/>)}</div>
      <div className="flex items-center gap-2"><span className="text-[10px] tabular-nums opacity-75">{format(current)}</span><input aria-label="Progresso da mensagem de voz" type="range" min="0" max={Math.max(duration,.1)} step=".1" value={Math.min(current,duration||0)} onChange={event=>seek(Number(event.target.value))} className="h-1 min-w-0 flex-1 accent-current"/><span className="text-[10px] tabular-nums opacity-75">{ready?format(duration):"…"}</span></div>
    </div>
    <button type="button" onClick={()=>setSpeed(value=>value===1?1.5:value===1.5?2:1)} className="min-w-9 rounded-full border border-current/20 px-1.5 py-1 text-[10px] font-semibold" aria-label={"Velocidade "+speed+"x"}>{speed}x</button>
  </div>;
}
