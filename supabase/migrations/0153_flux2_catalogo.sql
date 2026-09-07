-- Flux 2 nel catalogo dei motori.
--
-- Perché Flux 2 e non «Flux 3»: FLUX 3 è annunciato da KIE ma è in early
-- access a fasi — non ha ancora id di modello pubblici, né prezzo, né schema
-- di input documentato. Un id inventato non fallisce al build: fallisce al
-- primo job, dopo aver prenotato il budget. Quando gli id usciranno, Flux 3
-- entra come una RIGA di questa tabella, senza deploy: è la ragione per cui
-- il catalogo sta in tabella e non nel codice.
--
-- I tre id verificati su docs.kie.ai/market/flux2 (novembre 2025):
--   flux-2/pro-text-to-image   — da prompt, niente riferimenti
--   flux-2/pro-image-to-image  — 1-8 riferimenti in `input_urls`
--   flux-2/flex-image-to-image — la variante per la TIPOGRAFIA
--
-- Lo schema è lo stesso per tutti e tre: prompt (3-5000), aspect_ratio fra
-- 1:1 4:3 3:4 16:9 9:16 3:2 2:3 (+ auto sugli image-to-image), resolution 1K
-- o 2K. `nsfw_checker` NON viene dichiarato di proposito: il default del
-- fornitore è già quello che vogliamo, e un campo in più è un modo in più di
-- far rifiutare la richiesta.
--
-- La stima è prudente e dichiarata tale: KIE non pubblica il prezzo di questi
-- modelli, e il costo vero arriva dai crediti a fine job (`cost_actual`).

insert into ai_models
  (brand, provider, kind, model_id, label, note, ref_field, ref_max, extra, stima, enabled, is_default, sort, prompt_max)
select
  b.brand, 'kie', 'image', m.model_id, m.label, m.note, m.ref_field, m.ref_max, m.extra::jsonb, m.stima, true, false, m.sort, 5000
from (
  select null::text as brand
  union all
  select distinct brand from ai_models where brand is not null
) b
cross join (
  values
    ('flux-2/flex-image-to-image',
     'Flux 2 Flex (testo dentro l''immagine)',
     'La variante per la tipografia: e'' il motore da provare quando l''hook e'' scritto dentro l''immagine. Accenti e punteggiatura restano il punto debole di tutti i motori: il testo passa da testo-immagine.ts, che normalizza i glifi tipografici e dichiara gli accenti uno per uno. Stima prudente: KIE non pubblica il prezzo, il reale arriva dai crediti.',
     'input_urls', 8, '{"resolution":"1K"}', 0.04, 24),
    ('flux-2/pro-image-to-image',
     'Flux 2 Pro (con riferimenti)',
     'Da 1 a 8 riferimenti in input_urls, fino a 2K. Buono su prodotto e composizione; per tenere un VOLTO restano piu'' fedeli i Nano Banana, che accettano piu'' foto dello stesso avatar. Stima prudente: il costo reale arriva dai crediti.',
     'input_urls', 8, '{"resolution":"1K"}', 0.05, 25),
    ('flux-2/pro-text-to-image',
     'Flux 2 Pro (da zero)',
     'Immagine dal solo prompt: nessun riferimento, quindi non tiene un volto. Per sfondi, still di prodotto e statiche senza personaggio. Misurato il 04/09/2026 alla prima generazione reale: 5 crediti = 0,023 EUR (job 885).',
     null, 0, '{"resolution":"1K"}', 0.03, 26)
) as m(model_id, label, note, ref_field, ref_max, extra, stima, sort)
where not exists (
  select 1 from ai_models x
  where x.model_id = m.model_id and x.brand is not distinct from b.brand
);
