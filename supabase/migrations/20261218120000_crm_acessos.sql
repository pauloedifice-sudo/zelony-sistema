-- CRM (em construção)
-- Gestão de leads e relatórios da Meta dentro do Zelony.
--
-- Enquanto o César não liberar, o módulo é PRIVADO: só os usuários listados
-- em crm_acessos (por id do usuário, NÃO por perfil) enxergam o menu e
-- conseguem qualquer dado. Ser Diretor ou Dono não basta.
--
-- Segurança: igual às Finanças pessoais. Toda tabela crm_* fica com RLS ligado
-- e SEM política, e sem permissão para anon/authenticated. Nenhum navegador lê
-- ou grava direto; todo acesso passa pela Edge Function usuario-self-service
-- (actions crm_*), que confere o id do usuário em crm_acessos.
--
-- Depois de rodar este arquivo, libere só o César (conferir o id antes):
--   insert into public.crm_acessos (usuario_id) values (<id do César>)
--   on conflict do nothing;

create table if not exists public.crm_acessos (
  usuario_id bigint primary key references public.usuarios(id) on delete cascade,
  criado_em timestamptz not null default now()
);

alter table public.crm_acessos enable row level security;
revoke all on public.crm_acessos from anon, authenticated;
