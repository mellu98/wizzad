-- Il maturato di un coach, e a che punto è verso il Livello 2.
--
-- Niente di calcolato finisce in tabella: le due viste rifanno il conto ogni
-- volta dalle azioni registrate e dal contratto in vigore quel mese. È la
-- stessa regola del P&L, e qui vale il doppio — sono soldi di una persona.
--
-- La regola più facile da sbagliare sta nel primo `lateral`: le ore su un
-- cliente che ha una fee di Pack NON si pagano a ora. Il contratto lo dice
-- («non cumulabile con il compenso orario per le medesime ore»), e sbagliarla
-- significa pagare due volte lo stesso lavoro. Le ore dentro la fee restano
-- contate a parte e dichiarate: sapere quante sono è come si scopre se una
-- fee è tarata bene.

create or replace view v_del_compenso_mese as
with mesi as (
  select distinct k.brand, k.coach_id,
         date_trunc('month', k.quando at time zone 'Europe/Rome')::date as mese
  from del_call k where k.coach_id is not null and k.stato = 'fatta'
  union
  select a.brand, a.coach_id, date_trunc('month', a.assegnato_il)::date from del_assegnazioni a
  union
  select a.brand, a.coach_id, date_trunc('month', a.final_review_il)::date
  from del_assegnazioni a where a.final_review_il is not null
  union
  select b.brand, b.coach_id, date_trunc('month', b.maturato_il)::date from del_bonus b
  union
  select p.brand, p.coach_id, date_trunc('month', p.mese)::date from del_pagamenti p
),
ctr as (
  select m.brand, m.coach_id, m.mese,
    (select c.id from del_contratti c
      where c.coach_id = m.coach_id and c.valid_from <= m.mese
        and (c.valid_to is null or c.valid_to >= m.mese)
      order by c.valid_from desc limit 1) as contratto_id
  from mesi m
)
select
  m.brand, m.coach_id, co.nome as coach, m.mese,
  ct.id as contratto_id, ct.livello, ct.tariffa_oraria,

  round(coalesce(ore.a_ora, 0) / 60.0, 2)      as ore_a_ora,
  round(coalesce(ore.a_fee, 0) / 60.0, 2)      as ore_dentro_fee,
  round(coalesce(ore.a_ora, 0) / 60.0 * coalesce(ct.tariffa_oraria, 0), 2) as da_ore,

  coalesce(t1.n, 0)                            as clienti_assegnati,
  case when coalesce(ct.livello, 1) >= 2 then coalesce(t1.importo, 0) else 0 end as da_tranche1,

  coalesce(t2.n, 0)                            as percorsi_chiusi,
  case when coalesce(ct.livello, 1) >= 2 then coalesce(t2.importo, 0) else 0 end as da_tranche2,

  coalesce(bn.importo, 0)                      as da_bonus,

  round(
    coalesce(ore.a_ora, 0) / 60.0 * coalesce(ct.tariffa_oraria, 0)
    + case when coalesce(ct.livello, 1) >= 2 then coalesce(t1.importo, 0) + coalesce(t2.importo, 0) else 0 end
    + coalesce(bn.importo, 0), 2)              as dovuto,

  coalesce(pg.tot, 0)                          as pagato,
  round(
    coalesce(ore.a_ora, 0) / 60.0 * coalesce(ct.tariffa_oraria, 0)
    + case when coalesce(ct.livello, 1) >= 2 then coalesce(t1.importo, 0) + coalesce(t2.importo, 0) else 0 end
    + coalesce(bn.importo, 0) - coalesce(pg.tot, 0), 2) as residuo,

  -- Senza contratto in vigore il dovuto non è zero: è ignoto.
  (ct.id is null)                              as contratto_mancante,
  -- Il ciclo di pagamento: tutto il maturato del mese, il 5 del successivo.
  (m.mese + interval '1 month' + interval '4 days')::date as liquidazione,
  -- Le ore vanno rendicontate entro il 30: dopo, si intendono rinunciate.
  (m.mese + interval '1 month' - interval '1 day')::date  as rendiconto_entro
