-- Il delivery, letto: dove sta ogni studente, e quanto matura ogni coach.
--
-- Niente di calcolato finisce in tabella. Sono le stesse due regole del P&L,
-- e valgono qui per la stessa ragione: un avanzamento scritto è vero finché
-- nessuno sposta una call, un compenso scritto è vero finché nessuno
-- rinegozia un contratto.

-- ── Dove sta ogni studente lungo il percorso ────────────────────────────
--
-- «A che punto è» non è una colonna da aggiornare a mano: è l'ultima call
-- fatta. Il ritardo si misura sulle settimane previste dalla tappa contro le
-- settimane davvero passate dall'inizio — ed è il numero che dice quali
-- percorsi si stanno allungando di una settimana alla volta.
create or replace view v_del_studente_stato as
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
  -- positivo = in ritardo di N settimane sul percorso
  case when s.iniziato_il is null or ultima.settimana_a is null then null
       else floor((current_date - s.iniziato_il) / 7.0)::int - ultima.settimana_a end as ritardo_settimane,
  coalesce(fatte.n, 0)                as call_fatte,
  coalesce(saltate.n, 0)              as call_saltate,
  prossima.quando                     as prossima_call,
  prossima.tappa_nome                 as prossima_tappa,
  -- giorni dall'ultimo contatto: sopra i 14 un percorso è fermo, e chi è
  -- fermo non lo dice quasi mai da solo
  case when ultima.quando is null then null
       else (current_date - ultima.quando::date) end as giorni_da_ultima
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

-- ── Quanto matura un coach, mese per mese ───────────────────────────────
--
-- Il contratto in vigore è quello che copre il PRIMO giorno del mese: un
-- contratto cambiato a metà mese vale dal mese dopo, ed è dichiarato qui
-- invece di essere una sorpresa in busta.
--
-- Ogni voce resta separata — fisso, call, studenti, gate, completamenti —
-- perché un totale solo non si contesta: si accetta o si litiga.
create or replace view v_del_compenso_mese as
with mesi as (
  select distinct k.brand, k.coach_id, date_trunc('month', k.quando at time zone 'Europe/Rome')::date as mese
  from del_call k where k.coach_id is not null and k.stato = 'fatta'
  union
  select p.brand, p.coach_id, date_trunc('month', p.mese)::date from del_pagamenti p
),
contratto as (
  select m.brand, m.coach_id, m.mese,
         (select c.id from del_contratti c
           where c.coach_id = m.coach_id and c.valid_from <= m.mese
             and (c.valid_to is null or c.valid_to >= m.mese)
           order by c.valid_from desc limit 1) as contratto_id
  from mesi m
)
select
  m.brand,
  m.coach_id,
  co.nome                                   as coach,
  m.mese,
  ct.id                                     as contratto_id,
  coalesce(ct.fisso_mensile, 0)             as fisso,
  coalesce(fatte.n, 0)                      as call_fatte,
  coalesce(fatte.n, 0) * coalesce(ct.per_call, 0)              as da_call,
  coalesce(seguiti.n, 0)                    as studenti_seguiti,
  coalesce(seguiti.n, 0) * coalesce(ct.per_studente_mese, 0)   as da_studenti,
  coalesce(gate.n, 0)                       as gate_passate,
  coalesce(gate.n, 0) * coalesce(ct.bonus_gate, 0)             as da_gate,
  coalesce(finiti.n, 0)                     as completamenti,
  coalesce(finiti.n, 0) * coalesce(ct.bonus_completamento, 0)  as da_completamenti,
  coalesce(ct.fisso_mensile, 0)
    + coalesce(fatte.n, 0)   * coalesce(ct.per_call, 0)
    + coalesce(seguiti.n, 0) * coalesce(ct.per_studente_mese, 0)
    + coalesce(gate.n, 0)    * coalesce(ct.bonus_gate, 0)
    + coalesce(finiti.n, 0)  * coalesce(ct.bonus_completamento, 0)  as dovuto,
  coalesce(pag.tot, 0)                      as pagato,
  coalesce(ct.fisso_mensile, 0)
    + coalesce(fatte.n, 0)   * coalesce(ct.per_call, 0)
    + coalesce(seguiti.n, 0) * coalesce(ct.per_studente_mese, 0)
    + coalesce(gate.n, 0)    * coalesce(ct.bonus_gate, 0)
    + coalesce(finiti.n, 0)  * coalesce(ct.bonus_completamento, 0)
    - coalesce(pag.tot, 0)                  as residuo,
  -- Senza contratto in vigore il dovuto NON è zero: è ignoto. Sommare zero
  -- direbbe «non ti devo niente», che è una risposta diversa da «non so».
  (ct.id is null)                           as contratto_mancante
