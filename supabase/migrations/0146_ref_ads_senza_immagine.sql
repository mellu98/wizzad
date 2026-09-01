-- Un'ad dall'archivio non ha un'immagine.
--
-- Difetto trovato collegando l'Ad Library: `ref_ads.url` e `ref_ads.ref_brand_id`
-- sono not null da 0125, quando ogni ad entrava incollata a mano — cioè come
-- immagine, dentro un brand seguito. La sincronizzazione non valorizzava né
-- l'uno né l'altro, quindi ogni insert falliva; e siccome l'errore non veniva
-- controllato, il rapporto diceva «N nuove» mentre non veniva scritto niente.
-- Un rapporto che mente è peggio di un errore.
--
-- L'API restituisce una PAGINA (`ad_snapshot_url`), non il file: esistono ads
-- di cui si conosce il copy, la data di partenza e il pubblico ma non il
-- fotogramma. Sono ads vere.
alter table ref_ads alter column url drop not null;

-- Ma un'ad senza niente non è un'ad: o si guarda (url) o si identifica
-- nell'archivio (ad_archive_id).
alter table ref_ads drop constraint if exists ref_ads_ha_qualcosa;
alter table ref_ads add constraint ref_ads_ha_qualcosa
  check (url is not null or ad_archive_id is not null);

-- Una pagina seguita appartiene sempre a un brand tracciato, e non è un
-- vincolo burocratico: è il brand a portare la RELAZIONE (diretto, indiretto,
-- riferimento). Un'ad che arriva dall'archivio senza brand non finirebbe in
-- nessuna delle tre popolazioni dell'arena, cioè sparirebbe dall'unica
-- lettura per cui esiste.
delete from ref_pagine where ref_brand_id is null;
alter table ref_pagine alter column ref_brand_id set not null;

-- Rollback:
--   alter table ref_pagine alter column ref_brand_id drop not null;
--   alter table ref_ads drop constraint if exists ref_ads_ha_qualcosa;
--   alter table ref_ads alter column url set not null;  -- solo se non ci sono righe senza url

-- La longevità porta anche cosa DICE l'ad, non solo la sua immagine: per
-- un'ad arrivata dall'archivio il copy è tutto quello che si ha, e senza
-- questi campi la card resterebbe un riquadro rotto.
drop view if exists v_ref_ad_longevita;
create view v_ref_ad_longevita
with (security_invoker = on) as
select
  a.id, a.brand, a.ref_brand_id, a.url, a.tipo, a.titolo, a.attiva,
  a.snapshot_url, a.corpo, a.inizio_reale, a.fonte,
  a.prima_vista, a.ultima_vista,
  (a.ultima_vista - a.prima_vista)                         as giorni,
  (select count(*) from ref_avvistamenti v where v.ref_ad_id = a.id) as avvistamenti,
  (select count(*) from ref_letture l where l.ref_ad_id = a.id and l.struttura is not null) as letture,
  (select l.angolo from ref_letture l where l.ref_ad_id = a.id and l.angolo is not null
     order by l.letta_il desc limit 1)                      as angolo
from ref_ads a;
revoke all on v_ref_ad_longevita from anon, authenticated;
