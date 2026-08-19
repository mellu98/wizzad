-- Un job non mette lo stesso file DUE VOLTE NELLO STESSO POSTO. La corsa:
-- polling della pagina e callback del collettore concludevano lo stesso job
-- insieme, e il check sullo status letto prima non fermava nessuno dei due —
-- 32 doppioni in libreria (bonificati prima di creare l'indice, coi
-- riferimenti parent/chosen riagganciati al superstite). Il codice ora fa
-- una presa atomica sul job (UPDATE condizionato sullo status); questo
-- indice è la rete per qualunque strada futura.
--
-- Il POSTO fa parte della chiave di proposito: la variante clona le righe
-- delle scene riusate portandosi il meta originale (stesso job, stesso url,
-- progetto DIVERSO) ed è legittima — il doppione è solo quello che atterra
-- identico nello stesso progetto/scena/avatar.
--
-- Rollback: drop index if exists uq_studio_assets_job_posto;
create unique index if not exists uq_studio_assets_job_posto
  on studio_assets (
    brand, url, (meta->>'job_id'),
    coalesce(avatar_id, 0), coalesce(project_id, 0), coalesce(scene_id, 0)
  )
  where meta->>'job_id' is not null;
