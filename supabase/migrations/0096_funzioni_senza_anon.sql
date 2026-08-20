-- Le funzioni non si eseguono con la chiave pubblica.
--
-- La regola «anon e authenticated non hanno permessi su niente in public,
-- comprese le default privileges» era stata applicata a tabelle e viste, ma
-- Postgres concede EXECUTE sulle FUNZIONI a PUBLIC per default — e PostgREST
-- le espone come RPC. L'advisor lo ha mostrato: seed_bibbia_brand,
-- brands_da_account, rls_auto_enable erano chiamabili da chiunque con la
-- chiave anon via /rest/v1/rpc, e sono SECURITY DEFINER. Stessa famiglia del
-- buco delle viste (0083): il default che rientra dalla porta di servizio.
--
-- Qui si chiude la terza gamba:
--   1. revoca EXECUTE da PUBLIC/anon/authenticated su OGNI funzione di public;
--   2. grant esplicito a service_role (il server resta l'unica strada);
--   3. default privileges: le funzioni FUTURE nascono senza EXECUTE pubblico;
--   4. search_path fissato sulle funzioni che l'advisor segnala mutabili —
--      una funzione definer con search_path libero esegue ciò che trova.
--
-- I trigger non c'entrano: girano come owner della tabella, non passano da
-- EXECUTE. Le rotte server usano service_role, quindi niente si rompe.
--
-- Rollback: grant execute on all functions in schema public to public;
--           alter default privileges in schema public grant execute on functions to public;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

alter default privileges in schema public revoke execute on functions from public;

-- Il search_path fissato sulle funzioni che l'advisor segnala.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'get_cost','get_applicable_cost_components','rome_date',
        'get_catalog_components','metric_confidence','criticality_penalty',
        'get_cohort_config','get_margin_target','account_members_sync',
        'seed_catalogo_modelli','brands_da_account'
      )
  loop
    execute format('alter function %s set search_path = public', f.sig);
  end loop;
end $$;
