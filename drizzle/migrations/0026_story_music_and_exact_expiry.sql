ALTER TABLE public.stories ADD COLUMN music_path text, ADD COLUMN music_name text;
ALTER TABLE public.stories ADD CONSTRAINT stories_music_pair CHECK ((music_path IS NULL AND music_name IS NULL) OR (music_path IS NOT NULL AND music_name IS NOT NULL AND char_length(music_name) BETWEEN 1 AND 160));
CREATE FUNCTION public.prepare_story_expiry_and_music() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN
 NEW.created_at := now();
 NEW.expires_at := NEW.created_at + interval '24 hours';
 IF NEW.music_path IS NOT NULL AND split_part(NEW.music_path, '/', 1) <> NEW.user_id::text THEN RAISE EXCEPTION 'Music must belong to the story author'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER prepare_story_expiry_and_music BEFORE INSERT ON public.stories FOR EACH ROW EXECUTE FUNCTION public.prepare_story_expiry_and_music();
ALTER POLICY "Members read active story media" ON storage.objects TO authenticated USING (bucket_id = 'agape-stories' AND EXISTS (SELECT 1 FROM public.stories s WHERE (s.storage_path = objects.name OR s.music_path = objects.name) AND s.expires_at > now()));