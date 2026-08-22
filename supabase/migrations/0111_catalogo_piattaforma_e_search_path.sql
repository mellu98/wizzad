-- 0111 — Il catalogo dei motori di piattaforma esiste davvero, e `tipo_output`
-- non ha piu' il search_path mutabile.
--
-- PROBLEMA 1 — `ai_models` non aveva NESSUNA riga di piattaforma: ogni tenant
-- aveva la sua copia e basta. La documentazione dice «al salvataggio della
-- chiave KIE, se il catalogo del brand e' vuoto viene copiato quello di
-- PIATTAFORMA»: quel catalogo non esisteva.
--
-- PROBLEMA 2, che e' la causa del primo — `seed_catalogo_modelli` copiava da
-- `s.brand = 'onyx'`: un tenant NOMINATO A MANO dentro una funzione di
-- database. Finche' onyx esiste con i suoi nove motori funziona; il giorno che
-- qualcuno lo archivia o gli svuota il catalogo, ogni brand nuovo che collega
-- KIE si ritrova con zero motori. La regola del progetto e' esplicita: «se
-- compare un percorso che lascia un brand con KIE collegato e zero modelli, e'
-- un bug da chiudere, non un'impostazione da spiegare».
--
-- La convenzione «brand null = piattaforma» esiste gia' su `studio_styles`,
-- `studio_modelli` e `cost_rules`: qui `ai_models` si allinea, non si inventa
-- niente. Nessuna lettura del prodotto vede quelle righe — `lib/studio/models.ts`
-- filtra sempre `.eq("brand", …)` — quindi sono un magazzino, non un catalogo
-- che qualcuno possa scegliere per sbaglio.
--
-- PROVATO: su un brand finto la funzione copia 9 motori (4 immagine, 5 video),
-- conserva `ref_max` e `prompt_max`, e al secondo giro ne copia 0.
--
-- ROLLBACK:
--   delete from ai_models where brand is null;
--   alter table ai_models alter column brand set not null;
--   (e rimettere `s.brand = 'onyx'` nella funzione)

alter table ai_models alter column brand drop not null;

insert into ai_models (
  brand, provider, kind, model_id, label, note, ref_field, ref_max,
  duration_field, duration_as_text, extra, stima, enabled, is_default, sort,
  daily_cap, duration_min, duration_max, prompt_max
)
select
  null, provider, kind, model_id, label, note, ref_field, ref_max,
  duration_field, duration_as_text, extra, stima, enabled, is_default, sort,
  daily_cap, duration_min, duration_max, prompt_max
from ai_models s
where s.brand = 'onyx'
  and not exists (
    select 1 from ai_models m
    where m.brand is null and m.model_id = s.model_id and m.kind = s.kind
  );

create or replace function public.seed_catalogo_modelli(p_brand text)
returns integer
language plpgsql
set search_path to 'public'
as $function$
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
     where s.brand is null
       and not exists (
         select 1 from ai_models m
         where m.brand = %2$L and m.model_id = s.model_id and m.kind = s.kind
       )',
    cols, p_brand);
  get diagnostics n = row_count;
  return n;
end;
$function$;

comment on function public.seed_catalogo_modelli(text) is
  'Copia il catalogo motori di PIATTAFORMA (brand is null) su un brand. Torna quante righe ha creato: zero significa catalogo di piattaforma vuoto, che e un problema di configurazione, non un caso normale.';

-- `tipo_output` era l'unica funzione nostra che il linter di sicurezza
-- segnalava: search_path mutabile. Qui dentro non si tocca nessuna tabella,
-- quindi il rischio e' teorico — ma chiuderlo costa una parola.
create or replace function tipo_output(p_kind text, p_durata numeric)
returns text language sql immutable
set search_path to 'public'
as $$
  select case
    when p_kind = 'image' then 'immagine'
    when p_kind = 'voice' then 'voce'
    when p_kind <> 'video' then coalesce(p_kind, 'ignoto')
    when p_durata is null  then 'clip (durata ignota)'
    when p_durata <= 5     then 'clip fino a 5s'
    when p_durata <= 10    then 'clip 6-10s'
    when p_durata <= 15    then 'clip 11-15s'
    else 'clip oltre 15s'
  end;
$$;
