-- Voce per scena (ElevenLabs) e bucket pubblico per gli asset dello Studio.
alter table studio_scenes add column if not exists audio_url text;
alter table studio_scenes add column if not exists voice_id text;

insert into storage.buckets (id, name, public)
values ('studio', 'studio', true)
on conflict (id) do nothing;
