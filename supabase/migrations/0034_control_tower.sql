-- Control Tower — soglie economiche e decisioni sulle ads.
-- Spec: docs/control-tower-spec.md
--
-- Tre tabelle (anagrafica ads, insights giornalieri, obiettivi di margine) e
-- sei view. Nessun valore calcolato finisce in tabella: soglie, CPA e verdetti
-- si ricalcolano sempre, come tutto il resto del P&L.

-- ─────────────────────────────────────────────────────────────
-- Anagrafica delle entità Meta: campagne, gruppi, inserzioni.
-- Serve per sapere COSA è attivo, non solo quanto ha speso.
-- ─────────────────────────────────────────────────────────────
create table if not exists meta_entities (
  id                bigserial primary key,
  brand             text not null default 'onyx',
  entity_id         text not null,
  level             text not null check (level in ('campaign', 'adset', 'ad')),
  name              text,
  status            text,
  effective_status  text,
  parent_id         text,
  campaign_id       text,
  adset_id          text,
  daily_budget      numeric,
  lifetime_budget   numeric,
  objective         text,
  created_time      timestamptz,
  updated_at        timestamptz not null default now(),
  unique (brand, entity_id)
);

create index if not exists meta_entities_level_idx on meta_entities (brand, level);
create index if not exists meta_entities_parent_idx on meta_entities (brand, parent_id);

-- ─────────────────────────────────────────────────────────────
-- Insights giornalieri a livello inserzione. La chiave naturale è
-- (brand, date, ad_id): reingerire lo stesso giorno aggiorna, non duplica.
-- Meta ritocca i dati per ~72h, quindi la reingestione è la norma.
-- ─────────────────────────────────────────────────────────────
create table if not exists meta_insights_daily (
  id              bigserial primary key,
  brand           text not null default 'onyx',
  date            date not null,
  ad_id           text not null,
  adset_id        text,
  campaign_id     text,
  account_id      text,
  impressions     bigint not null default 0,
  reach           bigint not null default 0,
  clicks          bigint not null default 0,
  link_clicks     bigint not null default 0,
  spend           numeric not null default 0,
  frequency       numeric,
  meta_purchases  numeric not null default 0,
  meta_value      numeric not null default 0,
  updated_at      timestamptz not null default now(),
  unique (brand, date, ad_id)
);

create index if not exists meta_insights_date_idx on meta_insights_daily (brand, date desc);
create index if not exists meta_insights_campaign_idx on meta_insights_daily (brand, campaign_id, date desc);
create index if not exists meta_insights_adset_idx on meta_insights_daily (brand, adset_id, date desc);

-- ─────────────────────────────────────────────────────────────
-- Obiettivi. È l'unico posto dove il CEO cambia le regole del gioco.
-- ─────────────────────────────────────────────────────────────
create table if not exists margin_targets (
  brand                   text primary key,
  target_net_margin       numeric not null default 0.25,
  lookback_days           integer not null default 60,
  decision_window_days    integer not null default 7,
  kill_multiple           numeric not null default 2.0,
  min_orders_for_verdict  integer not null default 3,
  updated_at              timestamptz not null default now()
);

insert into margin_targets (brand) values ('onyx') on conflict (brand) do nothing;

-- Config con default garantiti: una tabella vuota non deve far sparire le soglie.
create or replace function get_margin_target(p_brand text)
returns table (
  target_net_margin numeric,
  lookback_days integer,
  decision_window_days integer,
  kill_multiple numeric,
  min_orders_for_verdict integer
)
language sql stable as $$
  select
    coalesce(m.target_net_margin, 0.25),
    coalesce(m.lookback_days, 60),
    coalesce(m.decision_window_days, 7),
    coalesce(m.kill_multiple, 2.0),
    coalesce(m.min_orders_for_verdict, 3)
  from (select 1) x
  left join margin_targets m on m.brand = p_brand;
$$;

