-- I percorsi: un cliente mentorship e un cliente done-for-you non fanno le
-- stesse call.
--
-- Finora `del_tappe` era una lista sola per brand, e quindi la mappa del DTC
-- a dodici call veniva mostrata anche a chi ha comprato un Brand Ready — dove
-- il lavoro lo facciamo noi e le tappe sono altre. Il coach apriva la scheda
-- e leggeva «prossima: (2) Revisione prodotti» su un cliente che non deve
-- fare nessuna revisione prodotti.
--
-- Il vocabolario esiste già ed è `del_pacchetti.linea` (mentorship, agency,
-- done4you): non se ne inventa un secondo. Questa tabella gli dà un nome
-- leggibile e una nota, e `del_tappe.percorso` ci si aggancia.
--
-- Le tappe che ci sono oggi sono la mappa del DTC su prodotto fisico, cioè
-- `mentorship`: è il default, e nessuna riga cambia significato.

create table if not exists del_percorsi (
  id bigserial primary key,
  brand text not null references brands(id) on delete cascade,
  -- lo stesso codice di del_pacchetti.linea
  codice text not null,
  nome text not null,
  nota text,
  ordine int not null default 0,
  creato_il timestamptz not null default now(),
  unique (brand, codice)
);

alter table del_percorsi enable row level security;
revoke all on del_percorsi from anon, authenticated;

alter table del_tappe add column if not exists percorso text not null default 'mentorship';
create index if not exists del_tappe_percorso on del_tappe (brand, percorso, ordine);

-- Il vincolo di unicità del codice tappa, se esiste, va per percorso: la
-- tappa «0» del mentorship e la «0» del done4you sono due cose diverse.
drop index if exists del_tappe_brand_codice;
create unique index if not exists del_tappe_brand_percorso_codice
  on del_tappe (brand, percorso, codice);

insert into del_percorsi (brand, codice, nome, nota, ordine)
select distinct p.brand, p.linea,
  case p.linea
    when 'mentorship' then 'Mentorship · DTC prodotto fisico'
    when 'done4you'   then 'Done for you · lo costruiamo noi'
    when 'agency'     then 'Agency · scala su quello che c''è già'
    else initcap(p.linea)
  end,
  case p.linea
    when 'mentorship' then 'Le dodici call del percorso DTC: dalla ricerca prodotto al lancio.'
    else 'La mappa di questo percorso non è ancora stata scritta: le tappe si aggiungono qui.'
  end,
  case p.linea when 'mentorship' then 0 when 'done4you' then 1 else 2 end
from del_pacchetti p
where p.linea is not null
on conflict (brand, codice) do nothing;
