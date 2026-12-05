ALTER TABLE public.stories
  ADD COLUMN IF NOT EXISTS music_start numeric(6,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS music_end numeric(6,2) NOT NULL DEFAULT 15;

ALTER TABLE public.stories
  DROP CONSTRAINT IF EXISTS stories_music_segment_valid;
ALTER TABLE public.stories
  ADD CONSTRAINT stories_music_segment_valid CHECK (
    music_start >= 0 AND music_end > music_start AND music_end <= 600
  );
