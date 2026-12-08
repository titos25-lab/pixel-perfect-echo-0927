import {useEffect,useRef,useState,type ChangeEvent} from "react";
import {Music2,Search,Play,Pause,Check,Heart,TrendingUp,Sparkles,AudioLines,X} from "lucide-react";
import {Button} from "@/components/ui/button";

export type MusicTrack={id:string;title:string;artist:string;preview_url:string;artwork_url:string|null;duration:number;access:string};
type Props={tracks:MusicTrack[];selectedTrack:MusicTrack|null;query:string;searching:boolean;onQuery:(value:string)=>void;onSearch:(value:string)=>void;onSelect:(track:MusicTrack|null)=>void;audioFile:File|null;audioUrl:string;onAudio:(file:File|null)=>void;start:number;end:number;duration:number;onSegment:(start:number,end:number)=>void;onDuration:(duration:number)=>void;volume:number;onVolume:(volume:number)=>void};
const categories=[{label:"Em alta",term:"trending gospel",icon:TrendingUp},{label:"Favoritas",term:"worship gospel",icon:Heart},{label:"Tendências",term:"viral amapiano",icon:Sparkles},{label:"Mood",term:"chill acoustic",icon:AudioLines}];
const stamp=(n:number)=>{const s=Math.max(0,Math.floor(n));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");};
export function StoryMusicSelector(p:Props){
 const audio=useRef<HTMLAudioElement>(null);const [playing,setPlaying]=useState(false);const [tab,setTab]=useState("Em alta");
 useEffect(()=>{setPlaying(false);if(audio.current)audio.current.pause();},[p.audioUrl,p.selectedTrack?.id]);
 useEffect(()=>{if(audio.current)audio.current.volume=p.volume/100;},[p.volume]);
 function chooseAudio(e:ChangeEvent<HTMLInputElement>){const file=e.target.files?.[0]??null;e.target.value="";p.onAudio(file);if(file)p.onSelect(null);}
 async function preview(){if(!audio.current)return;if(playing){audio.current.pause();setPlaying(false);}else{try{await audio.current.play();setPlaying(true);}catch{setPlaying(false);}}}
 const setStart=(v:number)=>p.onSegment(Math.min(v,Math.max(0,p.end-1)),p.end);
 const setEnd=(v:number)=>p.onSegment(p.start,Math.max(v,p.start+1));
 return <section className="agape-music-sheet" aria-label="Seleccionar música">
  <div className="agape-music-grabber"/>
  <header className="flex items-center justify-between gap-3"><div><p className="text-base font-bold">Adicionar música</p><p className="text-xs text-muted-foreground">Escolhe a banda sonora do teu momento</p></div><Music2 className="text-blue-600" size={22}/></header>
  <form className="agape-music-search" onSubmit={e=>{e.preventDefault();p.onSearch(p.query);}}><Search size={18}/><input value={p.query} onChange={e=>p.onQuery(e.target.value)} placeholder="Pesquisar música ou artista"/><button type="submit" disabled={p.searching||!p.query.trim()}>{p.searching?"…":"Pesquisar"}</button></form>
  <nav className="agape-music-tabs" aria-label="Categorias de música">{categories.map(({label,term,icon:Icon})=><button key={label} type="button" className={tab===label?"active":""} onClick={()=>{setTab(label);p.onQuery(term);p.onSearch(term);}}><Icon size={14}/>{label}</button>)}</nav>
  <div className="agape-music-results" aria-live="polite">
   {p.searching&&<p className="p-4 text-center text-sm text-muted-foreground">A procurar músicas…</p>}
   {!p.searching&&p.tracks.length===0&&<div className="p-5 text-center text-sm text-muted-foreground">Pesquisa por artista, música ou escolhe uma categoria.</div>}
   {p.tracks.map(track=><article className={"agape-track-row "+(p.selectedTrack?.id===track.id?"selected":"")} key={track.id}>
    <img src={track.artwork_url||undefined} alt="" loading="lazy"/><div className="min-w-0 flex-1"><strong>{track.title}</strong><span>{track.artist}</span><audio className="mt-1 h-7 w-full max-w-[190px]" controls preload="none" src={track.preview_url}/></div>
    <Button type="button" size="sm" variant={p.selectedTrack?.id===track.id?"default":"outline"} onClick={()=>{p.onSelect(track);p.onAudio(null);}}>{p.selectedTrack?.id===track.id?<><Check size={14}/> Seleccionada</>:"Usar"}</Button>
   </article>)}
  </div>
  {p.selectedTrack&&<div className="agape-external-track"><img src={p.selectedTrack.artwork_url||undefined} alt=""/><div className="min-w-0 flex-1"><strong>{p.selectedTrack.title}</strong><span>{p.selectedTrack.artist}</span><small>Pré-escuta Apple Music</small></div><Button size="sm" variant="ghost" onClick={()=>p.onSelect(null)}>Remover</Button><audio className="mt-2 h-9 w-full" controls preload="none" src={p.selectedTrack.preview_url}/></div>}
  <p className="text-[11px] leading-relaxed text-muted-foreground">As faixas apresentam uma pré-escuta. A disponibilidade e a duração do trecho dependem dos direitos e da prévia fornecida pelo catálogo.</p>
 </section>;
}
