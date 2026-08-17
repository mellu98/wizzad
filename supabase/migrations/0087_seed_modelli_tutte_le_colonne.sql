-- Il catalogo modelli di un tenant nuovo perdeva le colonne aggiunte dopo.
--
-- `seed_catalogo_modelli` copiava il catalogo di onyx con un elenco di colonne
-- scritto a mano. La migration 0084 ha aggiunto `prompt_max` — il tetto di
-- caratteri oltre il quale KIE rifiuta il prompt — e l'elenco non è stato
-- aggiornato: il brand `rick`, creato dopo, ha ricevuto cinque modelli video con
-- `prompt_max` a NULL. Senza il tetto la compressione del prompt non sa a cosa
-- comprimere, e quel tenant riparte esattamente dal bug che era stato chiuso:
-- il provider rifiuta la clip e l'utente non capisce perché.
--
-- È la stessa famiglia dell'INSERT PostgREST con colonne disallineate: un elenco
-- esplicito di colonne è una promessa che qualcuno deve ricordarsi di mantenere,
-- e prima o poi non se la ricorda. Qui si copia la RIGA e si sovrascrive solo
-- ciò che deve cambiare, così una colonna nuova viaggia da sola.

create or replace function seed_catalogo_modelli(p_brand text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer := 0;
begin
  -- La riga intera del modello di riferimento, con brand e identità azzerati.
  -- `to_jsonb` + `jsonb_populate_record` copia OGNI colonna presente nella
  -- tabella: aggiungerne una in futuro non richiede di tornare qui.
  insert into ai_models
  select (jsonb_populate_record(
            null::ai_models,
            to_jsonb(s) - 'id' - 'created_at' - 'updated_at'
              || jsonb_build_object('brand', p_brand)
         )).*
  from ai_models s
  where s.brand = 'onyx'
    and not exists (
      select 1 from ai_models m
      where m.brand = p_brand and m.model_id = s.model_id and m.kind = s.kind
    );
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Riparazione dei tenant già seminati male: il tetto del prompt si prende dal
-- gemello di onyx, che ce l'ha. Solo dove manca — un valore scelto a mano da un
-- cliente non si sovrascrive.
update ai_models m
set prompt_max = o.prompt_max, updated_at = now()
from ai_models o
where o.brand = 'onyx'
  and o.model_id = m.model_id
  and o.kind = m.kind
  and m.brand <> 'onyx'
  and m.prompt_max is null
  and o.prompt_max is not null;

-- Rollback:
--   drop function seed_catalogo_modelli(text);
--   poi ricreare la versione precedente (elenco di colonne esplicito) da
--   git history. Il backfill non si annulla: riportare `prompt_max` a NULL
--   rimetterebbe i tenant nel bug.
