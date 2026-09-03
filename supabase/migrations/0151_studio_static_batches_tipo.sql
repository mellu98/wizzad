-- Le native (copy lungo + una foto) si salvano come lotto di statiche: stessa
-- tabella, stesse righe, un tipo in più. Un secondo sistema per un'ad che è
-- comunque «una immagine con un testo» sarebbe la seconda verità sullo
-- stesso fatto.
--
--   tipo = 'statica'  →  il testo sta DENTRO l'immagine (com'era);
--   tipo = 'nativa'   →  il testo è il copy lungo del post (items.copy) e
--                        l'immagine è una foto senza scritte.
--
-- Rollback: alter table studio_static_batches drop column tipo;
alter table studio_static_batches add column if not exists tipo text not null default 'statica';
alter table studio_static_batches add constraint studio_static_batches_tipo_chk check (tipo in ('statica', 'nativa'));
