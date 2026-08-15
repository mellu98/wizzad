-- Le direttive extra della clip, per scena.
--
-- La regia dice cosa si vede; le direttive dicono COME svilupparla quando la
-- regia da sola non basta: «camera handheld», «ritmo lento», «chiudi col
-- prodotto in primo piano». Sono testo libero che entra nel prompt video in
-- coda alla regia — un campo suo, non un pezzo incollato nella regia, così
-- rigenerare la regia non le cancella.
--
-- Rollback: alter table studio_scenes drop column direttive;

alter table studio_scenes add column if not exists direttive text;
