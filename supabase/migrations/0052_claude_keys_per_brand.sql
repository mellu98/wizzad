-- claude_keys per-brand: sono chiavi API, il tenant non le condivide.
alter table claude_keys add column if not exists brand text not null default 'onyx';
