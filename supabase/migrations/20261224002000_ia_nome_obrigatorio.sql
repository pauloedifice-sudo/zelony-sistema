-- IA de atendimento: sem o nome da pessoa, o lead não vai para a roleta.
-- Igual à versão anterior, só com essa espera.
begin;

create or replace function public.crm_ia_responder(p_atend bigint, p jsonb)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare a public.crm_ia_atendimentos%rowtype; g public.crm_regra_nota%rowtype; v_nota smallint; r jsonb; v_roleta bigint; v_corretor bigint; v_nome text; v_faltou boolean := false; v_novo bigint;
begin
  select * into strict a from public.crm_ia_atendimentos where id = p_atend for update;
  if a.etapa = 'roleta' then return jsonb_build_object('concluiu', false); end if;
  select * into strict g from public.crm_regra_nota where id = 1;
  update public.crm_ia_atendimentos set
      nome = coalesce(left(nullif(trim(p->>'nome'), ''), 120), nome),
      renda = coalesce((p->>'renda')::numeric, renda), regiao = coalesce(p->>'regiao', regiao), tipo_imovel = coalesce(p->>'tipo_imovel', tipo_imovel), nome_situacao = coalesce(p->>'nome_situacao', nome_situacao),
      resumo = coalesce(left(nullif(trim(p->>'resumo'), ''), 4000), resumo)
    where id = p_atend returning * into a;
  v_nota := public.crm_calcular_nota(a.renda, a.regiao, a.nome_situacao, g.renda_alta, g.renda_minima);
  -- Quis mandar documento, desanimou depois da renda ou só respondeu vago: vai
  -- para o corretor com o que tem, na nota mais baixa.
  if v_nota is null and a.etapa = 'qualificacao' and coalesce((p->>'entregar')::boolean, false) then
    v_nota := 1; v_faltou := true;
  end if;
  if v_nota is null or (v_nota = 0 and a.etapa = 'desqualificado') then
    return jsonb_build_object('concluiu', false, 'nota', v_nota);
  end if;
  -- O nome é obrigatório: as respostas ficam gravadas e a IA continua pedindo.
  if v_nota > 0 and coalesce((p->>'sem_nome')::boolean, false) then
    return jsonb_build_object('concluiu', false, 'nota', null, 'falta_nome', true);
  end if;
  r := public.crm_receber_lead('ia', jsonb_strip_nulls(jsonb_build_object('interna', true, 'telefone', a.telefone, 'nome', a.nome,
    'renda', a.renda, 'regiao', a.regiao, 'nome_situacao', a.nome_situacao, 'resumo', a.resumo,
    'interesse', case a.tipo_imovel when 'casa' then 'Casa' when 'apartamento' then 'Apartamento' when 'tanto_faz' then 'Casa ou apartamento' end,
    'origem', case when a.origem = 'formulario' or a.anuncio_id is not null then 'Meta Ads' else 'WhatsApp' end,
    'campanha', a.campanha, 'conjunto', a.conjunto, 'anuncio', a.anuncio, 'campanha_id', a.campanha_id, 'conjunto_id', a.conjunto_id, 'anuncio_id', a.anuncio_id)), a.teste);
  -- Se a equipe já tinha preenchido as respostas no CRM, vale a nota de lá.
  v_nota := coalesce((r->>'nota')::smallint, v_nota);
  if v_faltou and r->>'nota' is null then
    update public.crm_leads set nota = v_nota where id = (r->>'lead_id')::bigint;
    -- Estava em Descartados: volta para o começo, senão a roleta entregaria um lead descartado.
    select id into v_novo from public.crm_etapas where ativa and tipo = 'andamento' order by ordem, id limit 1;
    update public.crm_leads l set etapa_id = v_novo, etapa_desde = now(), motivo_perda_id = null
      from public.crm_etapas e where l.id = (r->>'lead_id')::bigint and e.id = l.etapa_id and e.tipo = 'perdido';
  end if;
  update public.crm_ia_atendimentos set nota = v_nota, lead_id = (r->>'lead_id')::bigint, concluido_em = coalesce(concluido_em, now()),
      etapa = case when v_nota = 0 then 'desqualificado' else 'roleta' end, etapa_desde = now()
    where id = p_atend;
  insert into public.crm_ia_eventos (atendimento_id, texto) values (p_atend, case when v_nota = 0 then
    'Desqualificado: ' || case when a.renda < g.renda_minima then 'renda abaixo do mínimo' else 'fora da região atendida' end
    when v_faltou then 'Entregue com resposta faltando, nota ' || v_nota
    else 'Qualificado com nota ' || v_nota end);
  if v_nota > 0 then
    select id into v_roleta from public.crm_roletas where padrao limit 1;
    insert into public.crm_roleta_entregas (roleta_id, atendimento_id, lead_id, nota) values (v_roleta, p_atend, (r->>'lead_id')::bigint, v_nota)
      on conflict (lead_id) where status = 'esperando' do nothing;
    perform public.crm_roleta_distribuir();
    select corretor_id into v_corretor from public.crm_ia_atendimentos where id = p_atend;
    select nome into v_nome from public.usuarios where id = v_corretor;
  end if;
  return jsonb_build_object('concluiu', true, 'nota', v_nota, 'corretor', v_nome);
end $$;

commit;
