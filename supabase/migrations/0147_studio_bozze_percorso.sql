-- La bozza di un percorso guidato: il punto in cui si era arrivati.
--
-- Fino a qui lo stato del percorso (protagonisti, set, look, inquadrature,
-- formato, modo) viveva solo nello stato React: chiudere la scheda a metà
-- strada buttava tutto — e il set e le inquadrature erano GIÀ PAGATI. Ora il
-- percorso può salvarsi come progetto in `draft` con dentro il suo stato, e
-- riprendere da lì. Compare sotto «Le tue ads» come bozza, con il bottone
-- che riporta esattamente al passo lasciato.
alter table studio_projects
  add column if not exists bozza jsonb,
  -- quale percorso l'ha lasciata: è l'indirizzo da cui si riprende
  add column if not exists bozza_percorso text
    check (bozza_percorso is null or bozza_percorso in ('podcast','autority','voiceover'));

create index if not exists studio_projects_bozza_idx
  on studio_projects (brand, bozza_percorso) where bozza is not null;

-- Rollback:
--   drop index if exists studio_projects_bozza_idx;
--   alter table studio_projects drop column if exists bozza, drop column if exists bozza_percorso;