-- ─────────────────────────────────────────────────────────────
-- VIEW 1 — economia unitaria per ordine ACQUISITO.
-- L'ordine acquisito è l'unità che un'ad può comprare: la resa della
-- consegna non è una nota a piè di pagina, è dentro questi numeri.
-- ─────────────────────────────────────────────────────────────
create or replace view v_unit_economics as
with marche as (
  select distinct brand from orders where brand is not null
),
cfg as (
  select m.brand, t.* from marche m cross join lateral get_margin_target(m.brand) t
),
agg as (
  select
    c.brand,
    c.target_net_margin,
    c.lookback_days,
    c.decision_window_days,
    c.kill_multiple,
    c.min_orders_for_verdict,
    count(*)                                                as n_acq,
    count(*) filter (where oe.is_terminal)                  as n_terminali,
    count(*) filter (where oe.is_delivered)                 as n_consegnati,
    count(*) filter (where oe.had_giacenza)                 as n_giacenze,
    count(*) filter (where oe.is_returned)                  as n_resi,
    sum(oe.realized_revenue)                                as revenue_realizzata,
    sum(oe.gross_order_value)                               as valore_lordo,
    sum(oe.total_non_ad_cost)                               as costi_non_ads,
    sum(oe.contribution_margin_before_ads)                  as cm_prima_ads,
    sum(oe.cogs)                                            as cogs,
    sum(oe.shipping)                                        as spedizione,
    sum(oe.giacenza)                                        as giacenza,
    sum(oe.reso)                                            as reso,
    sum(oe.fee_cod + oe.fee_payment)                        as fee,
    sum(oe.fulfillment + oe.packaging + oe.riconsegna + oe.other_variable) as altri_variabili,
    round(avg(oe.confidence))                               as confidence
  from cfg c
  join v_order_economics oe
    on oe.brand = c.brand
   and oe.acquisition_date >= current_date - c.lookback_days
  group by 1, 2, 3, 4, 5, 6
),
fissi as (
  -- Cassa: quello che è stato realmente addebitato nella finestra.
  select
    c.brand,
    coalesce((select sum(r.amount) from v_recurring_daily r
               where r.brand = c.brand and r.date >= current_date - c.lookback_days), 0)
  + coalesce((select sum(mc.amount) from manual_costs mc
               where mc.brand = c.brand and mc.date >= current_date - c.lookback_days), 0) as costi_fissi
  from cfg c
)
select
  a.brand,
  a.target_net_margin,
  a.lookback_days,
  a.decision_window_days,
  a.kill_multiple,
  a.min_orders_for_verdict,
  a.n_acq,
  a.n_terminali,
  a.n_consegnati,
  a.n_giacenze,
  a.n_resi,
  case when a.n_terminali > 0 then round(a.n_consegnati::numeric / a.n_terminali, 4) end as delivery_rate,
  case when a.n_acq > 0 then round(a.n_giacenze::numeric / a.n_acq, 4) end               as giacenza_rate,
  a.revenue_realizzata,
  a.valore_lordo,
  a.costi_non_ads,
  a.cm_prima_ads,
  f.costi_fissi,
  -- per ordine acquisito
  round(a.revenue_realizzata / nullif(a.n_acq, 0), 4)  as r_acq,
  round(a.costi_non_ads      / nullif(a.n_acq, 0), 4)  as cvar_acq,
  round(a.cm_prima_ads       / nullif(a.n_acq, 0), 4)  as cm_acq,
  round(a.valore_lordo       / nullif(a.n_acq, 0), 4)  as aov_lordo,
  round(f.costi_fissi        / nullif(a.n_acq, 0), 4)  as cfix_acq,
  -- scomposizione dei costi variabili, per vedere dove se ne vanno
  round(a.cogs             / nullif(a.n_acq, 0), 4) as cogs_acq,
  round(a.spedizione       / nullif(a.n_acq, 0), 4) as spedizione_acq,
  round(a.giacenza         / nullif(a.n_acq, 0), 4) as giacenza_acq,
  round(a.reso             / nullif(a.n_acq, 0), 4) as reso_acq,
  round(a.fee              / nullif(a.n_acq, 0), 4) as fee_acq,
  round(a.altri_variabili  / nullif(a.n_acq, 0), 4) as altri_acq,
  a.confidence,
  (f.costi_fissi = 0) as costi_fissi_mancanti
