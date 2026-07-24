-- Storico delle esecuzioni dei Tool (catalogo /tools).
-- Ogni run conserva il brief compilato (input) e l'output generato, così il CEO
-- può ritrovare, riusare e confrontare i materiali prodotti.

create table if not exists public.tool_runs (
  id            bigint generated always as identity primary key,
  brand         text not null default 'onyx',
  category      text not null,
  tool_id       text not null,
  tool_name     text not null,
  input         jsonb not null default '{}'::jsonb,
  output        text,
  status        text not null default 'running'
                check (status in ('running', 'done', 'error')),
  error         text,
  model         text,
  input_tokens  integer,
  output_tokens integer,
  cost_eur      numeric,
  used_web      boolean not null default false,
  favorite      boolean not null default false,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz
);

create index if not exists tool_runs_brand_started_idx on public.tool_runs (brand, started_at desc);
create index if not exists tool_runs_tool_idx on public.tool_runs (tool_id, started_at desc);

comment on table public.tool_runs is
  'Esecuzioni dei Tool operativi: brief in input, materiale generato in output, costo e modello usato.';
