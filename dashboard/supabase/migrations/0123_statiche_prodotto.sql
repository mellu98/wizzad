-- «Il prodotto è in mano» decide l'immagine, quindi non può vivere nello
-- stato del browser: riprendere un lotto dopo un refresh lo rimetteva a sì, e
-- metà lotto usciva con un oggetto che l'altra metà non aveva.
-- Stessa regola dei costi: ciò che decide l'output sta in tabella.
alter table studio_static_batches
  add column if not exists prodotto boolean not null default true;
