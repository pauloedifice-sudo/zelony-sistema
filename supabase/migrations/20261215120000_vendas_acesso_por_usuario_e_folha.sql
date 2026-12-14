-- Etapa 6 do cadastro de equipes: segurança das vendas e folha ligada ao cadastro.
--
-- 1) Vendas: até aqui qualquer pessoa logada conseguia ler e alterar todas as
--    vendas direto no banco; quem escondia era só a tela. Agora o próprio
--    banco decide, pelo número do cadastro de quem está logado:
--      - Dono, Diretor, Financeiro e RH: todas as vendas (como hoje na tela).
--      - Gerente, Capitão e Corretor: só as vendas em que aparecem (corretor,
--        capitão, gerente, diretor ou diretor 2). Em venda antiga ainda sem
--        número, vale o nome escrito, igual à tela.
--      - Lançar e apagar venda: só Dono, Diretor e Financeiro (como na tela).
--    O ranking do Dashboard continua igual para todos: ele passa a vir de uma
--    função que entrega só o necessário para o placar (sem cliente, sem
--    comissão e sem anexos).
-- 2) Folha de pagamento: cada pessoa da folha pode apontar para o cadastro
--    do colaborador (usuario_id). Ligação inicial pelo CPF.
--
-- Desfazer a parte 1 (volta ao acesso aberto de antes), se algo der errado:
--   drop policy if exists vendas_select_por_usuario on public.vendas;
--   drop policy if exists vendas_insert_gestao on public.vendas;
--   drop policy if exists vendas_update_por_usuario on public.vendas;
--   drop policy if exists vendas_delete_gestao on public.vendas;
--   create policy vendas_authenticated_all on public.vendas
--     for all to authenticated using (true) with check (true);

-- ── 1. Quem está logado ────────────────────────────────────────────────────
create or replace function public.zelony_usuario_logado_id()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select u.id
    from public.usuarios u
   where u.auth_user_id = auth.uid()
     and lower(btrim(coalesce(u.status, ''))) <> 'inativo'
   order by u.id
   limit 1
$$;

-- Perfil curto de quem está logado: dono, dir, fin, rh, ger, cap, cor ('' se
-- não achar ou se estiver inativo).
create or replace function public.zelony_usuario_logado_papel()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
           when p like 'dono%' then 'dono'
           when p like 'diretor%' then 'dir'
           when p like 'financeiro%' then 'fin'
           when p = 'rh' or p like 'recursos%' then 'rh'
           when p like 'gerente%' then 'ger'
           when p like 'capit%' then 'cap'
           when p like 'corretor%' then 'cor'
           else ''
         end
    from (
      select lower(btrim(coalesce(u.perfil, ''))) as p
        from public.usuarios u
       where u.auth_user_id = auth.uid()
         and lower(btrim(coalesce(u.status, ''))) <> 'inativo'
       order by u.id
       limit 1
    ) x
$$;

create or replace function public.zelony_nome_normalizado(texto text)
returns text
language sql
immutable
as $$
  select lower(regexp_replace(btrim(coalesce(texto, '')), '\s+', ' ', 'g'))
$$;

