-- ElevenLabs e Higgsfield fra i connettori ammessi.
--
-- Il CHECK originale elencava solo shopify/meta/widrop/claude/kie: la card
-- ElevenLabs esisteva in interfaccia, ma nessuna riga poteva essere scritta.
-- L'UPDATE su zero righe non è un errore per Postgres, quindi la UI diceva
-- «Salvato» e il database restava vuoto — e la verifica, onestamente,
-- rispondeva «API key mancante».
--
-- Rollback: ricreare il constraint con la lista precedente.

alter table integration_settings drop constraint integration_settings_connector_check;
alter table integration_settings add constraint integration_settings_connector_check
  check (connector = any (array['shopify','meta','widrop','claude','kie','elevenlabs','higgsfield']));
