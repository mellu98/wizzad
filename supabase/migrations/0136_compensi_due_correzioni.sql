-- Due correzioni al maturato, trovate seminando dati veri e non ragionando.
--
-- 1. **Le ore erano escluse come «dentro la fee» anche al Livello 1**, dove
--    la fee per Pack NON esiste: il contratto la prevede solo dal Livello 2.
--    Risultato: un coach in affiancamento appariva pagato zero. Sotto il
--    Livello 2 non c'è niente con cui non cumulare, e tutte le ore si pagano
--    a ora.
--
-- 2. **Un contratto che parte a metà mese lasciava quel mese «ignoto»**: la
--    regola guardava solo il primo giorno del mese. Un contratto firmato il
--    18 luglio copre il resto di luglio — ed è proprio il mese in cui uno
--    comincia, cioè quello che non deve sparire. Fra due contratti che si
--    sovrappongono nel mese vince il più recente: è quello in vigore alla
--    fine, cioè quando si fattura.
--
-- Il corpo è identico alla 0135 tranne il `ctr` (finestra sul mese intero) e
-- il join `af` (la condizione sul livello).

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
      where c.coach_id = m.coach_id
        and c.valid_from <= (m.mese + interval '1 month' - interval '1 day')::date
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

  (ct.id is null)                              as contratto_mancante,
  (m.mese + interval '1 month' + interval '4 days')::date as liquidazione,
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
       and p.id is not null and af.stato <> 'stornato' and coalesce(ct.livello, 1) >= 2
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

alter view v_del_compenso_mese set (security_invoker = on);
revoke all on v_del_compenso_mese from anon, authenticated;

-- Rollback: ricreare la vista com'era nella 0135.
