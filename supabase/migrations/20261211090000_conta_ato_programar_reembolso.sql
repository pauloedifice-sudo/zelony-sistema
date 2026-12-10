-- CONTA DE ATO: PROGRAMAR REEMBOLSO
-- Na Conta de ATO, o botao "Programar reembolso" cria o reembolso no modulo
-- Reembolsos de ATO ja ligado ao ATO do cliente (valor cheio, data escolhida
-- no calendario). O ATO fica "reembolso_programado": o dinheiro continua na
-- conta, mas nao pode mais ser repassado nem retido (arras).
-- Quando o reembolso e baixado, a devolucao sai da Conta de ATO ligada por id
-- (sem procurar pelo nome) e o ATO vira "devolvido".
-- Se o reembolso for excluido antes de pago, o ATO volta para "na_conta".
-- Reembolsos criados direto no modulo (avulsos) continuam funcionando como antes.

alter table public.conta_ato_movimentos
  drop constraint if exists conta_ato_movimentos_situacao_check;
alter table public.conta_ato_movimentos
  add constraint conta_ato_movimentos_situacao_check
  check (situacao in ('na_conta','reembolso_programado','repassado','devolvido','desistencia'));

alter table public.conta_ato_movimentos
  drop constraint if exists conta_ato_baixa_data;
alter table public.conta_ato_movimentos
  add constraint conta_ato_baixa_data check (
    tipo <> 'entrada'
    or (situacao in ('na_conta','reembolso_programado') and data_baixa is null)
    or (situacao not in ('na_conta','reembolso_programado') and data_baixa is not null)
  );

alter table public.reembolsos_ato
  add column if not exists conta_ato_entrada_id bigint;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reembolsos_ato_conta_ato_entrada_fk') then
    alter table public.reembolsos_ato
      add constraint reembolsos_ato_conta_ato_entrada_fk
      foreign key (conta_ato_entrada_id) references public.conta_ato_movimentos(id) on delete restrict;
  end if;
end $$;

-- Um ATO so pode ter um reembolso.
create unique index if not exists idx_reembolsos_ato_conta_ato_entrada
  on public.reembolsos_ato (conta_ato_entrada_id)
  where conta_ato_entrada_id is not null;

-- Programa o reembolso de um ATO que esta na conta. Retorna o id do reembolso.
create or replace function public.conta_ato_programar_reembolso(
  p_entrada_id bigint,
  p_data_prevista date,
  p_telefone text,
  p_banco text,
  p_chave_pix text,
  p_criado_por text,
  p_criado_por_id bigint,
  p_criado_por_email text
)
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_entrada public.conta_ato_movimentos%rowtype;
  v_reembolso_id bigint;