from agg a
join fissi f on f.brand = a.brand;

-- ─────────────────────────────────────────────────────────────
-- VIEW 2 — le soglie. Due numeri, non uno: il break-even è il muro,
-- il target è l'obiettivo. Fra i due si sopravvive senza crescere.
-- ─────────────────────────────────────────────────────────────
create or replace view v_cpa_target as
select
  u.*,
  s.cpa_breakeven,
  s.cpa_target,
  case when s.cpa_target    > 0 then round(u.aov_lordo / s.cpa_target, 2) end    as roas_target_meta,
  case when s.cpa_breakeven > 0 then round(u.aov_lordo / s.cpa_breakeven, 2) end as roas_breakeven_meta,
  -- margine netto che si otterrebbe al CPA reale della finestra
  case when u.r_acq > 0 then round(
    (u.r_acq - u.cvar_acq - u.cfix_acq - coalesce(sp.cpa_reale, 0)) / u.r_acq, 4) end as margine_netto_attuale,
  sp.spesa_finestra,
  sp.cpa_reale
from v_unit_economics u
cross join lateral (
  select
    round(u.r_acq - u.cvar_acq - u.cfix_acq, 4)                              as cpa_breakeven,
    round(u.r_acq * (1 - u.target_net_margin) - u.cvar_acq - u.cfix_acq, 4)  as cpa_target
) s
left join lateral (
  select
    sum(a.spend)                                              as spesa_finestra,
    round(sum(a.spend) / nullif(u.n_acq, 0), 4)               as cpa_reale
  from ad_spend_daily a
  where a.brand = u.brand and a.date >= current_date - u.lookback_days
) sp on true;

-- ─────────────────────────────────────────────────────────────
-- VIEW 3 — sensibilità: dove conviene davvero lavorare.
-- La proiezione sulla delivery rate è lineare sul fatturato: è
-- un'approssimazione, dichiarata, non una previsione.
-- ─────────────────────────────────────────────────────────────
create or replace view v_cpa_sensitivity as
select
  t.brand,
  d.delta_pt,
  round(t.delivery_rate + d.delta_pt / 100.0, 4)                              as delivery_rate_ipotesi,
  round(t.r_acq * (t.delivery_rate + d.delta_pt / 100.0)
        / nullif(t.delivery_rate, 0), 4)                                      as r_acq_ipotesi,
  round(
    (t.r_acq * (t.delivery_rate + d.delta_pt / 100.0) / nullif(t.delivery_rate, 0))
    * (1 - t.target_net_margin) - t.cvar_acq - t.cfix_acq, 2)                  as cpa_target_ipotesi,
  round(
    (t.r_acq * (t.delivery_rate + d.delta_pt / 100.0) / nullif(t.delivery_rate, 0))
    - t.cvar_acq - t.cfix_acq, 2)                                             as cpa_breakeven_ipotesi
from v_cpa_target t
cross join (values (-10), (-5), (0), (5), (10)) as d(delta_pt)
where t.delivery_rate is not null and t.delivery_rate > 0;

