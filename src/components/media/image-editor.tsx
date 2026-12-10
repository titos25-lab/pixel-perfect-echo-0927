import {useEffect,useState} from "react";
import {Dialog,DialogContent,DialogDescription,DialogTitle} from "@/components/ui/dialog";
import {Button} from "@/components/ui/button";
import {Slider} from "@/components/ui/slider";
import {RotateCcw} from "lucide-react";

type Filter="original"|"warm"|"mono"|"vivid"|"soft";
const filters:Record<Filter,string>={original:"none",warm:"sepia(.18) saturate(1.2)",mono:"grayscale(1)",vivid:"saturate(1.45) contrast(1.08)",soft:"brightness(1.08) saturate(.85)"};
export function ImageEditor({file,onCancel,onSave}:{file:File;onCancel:()=>void;onSave:(file:File)=>void}){
 const [url,setUrl]=useState("");const [zoom,setZoom]=useState(1);const [filter,setFilter]=useState<Filter>("original");const [busy,setBusy]=useState(false);const [aspect,setAspect]=useState<"original"|"square"|"portrait"|"landscape">("original");const [naturalRatio,setNaturalRatio]=useState(1);
 useEffect(()=>{const next=URL.createObjectURL(file);setUrl(next);return()=>URL.revokeObjectURL(next);},[file]);
 async function apply(){
  setBusy(true);
  try{
   const image=new Image();image.src=url;await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(new Error("Não foi possível abrir a imagem."));});
   const ratio=aspect==="square"?1:aspect==="portrait"?4/5:aspect==="landscape"?1080/566:image.width/image.height;
   let sw=image.width,sh=image.height;
   if(sw/sh>ratio)sw=sh*ratio;else sh=sw/ratio;
   sw/=zoom;sh/=zoom;
   const sx=(image.width-sw)/2,sy=(image.height-sh)/2;
   const maxWidth=1080;
   const maxHeight=aspect==="square"?1080:aspect==="portrait"?1350:aspect==="landscape"?566:1920;
   const scale=Math.min(1,maxWidth/sw,maxHeight/sh);
   const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(sw*scale));canvas.height=Math.max(1,Math.round(sh*scale));
   const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Editor indisponível.");
   ctx.filter=filters[filter];ctx.drawImage(image,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
   const outputType=file.type==="image/png"?"image/png":"image/jpeg";
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,outputType,.82));
   if(!blob)throw new Error("Não foi possível exportar a fotografia.");
   onSave(new File([blob],file.name.replace(/\.[^.]+$/,"-editada."+(blob.type==="image/png"?"png":"jpg")),{type:blob.type}));
  }catch{setBusy(false);return;}
 }
 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onCancel();}}><DialogContent className="image-editor-dialog !z-[100] flex max-h-[calc(100dvh-24px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-[calc(100%-20px)] max-w-lg flex-col gap-4 overflow-y-auto overscroll-contain rounded-2xl touch-pan-y [-webkit-overflow-scrolling:touch]">
  <DialogTitle>Editar fotografia</DialogTitle><DialogDescription>Ajusta o enquadramento e o estilo antes de partilhar.</DialogDescription>
  <div className="mx-auto flex w-full max-h-[48dvh] items-center justify-center overflow-hidden rounded-xl bg-black" style={{aspectRatio:aspect==="square"?"1 / 1":aspect==="portrait"?"4 / 5":aspect==="landscape"?"1.91 / 1":String(naturalRatio),maxHeight:"48dvh"}}><img src={url} alt="Pré-visualização do recorte" onLoad={event=>{const image=event.currentTarget;setNaturalRatio(image.naturalWidth/Math.max(image.naturalHeight,1));}} className="h-full w-full object-cover" style={{transform:"scale("+zoom+")",filter:filters[filter]}}/></div>
  <div className="grid grid-cols-4 gap-2"><Button type="button" size="sm" variant={aspect==="original"?"default":"outline"} onClick={()=>setAspect("original")}>Original</Button><Button type="button" size="sm" variant={aspect==="square"?"default":"outline"} onClick={()=>setAspect("square")}>1:1</Button><Button type="button" size="sm" variant={aspect==="portrait"?"default":"outline"} onClick={()=>setAspect("portrait")}>4:5</Button><Button type="button" size="sm" variant={aspect==="landscape"?"default":"outline"} onClick={()=>setAspect("landscape")}>1.91:1</Button></div>
  <div className="grid gap-2"><div className="flex justify-between text-sm"><label htmlFor="image-zoom">Enquadramento</label><span>{zoom.toFixed(1)}×</span></div><Slider id="image-zoom" min={1} max={3} step={.05} value={[zoom]} onValueChange={v=>setZoom(v[0]??1)}/></div>
  <div className="grid grid-cols-5 gap-2">{(["original","warm","mono","vivid","soft"] as Filter[]).map(key=><button type="button" key={key} onClick={()=>setFilter(key)} className={"rounded-lg border p-1 text-center text-[11px] "+(filter===key?"border-primary bg-primary/10":"")}><img src={url} alt="" className="mb-1 aspect-square w-full rounded object-cover" style={{filter:filters[key]}}/>{({original:"Original",warm:"Quente",mono:"P&B",vivid:"Vivo",soft:"Suave"} as Record<Filter,string>)[key]}</button>)}</div>
  <div className="flex justify-between"><Button type="button" variant="ghost" onClick={()=>{setZoom(1);setFilter("original");setAspect("original");}}><RotateCcw size={15}/> Repor</Button><div className="flex gap-2"><Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button><Button type="button" disabled={busy} onClick={()=>void apply()}>{busy?"A aplicar…":"Usar fotografia"}</Button></div></div>
 </DialogContent></Dialog>;
}
