export const storyBucket = "agape-stories";
export const storyLifetime = 24 * 60 * 60 * 1000;
export const storyImageTypes = ["image/jpeg", "image/png", "image/webp"];
export const storyVideoTypes = ["video/mp4", "video/quicktime", "video/webm"];
export const storyMusicTypes = ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/ogg", "audio/wav", "audio/x-wav", "audio/webm"];
export function storyFileError(file: {type: string; size: number}, music = false) {
  const types = music ? storyMusicTypes : [...storyImageTypes, ...storyVideoTypes];
  if (!types.includes(file.type)) return music ? "Escolhe música em MP3, M4A, OGG, WAV ou WebM." : "Escolhe uma fotografia JPG, PNG, WebP ou um vídeo MP4, MOV, WebM.";
  const limit = !music && storyVideoTypes.includes(file.type) ? 100 : 15;
  if (file.size > limit * 1024 * 1024) return `O ficheiro não pode ultrapassar ${limit} MB.`;
  return null;
}
export function activeStories<T extends {expires_at: string}>(stories: T[], now = Date.now()) {
  return stories.filter(story => new Date(story.expires_at).getTime() > now);
}
export type Story = {
  id: string; user_id: string; storage_path: string; media_type: string; caption: string;
  created_at: string; expires_at: string; music_path: string | null; music_name: string | null; music_url?: string | null; music_start?:number|null; music_end?:number|null; music_start?:number|null; music_end?:number|null;
  url: string; musicUrl: string | null; musicStart?:number; musicEnd?:number; name: string;
};