from ctr m
join del_coach co on co.id = m.coach_id
left join del_contratti ct on ct.id = m.contratto_id
left join lateral (
  select
    sum(case when af.id is null then coalesce(k.durata_min, 0) else 0 end) as a_ora,
    sum(case when af.id is not null then coalesce(k.durata_min, 0) else 0 end) as a_fee
  from del_call k
  join del_studenti s on s.id = k.studente_id
  left join del_pacchetti p on p.brand = s.brand and p.codice = s.pacchetto and p.fee_coach is not null
  left join del_assegnazioni af on af.studente_id = s.id and af.coach_id = m.coach_id
       and p.id is not null and af.stato <> 'stornato'
  where k.coach_id = m.coach_id and k.stato = 'fatta'
    and date_trunc('month', k.quando at time zone 'Europe/Rome')::date = m.mese
) ore on true
left join lateral (
  select count(*)::int as n, sum(coalesce(p.fee_coach, 0) * 0.5) as importo
  from del_assegnazioni a
  join del_studenti s on s.id = a.studente_id
  left join del_pacchetti p on p.brand = s.brand and p.codice = s.pacchetto
  where a.coach_id = m.coach_id and a.stato <> 'stornato'
    and date_trunc('month', a.assegnato_il)::date = m.mese
) t1 on true
left join lateral (
  select count(*)::int as n,
    sum(
      case
        when not a.handover_ok then 0
        when a.stato = 'stornato' then 0
        when a.stato = 'interrotto' and coalesce(p.sessioni_previste, 0) > 0
          then coalesce(p.fee_coach, 0) * 0.5
               * least(1.0, a.sessioni_erogate::numeric / p.sessioni_previste)
        else coalesce(p.fee_coach, 0) * 0.5
      end
      + case when a.garanzia_estesa then coalesce(p.fee_coach, 0) * coalesce(ct.garanzia_pct, 50) / 100 else 0 end
    ) as importo
  from del_assegnazioni a
  join del_studenti s on s.id = a.studente_id
  left join del_pacchetti p on p.brand = s.brand and p.codice = s.pacchetto
  where a.coach_id = m.coach_id and a.final_review_il is not null
    and date_trunc('month', a.final_review_il)::date = m.mese
) t2 on true
left join lateral (
  select sum(b.importo) as importo from del_bonus b
  where b.coach_id = m.coach_id and date_trunc('month', b.maturato_il)::date = m.mese
) bn on true
left join lateral (
  select sum(p.importo) as tot from del_pagamenti p
  where p.coach_id = m.coach_id and date_trunc('month', p.mese)::date = m.mese
) pg on true;

-- A che punto è un coach verso il Livello 2.
--
-- Il passaggio non è una decisione: scatta a N call condotte in AUTONOMIA e
-- valutate di livello alto, dal primo giorno del mese successivo. Qui si vede
-- quante ne mancano e da quando scatterebbe.
create or replace view v_del_livello as
select
  c.brand, c.id as coach_id, c.nome,
  coalesce(ct.livello, 1)                       as livello,
  coalesce(ct.soglia_call, 10)                  as soglia_call,
  coalesce(ct.soglia_punteggio, 8)              as soglia_punteggio,
  coalesce(v.valutate, 0)                       as call_valutate,
  coalesce(v.alte, 0)                           as call_alte,
  greatest(0, coalesce(ct.soglia_call, 10) - coalesce(v.alte, 0)) as mancanti,
  v.ultima_alta_il,
  case when coalesce(v.alte, 0) >= coalesce(ct.soglia_call, 10) and coalesce(ct.livello, 1) < 2
       then (date_trunc('month', v.ultima_alta_il) + interval '1 month')::date end as livello2_dal
from del_coach c
left join lateral (
  select c2.id from del_contratti c2
   where c2.coach_id = c.id and c2.valid_from <= current_date
     and (c2.valid_to is null or c2.valid_to >= current_date)
   order by c2.valid_from desc limit 1
) cid on true
left join del_contratti ct on ct.id = cid.id
left join lateral (
  select
    count(*) filter (where k.punti_atteggiamento is not null)::int as valutate,
    count(*) filter (
      where not k.criticita
        and coalesce(k.punti_atteggiamento,0) + coalesce(k.punti_competenza,0)
            + coalesce(k.punti_procedura,0) >= coalesce(ct.soglia_punteggio, 8)
        and k.punti_atteggiamento is not null
    )::int as alte,
    max(k.quando) filter (
      where not k.criticita
        and coalesce(k.punti_atteggiamento,0) + coalesce(k.punti_competenza,0)
            + coalesce(k.punti_procedura,0) >= coalesce(ct.soglia_punteggio, 8)
        and k.punti_atteggiamento is not null
    ) as ultima_alta_il
  from del_call k
  where k.coach_id = c.id and k.stato = 'fatta' and k.autonomia = 'autonoma'
) v on true;

alter view v_del_compenso_mese set (security_invoker = on);
alter view v_del_livello       set (security_invoker = on);
revoke all on v_del_compenso_mese, v_del_livello from anon, authenticated;

-- Rollback: ricreare v_del_compenso_mese nella forma della 0131 e
--           drop view v_del_livello.
