-- La voce unica: una presa sola per tutta l'ad, e da li' i tempi di tutto.
--
-- Generando la voce scena per scena succedono due cose, e nessuna si vede
-- finche' non monti: il timbro cambia (il modello non e' deterministico) e il
-- ritmo salta (ogni pezzo ha il suo attacco e la sua coda).
--
-- Con una presa sola il ritmo e' un FATTO: si trascrive con i tempi parola per
-- parola e ogni scena riceve la sua durata vera, non una stima. E' anche
-- l'unico modo di avere sottotitoli precisi al fotogramma.
alter table studio_projects add column if not exists vo_url text;
alter table studio_projects add column if not exists vo_words jsonb;
alter table studio_projects add column if not exists vo_duration numeric;

-- Dove sta questa scena dentro la voce: inizio, fine, e le sue parole coi tempi.
alter table studio_scenes add column if not exists vo_start numeric;
alter table studio_scenes add column if not exists vo_end numeric;
alter table studio_scenes add column if not exists vo_words jsonb;
