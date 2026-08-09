-- Fondamenta multi-tenant (applicata anche via MCP: accounts_multitenant).
--
-- Il tenant È il brand: ogni tabella operativa ha già la colonna. Qui nasce
-- l'anagrafica degli account (piano, stato, prezzo) e dei membri, col ruolo
-- superadmin che vede tutti i tenant. L'autenticazione per-utente arriverà
-- con Supabase Auth + RLS per brand (docs/multi-tenant-spec.md): queste
-- tabelle sono il punto d'appoggio, non il sistema completo.
--
-- Rollback: drop table account_members; drop table accounts;

create table if not exists accounts (
  id bigint generated always as identity primary key,
  brand text not null unique,
  name text not null,
  plan text not null default 'trial' check (plan in ('trial','starter','pro','enterprise')),
  status text not null default 'active' check (status in ('active','paused','cancelled')),
  monthly_price numeric not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists account_members (
  id bigint generated always as identity primary key,
  account_id bigint not null references accounts(id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('owner','member','superadmin')),
  created_at timestamptz not null default now(),
  unique (account_id, email)
);

alter table accounts enable row level security;
alter table account_members enable row level security;

insert into accounts (brand, name, plan, status, monthly_price, notes)
values ('onyx', 'ONYX · Anti-russamento', 'pro', 'active', 0, 'account fondatore')
on conflict (brand) do nothing;