-- A pessoa logada pode ver esta venda?
create or replace function public.zelony_pode_ver_venda(
  p_corretor_id integer, p_capitao_id integer, p_gerente_id integer,
  p_diretor_id integer, p_diretor2_id integer,
  p_corretor text, p_capitao text, p_gerente text, p_diretor text, p_diretor2 text
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id integer;
  v_papel text;
  v_nome text;
begin
  select u.id,
         case
           when lower(btrim(coalesce(u.perfil, ''))) like 'dono%' then 'dono'
           when lower(btrim(coalesce(u.perfil, ''))) like 'diretor%' then 'dir'
           when lower(btrim(coalesce(u.perfil, ''))) like 'financeiro%' then 'fin'
           when lower(btrim(coalesce(u.perfil, ''))) in ('rh') or lower(btrim(coalesce(u.perfil, ''))) like 'recursos%' then 'rh'
           else 'equipe'
         end,
         public.zelony_nome_normalizado(u.nome)
    into v_id, v_papel, v_nome
    from public.usuarios u
   where u.auth_user_id = auth.uid()
     and lower(btrim(coalesce(u.status, ''))) <> 'inativo'
   order by u.id
   limit 1;

  if v_id is null then
    return false;
  end if;
  if v_papel in ('dono', 'dir', 'fin', 'rh') then
    return true;
  end if;
  if v_id in (p_corretor_id, p_capitao_id, p_gerente_id, p_diretor_id, p_diretor2_id) then
    return true;
  end if;
  -- Venda antiga sem número naquele papel: compara o nome, como a tela.
  return (p_corretor_id is null and v_nome <> '' and public.zelony_nome_normalizado(p_corretor) = v_nome)
      or (p_capitao_id is null and v_nome <> '' and public.zelony_nome_normalizado(p_capitao) = v_nome)
      or (p_gerente_id is null and v_nome <> '' and public.zelony_nome_normalizado(p_gerente) = v_nome)
      or (p_diretor_id is null and v_nome <> '' and public.zelony_nome_normalizado(p_diretor) = v_nome)
      or (p_diretor2_id is null and v_nome <> '' and public.zelony_nome_normalizado(p_diretor2) = v_nome);
end;
$$;

-- ── 2. Regras de acesso da tabela de vendas ───────────────────────────────
alter table public.vendas enable row level security;

drop policy if exists vendas_authenticated_all on public.vendas;
drop policy if exists vendas_select_por_usuario on public.vendas;
drop policy if exists vendas_insert_gestao on public.vendas;
drop policy if exists vendas_update_por_usuario on public.vendas;
drop policy if exists vendas_delete_gestao on public.vendas;

create policy vendas_select_por_usuario on public.vendas
  for select to authenticated
  using (public.zelony_pode_ver_venda(corretor_id, capitao_id, gerente_id, diretor_id, diretor2_id,
                                      corretor, capitao, gerente, diretor, diretor2));

create policy vendas_insert_gestao on public.vendas
  for insert to authenticated
  with check (public.zelony_usuario_logado_papel() in ('dono', 'dir', 'fin'));

-- Alterar: quem vê a venda (observação no histórico, pendência comercial e
-- os ajustes da gestão). A venda continua tendo que ser visível depois.
create policy vendas_update_por_usuario on public.vendas
  for update to authenticated
  using (public.zelony_pode_ver_venda(corretor_id, capitao_id, gerente_id, diretor_id, diretor2_id,
                                      corretor, capitao, gerente, diretor, diretor2))
  with check (public.zelony_pode_ver_venda(corretor_id, capitao_id, gerente_id, diretor_id, diretor2_id,
                                           corretor, capitao, gerente, diretor, diretor2));

create policy vendas_delete_gestao on public.vendas
  for delete to authenticated
  using (public.zelony_usuario_logado_papel() in ('dono', 'dir', 'fin'));

-- ── 3. Placar do Dashboard para todos ─────────────────────────────────────
-- Só o que o ranking usa. Sem cliente, valores de comissão, telefones ou anexos.
create or replace function public.dashboard_vendas_placar()
returns table (
  id integer,
  data text,
  mes text,
  unidade text,
  valor numeric,
  distratada boolean,
  etapa integer,
  corretor text,
  capitao text,
  gerente text,
  diretor text,
  corretor_id integer,
  capitao_id integer,
  gerente_id integer,
  equipe_id bigint,
  hist jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.zelony_usuario_logado_id() is null then
    return;
  end if;
  return query
    select v.id::integer, v.data::text, v.mes::text, v.unidade::text, v.valor::numeric,
           coalesce(v.distratada, false), v.etapa::integer,
           v.corretor::text, v.capitao::text, v.gerente::text, v.diretor::text,
           v.corretor_id, v.capitao_id, v.gerente_id, v.equipe_id,
           -- Só o primeiro registro (data de lançamento), sem observações.
           case
             when jsonb_typeof(v.hist::jsonb) = 'array' and jsonb_array_length(v.hist::jsonb) > 0
               then jsonb_build_array(
                      jsonb_strip_nulls(jsonb_build_object(
                        'd', v.hist::jsonb -> 0 -> 'd',
                        'ts', v.hist::jsonb -> 0 -> 'ts',
                        'data', v.hist::jsonb -> 0 -> 'data',
                        'e', v.hist::jsonb -> 0 -> 'e')))
             else '[]'::jsonb
           end
      from public.vendas v
     order by v.id;
end;
$$;

revoke all on function public.dashboard_vendas_placar() from public;
grant execute on function public.dashboard_vendas_placar() to authenticated;

-- ── 4. Folha de pagamento ligada ao cadastro ──────────────────────────────
alter table public.folha_pagamento_colaboradores
  add column if not exists usuario_id integer references public.usuarios(id) on delete set null;

create unique index if not exists folha_pagamento_colaboradores_usuario_unico
  on public.folha_pagamento_colaboradores (usuario_id) where usuario_id is not null;

-- Liga pelo CPF quando ele aponta para um cadastro só.
update public.folha_pagamento_colaboradores f
   set usuario_id = (
         select min(u.id)
           from public.usuarios u
          where regexp_replace(coalesce(u.cpf, ''), '\D', '', 'g') = regexp_replace(coalesce(f.cpf, ''), '\D', '', 'g')
       )
 where f.usuario_id is null
   and regexp_replace(coalesce(f.cpf, ''), '\D', '', 'g') <> ''
   and (
         select count(*)
           from public.usuarios u
          where regexp_replace(coalesce(u.cpf, ''), '\D', '', 'g') = regexp_replace(coalesce(f.cpf, ''), '\D', '', 'g')
       ) = 1;
