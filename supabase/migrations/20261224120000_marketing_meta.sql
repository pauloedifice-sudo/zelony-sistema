-- Marketing > Campanhas: guarda por alguns minutos o que veio da Meta, porque
-- o acesso de leitura tem limite baixo de consultas. Só números de anúncio,
-- nada de pessoa. O token fica no secret META_ACCESS_TOKEN, nunca no banco.
begin;

create table if not exists public.crm_meta_cache (
  chave text primary key,
  dados jsonb not null,
  em timestamptz not null default now()
);
alter table public.crm_meta_cache enable row level security;
revoke all on public.crm_meta_cache from anon, authenticated;

commit;