from contratto m
join del_coach co on co.id = m.coach_id
left join del_contratti ct on ct.id = m.contratto_id
left join lateral (
  select count(*)::int as n from del_call k
  where k.coach_id = m.coach_id and k.stato = 'fatta'
    and date_trunc('month', k.quando at time zone 'Europe/Rome')::date = m.mese
) fatte on true
left join lateral (
  select count(distinct k.studente_id)::int as n from del_call k
  where k.coach_id = m.coach_id and k.stato = 'fatta'
    and date_trunc('month', k.quando at time zone 'Europe/Rome')::date = m.mese
) seguiti on true
left join lateral (
  select count(*)::int as n from del_call k
  where k.coach_id = m.coach_id and k.stato = 'fatta' and k.gate_esito = 'passata'
    and date_trunc('month', k.quando at time zone 'Europe/Rome')::date = m.mese
) gate on true
left join lateral (
  select count(*)::int as n from del_studenti s
  where s.coach_id = m.coach_id and s.stato = 'finito'
    and date_trunc('month', s.scade_il)::date = m.mese
) finiti on true
left join lateral (
  select sum(p.importo) as tot from del_pagamenti p
  where p.coach_id = m.coach_id and date_trunc('month', p.mese)::date = m.mese
) pag on true;

-- ── Copertura del manuale ───────────────────────────────────────────────
--
-- Quali tappe hanno una procedura scritta e quante call reali le hanno
-- toccate. È il numero che dice dove il manuale è ricostruito da accenni
-- sparsi invece che da call vere — cioè dove è più probabile che sbagli.
create or replace view v_del_copertura as
select
  t.brand, t.id as tappa_id, t.codice, t.nome, t.fase, t.tipo, t.maturita,
  (t.pagina_id is not null)                as ha_procedura,
  coalesce(c.n, 0)                         as call_registrate,
  coalesce(tr.n, 0)                        as trascrizioni,
  coalesce(tpl.n, 0)                       as template
from del_tappe t
left join lateral (select count(*)::int as n from del_call c where c.tappa_id = t.id and c.stato = 'fatta') c on true
left join lateral (
  select count(*)::int as n from del_trascrizioni x
  join del_call k on k.id = x.call_id where k.tappa_id = t.id
) tr on true
left join lateral (
  select count(*)::int as n from kb_template p where p.pagina_id = t.pagina_id
) tpl on true;

-- ── Chi ha guardato cosa, e per quanto ──────────────────────────────────
create or replace view v_kb_attivita as
select
  v.brand,
  v.email,
  s.nome                              as spazio,
  v.spazio_id,
  count(*)::int                       as visite,
  count(distinct v.pagina_id)::int    as pagine_viste,
  sum(v.secondi)::int                 as secondi,
  max(v.ultimo_il)                    as ultima_volta
from kb_visite v
join kb_spazi s on s.id = v.spazio_id
group by v.brand, v.email, s.nome, v.spazio_id;

alter view v_del_studente_stato set (security_invoker = on);
alter view v_del_compenso_mese  set (security_invoker = on);
alter view v_del_copertura      set (security_invoker = on);
alter view v_kb_attivita        set (security_invoker = on);
revoke all on v_del_studente_stato, v_del_compenso_mese, v_del_copertura, v_kb_attivita
         from anon, authenticated;

-- Rollback:
--   drop view v_kb_attivita, v_del_copertura, v_del_compenso_mese, v_del_studente_stato;
