import {useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent} from "react";
import {Link} from "@tanstack/react-router";
import {Camera, ChevronLeft, ChevronRight, Music2, Pause, Play, Plus, RefreshCw, Trash2, X, Mic, Square} from "lucide-react";
import {Button} from "@/components/ui/button";
import {RecordingVisualizer} from "@/components/media/recording-visualizer";
import {ImageEditor} from "@/components/media/image-editor";
import {Dialog, DialogContent, DialogTitle, DialogDescription} from "@/components/ui/dialog";
import {supabase} from "@/integrations/supabase/client";
import {useAuth} from "@/features/account/auth-context";
import {activeStories, storyBucket, storyFileError, storyImageTypes, storyVideoTypes, storyMusicTypes, type Story} from "./stories-data";

function usePreview(file: File | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) {setUrl(""); return;}
    const next = URL.createObjectURL(file); setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

export function StoriesExperience({compact = false}: {compact?: boolean}) {
  const {user} = useAuth();
  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [deleting, setDeleting] = useState(false);
  const load = useCallback(async () => {
    if (!user) return;
    setError("");
    try {
      // music_url was added by a later migration. Retry without it on older Supabase schemas
      // so existing Stories remain visible while the database migration is being applied.
      const query = await supabase.from("stories")
        .select("id,user_id,storage_path,media_type,caption,created_at,expires_at,music_path,music_name,music_url,music_start,music_end")
        .gt("expires_at", new Date().toISOString()).order("created_at", {ascending: false}).limit(100);
      let rows = (query.data ?? []) as Array<{id:string;user_id:string;storage_path:string;media_type:string;caption:string;created_at:string;expires_at:string;music_path:string|null;music_name:string|null;music_url?:string|null;music_start?:number|null;music_end?:number|null}>;
      if (query.error && /music_url|column.*does not exist|schema cache/i.test(query.error.message)) {
        const legacy = await supabase.from("stories")
          .select("id,user_id,storage_path,media_type,caption,created_at,expires_at,music_path,music_name")
          .gt("expires_at", new Date().toISOString()).order("created_at", {ascending: false}).limit(100);
        if (legacy.error) throw new Error("Stories: " + legacy.error.message);
        rows = (legacy.data ?? []).map(row => ({...row, music_url:null,music_start:0,music_end:15}));
      } else if (query.error) {
        throw new Error("Stories: " + query.error.message);
      }
      const ids = [...new Set(rows.map(row => row.user_id))];
      const profiles = ids.length ? await supabase.from("member_profiles").select("user_id,display_name").in("user_id", ids) : null;
      const names = new Map(profiles?.data?.map(profile => [profile.user_id, profile.display_name]));
      const resolved = await Promise.all(rows.map(async row => {
        const [media, music] = await Promise.all([
          supabase.storage.from(storyBucket).createSignedUrl(row.storage_path, 1800),
          row.music_path ? supabase.storage.from(storyBucket).createSignedUrl(row.music_path, 1800) : null,
        ]);
        return {...row, url: media.data?.signedUrl ?? "", musicUrl: (row as typeof row & {music_url?:string|null}).music_url ?? music?.data?.signedUrl ?? null, musicStart:row.music_start??0, musicEnd:row.music_end??15, name: names.get(row.user_id) || "Membro Ágape"};
      }));
      setStories(resolved);
    } catch (issue) {setError(issue instanceof Error ? issue.message : "Não foi possível carregar os Stories.");}
    finally {setLoading(false);}
  }, [user?.id]);
  useEffect(() => {
    if (!user) return;
    void load();
    // Unique channels avoid reusing a subscribed channel during remounts.
    const channel = supabase.channel("story-strip-" + crypto.randomUUID())
      .on("postgres_changes", {event: "INSERT", schema: "public", table: "stories"}, () => {void load();}).subscribe();
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const refreshTimer = window.setInterval(() => {void load();}, 15 * 60 * 1000);
    const onFocus = () => {void load();};
    window.addEventListener("focus", onFocus);
    return () => {window.clearInterval(timer); window.clearInterval(refreshTimer); window.removeEventListener("focus", onFocus); void supabase.removeChannel(channel);};
  }, [user?.id, load]);
  const visible = activeStories(stories, now);
  const current = visible.find(story => story.id === selected);
  async function open(story: Story) {
    setSelected(story.id);
    if (!user || story.user_id === user.id) return;
    const result = await supabase.from("story_views").upsert({story_id: story.id, viewer_id: user.id}, {onConflict: "story_id,viewer_id", ignoreDuplicates: true});
    if (result.error) console.warn("Não foi possível registar a visualização do Story.");
  }
  function navigate(direction: number) {
    const index = visible.findIndex(story => story.id === selected);
    const next = visible[index + direction];
    if (next) void open(next); else setSelected(null);
  }
  async function remove() {
    if (!user || !current || current.user_id !== user.id || deleting || !window.confirm("Eliminar este Story?")) return;
    setDeleting(true);
    try {
      const result = await supabase.from("stories").delete().eq("id", current.id).eq("user_id", user.id).select("id").single();
      if (result.error) throw new Error("Não foi possível eliminar o Story.");
      const paths = [current.storage_path, ...(current.music_path ? [current.music_path] : [])];
      await supabase.storage.from(storyBucket).remove(paths);
      setStories(old => old.filter(story => story.id !== current.id)); setSelected(null);
    } catch (issue) {setError(issue instanceof Error ? issue.message : "Não foi possível eliminar o Story.");}
    finally {setDeleting(false);}
  }
  return <section aria-label="Stories de 24 horas" className={compact?"stories-circular mb-5":"mb-5"}>
    <div className="mb-3 flex items-center justify-between gap-2">
      {compact ? <h2 className="text-sm font-semibold">Stories · 24 h</h2> : <h2 className="font-semibold">Stories recentes</h2>}
      <div className="flex items-center gap-2">{compact && <Link to="/stories" className="text-xs font-semibold text-primary">Ver todos</Link>}
        <Button variant="ghost" size="icon" aria-label="Actualizar Stories" disabled={loading} onClick={() => void load()}><RefreshCw size={15}/></Button>
      </div>
    </div>
    <div className="story-strip">
      <Button variant="outline" className="story-tile story-create" onClick={() => setCreating(true)} aria-label="Criar Story">
        <span className="story-create-icon"><Camera size={30}/></span><span className="story-plus"><Plus size={19}/></span><span>Criar Story</span>
      </Button>
      {visible.map(story => <Button key={story.id} variant="ghost" className="story-tile" onClick={() => void open(story)} aria-label={"Ver Story de " + story.name}>
        {story.url ? (story.media_type === "video" ? <video src={story.url} muted playsInline preload="metadata"/> : <img src={story.url} alt="" loading="lazy"/>) : <Camera size={28}/>}
        <span className="story-initial">{story.name.slice(0, 1).toUpperCase()}</span>
        {story.music_path && <Music2 className="story-music-icon" size={16}/>}
        <span className="story-caption">{story.name}</span>
      </Button>)}
    </div>
    {loading && <p role="status" className="mt-2 text-xs text-muted-foreground">A carregar Stories…</p>}
    {!compact && !loading && !visible.length && <p className="mt-4 text-sm text-muted-foreground">Ainda não há Stories activos.</p>}
    {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    {notice && <p role="status" className="mt-3 text-sm text-positive">{notice}</p>}
    <StoryComposer open={creating} onClose={() => setCreating(false)} onPublished={() => {setCreating(false); setNotice("Story publicado. Disponível durante 24 horas."); void load();}}/>
    <Dialog open={Boolean(current)} onOpenChange={open => {if (!open) setSelected(null);}}>
      <DialogContent className="story-dialog" aria-describedby={undefined}>
        {current && <>
          <DialogTitle className="sr-only">Story de {current.name}</DialogTitle>
          <StoryPlayback key={current.id} story={current} onNext={() => navigate(1)} onPrevious={() => navigate(-1)}>
            {current.user_id === user?.id && <Button variant="ghost" size="icon" aria-label="Eliminar Story" disabled={deleting} onClick={() => void remove()}><Trash2 size={17}/></Button>}
          </StoryPlayback>
        </>}
      </DialogContent>
    </Dialog>
  </section>;
}

function StoryPlayback({story, onNext, onPrevious, children}: {story: Story; onNext: () => void; onPrevious: () => void; children: React.ReactNode}) {
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const audio = useRef<HTMLAudioElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const next = useRef(onNext); next.current = onNext;
  useEffect(() => {
    for (const media of [audio.current, video.current]) {
      if (!media) continue;
      if (paused) media.pause(); else void media.play().catch(() => {});
    }
    if (paused || story.media_type === "video") return;
    const timer = window.setInterval(() => setElapsed(value => value + 100), 100);
    return () => window.clearInterval(timer);
  }, [paused, story.media_type]);
  useEffect(() => {if (elapsed >= 15000) next.current();}, [elapsed]);
  return <div className="story-player" onKeyDown={event => {if (event.key === "ArrowRight") onNext(); if (event.key === "ArrowLeft") onPrevious();}}>
    <progress value={elapsed} max={15000} className="story-progress" aria-label="Duração do Story"/>
    <div className="story-player-header"><span className="min-w-0 flex-1"><strong className="block truncate">{story.name}</strong><span className="text-xs">{Math.max(1, Math.ceil((Date.now() - Date.parse(story.created_at)) / 60000))} min · 24 h</span></span>{children}<Button variant="ghost" size="icon" aria-label={paused ? "Retomar Story" : "Pausar Story"} onClick={() => setPaused(value => !value)}>{paused ? <Play size={17}/> : <Pause size={17}/>}</Button></div>
    <div className="story-player-media">{story.url ? (story.media_type === "video" ? <video ref={video} src={story.url} controls autoPlay playsInline muted={Boolean(story.musicUrl)} onEnded={onNext}/> : <img src={story.url} alt={story.caption || "Story de " + story.name}/>) : <p>Este ficheiro está indisponível.</p>}</div>
    <div className="story-player-footer">{story.caption && <p className="whitespace-pre-wrap break-words text-sm">{story.caption}</p>}
      {story.musicUrl && <div className="mt-2"><p className="mb-2 flex items-center gap-2 text-xs"><Music2 size={15}/><span className="truncate">{story.music_name}</span></p><audio ref={audio} src={story.musicUrl} autoPlay controls className="h-9 w-full" aria-label="Música do Story" onLoadedMetadata={e=>{e.currentTarget.currentTime=(story as Story & {musicStart?:number}).musicStart??0;}} onTimeUpdate={e=>{const end=(story as Story & {musicEnd?:number}).musicEnd??15;if(e.currentTarget.currentTime>=end)e.currentTarget.currentTime=(story as Story & {musicStart?:number}).musicStart??0;}}/></div>}
      <div className="mt-3 flex justify-between"><Button variant="ghost" size="icon" aria-label="Story anterior" onClick={onPrevious}><ChevronLeft/></Button><Button variant="ghost" size="icon" aria-label="Próximo Story" onClick={onNext}><ChevronRight/></Button></div>
    </div>
  </div>;
}

function StoryComposer({open, onClose, onPublished}: {open: boolean; onClose: () => void; onPublished: () => void}) {
  const {user} = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [editingFile,setEditingFile]=useState<File|null>(null);
  const [music, setMusic] = useState<File | null>(null);
  const [voiceRecording,setVoiceRecording]=useState(false);
  const [voiceSeconds,setVoiceSeconds]=useState(0);
  const [voiceStream,setVoiceStream]=useState<MediaStream|null>(null);
  const voiceRecorder=useRef<MediaRecorder|null>(null);
  const voiceChunks=useRef<Blob[]>([]);
  const voiceStarted=useRef(0);
  const [musicQuery,setMusicQuery]=useState("");
  const [musicTracks,setMusicTracks]=useState<Array<{trackId:number;trackName:string;artistName:string;previewUrl:string}>>([]);
  const [selectedTrack,setSelectedTrack]=useState<{trackId:number;trackName:string;artistName:string;previewUrl:string}|null>(null);
  const [musicStart,setMusicStart]=useState(0);const [musicEnd,setMusicEnd]=useState(15);const [musicDuration,setMusicDuration]=useState(30);const [musicPlaying,setMusicPlaying]=useState(false);const musicTrimRef=useRef<HTMLAudioElement>(null);
  const [searchingMusic,setSearchingMusic]=useState(false);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = usePreview(file); const musicPreview = usePreview(music);
  useEffect(()=>{if(!file)return;setMusicQuery(file.type.startsWith("video/")?"trending pop":"gospel worship");void searchTracks(file.type.startsWith("video/")?"trending pop":"gospel worship");},[file]);
  async function searchTracks(term:string){setSearchingMusic(true);try{const endpoint=(country:string)=>"https://itunes.apple.com/search?term="+encodeURIComponent(term)+"&entity=song&limit=15&country="+country;let response=await fetch(endpoint("MZ"));if(!response.ok)throw new Error("Pesquisa indisponível");let data=await response.json() as {results?:Array<{trackId:number;trackName:string;artistName:string;previewUrl?:string}>};if(!(data.results??[]).some(track=>track.previewUrl)){response=await fetch(endpoint("US"));if(!response.ok)throw new Error("Pesquisa indisponível");data=await response.json() as typeof data;}setMusicTracks((data.results??[]).filter((track):track is {trackId:number;trackName:string;artistName:string;previewUrl:string}=>typeof track.previewUrl==="string").map(track=>({trackId:track.trackId,trackName:track.trackName,artistName:track.artistName,previewUrl:track.previewUrl})));}catch{setMusicTracks([]);}finally{setSearchingMusic(false);}}
  async function startVoiceRecording(){
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined"){setError("Este navegador não suporta gravação de voz.");return;}
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      const preferred=["audio/webm;codecs=opus","audio/mp4","audio/webm"].find(type=>MediaRecorder.isTypeSupported(type));
      const recorder=preferred?new MediaRecorder(stream,{mimeType:preferred}):new MediaRecorder(stream);
      voiceChunks.current=[];voiceStarted.current=Date.now();setVoiceSeconds(0);setVoiceStream(stream);voiceRecorder.current=recorder;
      recorder.ondataavailable=event=>{if(event.data.size)voiceChunks.current.push(event.data);};
      recorder.onerror=()=>{stream.getTracks().forEach(track=>track.stop());setVoiceStream(null);setVoiceRecording(false);setError("A gravação de voz falhou. Tenta novamente.");};
      recorder.onstop=()=>{
        const mime=recorder.mimeType||"audio/webm";const extension=mime.includes("mp4")?"m4a":"webm";
        const recorded=new File(voiceChunks.current,"agape-voz-"+Date.now()+"."+extension,{type:mime});
        const issue=storyFileError(recorded,true);
        if(issue)setError(issue);else{setMusic(recorded);setSelectedTrack(null);setError("");}
        stream.getTracks().forEach(track=>track.stop());setVoiceStream(null);setVoiceRecording(false);voiceRecorder.current=null;
      };
      recorder.start(250);setVoiceRecording(true);setError("");
    }catch{setError("Não foi possível aceder ao microfone. Autoriza o acesso nas definições do navegador.");}
  }
  function stopVoiceRecording(){if(voiceRecorder.current&&voiceRecorder.current.state!=="inactive")voiceRecorder.current.stop();}
  useEffect(()=>{if(!voiceRecording)return;const timer=window.setInterval(()=>setVoiceSeconds(Math.floor((Date.now()-voiceStarted.current)/1000)),250);return()=>window.clearInterval(timer);},[voiceRecording]);
  useEffect(()=>()=>{const recorder=voiceRecorder.current;if(recorder){recorder.onstop=null;if(recorder.state!=="inactive")recorder.stop();}voiceStream?.getTracks().forEach(track=>track.stop());},[voiceStream]);
  function choose(event: ChangeEvent<HTMLInputElement>, isMusic = false) {
    const chosen = event.target.files?.[0]; event.target.value = "";
    if (!chosen) return;
    const issue = storyFileError(chosen, isMusic);
    if (issue) {setError(issue); return;}
    setError(""); if (isMusic) {setMusic(chosen);setSelectedTrack(null);} else if(chosen.type.startsWith("image/")){setEditingFile(chosen);}else{setFile(chosen);setSelectedTrack(null);setMusic(null);}
  }
  async function publish(event: FormEvent) {
    event.preventDefault(); if (!user || !file || busy) return;
    setBusy(true); setError("");
    const uploaded: string[] = []; let inserted = false;
    try {
      async function upload(chosen: File) {
        if (!user) throw new Error("Inicia sessão para publicar.");
        const path = user.id + "/" + crypto.randomUUID();
        const result = await supabase.storage.from(storyBucket).upload(path, chosen, {contentType: chosen.type, upsert: false});
        if (result.error) throw new Error("Não foi possível enviar o ficheiro. Tenta novamente.");
        uploaded.push(path); return path;
      }
      const storagePath = await upload(file); const musicPath = music ? await upload(music) : null;
      const result = await supabase.from("stories").insert({user_id: user.id, storage_path: storagePath, media_type: file.type.startsWith("video/") ? "video" : "image", caption: caption.trim(), music_path: musicPath, music_url: selectedTrack?.previewUrl ?? null, music_name: selectedTrack ? (selectedTrack.trackName+" — "+selectedTrack.artistName).slice(0,160) : (music ? music.name.slice(0, 160) : null), music_start:selectedTrack?musicStart:0, music_end:selectedTrack?musicEnd:15}).select("id").single();
      if (result.error) throw new Error("Não foi possível publicar o Story. Tenta novamente.");
      inserted = true; setFile(null); setMusic(null); setSelectedTrack(null); setMusicTracks([]); setCaption(""); onPublished();
    } catch (issue) {
      if (!inserted && uploaded.length) await supabase.storage.from(storyBucket).remove(uploaded);
      setError(issue instanceof Error ? issue.message : "Não foi possível publicar o Story.");
    } finally {setBusy(false);}
  }
  return <Dialog open={open} onOpenChange={value => {if (!value && !busy) onClose();}}><DialogContent className="story-composer-dialog max-h-[90dvh] w-[calc(100%-24px)] overflow-y-auto rounded-lg">
    <DialogTitle>Criar Story</DialogTitle><DialogDescription>Disponível durante 24 horas.</DialogDescription>
    {editingFile&&<ImageEditor file={editingFile} onCancel={()=>setEditingFile(null)} onSave={edited=>{setFile(edited);setEditingFile(null);setSelectedTrack(null);setMusic(null);}}/>}<form onSubmit={publish} className="grid gap-4"><fieldset disabled={busy} className="grid min-w-0 gap-4">
      {preview && <div className="relative bg-muted">{file?.type.startsWith("video/") ? <video src={preview} controls muted={Boolean(music)} className="max-h-52 w-full object-contain"/> : <img src={preview} alt="Pré-visualização do Story" className="max-h-52 w-full object-contain"/>}<Button type="button" variant="secondary" size="icon" className="absolute right-2 top-2" aria-label="Remover ficheiro" onClick={() => setFile(null)}><X size={16}/></Button></div>}
      <Button type="button" variant="outline" asChild><label className="cursor-pointer"><Camera size={18}/>{file ? "Trocar fotografia ou vídeo" : "Fotografia ou vídeo"}<input aria-label="Fotografia ou vídeo do Story" className="sr-only" type="file" accept={[...storyImageTypes, ...storyVideoTypes].join(",")} onChange={event => choose(event)}/></label></Button>
      <textarea aria-label="Legenda do Story" placeholder="Adiciona uma legenda…" value={caption} onChange={event => setCaption(event.target.value)} maxLength={500} rows={2} className="w-full rounded-md border bg-background p-3 text-sm"/>
      <div className="grid gap-2 rounded-xl border p-3">
      <div className="flex items-center gap-2 font-medium text-sm"><Music2 size={18}/> Adicionar música</div>
      <div className="flex gap-2"><input value={musicQuery} onChange={e=>setMusicQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void searchTracks(musicQuery);}}} placeholder="Pesquisar música ou artista" className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm"/><Button type="button" variant="outline" disabled={searchingMusic||!musicQuery.trim()} onClick={()=>void searchTracks(musicQuery)}>Pesquisar</Button></div>
      <div className="flex flex-wrap gap-1.5">{["Gospel worship","Louvor","Adoração","Afrobeat","Amapiano","Românticas","Trending"].map(term=><button type="button" key={term} onClick={()=>{setMusicQuery(term);void searchTracks(term);}} className="rounded-full border px-2.5 py-1 text-[11px] text-muted-foreground hover:bg-muted">{term}</button>)}</div>
      {searchingMusic&&<p className="text-xs text-muted-foreground">A procurar músicas…</p>}
      {musicTracks.length>0&&<div className="max-h-44 overflow-y-auto divide-y">{musicTracks.map(track=><div key={track.trackId} className="flex items-center gap-2 py-2"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{track.trackName}</p><p className="truncate text-xs text-muted-foreground">{track.artistName}</p></div><audio controls preload="none" src={track.previewUrl} className="h-8 max-w-[125px]"/><Button type="button" size="sm" variant={selectedTrack?.trackId===track.trackId?"default":"outline"} onClick={()=>{setSelectedTrack(track);setMusic(null);setMusicStart(0);setMusicEnd(15);setMusicPlaying(false);}}>Usar</Button></div>)}</div>}
      {!searchingMusic&&musicTracks.length===0&&<p className="text-xs text-muted-foreground">Pesquisa para encontrar sugestões de músicas e pré-escutar antes de escolher.</p>}
      {selectedTrack&&<div className="grid gap-2 rounded-lg bg-muted/60 p-3"><p className="text-xs font-semibold">Escolhe o trecho da música</p><audio ref={musicTrimRef} src={selectedTrack.previewUrl} onLoadedMetadata={e=>setMusicDuration(Math.min(30,e.currentTarget.duration||30))} onTimeUpdate={e=>{if(e.currentTarget.currentTime>=musicEnd){e.currentTarget.currentTime=musicStart;e.currentTarget.pause();setMusicPlaying(false);}}} className="hidden"/><div className="flex items-center justify-between text-xs"><span>Início: {musicStart.toFixed(1)} s</span><span>Fim: {musicEnd.toFixed(1)} s</span></div><label className="grid gap-1 text-xs">Ponto de início<input aria-label="Início do trecho" type="range" min="0" max={Math.max(0,musicDuration-3)} step=".5" value={musicStart} onChange={e=>{const v=Number(e.target.value);setMusicStart(v);if(musicEnd<v+3)setMusicEnd(Math.min(musicDuration,v+15));if(musicTrimRef.current)musicTrimRef.current.currentTime=v;}}/></label><label className="grid gap-1 text-xs">Ponto final<input aria-label="Fim do trecho" type="range" min={musicStart+3} max={musicDuration} step=".5" value={Math.min(musicEnd,musicDuration)} onChange={e=>setMusicEnd(Number(e.target.value))}/></label><div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={()=>{const a=musicTrimRef.current;if(!a)return;if(musicPlaying){a.pause();setMusicPlaying(false);}else{a.currentTime=musicStart;void a.play().then(()=>setMusicPlaying(true)).catch(()=>setError("Não foi possível reproduzir a pré-escuta."));}}}>{musicPlaying?"Parar pré-escuta":"Ouvir trecho"}</Button><Button type="button" size="sm" variant="ghost" onClick={()=>{setSelectedTrack(null);setMusicPlaying(false);}}>Remover música</Button></div><p className="text-[11px] text-muted-foreground">Pré-visualização limitada ao trecho seleccionado. A música é reproduzida no Story durante esse intervalo.</p></div>}
      <div className="grid gap-2 rounded-lg border border-dashed p-3"><div className="flex items-center gap-2 text-sm font-medium"><Mic size={17}/> Gravar a tua própria voz</div><div className="flex items-center gap-3">{voiceRecording?<><RecordingVisualizer stream={voiceStream}/><span className="min-w-12 text-xs font-semibold tabular-nums">{Math.floor(voiceSeconds/60).toString().padStart(2,"0")}:{(voiceSeconds%60).toString().padStart(2,"0")}</span><Button type="button" size="sm" variant="destructive" onClick={stopVoiceRecording}><Square size={14}/> Terminar</Button></>:<Button type="button" size="sm" variant="outline" onClick={()=>void startVoiceRecording()} disabled={busy}><Mic size={15}/> Gravar voz</Button>}</div><p className="text-[11px] text-muted-foreground">A gravação será anexada ao Story como faixa de áudio. Podes ouvir antes de publicar.</p></div>
      <div className="flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">Ou envia um ficheiro de áudio teu</span><Button type="button" variant="ghost" size="sm" asChild><label className="cursor-pointer">Escolher ficheiro<input aria-label="Ficheiro de música próprio" type="file" className="sr-only" accept={storyMusicTypes.join(",")} onChange={event=>choose(event,true)}/></label></Button></div>
    </div>
      {music && <div className="min-w-0"><div className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-sm">{music.name}</span><Button type="button" variant="ghost" size="icon" aria-label="Remover música" onClick={() => setMusic(null)}><X size={16}/></Button></div><audio src={musicPreview} controls className="h-10 w-full"/></div>}
      <p className="text-xs text-muted-foreground">Foto e música até 15 MB · vídeo até 100 MB</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={!file || busy}>{busy ? "A publicar…" : "Partilhar Story"}</Button>
    </fieldset></form>
  </DialogContent></Dialog>;
}