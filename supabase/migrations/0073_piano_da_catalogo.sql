-- Il piano di un account si valida contro il CATALOGO, non contro una lista
-- scolpita in un check.
--
-- Il vecchio `accounts_plan_check` elencava i piani per nome: era la lista che
-- `billing_plans` doveva sostituire, rimasta lì per conto suo. Risultato:
-- aggiungere un piano dal superadmin funzionava, assegnarlo esplodeva — due
-- verità sullo stesso concetto, e il check era quella sbagliata.
--
-- La foreign key fa lo stesso lavoro leggendo il catalogo: un piano nuovo è
-- assegnabile appena esiste, e un piano non si può cancellare finché qualcuno
-- lo usa (che è un vincolo giusto: si spegne con `attivo = false`, non si
-- cancella).
--
-- Prima della FK: i piani legacy dei check ('trial', 'starter', 'enterprise')
-- entrano in catalogo spenti e non pubblici, così nessuna riga esistente o
-- storica resta orfana.
--
-- Rollback:
--   alter table accounts drop constraint accounts_plan_fk;
--   alter table accounts add constraint accounts_plan_check
--     check (plan in ('trial','starter','pro','enterprise','ads_ai'));

insert into billing_plans (slug, nome, prezzo_mese, pubblico, attivo, sort)
values
  ('trial',      'Trial (legacy)',      0,   false, false, 900),
  ('starter',    'Starter (legacy)',    0,   false, false, 910),
  ('enterprise', 'Enterprise (legacy)', 0,   false, false, 920)
on conflict (slug) do nothing;

alter table accounts drop constraint if exists accounts_plan_check;
alter table accounts add constraint accounts_plan_fk
  foreign key (plan) references billing_plans(slug);
