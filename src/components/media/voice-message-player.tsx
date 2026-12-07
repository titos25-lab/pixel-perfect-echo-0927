import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

export function VoiceMessagePlayer({ src }: { src: string }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const player = audio.current;
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
    setFailed(false);
    if (player) {
      player.pause();
      player.currentTime = 0;
      player.load();
    }
  }, [src]);

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = speed;
  }, [speed]);

  const format = (value: number) => {
    if (!Number.isFinite(value)) return "0:00";
    const seconds = Math.floor(value);
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  };

  async function toggle() {
    const player = audio.current;
    if (!player) return;
    if (!player.paused) {
      player.pause();
      return;
    }
    try {
      setFailed(false);
      await player.play();
    } catch {
      setPlaying(false);
      setFailed(true);
    }
  }

  function seek(value: number) {
    if (!audio.current) return;
    audio.current.currentTime = value;
    setCurrent(value);
  }

  return (
    <div className="mb-2 flex min-w-0 items-center gap-2 rounded-xl bg-black/5 p-2 dark:bg-white/10">
      <audio
        ref={audio}
        src={src}
        preload="auto"
        playsInline
        onLoadedMetadata={(event) => {
          const value = event.currentTarget.duration;
          setDuration(Number.isFinite(value) ? value : 0);
          event.currentTarget.playbackRate = speed;
        }}
        onDurationChange={(event) => {
          const value = event.currentTarget.duration;
          if (Number.isFinite(value)) setDuration(value);
        }}
        onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => {
          setFailed(true);
          setPlaying(false);
        }}
      />
      <button
        type="button"
        onClick={() => void toggle()}
        aria-label={playing ? "Pausar mensagem de voz" : "Reproduzir mensagem de voz"}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
      >
        {playing ? <Pause size={17} /> : <Play size={17} className="ml-0.5" />}
      </button>
      <div className="min-w-0 flex-1">
        {failed && <p role="status" className="mb-1 text-[11px] text-destructive">Nao foi possivel reproduzir este audio. Toca para tentar novamente.</p>}
        <div className="mb-1 flex items-center gap-1" aria-hidden="true">
          {Array.from({ length: 24 }, (_, index) => (
            <span key={index} className="h-5 flex-1 rounded-full bg-primary/35" style={{ height: (7 + ((index * 13 + 5) % 17)) + "px", opacity: index / 24 <= current / Math.max(duration, 1) ? 1 : 0.55 }} />
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] tabular-nums opacity-75">{format(current)}</span>
          <input aria-label="Progresso da mensagem de voz" type="range" min="0" max={Math.max(duration, 0.1)} step="0.1" value={Math.min(current, duration || 0)} onChange={(event) => seek(Number(event.target.value))} className="h-1 min-w-0 flex-1 accent-current" />
          <span className="text-[10px] tabular-nums opacity-75">{format(duration)}</span>
        </div>
      </div>
      <button type="button" onClick={() => setSpeed((value) => value === 1 ? 1.5 : value === 1.5 ? 2 : 1)} className="min-w-9 rounded-full border border-current/20 px-1.5 py-1 text-[10px] font-semibold" aria-label={"Velocidade " + speed + "x"}>
        {speed}x
      </button>
    </div>
  );
}
