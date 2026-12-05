-- Ensure the Stories music catalog works on projects where earlier migrations were only partially applied.
ALTER TABLE public.stories ADD COLUMN IF NOT EXISTS music_url text;

ALTER TABLE public.stories DROP CONSTRAINT IF EXISTS stories_music_pair;
ALTER TABLE public.stories ADD CONSTRAINT stories_music_pair CHECK (
  (music_path IS NULL AND music_url IS NULL AND music_name IS NULL)
  OR (
    music_name IS NOT NULL AND char_length(music_name) BETWEEN 1 AND 160
    AND (
      (music_path IS NOT NULL AND music_url IS NULL)
      OR (music_path IS NULL AND music_url IS NOT NULL AND music_url ~ '^https://')
    )
  )
);

CREATE OR REPLACE FUNCTION public.prepare_story_expiry_and_music() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.created_at := now();
  NEW.expires_at := NEW.created_at + interval '24 hours';
  IF NEW.music_path IS NOT NULL AND split_part(NEW.music_path, '/', 1) <> NEW.user_id::text THEN
    RAISE EXCEPTION 'Music must belong to the story author';
  END IF;
  IF NEW.music_url IS NOT NULL AND NEW.music_url !~ '^https://(audio-ssl\.itunes\.apple\.com|is[0-9]+-ssl\.mzstatic\.com)/' THEN
    RAISE EXCEPTION 'Unsupported music preview source';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS prepare_story_expiry_and_music ON public.stories;
CREATE TRIGGER prepare_story_expiry_and_music BEFORE INSERT ON public.stories
FOR EACH ROW EXECUTE FUNCTION public.prepare_story_expiry_and_music();

UPDATE storage.buckets
SET file_size_limit = 104857600,
    allowed_mime_types = ARRAY[
      'image/jpeg','image/png','image/webp',
      'video/mp4','video/quicktime','video/webm',
      'audio/mpeg','audio/mp4','audio/x-m4a','audio/ogg','audio/wav','audio/x-wav','audio/webm'
    ]
WHERE id = 'agape-stories';

DROP POLICY IF EXISTS "Members read active story media" ON storage.objects;
CREATE POLICY "Members read active story media" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'agape-stories'
  AND EXISTS (
    SELECT 1 FROM public.stories s
    WHERE (s.storage_path = objects.name OR s.music_path = objects.name)
      AND s.expires_at > now()
  )
);
