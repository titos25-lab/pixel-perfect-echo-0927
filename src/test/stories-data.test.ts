import {describe, it, expect} from "vitest";
import {activeStories, storyLifetime, storyFileError, storyMusicTypes} from "@/features/agape/stories-data";
describe("Stories de 24 horas", () => {
  it("deixa de mostrar o Story exactamente após 24 horas", () => {
    const created = Date.parse("2026-12-05T05:00:00Z");
    expect(storyLifetime).toBe(86_400_000);
    const stories = [{expires_at: new Date(created + storyLifetime).toISOString()}];
    expect(activeStories(stories, created + 86_399_999)).toHaveLength(1);
    expect(activeStories(stories, created + 86_400_000)).toHaveLength(0);
  });
  it("aceita música compatível até 15 MB e rejeita imagens como música", () => {
    for (const type of storyMusicTypes) expect(storyFileError({type, size: 15 * 1024 * 1024}, true)).toBeNull();
    expect(storyFileError({type: "audio/mpeg", size: 15 * 1024 * 1024 + 1}, true)).not.toBeNull();
    expect(storyFileError({type: "image/jpeg", size: 1}, true)).not.toBeNull();
  });
});