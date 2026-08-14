-- Il catalogo motori è per-brand (0040): un brand nuovo nasce senza righe in
-- ai_models e lo Studio risponde «Nessun modello image abilitato» anche con la
-- chiave KIE al suo posto — la chiave apre il provider, il catalogo dice QUALI
-- modelli usare. Successo per `gabriel`, e succederebbe per ogni posizione
-- aggiunta da /api/account.
--
-- La funzione copia il catalogo di piattaforma (le righe di `onyx`, che è il
-- brand di riferimento) nel brand nuovo, senza toccare righe già esistenti:
-- rilanciarla è innocuo. Copia SOLO ai_models — niente chiavi, niente budget:
-- quelli restano del cliente.
--
-- Rollback: drop function seed_catalogo_modelli(text);

create or replace function seed_catalogo_modelli(p_brand text)
returns integer
language sql
security definer
set search_path = public
as $$
  with copiate as (
    insert into ai_models (brand, provider, kind, model_id, label, note, ref_field, ref_max,
                           duration_field, duration_as_text, extra, stima, enabled, is_default,
                           sort, daily_cap, duration_min, duration_max)
    select p_brand, s.provider, s.kind, s.model_id, s.label, s.note, s.ref_field, s.ref_max,
           s.duration_field, s.duration_as_text, s.extra, s.stima, s.enabled, s.is_default,
           s.sort, s.daily_cap, s.duration_min, s.duration_max
    from ai_models s
    where s.brand = 'onyx'
      and not exists (
        select 1 from ai_models m
        where m.brand = p_brand and m.model_id = s.model_id and m.kind = s.kind
      )
    returning 1
  )
  select count(*)::integer from copiate;
$$;

-- Nessun permesso alle chiavi pubbliche: la chiama solo il server.
revoke all on function seed_catalogo_modelli(text) from public, anon, authenticated;

-- I brand già nati senza catalogo (gabriel oggi; chiunque altro nel frattempo).
select seed_catalogo_modelli(a.brand)
from accounts a
where not exists (select 1 from ai_models m where m.brand = a.brand);
