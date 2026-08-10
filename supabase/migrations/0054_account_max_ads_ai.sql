-- Secondo tenant: Max Schipilliti (infobusiness), piano «ads_ai».
--
-- Il piano ads_ai è Studio + Bibbia + AI e basta: niente Track'em, niente
-- COD, niente P&L. La nav si filtra sul piano dell'account attivo; i dati
-- erano già separati per brand, qui nasce l'account e il suo corredo:
--   - la Bibbia con la stessa struttura di ONYX ma vuota, tutta su di lui;
--   - il budget AI a zero (fermo finché non si decide di partire);
--   - i connettori AI copiati da ONYX (stesse chiavi, ambiente unico di test).
--
-- Rollback:
--   delete from integration_settings where brand='max';
--   delete from bibbia_sections where brand='max';
--   delete from ai_budget where brand='max';
--   delete from accounts where brand='max';
--   alter table accounts drop constraint accounts_plan_check;
--   alter table accounts add constraint accounts_plan_check
--     check (plan in ('trial','starter','pro','enterprise'));

alter table accounts drop constraint if exists accounts_plan_check;
alter table accounts add constraint accounts_plan_check
  check (plan in ('trial','starter','pro','enterprise','ads_ai'));

-- bibbia_sections.brand punta a brands(id): il brand nasce prima lì.
insert into brands (id, name) values ('max', 'Max Schipilliti · Infobusiness')
on conflict (id) do nothing;

insert into accounts (brand, name, plan, status, monthly_price, notes)
values ('max', 'Max Schipilliti · Infobusiness', 'ads_ai', 'active', 0,
        'piano solo Studio/AI: niente tracking, niente commerce')
on conflict (brand) do nothing;

insert into ai_budget (brand, daily_cap, autonomous, note)
values ('max', 0, false, 'tetto a zero finché non si parte')
on conflict (brand) do nothing;

-- La Bibbia di Max: stessa struttura, contenuto da scrivere su di lui.
insert into bibbia_sections (brand, section_group, path, title, hint, locked, content)
select 'max', s.section_group, s.path, s.title, s.hint, s.locked, ''
from bibbia_sections s
where s.brand = 'onyx'
  and not exists (select 1 from bibbia_sections m where m.brand = 'max' and m.path = s.path);

-- Il catalogo motori è per-brand: senza, lo Studio di Max non genera.
-- (applicata anche via MCP: ai_models_for_max)
insert into ai_models (brand, provider, kind, model_id, label, note, ref_field, ref_max, duration_field, duration_as_text, extra, stima, enabled, is_default, sort, daily_cap, duration_min, duration_max)
select 'max', s.provider, s.kind, s.model_id, s.label, s.note, s.ref_field, s.ref_max, s.duration_field, s.duration_as_text, s.extra, s.stima, s.enabled, s.is_default, s.sort, s.daily_cap, s.duration_min, s.duration_max
from ai_models s
where s.brand = 'onyx'
  and not exists (select 1 from ai_models m where m.brand = 'max' and m.model_id = s.model_id and m.kind = s.kind);

-- I connettori AI del piano: stesse chiavi di ONYX (ambiente unico di test).
insert into integration_settings (brand, connector, secrets, config)
select 'max', s.connector, s.secrets, s.config
from integration_settings s
where s.brand = 'onyx' and s.connector in ('kie', 'elevenlabs', 'claude', 'higgsfield')
  and not exists (select 1 from integration_settings m where m.brand = 'max' and m.connector = s.connector);
