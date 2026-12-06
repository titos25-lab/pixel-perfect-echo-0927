ALTER TABLE public.messages DROP CONSTRAINT messages_media_type_check;
ALTER TABLE public.messages ADD CONSTRAINT messages_media_type_check CHECK (media_type IS NULL OR media_type IN ('image','audio','video'));
ALTER TABLE public.stories ADD COLUMN IF NOT EXISTS music_url text, ADD COLUMN IF NOT EXISTS music_start numeric NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS music_end numeric NOT NULL DEFAULT 15;
ALTER TABLE public.stories DROP CONSTRAINT stories_music_pair;
ALTER TABLE public.stories ADD CONSTRAINT stories_music_pair CHECK ((music_path IS NULL AND music_url IS NULL AND music_name IS NULL) OR (num_nonnulls(music_path,music_url)=1 AND music_name IS NOT NULL AND char_length(music_name) BETWEEN 1 AND 160));
ALTER TABLE public.stories ADD CONSTRAINT stories_music_url_check CHECK (music_url IS NULL OR music_url ~ '^https://([a-zA-Z0-9-]+\.)*(mzstatic\.com|itunes\.apple\.com)/');
ALTER TABLE public.stories ADD CONSTRAINT stories_music_trim_check CHECK (music_start >= 0 AND music_end > music_start AND music_end - music_start <= 30);