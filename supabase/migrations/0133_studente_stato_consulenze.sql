-- La vista dello studente espone quello che l'interfaccia legge davvero.
--
-- `consulenze_acquistate` e `stadio` esistevano in tabella (migration 0132) e
-- la pagina li leggeva dalla VISTA, che non li aveva. È la famiglia di errori
-- che `scripts/audit-colonne.py` esiste per trovare: una `.select()` su una
-- colonna che non c'è non esplode — torna `undefined`, e l'interfaccia mente
-- invece di rompersi.
--
-- Va ricreata con `drop` e non con `create or replace`: Postgres non lascia
-- cambiare il nome di una colonna esistente di una vista, e le colonne nuove
-- in mezzo lo farebbero. Per questo stanno IN FONDO all'elenco.

drop view if exists v_del_studente_stato;
create view v_del_studente_stato as
select
  s.brand,
  s.id                                as studente_id,
  s.nome,
  s.stato,
  s.profilo,
  s.pacchetto,
  s.coach_id,
  c.nome                              as coach,
  s.iniziato_il,
  s.scade_il,
  ultima.tappa_codice                 as ultima_tappa,
  ultima.tappa_nome                   as ultima_tappa_nome,
  ultima.quando                       as ultima_call,
  ultima.settimana_a                  as settimana_prevista,
  case when s.iniziato_il is null then null
       else floor((current_date - s.iniziato_il) / 7.0)::int end as settimana_reale,
  case when s.iniziato_il is null or ultima.settimana_a is null then null
       else floor((current_date - s.iniziato_il) / 7.0)::int - ultima.settimana_a end as ritardo_settimane,
  coalesce(fatte.n, 0)                as call_fatte,
  coalesce(saltate.n, 0)              as call_saltate,
  prossima.quando                     as prossima_call,
  prossima.tappa_nome                 as prossima_tappa,
  case when ultima.quando is null then null
       else (current_date - ultima.quando::date) end as giorni_da_ultima,
  s.consulenze_acquistate,
  s.stadio,
  s.email,
  s.whatsapp
from del_studenti s
left join del_coach c on c.id = s.coach_id
left join lateral (
  select t.codice as tappa_codice, t.nome as tappa_nome, t.settimana_a, k.quando
  from del_call k left join del_tappe t on t.id = k.tappa_id
  where k.studente_id = s.id and k.stato = 'fatta'
  order by k.quando desc limit 1
) ultima on true
left join lateral (
  select t.nome as tappa_nome, k.quando
  from del_call k left join del_tappe t on t.id = k.tappa_id
  where k.studente_id = s.id and k.stato = 'programmata' and k.quando >= now()
  order by k.quando asc limit 1
) prossima on true
left join lateral (
  select count(*)::int as n from del_call k where k.studente_id = s.id and k.stato = 'fatta'
) fatte on true
left join lateral (
  select count(*)::int as n from del_call k where k.studente_id = s.id and k.stato = 'saltata'
) saltate on true;

alter view v_del_studente_stato set (security_invoker = on);
revoke all on v_del_studente_stato from anon, authenticated;

-- Rollback: ricreare la vista senza le quattro colonne in fondo (0131).
