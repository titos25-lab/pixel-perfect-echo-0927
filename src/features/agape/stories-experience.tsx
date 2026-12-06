import {useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent} from "react";
import {Link} from "@tanstack/react-router";
import {Camera, ChevronLeft, ChevronRight, Music2, Pause, Play, Plus, RefreshCw, Trash2, X, Search, TrendingUp, Headphones, Sparkles} from "lucide-react";
import {Button} from "@/components/ui/button";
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
  return <section aria-label="Stories de 24 horas" className="mb-5">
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
  return <Dialog open={open} onOpenChange={value => {if (!value && !busy) onClose();}}><DialogContent className="max-h-[90dvh] w-[calc(100%-24px)] overflow-y-auto rounded-lg">
    <DialogTitle>Criar Story</DialogTitle><DialogDescription>Disponível durante 24 horas.</DialogDescription>
    {editingFile&&<ImageEditor file={editingFile} onCancel={()=>setEditingFile(null)} onSave={edited=>{setFile(edited);setEditingFile(null);setSelectedTrack(null);setMusic(null);}}/>}<form onSubmit={publish} className="grid gap-4"><fieldset disabled={busy} className="grid min-w-0 gap-4">
      {preview && <div className="relative bg-muted">{file?.type.startsWith("video/") ? <video src={preview} controls muted={Boolean(music)} className="max-h-52 w-full object-contain"/> : <img src={preview} alt="Pré-visualização do Story" className="max-h-52 w-full object-contain"/>}<Button type="button" variant="secondary" size="icon" className="absolute right-2 top-2" aria-label="Remover ficheiro" onClick={() => setFile(null)}><X size={16}/></Button></div>}
      <Button type="button" variant="outline" asChild><label className="cursor-pointer"><Camera size={18}/>{file ? "Trocar fotografia ou vídeo" : "Fotografia ou vídeo"}<input aria-label="Fotografia ou vídeo do Story" className="sr-only" type="file" accept={[...storyImageTypes, ...storyVideoTypes].join(",")} onChange={event => choose(event)}/></label></Button>
      <textarea aria-label="Legenda do Story" placeholder="Adiciona uma legenda…" value={caption} onChange={event => setCaption(event.target.value)} maxLength={500} rows={2} className="w-full rounded-md border bg-background p-3 text-sm"/>
      <section className="agape-music-picker overflow-hidden rounded-2xl border bg-card">
        <div className="flex items-center justify-between gap-3 border-b px-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><Music2 size={21}/></span>
            <div className="min-w-0"><h3 className="text-sm font-bold text-foreground">Adicionar música</h3><p className="text-xs text-muted-foreground">Escolhe a banda sonora do teu momento</p></div>
          </div>
          {selectedTrack && <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold text-primary">Selecionada</span>}
        </div>
        <div className="grid gap-4 p-4">
          <div className="relative">
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"/>
            <input value={musicQuery} onChange={e=>setMusicQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void searchTracks(musicQuery);}}} placeholder="Que música ou artista procuras?" aria-label="Pesquisar música ou artista" className="h-12 w-full rounded-xl border bg-muted/40 pl-10 pr-3 text-sm outline-none transition focus:border-primary focus:bg-background focus:ring-2 focus:ring-primary/10"/>
            <Button type="button" size="sm" className="absolute right-1.5 top-1.5 h-9 rounded-lg px-3" disabled={searchingMusic||!musicQuery.trim()} onClick={()=>void searchTracks(musicQuery)}>{searchingMusic?"A procurar…":"Buscar"}</Button>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {([{label:"Para ti",term:"trending pop",icon:Sparkles},{label:"Em alta",term:"viral hits 2026",icon:TrendingUp},{label:"Gospel",term:"gospel worship",icon:Music2},{label:"Afrobeat",term:"afrobeat hits",icon:Headphones},{label:"Amapiano",term:"amapiano hits",icon:Music2},{label:"Românticas",term:"romantic hits",icon:Music2}] as const).map(item=><button type="button" key={item.label} onClick={()=>{setMusicQuery(item.term);void searchTracks(item.term);}} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium text-muted-foreground transition hover:border-primary hover:bg-primary/5 hover:text-primary"><item.icon size={13}/>{item.label}</button>)}
          </div>
          <div className="flex items-center justify-between"><div><p className="text-sm font-semibold text-foreground">{musicTracks.length?"Resultados para ti":"Descobre a tua próxima música"}</p><p className="mt-0.5 text-xs text-muted-foreground">Pré-escuta antes de adicionar ao Story</p></div><span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Música</span></div>
          {searchingMusic && <div role="status" className="grid gap-3">{[1,2,3].map(n=><div key={n} className="flex animate-pulse items-center gap-3"><div className="size-12 rounded-xl bg-muted"/><div className="flex-1 space-y-2"><div className="h-3 w-2/3 rounded bg-muted"/><div className="h-2 w-1/3 rounded bg-muted"/></div></div>)}</div>}
          {!searchingMusic&&musicTracks.length>0&&<div className="grid max-h-64 gap-2 overflow-y-auto pr-1">{musicTracks.map(track=><div key={track.trackId} className={`flex items-center gap-3 rounded-xl border p-2.5 transition ${selectedTrack?.trackId===track.trackId?"border-primary bg-primary/5":"border-transparent bg-muted/40 hover:border-border hover:bg-muted"}`}>
            <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-background text-primary"><Music2 size={18}/></span>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-foreground">{track.trackName}</p><p className="truncate text-xs text-muted-foreground">{track.artistName}</p></div>
            <audio controls preload="none" src={track.previewUrl} aria-label={"Pré-escutar "+track.trackName} className="h-8 w-[92px] shrink-0"/>
            <Button type="button" size="sm" variant={selectedTrack?.trackId===track.trackId?"default":"outline"} className="h-8 shrink-0 rounded-lg px-3 text-xs" onClick={()=>{setSelectedTrack(track);setMusic(null);setMusicStart(0);setMusicEnd(15);setMusicPlaying(false);}}>{selectedTrack?.trackId===track.trackId?"Escolhida":"Usar"}</Button>
          </div>)}</div>}
          {!searchingMusic&&musicTracks.length===0&&<div className="rounded-xl border border-dashed bg-muted/20 px-4 py-7 text-center"><span className="mx-auto mb-2 grid size-10 place-items-center rounded-full bg-primary/10 text-primary"><Music2 size={19}/></span><p className="text-sm font-semibold text-foreground">Ainda não há resultados</p><p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">Pesquisa por uma música, artista ou escolhe um estilo acima para descobrir sugestões.</p></div>}
          {selectedTrack&&<div className="grid gap-3 rounded-2xl border border-primary/20 bg-primary/[0.04] p-4">
            <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Headphones size={18}/></span><div className="min-w-0 flex-1"><p className="text-xs font-semibold uppercase tracking-wide text-primary">Editar trecho</p><p className="truncate text-sm font-bold text-foreground">{selectedTrack.trackName}</p><p className="truncate text-xs text-muted-foreground">{selectedTrack.artistName}</p></div><button type="button" onClick={()=>{setSelectedTrack(null);setMusicPlaying(false);}} className="rounded-full p-2 text-muted-foreground hover:bg-muted" aria-label="Remover música"><X size={16}/></button></div>
            <audio ref={musicTrimRef} src={selectedTrack.previewUrl} onLoadedMetadata={e=>setMusicDuration(Math.min(30,e.currentTarget.duration||30))} onTimeUpdate={e=>{if(e.currentTarget.currentTime>=musicEnd){e.currentTarget.currentTime=musicStart;e.currentTarget.pause();setMusicPlaying(false);}}} className="hidden"/>
            <div className="flex items-center justify-between text-xs font-medium"><span>Início <strong>{musicStart.toFixed(1)}s</strong></span><span>Fim <strong>{musicEnd.toFixed(1)}s</strong></span><span className="rounded-full bg-background px-2 py-1 text-primary">{(musicEnd-musicStart).toFixed(0)}s</span></div>
            <label className="grid gap-2 text-xs text-muted-foreground">Arrasta para escolher onde começa<input aria-label="Início do trecho" type="range" min="0" max={Math.max(0,musicDuration-3)} step=".5" value={musicStart} onChange={e=>{const v=Number(e.target.value);setMusicStart(v);if(musicEnd<v+3)setMusicEnd(Math.min(musicDuration,v+15));if(musicTrimRef.current)musicTrimRef.current.currentTime=v;}} className="w-full accent-primary"/></label>
            <label className="grid gap-2 text-xs text-muted-foreground">Escolhe onde termina<input aria-label="Fim do trecho" type="range" min={musicStart+3} max={musicDuration} step=".5" value={Math.min(musicEnd,musicDuration)} onChange={e=>setMusicEnd(Number(e.target.value))} className="w-full accent-primary"/></label>
            <Button type="button" className="w-full rounded-xl" variant={musicPlaying?"secondary":"default"} onClick={()=>{const a=musicTrimRef.current;if(!a)return;if(musicPlaying){a.pause();setMusicPlaying(false);}else{a.currentTime=musicStart;void a.play().then(()=>setMusicPlaying(true)).catch(()=>setError("Não foi possível reproduzir a pré-escuta."));}}}>{musicPlaying?<Pause size={16}/>:<Play size={16}/>} {musicPlaying?"Parar pré-escuta":"Ouvir trecho seleccionado"}</Button>
            <p className="text-[11px] leading-relaxed text-muted-foreground">A pré-escuta toca apenas o intervalo escolhido. A disponibilidade para publicação depende dos direitos de utilização da faixa.</p>
          </div>}
          <div className="flex items-center justify-between gap-3 border-t pt-3"><div className="min-w-0"><p className="text-xs font-semibold text-foreground">Tens um ficheiro de áudio?</p><p className="text-[11px] text-muted-foreground">Também podes usar música tua</p></div><Button type="button" variant="outline" size="sm" className="shrink-0 rounded-xl" asChild><label className="cursor-pointer">Enviar áudio<input aria-label="Ficheiro de música próprio" type="file" className="sr-only" accept={storyMusicTypes.join(",")} onChange={event=>choose(event,true)}/></label></Button></div>
        </div>
      </section>
      {music && <div className="min-w-0"><div className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-sm">{music.name}</span><Button type="button" variant="ghost" size="icon" aria-label="Remover música" onClick={() => setMusic(null)}><X size={16}/></Button></div><audio src={musicPreview} controls className="h-10 w-full"/></div>}
      <p className="text-xs text-muted-foreground">Foto e música até 15 MB · vídeo até 100 MB</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={!file || busy}>{busy ? "A publicar…" : "Partilhar Story"}</Button>
    </fieldset></form>
  </DialogContent></Dialog>;
}