begin
  if p_data_prevista is null then
    raise exception 'Informe a data do reembolso.';
  end if;
  if length(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g')) < 8
     or btrim(coalesce(p_banco, '')) = ''
     or btrim(coalesce(p_chave_pix, '')) = '' then
    raise exception 'Informe telefone, banco e chave PIX.';
  end if;

  select * into v_entrada
    from public.conta_ato_movimentos
   where id = p_entrada_id
   for update;
  if not found or v_entrada.tipo <> 'entrada' then
    raise exception 'Entrada de ATO nao encontrada.';
  end if;
  if v_entrada.situacao = 'reembolso_programado' then
    raise exception 'Este ATO ja tem reembolso programado.';
  end if;
  if v_entrada.situacao <> 'na_conta' then
    raise exception 'Este ATO ja foi baixado.';
  end if;

  insert into public.reembolsos_ato (
    cliente, telefone, valor, data_prevista, banco, chave_pix, status,
    conta_ato_entrada_id, criado_por, criado_por_id, criado_por_email
  ) values (
    v_entrada.cliente, btrim(p_telefone), v_entrada.valor, p_data_prevista,
    upper(btrim(p_banco)), btrim(p_chave_pix), 'pendente',
    v_entrada.id, p_criado_por, p_criado_por_id, p_criado_por_email
  )
  returning id into v_reembolso_id;

  update public.conta_ato_movimentos
     set situacao = 'reembolso_programado',
         atualizado_em = now()
   where id = v_entrada.id;

  return v_reembolso_id;
end;
$$;

-- Baixa do reembolso: se ele veio da Conta de ATO, usa o ATO ligado (por id).
-- Os avulsos continuam procurando o ATO pelo nome do cliente.
create or replace function public.conta_ato_registrar_devolucao_reembolso(
  p_reembolso_id bigint,
  p_data date,
  p_criado_por text,
  p_criado_por_id bigint,
  p_criado_por_email text
)
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_reembolso public.reembolsos_ato%rowtype;
  v_saida_id bigint;
  v_entrada public.conta_ato_movimentos%rowtype;
  v_entrada_id bigint;
  v_nome text;
  v_qtd int;
begin
  if p_data is null then
    raise exception 'Informe a data do reembolso.';
  end if;

  select * into v_reembolso
    from public.reembolsos_ato
   where id = p_reembolso_id
   for update;
  if not found then
    raise exception 'Reembolso nao encontrado.';
  end if;

  select m.id into v_saida_id
    from public.conta_ato_movimentos m
   where m.reembolso_ato_id = p_reembolso_id;
  if v_saida_id is not null then
    return v_saida_id;
  end if;

  if v_reembolso.conta_ato_entrada_id is not null then
    v_entrada_id := v_reembolso.conta_ato_entrada_id;
  else
    v_nome := public.conta_ato_normalizar_nome(v_reembolso.cliente);
    if v_nome <> '' then
      select count(*) into v_qtd
        from public.conta_ato_movimentos e
       where e.tipo = 'entrada'
         and e.situacao = 'na_conta'
         and public.conta_ato_normalizar_nome(e.cliente) = v_nome;

      if v_qtd = 1 then
        select e.id into v_entrada_id
          from public.conta_ato_movimentos e
         where e.tipo = 'entrada'
           and e.situacao = 'na_conta'
           and public.conta_ato_normalizar_nome(e.cliente) = v_nome;
      elsif v_qtd > 1 then
        select min(e.id) into v_entrada_id
          from public.conta_ato_movimentos e
         where e.tipo = 'entrada'
           and e.situacao = 'na_conta'
           and public.conta_ato_normalizar_nome(e.cliente) = v_nome
           and e.valor = v_reembolso.valor
        having count(*) = 1;
      end if;
    end if;
  end if;

  if v_entrada_id is not null then
    select * into v_entrada
      from public.conta_ato_movimentos
     where id = v_entrada_id
       and tipo = 'entrada'
       and situacao in ('na_conta','reembolso_programado')
     for update;
    if not found then
      v_entrada_id := null;
    end if;
  end if;

  insert into public.conta_ato_movimentos (
    tipo, data_movimento, valor, cliente, empreendimento, construtora,
    entrada_id, reembolso_ato_id, observacao,
    criado_por, criado_por_id, criado_por_email
  ) values (
    'devolucao', p_data, v_reembolso.valor,
    coalesce(v_entrada.cliente, nullif(upper(btrim(coalesce(v_reembolso.cliente, ''))), ''), 'CLIENTE'),
    v_entrada.empreendimento, v_entrada.construtora,
    v_entrada_id, p_reembolso_id, 'GERADO PELO MÓDULO DE REEMBOLSOS DE ATO',
    p_criado_por, p_criado_por_id, p_criado_por_email
  )
  returning id into v_saida_id;

  if v_entrada_id is not null then
    update public.conta_ato_movimentos
       set situacao = 'devolvido',
           data_baixa = p_data,
           atualizado_em = now()
     where id = v_entrada_id;
  end if;

  return v_saida_id;
end;
$$;

-- Baixa manual e exclusao: mensagem clara para ATO com reembolso programado.
create or replace function public.conta_ato_baixar_entrada(
  p_entrada_id bigint,
  p_tipo text,
  p_data date,
  p_observacao text,
  p_criado_por text,
  p_criado_por_id bigint,
  p_criado_por_email text
)
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_entrada public.conta_ato_movimentos%rowtype;
  v_saida_id bigint;
  v_situacao text;
begin
  if p_tipo not in ('repasse','devolucao','desistencia') then
    raise exception 'Tipo de baixa invalido.';
  end if;
  if p_data is null then
    raise exception 'Informe a data da baixa.';
  end if;

  select * into v_entrada
    from public.conta_ato_movimentos
   where id = p_entrada_id
   for update;

  if not found or v_entrada.tipo <> 'entrada' then
    raise exception 'Entrada de ATO nao encontrada.';
  end if;
  if v_entrada.situacao = 'reembolso_programado' then
    raise exception 'Este ATO ja tem reembolso programado. Exclua o reembolso antes.';
  end if;
  if v_entrada.situacao <> 'na_conta' then
    raise exception 'Este ATO ja foi baixado.';
  end if;

  v_situacao := case p_tipo
    when 'repasse' then 'repassado'
    when 'devolucao' then 'devolvido'
    else 'desistencia'
  end;

  insert into public.conta_ato_movimentos (
    tipo, data_movimento, valor, cliente, empreendimento, construtora,
    entrada_id, observacao, criado_por, criado_por_id, criado_por_email
  ) values (
    p_tipo, p_data, v_entrada.valor, v_entrada.cliente, v_entrada.empreendimento,
    v_entrada.construtora, v_entrada.id, nullif(btrim(coalesce(p_observacao, '')), ''),
    p_criado_por, p_criado_por_id, p_criado_por_email
  )
  returning id into v_saida_id;

  update public.conta_ato_movimentos
     set situacao = v_situacao,
         data_baixa = p_data,
         atualizado_em = now()
   where id = v_entrada.id;

  return v_saida_id;
end;
$$;

create or replace function public.conta_ato_excluir_movimento(p_id bigint)
returns table (storage_bucket text, storage_path text)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_mov public.conta_ato_movimentos%rowtype;
begin
  select * into v_mov
    from public.conta_ato_movimentos
   where id = p_id
   for update;

  if not found then
    raise exception 'Lancamento nao encontrado.';
  end if;
  if v_mov.tipo = 'saldo_inicial' then
    raise exception 'O saldo inicial nao pode ser excluido, apenas editado.';
  end if;
  if v_mov.reembolso_ato_id is not null then
    raise exception 'Esta devolucao foi gerada pelo modulo Reembolsos de ATO. Exclua por la.';
  end if;
  if v_mov.tipo = 'entrada' and v_mov.situacao = 'reembolso_programado' then
    raise exception 'Este ATO tem reembolso programado. Exclua o reembolso antes.';
  end if;
  if v_mov.tipo = 'entrada' and v_mov.situacao <> 'na_conta' then
    raise exception 'Este ATO ja foi baixado. Exclua primeiro a saida dele.';
  end if;

  return query
  select c.storage_bucket, c.storage_path
    from public.conta_ato_comprovantes c
   where c.movimento_id = p_id;

  if v_mov.entrada_id is not null then
    update public.conta_ato_movimentos
       set situacao = 'na_conta',
           data_baixa = null,
           atualizado_em = now()
     where id = v_mov.entrada_id;
  end if;

  delete from public.conta_ato_movimentos where id = p_id;
end;
$$;

-- Excluir o reembolso: ATO programado ou devolvido volta para "na conta".
create or replace function public.excluir_reembolso_ato_completo(p_id bigint)
returns table (
  reembolso_id bigint,
  financeiro_lancamento_id_removido bigint,
  comprovante_storage_bucket_removido text,
  comprovante_storage_path_removido text
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_reembolso public.reembolsos_ato%rowtype;
begin
  select r.*
    into v_reembolso
    from public.reembolsos_ato r
   where r.id = p_id
   for update;

  if not found then
    return;
  end if;

  delete from public.financeiro_lancamentos f
   where f.ref_local = ('fin-reembolso-ato-' || p_id::text)
      or (
        v_reembolso.financeiro_lancamento_id is not null
        and f.id = v_reembolso.financeiro_lancamento_id
      );

  update public.conta_ato_movimentos e
     set situacao = 'na_conta',
         data_baixa = null,
         atualizado_em = now()
   where e.tipo = 'entrada'
     and (
       e.id = v_reembolso.conta_ato_entrada_id
       or e.id in (
         select m.entrada_id
           from public.conta_ato_movimentos m
          where m.entrada_id is not null
            and (
              m.reembolso_ato_id = p_id
              or (v_reembolso.conta_ato_movimento_id is not null and m.id = v_reembolso.conta_ato_movimento_id)
            )
       )
     );

  delete from public.conta_ato_movimentos m
   where m.reembolso_ato_id = p_id
      or (
        v_reembolso.conta_ato_movimento_id is not null
        and m.id = v_reembolso.conta_ato_movimento_id
      );

  delete from public.reembolsos_ato r
   where r.id = p_id;

  return query
  select
    v_reembolso.id,
    v_reembolso.financeiro_lancamento_id,
    v_reembolso.comprovante_storage_bucket,
    v_reembolso.comprovante_storage_path;
end;
$$;

revoke all on function public.conta_ato_programar_reembolso(bigint, date, text, text, text, text, bigint, text)
  from public, anon, authenticated;
grant execute on function public.conta_ato_programar_reembolso(bigint, date, text, text, text, text, bigint, text)
  to service_role;

revoke all on function public.conta_ato_registrar_devolucao_reembolso(bigint, date, text, bigint, text)
  from public, anon, authenticated;
grant execute on function public.conta_ato_registrar_devolucao_reembolso(bigint, date, text, bigint, text)
  to service_role;

revoke all on function public.conta_ato_baixar_entrada(bigint, text, date, text, text, bigint, text)
  from public, anon, authenticated;
grant execute on function public.conta_ato_baixar_entrada(bigint, text, date, text, text, bigint, text)
  to service_role;

revoke all on function public.conta_ato_excluir_movimento(bigint)
  from public, anon, authenticated;
grant execute on function public.conta_ato_excluir_movimento(bigint)
  to service_role;

revoke all on function public.excluir_reembolso_ato_completo(bigint)
  from public, anon, authenticated;
grant execute on function public.excluir_reembolso_ato_completo(bigint)
  to service_role;
