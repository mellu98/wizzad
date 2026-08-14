-- Le viste erano una porta aperta sul database, e le tabelle no.
--
-- Trovato con una prova, non con un ragionamento: con la chiave `anon` — che
-- è pubblica per costruzione, Supabase la fa apposta per metterla nei browser —
-- una lettura su `orders` tornava `[]` (RLS attiva, nessuna policy: negato),
-- ma una lettura su `v_monthly_pnl` tornava il P&L di giugno riga per riga.
-- Da `v_admin_account` usciva l'elenco di tutti i clienti.
--
-- Il motivo è che una vista, per difetto, viene eseguita con i diritti di CHI
-- L'HA CREATA (`postgres`), non di chi la interroga. La RLS sulle tabelle
-- sottostanti non viene nemmeno guardata. Attivare la RLS ovunque sembrava
-- aver chiuso il problema, e invece l'aveva chiuso solo per metà.
--
-- Due rimedi, e servono entrambi:
--
--   1. **si revocano i permessi** a `anon` e `authenticated`. Questa
--      applicazione non li usa: ogni lettura passa dal server con la service
--      role. Nessuna funzione perde niente;
--   2. **si accende `security_invoker`** su ogni vista. Così, se un domani un
--      permesso torna per sbaglio, la vista applica comunque la RLS di chi
--      chiama invece di aggirarla.
--
-- E si tolgono anche i permessi di default: senza, la PROSSIMA vista creata
-- nascerebbe di nuovo leggibile, e questo lavoro varrebbe fino al prossimo
-- `create view`.
--
-- La `service_role` non è toccata: ha BYPASSRLS, e continua a leggere tutto —
-- che è esattamente ciò che serve al server.
--
-- Rollback (sconsigliato):
--   grant select on all tables in schema public to anon, authenticated;

-- 1. Le viste applicano la RLS di chi interroga.
do $$
declare v record;
begin
  for v in
    select c.relname
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'v'
  loop
    execute format('alter view public.%I set (security_invoker = on)', v.relname);
  end loop;
end $$;

-- 2. Via i permessi ai due ruoli pubblici, su tutto: tabelle, viste, sequenze.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;

-- 3. E anche su quello che verrà creato dopo.
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- `usage` sullo schema resta: toglierlo fa fallire il login, perché GoTrue
-- verifica la password passando da qui. È l'unica cosa che i due ruoli
-- devono ancora poter fare.
grant usage on schema public to anon, authenticated;
