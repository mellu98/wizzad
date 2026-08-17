-- Il limite di lunghezza del prompt, per modello.
--
-- Nasce da un errore vero: KIE rifiuta i prompt video oltre 2500 caratteri con
-- «The length of 'prompt' must not exceed 2500 characters», e il rifiuto arriva
-- PRIMA che il job esista — la prenotazione viene rilasciata e non resta
-- nessuna riga in `studio_jobs`. Risultato: nessun errore visibile in pagina,
-- la scena resta in bozza, e sembra che il sistema si sia bloccato. L'unica
-- traccia era la nota su `ai_spend` in stato `released`, che nessuno guarda.
--
-- Il limite sta in tabella e non nel codice, per la stessa ragione dei costi in
-- `cost_rules` e dei prezzi in `billing_plans`: cambia quando lo cambia il
-- provider, e non deve essere un deploy.
--
-- null = nessun limite dichiarato per quel modello.
--
-- Applicazione: già applicata via MCP (apply_migration).
-- Rollback:
--   alter table ai_models drop column prompt_max;
alter table ai_models add column if not exists prompt_max integer;

comment on column ai_models.prompt_max is
  'Caratteri massimi accettati nel prompt da questo modello. null = nessun limite noto.';

-- I modelli video di KIE: 2500 caratteri, preso dal messaggio d'errore del
-- provider e non da una stima.
update ai_models set prompt_max = 2500
where provider = 'kie' and kind = 'video' and prompt_max is null;
