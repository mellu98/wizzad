-- Come parla questa ad: le tre modalità, e con che tono.
--
--   `clone` — il testo delle scene diventa parlato con la voce clonata
--     dell'utente. È il caso normale.
--   `reale` — l'utente legge davvero il copione, una volta sola, e il sistema
--     allinea il testo all'audio e taglia sulle scene. Non è un ripiego per
--     quando il clone non convince: è la strada che dà la prosodia vera,
--     perché nessun modello improvvisa l'esitazione giusta.
--   `muto` — nessun parlato: b-roll, o voce montata fuori.
--
-- `voce_preset` è il MODO di parlare (energico, conversazionale, autorevole,
-- confidenziale), non i parametri grezzi: sta sul progetto perché la voce di
-- un'ad dev'essere la stessa in tutte le scene — un tono che cambia a metà si
-- sente come un errore, non come una scelta.
--
-- `voce_reale_url` tiene la registrazione della modalità `reale`, e
-- `voce_reale_parole` i suoi tempi parola per parola: da quelli si tagliano
-- le scene, e riallineare senza ri-trascrivere è gratis.
--
-- Rollback: alter table studio_projects drop column audio_modo, voce_preset,
--           voce_reale_url, voce_reale_parole;

alter table studio_projects
  add column if not exists audio_modo text not null default 'clone'
    check (audio_modo in ('clone','reale','muto')),
  add column if not exists voce_preset text,
  add column if not exists voce_reale_url text,
  add column if not exists voce_reale_parole jsonb;
