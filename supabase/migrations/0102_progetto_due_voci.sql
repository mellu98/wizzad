-- Chi conduce e chi risponde: i due volti di un'intervista.
--
-- Nel formato podcast le persone sono due, e finora il progetto ne conosceva
-- una sola: l'avatar del progetto finiva in ogni scena, quindi la stessa
-- faccia faceva la domanda e si rispondeva da sola. Il danno non è solo
-- visivo: senza sapere CHI parla, il copy nasce come un monologo spezzato in
-- due invece che come un'intervista — e una domanda che non apre niente si
-- sente subito.
--
-- `avatar_id` resta chi RISPONDE (l'ospite, il protagonista, quello che
-- vende); `host_avatar_id` è chi CONDUCE. La colonna è nullable perché la
-- stragrande maggioranza degli stili ha una voce sola.
--
-- Rollback: alter table studio_projects drop column host_avatar_id;

alter table studio_projects
  add column if not exists host_avatar_id bigint references studio_avatars(id) on delete set null;
