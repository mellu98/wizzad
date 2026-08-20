-- Il brand non ha un default: dichiararlo è obbligatorio.
--
-- Diciassette tabelle operative avevano `brand text not null default 'onyx'`,
-- eredità del tempo in cui il sistema era di un cliente solo. Oggi i tenant
-- sono sette, e quel default è una trappola silenziosa: un INSERT che
-- dimentica la colonna non fallisce — scrive il lavoro di un cliente dentro
-- ONYX, e nessuno se ne accorge finché non lo cerca dove non c'è.
--
-- È la stessa correzione già fatta per `mcp_keys.brand` (migration 0090), e
-- la stessa filosofia dell'indice unico su `credit_ledger.spend_id`: la
-- garanzia sta nel database, così vale per qualunque strada scriva — la
-- rotta, uno script, un webhook, il codice scritto domani.
--
-- Verificato prima di applicare: nessun INSERT del codice si affida al
-- default (audit-tenant a zero, più un controllo mirato sugli insert di
-- queste tabelle che risolve anche le righe costruite in una variabile).
-- Da qui in avanti un insert distratto riceve un errore invece di sporcare
-- il tenant sbagliato.
--
-- Rollback: alter table <t> alter column brand set default 'onyx';

alter table agent_runs            alter column brand drop default;
alter table ai_models             alter column brand drop default;
alter table ai_spend              alter column brand drop default;
alter table bibbia_proposals      alter column brand drop default;
alter table claude_keys           alter column brand drop default;
alter table integration_settings  alter column brand drop default;
alter table meta_entities         alter column brand drop default;
alter table meta_insights_daily   alter column brand drop default;
alter table studio_assets         alter column brand drop default;
alter table studio_avatars        alter column brand drop default;
alter table studio_jobs           alter column brand drop default;
alter table studio_projects       alter column brand drop default;
alter table studio_scenes         alter column brand drop default;
alter table tool_runs             alter column brand drop default;
alter table trackem_attribution   alter column brand drop default;
alter table trackem_events        alter column brand drop default;
alter table trackem_sessions      alter column brand drop default;
alter table trackem_visitors      alter column brand drop default;
alter table widrop_order_map      alter column brand drop default;
