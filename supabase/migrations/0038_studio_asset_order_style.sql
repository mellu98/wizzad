-- Ordine manuale degli asset (i frame si riordinano col drag), stile con cui
-- un asset e stato prodotto e avatar a cui appartiene: serve a sapere da dove
-- viene una cosa venuta bene, e a rifarla.
alter table studio_assets add column if not exists idx integer;
alter table studio_assets add column if not exists style text;
alter table studio_assets add column if not exists avatar_id bigint references studio_avatars(id) on delete set null;

create index if not exists studio_assets_ordine_idx on studio_assets (brand, project_id, kind, idx);

-- Ordine iniziale dei frame gia marcati: per timestamp, che e l'ordine del video.
with numerati as (
  select id, row_number() over (
    partition by brand, project_id, kind
    order by coalesce((meta->>'t')::numeric, 0), id
  ) as n
  from studio_assets where kind = 'frame'
)
update studio_assets a set idx = n.n from numerati n where a.id = n.id and a.idx is null;
