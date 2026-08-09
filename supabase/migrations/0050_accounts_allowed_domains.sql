-- L'ancoraggio del tracking allo store: i domini autorizzati di ogni account.
--
-- Con più tenant, il brand di un evento non può essere una stringa che il
-- browser dichiara: il DOMINIO che invia decide il brand. Lista vuota =
-- nessun vincolo (compatibilità single-tenant); appena un dominio è
-- registrato, gli eventi per quel brand arrivano solo da lì.
--
-- Rollback: alter table accounts drop column allowed_domains;

alter table accounts add column if not exists allowed_domains text[] not null default '{}';
