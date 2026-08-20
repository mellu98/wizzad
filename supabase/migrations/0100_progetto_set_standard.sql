-- Il set standard di un progetto: una foto, e tutte le clip la seguono.
--
-- In un'ad a più clip girata «nello stesso posto» — un podcast, un'intervista,
-- una serie di risposte a camera — la continuità non è un dettaglio estetico:
-- se il maglione cambia colore fra la clip 2 e la 3, l'ad è da rifare. E ogni
-- generazione è a sé: il modello non ricorda com'era vestito prima, quindi
-- «lo stesso di prima» non significa niente. L'unica cosa che tiene è
-- ri-allegare LA STESSA immagine a ogni generazione.
--
-- Le foto dell'avatar tengono il VOLTO; il luogo tiene la stanza. Restava
-- fuori tutto il resto: vestiti, capelli, luce, posizione della camera. Questo
-- è il fotogramma che li fissa — si sceglie una volta, all'inizio, e da lì in
-- poi entra come riferimento in ogni immagine del progetto.
--
-- `set_nota` è la descrizione a parole (outfit, ambiente, luce): serve al
-- prompt, perché un'immagine allegata senza una frase che dica cosa guardarci
-- viene fusa col resto invece che copiata.
--
-- Rollback: alter table studio_projects drop column set_url, drop column set_nota;

alter table studio_projects add column if not exists set_url text;
alter table studio_projects add column if not exists set_nota text;
