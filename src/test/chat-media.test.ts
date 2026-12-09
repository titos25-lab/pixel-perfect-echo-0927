import {describe, expect, it} from "vitest";
import {chatMediaKind, chatMediaError, chatMediaMime, recordingMime} from "@/features/agape/chat-media";
describe("Anexos das conversas", () => {
  it("distingue fotos, notas de voz e vídeos", () => {
    expect(chatMediaKind("image/jpeg")).toBe("image");
    expect(chatMediaKind("", "IMG_1234.HEIC")).toBe("image");
    expect(chatMediaKind("application/octet-stream", "photo.jpg")).toBe("image");
    expect(chatMediaMime("", "IMG_1234.HEIC")).toBe("image/heic");
    expect(chatMediaMime("application/octet-stream", "photo.jpg")).toBe("image/jpeg");
    expect(chatMediaKind("audio/webm;codecs=opus")).toBe("audio");
    expect(chatMediaKind("audio/mp4")).toBe("audio");
    expect(chatMediaKind("video/mp4")).toBe("video");
    expect(chatMediaKind("video/quicktime")).toBe("video");
    expect(chatMediaKind("video/x-m4v")).toBe("video");
    expect(chatMediaKind("application/pdf")).toBeNull();
  });
  it("aceita até 20 MB e rejeita anexos vazios ou acima do limite", () => {
    expect(chatMediaError({type:"video/mp4",size:20*1024*1024})).toBeNull();
    expect(chatMediaError({type:"",name:"photo.HEIC",size:1000})).toBeNull();
    expect(chatMediaError({type:"audio/mp4",size:20*1024*1024+1})).not.toBeNull();
    expect(chatMediaError({type:"audio/webm",size:0})).not.toBeNull();
  });
  it("selecciona MP4 em navegadores sem gravação WebM", () => {
    expect(recordingMime(type=>type==="audio/mp4")).toBe("audio/mp4");
    expect(recordingMime(()=>false)).toBeNull();
  });
});