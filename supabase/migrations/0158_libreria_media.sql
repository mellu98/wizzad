-- La libreria b-roll: quello che serve a RITROVARE una clip, non a produrla.
--
-- Non nasce una tabella nuova, e non è una scelta di comodo: in
-- `studio_assets` ci sono già 607 clip generate e 15 file caricati. Una
-- `media_library` accanto sarebbe la seconda verità sullo stesso file — lo
-- stesso errore di un `provider_costs` accanto ad `ai_spend`. Quello che
-- manca non è un posto: sono le informazioni che un montatore tiene su ogni
-- pezzo di girato, e senza le quali 607 clip sono un mucchio.
--
-- Cosa NON entra qui, e perché:
--   - l'orientamento (9:16 / 1:1 / 16:9) si calcola da larghezza e altezza:
--     scritto in colonna sarebbe un valore calcolato in tabella;
--   - «dove è già stata usata» si legge dalle scene che la puntano, e infatti
--     è una view: un contatore scritto diverge al primo montaggio cambiato;
--   - il fps non si finge. Il browser non lo sa dire e il server non esegue
--     ffprobe: resta fuori finché non c'è un modo vero di misurarlo.

alter table studio_assets
  -- Come la chiami tu. Il prompt che l'ha generata non è un titolo: è lungo,
  -- è in inglese, ed è uguale per venti varianti della stessa cosa.
  add column if not exists titolo text,
  -- I secondi veri della clip. Per le generate vengono dalla scena, per i
  -- caricati li legge il browser dal tag <video> prima di spedire il file.
  -- Null significa «non lo so», e una clip senza durata non entra in un
  -- piano di montaggio: lascerebbe un buco che si scopre nel render.
  add column if not exists durata_s numeric,
  add column if not exists larghezza integer,
  add column if not exists altezza integer,
  -- QUALCUNO PARLA in questa clip. È il filtro più importante della
  -- libreria, non un'etichetta fra le altre: una bocca che si muove sotto
  -- una voce fuori campo butta l'ad, quindi una clip parlata non può
  -- entrare in una VSL a voce narrante nemmeno se è perfetta per il beat.
  add column if not exists parlato boolean,
  -- Le parole con cui la cercherai: «prodotto», «mani», «mattina», «macro».
  add column if not exists tag text[] not null default '{}',
  add column if not exists note text,
  -- Si può PUBBLICARE?
  --   `pubblicabile` — nostra, va in un'ad;
  --   `solo_studio`  — materiale di studio (un frame preso da un'ad altrui,
  --                    una prova con un volto non nostro): si guarda, non si
  --                    mette in onda. Senza questa riga la libreria diventa
  --                    il modo più rapido di pubblicare la roba di un altro.
  add column if not exists diritti text not null default 'pubblicabile',
  -- Fuori dalla libreria senza cancellare il file: uno scarto resta storia.
  add column if not exists archiviata boolean not null default false,
  -- Gli URL dei fornitori scadono. Questa data dice quand'è stato visto vivo
  -- l'ultimo file: senza, un montaggio parte con sorgenti morte e produce
  -- schermate nere senza segnalare niente.
  add column if not exists verificato_il timestamptz;

alter table studio_assets
  drop constraint if exists studio_assets_diritti_chk;
alter table studio_assets
  add constraint studio_assets_diritti_chk
  check (diritti in ('pubblicabile', 'solo_studio'));

-- La ricerca della libreria filtra sempre per brand e per tipo, e quasi
-- sempre esclude le archiviate.
create index if not exists studio_assets_libreria_idx
  on studio_assets (brand, kind, archiviata, created_at desc);

-- I tag si cercano per contenimento: un indice GIN o ogni filtro è una
-- scansione di tutta la libreria.
create index if not exists studio_assets_tag_idx
  on studio_assets using gin (tag);

-- ── Dove è già stata usata ────────────────────────────────────────────────
--
-- Non è una colonna e non lo diventerà: le scene cambiano clip, i montaggi
-- si rifanno, e un contatore scritto smette di essere vero senza dirlo. Qui
-- si legge dalle scene che puntano davvero a quel file.
--
-- Serve a due cose concrete: non rimettere la stessa clip due volte nella
-- stessa ad, e sapere che una clip ha già girato in un'ad pubblicata prima
-- di rimetterla in una nuova.
create or replace view v_media_usi
with (security_invoker = on) as
select
  a.id          as asset_id,
  a.brand,
  count(distinct s.project_id)                          as ads,
  count(s.id)                                           as scene,
  max(s.updated_at)                                     as ultimo_uso,
  array_agg(distinct s.project_id) filter (where s.project_id is not null) as progetti
from studio_assets a
join studio_scenes s
  on s.brand = a.brand
 and (s.video_url = a.url or s.start_image_url = a.url)
group by a.id, a.brand;

comment on view v_media_usi is
  'Dove un file della libreria è già stato usato: si legge dalle scene, non da un contatore.';
