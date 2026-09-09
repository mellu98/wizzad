-- L'interruttore dell'audio nativo, dichiarato dal catalogo.
--
-- Kling 3.0 costa ~20 crediti/s con `sound: true` e molto meno senza: l'audio
-- che il motore inventa era acceso su OGNI clip — anche le mute, gli inserti
-- e le doppiate, dove la voce arriva da ElevenLabs e il lip-sync la
-- sostituisce. Sulle ads italiane la doppiata è ogni clip: due terzi del
-- prezzo per un audio che si butta.
--
-- Da qui la scena decide (`genera-scena.ts` → `audioNativo`), e il catalogo
-- dice soltanto COME si chiama il campo: `extra.audio_field`. Senza la
-- dichiarazione non si manda niente — un campo inventato fa rifiutare la
-- richiesta prima che il job esista. `extra.sound: true` resta il default
-- per chi non dice niente (le chiamate vecchie).
--
-- Anche `extra.duration_values` è un metadato nostro (le sole durate che un
-- motore accetta: Wan 5/10/15, Hailuo 6/10): `costruisciInput` lo legge e
-- non lo inoltra.

update ai_models
set extra = coalesce(extra, '{}'::jsonb) || '{"audio_field":"sound"}'::jsonb
where provider = 'kie' and model_id = 'kling-3.0/video';