-- ─────────────────────────────────────────────────────────────
-- VIEW 4 — performance giornaliera per inserzione.
-- Qui i tre CPA stanno finalmente uno accanto all'altro.
-- ─────────────────────────────────────────────────────────────
create or replace view v_ads_daily as
with attribuiti as (
  select
    a.brand,
    (a.order_created_at at time zone 'Europe/Rome')::date as giorno,
    a.ad_id,
    count(*)                                        as ordini_reali,
    count(*) filter (where oe.is_delivered)         as consegnati,
    count(*) filter (where oe.is_terminal)          as terminali,
    sum(a.revenue)                                  as valore_ordini,
    sum(coalesce(oe.realized_revenue, 0))           as revenue_realizzata,
    sum(coalesce(oe.total_non_ad_cost, 0))          as costi_non_ads
  from trackem_attribution a
  left join v_order_economics oe on oe.order_id = a.order_id
  where a.ad_id is not null and a.order_created_at is not null
  group by 1, 2, 3
)
select
  i.brand,
  i.date,
  i.ad_id,
  i.adset_id,
  i.campaign_id,
  i.spend,
  i.impressions,
  i.reach,
  i.clicks,
  i.link_clicks,
  i.frequency,
  i.meta_purchases,
  i.meta_value,
  coalesce(t.ordini_reali, 0)        as ordini_reali,
  coalesce(t.consegnati, 0)          as consegnati,
  coalesce(t.terminali, 0)           as terminali,
  coalesce(t.valore_ordini, 0)       as valore_ordini,
  coalesce(t.revenue_realizzata, 0)  as revenue_realizzata,
  coalesce(t.costi_non_ads, 0)       as costi_non_ads,
  case when i.impressions > 0 then round(1000 * i.spend / i.impressions, 2) end            as cpm,
  case when i.impressions > 0 then round(100.0 * i.link_clicks / i.impressions, 3) end     as ctr,
  case when i.link_clicks > 0 then round(i.spend / i.link_clicks, 3) end                   as cpc,
  case when i.meta_purchases > 0 then round(i.spend / i.meta_purchases, 2) end             as cpa_meta,
  case when coalesce(t.ordini_reali, 0) > 0 then round(i.spend / t.ordini_reali, 2) end    as cpa_reale,
  case when coalesce(t.consegnati, 0) > 0 then round(i.spend / t.consegnati, 2) end        as cpa_consegnato,
  case when i.spend > 0 then round(i.meta_value / i.spend, 2) end                          as roas_meta,
  case when i.spend > 0 then round(coalesce(t.valore_ordini, 0) / i.spend, 2) end          as roas_reale,
  case when coalesce(t.terminali, 0) > 0
       then round(t.consegnati::numeric / t.terminali, 4) end                              as delivery_rate_ad,
  case when coalesce(t.ordini_reali, 0) > 0 and i.link_clicks > 0
       then round(100.0 * t.ordini_reali / i.link_clicks, 3) end                           as cvr
from meta_insights_daily i
left join attribuiti t
  on t.brand = i.brand and t.giorno = i.date and t.ad_id = i.ad_id;

