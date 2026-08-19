-- seed_catalogo_modelli falliva su ogni brand nuovo: jsonb_populate_record
-- restituisce un record COMPLETO, id compreso — e un id NULL esplicito
-- scavalca l'identity invece di lasciarla lavorare («null value in column
-- id violates not-null constraint»). Il risultato concreto: un cliente
-- collegava KIE e restava col catalogo vuoto, da compilare a mano.
--
-- La cura tiene la proprietà per cui la funzione era nata (le colonne nuove
-- viaggiano da sole, senza elenchi da aggiornare): l'elenco si legge dal
-- catalogo di sistema a ogni chiamata, escludendo SOLO id, brand e i
-- timestamp — e l'id non compare mai nell'INSERT.
--
-- Rollback: ripristinare la versione della migration 0087.
create or replace function seed_catalogo_modelli(p_brand text)
returns integer
language plpgsql
as $$
declare
  cols text;
  n integer;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
    into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'ai_models'
    and column_name not in ('id', 'brand', 'created_at', 'updated_at');

  execute format(
    'insert into ai_models (brand, %1$s)
     select %2$L, %1$s
     from ai_models s
     where s.brand = ''onyx''
       and not exists (
         select 1 from ai_models m
         where m.brand = %2$L and m.model_id = s.model_id and m.kind = s.kind
       )',
    cols, p_brand);
  get diagnostics n = row_count;
  return n;
end;
$$;
