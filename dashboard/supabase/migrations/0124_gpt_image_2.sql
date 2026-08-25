-- GPT Image 2 nel catalogo: il motore che scrive dentro l'immagine.
--
-- Per le clip il testo è un livello del montaggio e il girato resta pulito;
-- per una statica vale il contrario — l'ad È il suo testo. Nano Banana tiene
-- il volto meglio, ma sul testo dentro l'immagine sbaglia lettere, e un hook
-- con una lettera storta non si pubblica. Questo motore è per quel lavoro.
--
-- `resolution` resta 1K e non è timidezza: a 2K il fornitore RIFIUTA 4:5, 5:4,
-- 3:1, 1:3 e 9:21, e 4:5 è il formato con cui escono le statiche. Una riga di
-- catalogo che fa fallire il formato più usato è peggio di una che non c'è.
--
-- Due righe perché sono due modelli diversi dal lato del fornitore: quello
-- image-to-image accetta i riferimenti (l'ad di partenza, il volto, il
-- prodotto), quello text-to-image no — ed è dichiarato senza riferimenti,
-- perché un motore che li ignora in silenzio genera un'altra persona.

insert into ai_models (brand, provider, kind, model_id, label, note, ref_field, ref_max, extra, stima, enabled, is_default, sort, prompt_max)
select b.brand, 'kie', 'image', m.model_id, m.label, m.note, m.ref_field, m.ref_max, m.extra, m.stima, true, false, m.sort, 20000
from (select distinct brand from ai_models where kind = 'image'
      union select null::text) b
cross join (values
  ('gpt-image-2-image-to-image', 'GPT Image 2 (con riferimenti)',
   'Il migliore sul testo dentro l''immagine: statiche, hook scritti, prezzi. Fino a 16 riferimenti.',
   'input_urls', 16, '{"resolution":"1K"}'::jsonb, 0.04::numeric, 20),
  ('gpt-image-2-text-to-image', 'GPT Image 2 (da zero)',
   'Immagine da solo prompt. Non accetta riferimenti: non tiene un volto.',
   null, 0, '{"resolution":"1K"}'::jsonb, 0.04::numeric, 21)
) as m(model_id, label, note, ref_field, ref_max, extra, stima, sort)
on conflict do nothing;