-- ─────────────────────────────────────────────────────────────
-- VIEW 5 — la finestra di decisione, con l'anagrafica attaccata.
-- È la riga su cui il motore dei verdetti prende posizione.
-- ─────────────────────────────────────────────────────────────
create or replace view v_ads_window as
with cfg as (
  select distinct u.brand, u.decision_window_days from v_unit_economics u
),
agg as (
  select
    d.brand,
    d.ad_id,
    max(d.adset_id)                as adset_id,
    max(d.campaign_id)             as campaign_id,
    sum(d.spend)                   as spend,
    sum(d.impressions)             as impressions,
    sum(d.reach)                   as reach,
    sum(d.clicks)                  as clicks,
    sum(d.link_clicks)             as link_clicks,
    avg(d.frequency)               as frequency,
    sum(d.meta_purchases)          as meta_purchases,
    sum(d.meta_value)              as meta_value,
    sum(d.ordini_reali)            as ordini_reali,
    sum(d.consegnati)              as consegnati,
    sum(d.terminali)               as terminali,
    sum(d.valore_ordini)           as valore_ordini,
    sum(d.revenue_realizzata)      as revenue_realizzata,
    min(d.date)                    as dal,
    max(d.date)                    as al
  from cfg c
  join v_ads_daily d
    on d.brand = c.brand and d.date >= current_date - c.decision_window_days
  group by 1, 2
)
select
  a.brand,
  a.ad_id,
  a.adset_id,
  a.campaign_id,
  e.name                                    as ad_name,
  e.status,
  e.effective_status,
  ea.name                                   as adset_name,
  ec.name                                   as campaign_name,
  ea.daily_budget                           as adset_daily_budget,
  a.dal, a.al,
  a.spend, a.impressions, a.reach, a.clicks, a.link_clicks,
  round(a.frequency, 2)                     as frequency,
  a.meta_purchases, a.meta_value,
  a.ordini_reali, a.consegnati, a.terminali,
  a.valore_ordini, a.revenue_realizzata,
  case when a.impressions > 0 then round(1000 * a.spend / a.impressions, 2) end        as cpm,
  case when a.impressions > 0 then round(100.0 * a.link_clicks / a.impressions, 3) end as ctr,
  case when a.link_clicks > 0 then round(a.spend / a.link_clicks, 3) end               as cpc,
  case when a.meta_purchases > 0 then round(a.spend / a.meta_purchases, 2) end         as cpa_meta,
  case when a.ordini_reali > 0 then round(a.spend / a.ordini_reali, 2) end             as cpa_reale,
  case when a.consegnati > 0 then round(a.spend / a.consegnati, 2) end                 as cpa_consegnato,
  case when a.spend > 0 then round(a.meta_value / a.spend, 2) end                      as roas_meta,
  case when a.spend > 0 then round(a.valore_ordini / a.spend, 2) end                   as roas_reale,
  case when a.terminali > 0 then round(a.consegnati::numeric / a.terminali, 4) end     as delivery_rate_ad,
  case when a.ordini_reali > 0 and a.link_clicks > 0
       then round(100.0 * a.ordini_reali / a.link_clicks, 3) end                       as cvr
from agg a
left join meta_entities e  on e.brand = a.brand and e.entity_id = a.ad_id
left join meta_entities ea on ea.brand = a.brand and ea.entity_id = a.adset_id
left join meta_entities ec on ec.brand = a.brand and ec.entity_id = a.campaign_id;

-- ─────────────────────────────────────────────────────────────
-- VIEW 6 — il quadro di oggi. Rumoroso per costruzione: va letto
-- come ritmo, non come verità.
-- ─────────────────────────────────────────────────────────────
create or replace view v_today_pace as
select
  t.brand,
  t.cpa_target,
  t.cpa_breakeven,
  coalesce(sp.spesa_oggi, 0)                                    as spesa_oggi,
  coalesce(ord.ordini_oggi, 0)                                  as ordini_oggi,
  case when coalesce(ord.ordini_oggi, 0) > 0
       then round(sp.spesa_oggi / ord.ordini_oggi, 2) end       as cpa_oggi,
  -- quanto si può ancora spendere oggi restando in target
  round(greatest(coalesce(ord.ordini_oggi, 0) * t.cpa_target - coalesce(sp.spesa_oggi, 0), 0), 2)
                                                                as budget_residuo_target,
  round(greatest(coalesce(ord.ordini_oggi, 0) * t.cpa_breakeven - coalesce(sp.spesa_oggi, 0), 0), 2)
                                                                as budget_residuo_breakeven,
  extract(hour from now() at time zone 'Europe/Rome')::int       as ora_corrente
from v_cpa_target t
left join lateral (
  -- ad_spend_daily e alimentata da entrambe le sincronizzazioni Meta: leggendo
  -- solo gli insights per inserzione, il riquadro resterebbe a zero finche non
  -- parte quella nuova.
  select sum(a.spend) as spesa_oggi
  from ad_spend_daily a
  where a.brand = t.brand and a.date = (now() at time zone 'Europe/Rome')::date
) sp on true
left join lateral (
  select count(*) as ordini_oggi
  from orders o
  where o.brand = t.brand
    and (o.created_at at time zone 'Europe/Rome')::date = (now() at time zone 'Europe/Rome')::date
) ord on true;
