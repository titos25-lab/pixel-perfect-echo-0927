export const chatMediaTypes = {
  image: ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"],
  audio: ["audio/webm", "audio/mp4", "audio/mpeg", "audio/ogg", "audio/wav", "audio/x-wav", "audio/x-m4a"],
  video: ["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"],
};
export type ChatMediaKind = keyof typeof chatMediaTypes;
export function chatMediaKind(type: string): ChatMediaKind | null {
  const mime = type.split(";")[0]?.trim().toLowerCase() ?? "";
  for (const kind of ["image", "audio", "video"] as const) {
    if (chatMediaTypes[kind].includes(mime)) return kind;
  }
  return null;
}
export function chatMediaError(file: {type: string; size: number}): string | null {
  if (!chatMediaKind(file.type)) return "Escolhe uma fotografia, áudio ou vídeo num formato compatível.";
  if (file.size === 0) return "O ficheiro está vazio. Tenta gravar ou seleccionar novamente.";
  if (file.size > 20 * 1024 * 1024) return "O anexo não pode ultrapassar 20 MB.";
  return null;
}
export function recordingMime(supported: (type: string) => boolean): string | null {
  return ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find(supported) ?? null;
}