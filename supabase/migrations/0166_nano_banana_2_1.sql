-- Nano Banana 2.1 diventa il motore immagini predefinito.
--
-- Perché: costa la metà della 2 (listino Kie del 06/12/2026: 1K 4 crediti
-- contro 8, 2K 6 contro 12, 4K 9 contro 18) e in 4 confronti su 3 scene vere
-- di «Persona che parla» la qualità è risultata pari (volto, mani, scritte).
-- Stessi parametri della 2, ma al massimo 10 immagini di riferimento invece di
-- 14. La 2 resta attiva come riserva.
--
-- Per ogni brand che ha già la 2 nel catalogo aggiunge la 2.1 con gli stessi
-- campi e la mette predefinita al posto della 2. Vale anche per il catalogo
-- di partenza (brand null), che si copia sui brand nuovi. Si può rilanciare.
--
-- Rollback:
--   update ai_models set is_default = false where kind = 'image' and model_id = 'nano-banana-2-1';
--   update ai_models set is_default = true  where kind = 'image' and model_id = 'nano-banana-2';
insert into ai_models (brand, provider, kind, model_id, label, note, ref_field, ref_max, duration_field, duration_as_text, extra, stima, enabled, is_default, sort)
select brand, provider, kind, 'nano-banana-2-1', 'Nano Banana 2.1',
       'Metà prezzo della 2, qualità pari nelle prove del 06/12/2026. Fino a 10 immagini di riferimento.',
       ref_field, 10, duration_field, duration_as_text, extra, 0.025, true, false, 5
from ai_models
where provider = 'kie' and kind = 'image' and model_id = 'nano-banana-2'
  and not exists (select 1 from ai_models c where c.brand is not distinct from ai_models.brand and c.provider = ai_models.provider and c.kind = 'image' and c.model_id = 'nano-banana-2-1')
on conflict (brand, provider, kind, model_id) do nothing;

update ai_models a set is_default = false, updated_at = now()
where a.kind = 'image' and a.is_default and a.model_id <> 'nano-banana-2-1'
  and exists (select 1 from ai_models b where b.brand is not distinct from a.brand and b.kind = 'image' and b.model_id = 'nano-banana-2-1' and b.enabled);

update ai_models set is_default = true, updated_at = now()
where kind = 'image' and model_id = 'nano-banana-2-1' and enabled;
