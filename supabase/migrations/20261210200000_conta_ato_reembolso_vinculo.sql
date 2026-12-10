-- CONTA DE ATO: um ATO so pode ter UMA saida.
-- Quando um reembolso e baixado no modulo Reembolsos de ATO, a devolucao que
-- cai na Conta de ATO passa a fechar a entrada do mesmo cliente (situacao
-- "devolvido"). Assim ninguem consegue clicar em Repassar/Devolver/Desistencia
-- depois e tirar o mesmo dinheiro duas vezes.
--
-- Vinculo automatico: entrada "na conta" com o mesmo nome de cliente (sem
-- diferenciar acentos, maiusculas e espacos). Se houver mais de uma, usa a de
-- mesmo valor. Se nao der para saber qual e, a devolucao fica sem vinculo e o
-- usuario vincula pela propria Conta de ATO (conta_ato_vincular_devolucao).

create or replace function public.conta_ato_normalizar_nome(p_nome text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select btrim(regexp_replace(upper(translate(
    coalesce(p_nome, ''),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'
  )), '\s+', ' ', 'g'));
$$;

-- Lanca (ou devolve a ja lancada) a saida da Conta de ATO de um reembolso e
-- fecha a entrada do cliente quando ela for encontrada. Retorna o id da saida.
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

  if v_entrada_id is not null then
    select * into v_entrada
      from public.conta_ato_movimentos
     where id = v_entrada_id
       and situacao = 'na_conta'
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

-- Vinculo manual: liga uma devolucao vinda de Reembolsos de ATO (sem vinculo)
-- a uma entrada que ainda esta na conta. A entrada passa a "devolvido".
create or replace function public.conta_ato_vincular_devolucao(p_saida_id bigint, p_entrada_id bigint)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_saida public.conta_ato_movimentos%rowtype;
  v_entrada public.conta_ato_movimentos%rowtype;
begin
  select * into v_saida
    from public.conta_ato_movimentos
   where id = p_saida_id
   for update;
  if not found or v_saida.tipo <> 'devolucao' or v_saida.reembolso_ato_id is null then
    raise exception 'Devolucao do reembolso nao encontrada.';
  end if;
  if v_saida.entrada_id is not null then
    raise exception 'Esta devolucao ja esta vinculada a um ATO.';
  end if;

  select * into v_entrada
    from public.conta_ato_movimentos
   where id = p_entrada_id
   for update;
  if not found or v_entrada.tipo <> 'entrada' then
    raise exception 'Entrada de ATO nao encontrada.';
  end if;
  if v_entrada.situacao <> 'na_conta' then
    raise exception 'Este ATO ja foi baixado.';
  end if;

  update public.conta_ato_movimentos
     set entrada_id = v_entrada.id,
         cliente = coalesce(v_entrada.cliente, cliente),
         empreendimento = coalesce(empreendimento, v_entrada.empreendimento),
         construtora = coalesce(construtora, v_entrada.construtora),
         atualizado_em = now()
   where id = v_saida.id;

  update public.conta_ato_movimentos
     set situacao = 'devolvido',
         data_baixa = v_saida.data_movimento,
         atualizado_em = now()
   where id = v_entrada.id;
end;
$$;

-- Excluir o reembolso agora tambem devolve a entrada do cliente para "na conta".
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
     and e.id in (
       select m.entrada_id
         from public.conta_ato_movimentos m
        where m.entrada_id is not null
          and (
            m.reembolso_ato_id = p_id
            or (v_reembolso.conta_ato_movimento_id is not null and m.id = v_reembolso.conta_ato_movimento_id)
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

revoke all on function public.conta_ato_registrar_devolucao_reembolso(bigint, date, text, bigint, text)
  from public, anon, authenticated;
grant execute on function public.conta_ato_registrar_devolucao_reembolso(bigint, date, text, bigint, text)
  to service_role;

revoke all on function public.conta_ato_vincular_devolucao(bigint, bigint)
  from public, anon, authenticated;
grant execute on function public.conta_ato_vincular_devolucao(bigint, bigint)
  to service_role;

revoke all on function public.excluir_reembolso_ato_completo(bigint)
  from public, anon, authenticated;
grant execute on function public.excluir_reembolso_ato_completo(bigint)
  to service_role;
