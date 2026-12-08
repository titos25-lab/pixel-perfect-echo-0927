import {useEffect,useRef,useState,type ChangeEvent} from "react";
import {Music2,Search,Play,Pause,Check,Heart,TrendingUp,Sparkles,AudioLines,X} from "lucide-react";
import {Button} from "@/components/ui/button";

export type MusicTrack={id:string;title:string;artist:string;permalink_url:string;artwork_url:string|null;duration:number;access:string};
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
    <img src={track.artwork_url||undefined} alt="" loading="lazy"/><div className="min-w-0 flex-1"><strong>{track.title}</strong><span>{track.artist}</span></div>
    <Button type="button" size="sm" variant={p.selectedTrack?.id===track.id?"default":"outline"} onClick={()=>{p.onSelect(track);p.onAudio(null);}}>{p.selectedTrack?.id===track.id?<><Check size={14}/> Seleccionada</>:"Usar"}</Button>
   </article>)}
  </div>
  <div className="agape-music-upload"><div className="flex min-w-0 flex-1 items-center gap-2"><AudioLines size={18} className="text-blue-600"/><div className="min-w-0"><strong>Usar áudio do dispositivo</strong><span>MP3, M4A, WAV, OGG ou WebM</span></div></div><label className="agape-music-file">Escolher<input type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/ogg,audio/wav,audio/x-wav,audio/webm" onChange={chooseAudio}/></label></div>
  {p.audioFile&&p.audioUrl&&<div className="agape-trim-panel">
   <div className="flex items-center gap-3"><div className="grid size-11 shrink-0 place-items-center rounded-lg bg-blue-100 text-blue-700"><Music2/></div><div className="min-w-0 flex-1"><strong className="block truncate text-sm">{p.audioFile.name}</strong><span className="text-xs text-muted-foreground">Escolhe o trecho que queres usar</span></div><Button type="button" size="icon" variant="ghost" aria-label="Remover áudio" onClick={()=>p.onAudio(null)}><X size={17}/></Button></div>
   <audio ref={audio} src={p.audioUrl} onLoadedMetadata={e=>{const d=e.currentTarget.duration;if(Number.isFinite(d)&&d>0){p.onDuration(d);p.onSegment(0,Math.min(15,d));}}} onTimeUpdate={e=>{if(e.currentTarget.currentTime>=p.end){e.currentTarget.pause();e.currentTarget.currentTime=p.start;setPlaying(false);}}} onEnded={()=>setPlaying(false)}/>
   <div className="agape-waveform" aria-hidden="true">{Array.from({length:52},(_,i)=><i key={i} style={{height:(18+((i*17+i*i*7)%75))+"%"}}/>)}</div>
   <div className="agape-range-controls"><label>Início <strong>{stamp(p.start)}</strong><input aria-label="Início do trecho" type="range" min="0" max={Math.max(1,Math.min(600,p.duration)-1)} step=".1" value={p.start} onChange={e=>setStart(Number(e.target.value))}/></label><label>Fim <strong>{stamp(p.end)}</strong><input aria-label="Fim do trecho" type="range" min="1" max={Math.max(1,Math.min(600,p.duration))} step=".1" value={p.end} onChange={e=>setEnd(Number(e.target.value))}/></label></div>
   <div className="flex items-center gap-3"><Button type="button" size="sm" onClick={()=>{if(audio.current){audio.current.currentTime=p.start;void preview();}}}>{playing?<Pause size={15}/>:<Play size={15}/>} {playing?"Pausar trecho":"Ouvir trecho"}</Button><label className="flex flex-1 items-center gap-2 text-xs text-muted-foreground">Volume<input aria-label="Volume da música" className="min-w-0 flex-1" type="range" min="0" max="100" value={p.volume} onChange={e=>p.onVolume(Number(e.target.value))}/></label></div>
  </div>}
  {p.selectedTrack&&<div className="agape-external-track"><img src={p.selectedTrack.artwork_url||undefined} alt=""/><div className="min-w-0 flex-1"><strong>{p.selectedTrack.title}</strong><span>{p.selectedTrack.artist}</span><small>Pré-escuta oficial SoundCloud</small></div><Button size="sm" variant="ghost" onClick={()=>p.onSelect(null)}>Remover</Button><iframe title={"Pré-escuta "+p.selectedTrack.title} src={"https://w.soundcloud.com/player/?url="+encodeURIComponent(p.selectedTrack.permalink_url)+"&auto_play=false&hide_related=true&show_comments=false&show_reposts=false&visual=true"} allow="autoplay" loading="lazy"/></div>}
  <p className="text-[11px] leading-relaxed text-muted-foreground">As faixas SoundCloud são reproduzidas no leitor oficial. Para cortar e anexar um trecho exacto ao Story, usa um ficheiro de áudio teu ou autorizado.</p>
 </section>;
}
