export const chatMediaTypes = {
  image: ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"],
  audio: ["audio/webm", "audio/mp4", "audio/mpeg", "audio/ogg", "audio/wav", "audio/x-wav", "audio/x-m4a"],
  video: ["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"],
};
export type ChatMediaKind = keyof typeof chatMediaTypes;

const extensionTypes: Record<string, {kind: ChatMediaKind; mime: string}> = {
  jpg: {kind:"image",mime:"image/jpeg"}, jpeg: {kind:"image",mime:"image/jpeg"},
  png: {kind:"image",mime:"image/png"}, webp: {kind:"image",mime:"image/webp"},
  heic: {kind:"image",mime:"image/heic"}, heif: {kind:"image",mime:"image/heif"},
  mp4: {kind:"video",mime:"video/mp4"}, mov: {kind:"video",mime:"video/quicktime"},
  webm: {kind:"video",mime:"video/webm"}, m4v: {kind:"video",mime:"video/x-m4v"},
  mp3: {kind:"audio",mime:"audio/mpeg"}, m4a: {kind:"audio",mime:"audio/mp4"},
  ogg: {kind:"audio",mime:"audio/ogg"}, wav: {kind:"audio",mime:"audio/wav"},
};

export function chatMediaKind(type: string, filename = ""): ChatMediaKind | null {
  const mime = type.split(";")[0]?.trim().toLowerCase() ?? "";
  for (const kind of ["image", "audio", "video"] as const) {
    if (chatMediaTypes[kind].includes(mime)) return kind;
  }
  const extension = filename.split(".").pop()?.toLowerCase() ?? "";
  return extensionTypes[extension]?.kind ?? null;
}

export function chatMediaMime(type: string, filename = ""): string | null {
  const mime = type.split(";")[0]?.trim().toLowerCase() ?? "";
  if ((Object.values(chatMediaTypes) as string[][]).some(types => types.includes(mime))) return mime;
  const extension = filename.split(".").pop()?.toLowerCase() ?? "";
  return extensionTypes[extension]?.mime ?? null;
}

export function chatMediaError(file: {type: string; size: number; name?: string}): string | null {
  if (!chatMediaKind(file.type, file.name)) return "Escolhe uma fotografia, áudio ou vídeo num formato compatível.";
  if (file.size === 0) return "O ficheiro está vazio. Tenta gravar ou seleccionar novamente.";
  if (file.size > 20 * 1024 * 1024) return "O anexo não pode ultrapassar 20 MB.";
  return null;
}

export function recordingMime(supported: (type: string) => boolean): string | null {
  return ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find(supported) ?? null;
}
