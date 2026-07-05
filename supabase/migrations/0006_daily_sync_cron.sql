-- ============================================================
-- Migration 0006 — cron giornaliero per daily-sync (spesa Meta)
--
-- Alle 04:00 UTC (06:00 Europe/Rome) invoca la Edge Function daily-sync,
-- che ri-scarica gli ultimi 3 giorni di spesa Meta. Usa pg_cron + pg_net.
-- La anon key è pubblica per design (serve solo a passare verify_jwt).
-- ============================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  perform cron.unschedule('daily-sync-meta');
exception when others then null;
end $$;

select cron.schedule(
  'daily-sync-meta',
  '0 4 * * *',
  $cron$
  select net.http_post(
    url := 'https://fpmdjyibriirwkvuweua.supabase.co/functions/v1/daily-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZwbWRqeWlicmlpcndrdnV3ZXVhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMxNjY2NjksImV4cCI6MjA5ODc0MjY2OX0.W4rdQVlybP8R7_Qivlvo_WdyYKErCiWHXPGoVA03FC4'
    ),
    body := '{}'::jsonb
  );
  $cron$
);
