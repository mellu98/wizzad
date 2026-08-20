-- Ogni statica del lotto porta il SUO angolo.
--
-- Un lotto moltiplicava riferimenti × lingue × varianti, ma l'angolo era uno
-- solo per tutto il lotto: venti immagini che dicono la stessa cosa in modi
-- appena diversi. Testare vuol dire il contrario — la stessa struttura che
-- funziona, attaccata da leve DIVERSE (il partner che non dorme, il collega
-- che lo nota, i soldi buttati in rimedi che non funzionano). È l'angolo a
-- fare la differenza fra un test e venti copie.
--
-- La colonna sta sull'ITEM e non sul lotto perché è ciò che distingue una
-- riga dall'altra, come la lingua: due righe dello stesso riferimento, stessa
-- lingua, angoli diversi.
--
-- `angoli` sul lotto tiene l'elenco proposto, così la pagina lo mostra senza
-- ricalcolarlo e si sa cosa si sta testando.
--
-- Rollback:
--   alter table studio_static_items drop column angolo;
--   alter table studio_static_batches drop column angoli;

alter table studio_static_items   add column if not exists angolo text;
alter table studio_static_batches add column if not exists angoli jsonb;
