-- Lo storico di una procedura.
--
-- Le procedure non si scrivono una volta: si correggono leggendo le
-- trascrizioni delle call vere. Il ciclo è «trascrizione → la procedura
-- migliora», quindi lo stesso documento viene reimportato molte volte.
--
-- Senza uno storico, ogni reimport è una cancellazione: il testo precedente
-- sparisce e non si può più rispondere alla domanda che conta davvero —
-- «cosa diceva la procedura il giorno in cui quel coach l'ha eseguita?».
--
-- È la stessa regola già scritta per la Bibbia (bibbia_versions, migration
-- 0086), per la stessa ragione: prima di sostituire contenuto esistente si
-- registra un backup.

create table if not exists kb_pagine_versioni (
  id bigserial primary key,
  brand text not null references brands(id) on delete cascade,
  pagina_id bigint not null references kb_pagine(id) on delete cascade,
  titolo text not null,
  corpo text not null,
  -- Perché è cambiata: «reimport», «modifica a mano», «dalle trascrizioni».
  motivo text,
  scritta_da text,
  creato_il timestamptz not null default now()
);

create index if not exists kb_pagine_versioni_pagina on kb_pagine_versioni (pagina_id, creato_il desc);
create index if not exists kb_pagine_versioni_brand on kb_pagine_versioni (brand, creato_il desc);

alter table kb_pagine_versioni enable row level security;
revoke all on kb_pagine_versioni from anon, authenticated;
