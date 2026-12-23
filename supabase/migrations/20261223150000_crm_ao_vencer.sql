-- CRM: o que acontece quando o lead vence numa etapa sem atendimento.
--
-- Cada etapa em andamento ganha uma "ação ao vencer" (Configurações > CRM,
-- botão Ações da etapa): só marcar como vencido (como hoje) ou mandar o lead
-- para uma roleta, que entrega a outro corretor. Dá para escolher a etapa em
-- que o lead volta e os dias/horários em que a ação pode acontecer.
-- Regras gerais (uma linha só): não devolver ao corretor que deixou vencer,
-- quantas voltas o lead pode dar e o que fazer depois.
--
-- Tudo roda no banco, de minuto em minuto (pg_cron). Ao rodar este SQL nada
-- muda: toda etapa começa em "só marcar como vencido".
--
-- Segurança: igual ao resto do CRM. RLS ligado, sem política; só a Edge
-- Function (service_role) lê e grava.

alter table public.crm_etapas
  add column if not exists ao_vencer text not null default 'marcar' check (ao_vencer in ('marcar','roleta')),
  -- null = roleta padrão
  add column if not exists ao_vencer_roleta_id bigint references public.crm_roletas(id) on delete set null,
  -- null = continua na mesma etapa
  add column if not exists ao_vencer_etapa_id bigint references public.crm_etapas(id) on delete set null,
  -- null = a qualquer hora. {"dias":[1,2,3,4,5],"ini":"08:00","fim":"20:00"} (1 = segunda ... 7 = domingo, horário de Brasília)
  add column if not exists ao_vencer_horario jsonb;

alter table public.crm_leads
  add column if not exists redistribuicoes smallint not null default 0,
  add column if not exists redistribuido_em timestamptz;

alter table public.crm_roleta_entregas
  add column if not exists origem text not null default 'ia',
  add column if not exists excluir_id bigint references public.usuarios(id) on delete set null,
  add column if not exists etapa_destino_id bigint references public.crm_etapas(id) on delete set null;
alter table public.crm_roleta_entregas drop constraint if exists crm_roleta_entregas_origem_check;
alter table public.crm_roleta_entregas add constraint crm_roleta_entregas_origem_check check (origem in ('ia','vencido'));
-- 'cancelado': o corretor atendeu (ou o lead saiu do funil) enquanto esperava a roleta.
alter table public.crm_roleta_entregas drop constraint if exists crm_roleta_entregas_status_check;
alter table public.crm_roleta_entregas add constraint crm_roleta_entregas_status_check check (status in ('esperando','entregue','cancelado'));

create table if not exists public.crm_ao_vencer_config (
  id smallint primary key default 1 check (id = 1),
  excluir_dono boolean not null default true,      -- não devolve ao corretor que deixou vencer
  max_voltas smallint not null default 3 check (max_voltas between 0 and 20),  -- 0 = sem limite
  apos_limite text not null default 'descartar' check (apos_limite in ('descartar','manter')),
  motivo_id bigint references public.crm_motivos_perda(id) on delete set null,
  atualizado_em timestamptz not null default now()
);
alter table public.crm_ao_vencer_config enable row level security;
revoke all on public.crm_ao_vencer_config from anon, authenticated;
grant all on public.crm_ao_vencer_config to service_role;

-- Motivo usado quando o lead esgota as voltas.
insert into public.crm_motivos_perda (nome, ordem)
select 'Sem atendimento', coalesce(max(ordem), 0) + 1 from public.crm_motivos_perda
having not exists (select 1 from public.crm_motivos_perda where lower(nome) = 'sem atendimento');
insert into public.crm_ao_vencer_config (id, motivo_id)
select 1, (select id from public.crm_motivos_perda where lower(nome) = 'sem atendimento' order by id limit 1)
on conflict (id) do nothing;

-- Mesma conta da tela (crmSituacao em js/crm.js): o lead está vencido?
create or replace function public.crm_lead_vencido(l public.crm_leads, e public.crm_etapas, p_agora timestamptz)
returns boolean language sql stable as $$
  select case
    when e.tipo <> 'andamento' or coalesce(e.expira_minutos, 0) <= 0 then false
    when e.expira_regra = 'sem_atualizacao' then
      not coalesce(l.proxima_acao_em > p_agora, false)
      and p_agora - coalesce(l.ultima_interacao_em, l.criado_em) >= make_interval(mins => e.expira_minutos)
    when e.expira_regra = 'apos_acao' then
      p_agora - coalesce(l.proxima_acao_em, l.ultima_interacao_em, l.criado_em) >= make_interval(mins => e.expira_minutos)
    else false end;
$$;

-- A ação da etapa pode acontecer agora? (dias e horário de Brasília)
create or replace function public.crm_ao_vencer_no_horario(h jsonb, p_agora timestamptz)
returns boolean language plpgsql stable as $$
declare v_local timestamp := p_agora at time zone 'America/Sao_Paulo'; v_hora text := to_char(v_local, 'HH24:MI');
begin
  if h is null or jsonb_typeof(h) <> 'object' then return true; end if;
  if jsonb_typeof(h->'dias') = 'array' and not exists (select 1 from jsonb_array_elements_text(h->'dias') d where d::int = extract(isodow from v_local)::int) then
    return false;
  end if;
  if coalesce(h->>'ini', '') <> '' and v_hora < h->>'ini' then return false; end if;
  if coalesce(h->>'fim', '') <> '' and v_hora >= h->>'fim' then return false; end if;
  return true;
end $$;

-- Acha os leads vencidos em etapas com "mandar para a roleta" e põe na fila.
-- Depois entrega quem está esperando. Roda de minuto em minuto.
create or replace function public.crm_ao_vencer_rodar(p_agora timestamptz default now())
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare cfg public.crm_ao_vencer_config%rowtype; r record; v_voltas int; v_roleta bigint; v_perdido bigint; v_motivo text;
  v_fila int := 0; v_desc int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('crm_ao_vencer'));
  select * into cfg from public.crm_ao_vencer_config where id = 1;
  if not found then return jsonb_build_object('fila', 0); end if;
  select id into v_perdido from public.crm_etapas where tipo = 'perdido' and ativa order by ordem, id limit 1;
  select nome into v_motivo from public.crm_motivos_perda where id = cfg.motivo_id;
  for r in select l as lead, e as etapa from public.crm_leads l join public.crm_etapas e on e.id = l.etapa_id
      where e.ativa and e.tipo = 'andamento' and e.ao_vencer = 'roleta'
        and public.crm_ao_vencer_no_horario(e.ao_vencer_horario, p_agora)
        and public.crm_lead_vencido(l, e, p_agora)
        and not exists (select 1 from public.crm_roleta_entregas x where x.lead_id = l.id and x.status = 'esperando')
        -- Quem esgotou as voltas e fica com o último corretor não entra mais na conta.
        and not (cfg.apos_limite = 'manter' and cfg.max_voltas > 0 and l.redistribuicoes >= cfg.max_voltas
          and not (l.redistribuido_em is not null and l.ultima_interacao_em > l.redistribuido_em))
      order by l.ultima_interacao_em, l.id limit 200 loop
    -- Voltas seguidas sem atendimento. Se alguém atendeu depois da última
    -- entrega, a conta recomeça.
    v_voltas := case when (r.lead).redistribuido_em is not null and (r.lead).ultima_interacao_em > (r.lead).redistribuido_em
      then 0 else (r.lead).redistribuicoes end;
    if cfg.max_voltas > 0 and v_voltas >= cfg.max_voltas then
      if cfg.apos_limite = 'descartar' and v_perdido is not null then
        update public.crm_leads set etapa_id = v_perdido, motivo_perda_id = cfg.motivo_id, etapa_desde = p_agora, atualizado_em = p_agora,
            redistribuicoes = v_voltas
          where id = (r.lead).id;
        insert into public.crm_eventos (lead_id, tipo, texto) values ((r.lead).id, 'perdido',
          (r.etapa).nome || ' → Descartados · ' || coalesce(v_motivo, 'Sem atendimento') || ' · passou ' || v_voltas || 'x pela roleta sem atendimento');
        v_desc := v_desc + 1;
      end if;
      continue;   -- 'manter': fica com o último corretor, vencido.
    end if;
    v_roleta := coalesce((r.etapa).ao_vencer_roleta_id, (select id from public.crm_roletas where padrao limit 1));
    if v_roleta is null then continue; end if;
    insert into public.crm_roleta_entregas (roleta_id, lead_id, origem, excluir_id, etapa_destino_id, criado_em)
      values (v_roleta, (r.lead).id, 'vencido', case when cfg.excluir_dono then (r.lead).corretor_id end, (r.etapa).ao_vencer_etapa_id, p_agora)
      on conflict (lead_id) where status = 'esperando' do nothing;
    if not found then continue; end if;
    update public.crm_leads set redistribuicoes = v_voltas + 1 where id = (r.lead).id;
    insert into public.crm_eventos (lead_id, tipo, texto) values ((r.lead).id, 'transferido',
      'Venceu em ' || (r.etapa).nome || ' sem atendimento: foi para a ' || coalesce((select nome from public.crm_roletas where id = v_roleta), 'roleta')
      || case when v_voltas > 0 then ' (' || (v_voltas + 1) || 'ª vez)' else '' end);
    v_fila := v_fila + 1;
  end loop;
  return jsonb_build_object('fila', v_fila, 'descartados', v_desc, 'entregues', public.crm_roleta_distribuir(p_agora));
end $$;

-- Entrega quem está esperando. Recebe quem está há mais tempo sem receber.
-- Lead da IA que já tem corretor ativo fica com ele. Lead que venceu vai para
-- outro corretor (se "não devolver ao mesmo" estiver ligado e houver outro).
create or replace function public.crm_roleta_distribuir(p_agora timestamptz default now())
returns integer language plpgsql set search_path = public, pg_temp as $$
declare e record; v_corretor bigint; v_ja bigint; v_nome text; v_roleta text; v_etapa bigint; v_etapa_nome text; v_total int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('crm_roleta'));
  for e in select x.*, l.corretor_id as dono, l.etapa_id as etapa_atual, l.ultima_interacao_em as interacao, et.tipo as etapa_tipo
      from public.crm_roleta_entregas x join public.crm_leads l on l.id = x.lead_id join public.crm_etapas et on et.id = l.etapa_id
      where x.status = 'esperando' order by x.criado_em, x.id loop
    v_corretor := null; v_ja := null;
    if e.origem = 'vencido' then
      -- Enquanto esperava, o corretor atendeu ou o lead saiu do funil: não entrega.
      if e.interacao > e.criado_em or e.etapa_tipo <> 'andamento' then
        update public.crm_roleta_entregas set status = 'cancelado', entregue_em = p_agora where id = e.id;
        continue;
      end if;
      e.roleta_id := coalesce(e.roleta_id, (select id from public.crm_roletas where padrao limit 1));
      -- Mantém a ordem da roleta; o corretor que deixou vencer só recebe se
      -- for o único disponível.
      select t.c into v_corretor from public.crm_roleta_candidatos(e.roleta_id, e.criado_em, p_agora) with ordinality as t(c, n)
        order by (t.c = e.excluir_id) is true, t.n limit 1;
    else
      -- Lead que já tem corretor ativo fica com ele e não gasta a vez de ninguém.
      select u.id into v_ja from public.usuarios u where u.id = e.dono and lower(trim(coalesce(u.status, 'Ativo'))) = 'ativo';
      if v_ja is not null then v_corretor := v_ja;
      else
        -- Roleta apagada: o lead passa para a padrão.
        e.roleta_id := coalesce(e.roleta_id, (select id from public.crm_roletas where padrao limit 1));
        select c into v_corretor from public.crm_roleta_candidatos(e.roleta_id, e.criado_em, p_agora) c limit 1;
      end if;
    end if;
    continue when v_corretor is null;
    select nome into v_nome from public.usuarios where id = v_corretor;
    select nome into v_roleta from public.crm_roletas where id = e.roleta_id;
    update public.crm_roleta_entregas set status = 'entregue', roleta_id = e.roleta_id, corretor_id = v_corretor, entregue_em = p_agora where id = e.id;
    if e.atendimento_id is not null then
      update public.crm_ia_atendimentos set corretor_id = v_corretor where id = e.atendimento_id;
    end if;
    if v_ja is null then
      update public.crm_roleta_participantes set ultimo_em = clock_timestamp() where roleta_id = e.roleta_id and usuario_id = v_corretor;
      if e.origem = 'vencido' then
        -- Etapa de destino só se ainda estiver ativa e em andamento.
        select id, nome into v_etapa, v_etapa_nome from public.crm_etapas where id = e.etapa_destino_id and ativa and tipo = 'andamento';
        update public.crm_leads set corretor_id = v_corretor, ultima_interacao_em = p_agora, redistribuido_em = p_agora, atualizado_em = p_agora,
            etapa_id = coalesce(v_etapa, etapa_id),
            etapa_desde = case when v_etapa is not null and v_etapa <> etapa_id then p_agora else etapa_desde end
          where id = e.lead_id;
        insert into public.crm_eventos (lead_id, tipo, texto) values (e.lead_id, 'transferido', coalesce(v_roleta, 'Roleta') || ': entregue para ' || v_nome
          || case when v_etapa is not null and v_etapa <> e.etapa_atual then ' · voltou para ' || v_etapa_nome else '' end);
      else
        update public.crm_leads set corretor_id = v_corretor, ultima_interacao_em = p_agora, atualizado_em = p_agora where id = e.lead_id;
        insert into public.crm_eventos (lead_id, tipo, texto) values (e.lead_id, 'transferido', coalesce(v_roleta, 'Roleta') || ': entregue para ' || v_nome);
      end if;
    end if;
    if e.atendimento_id is not null and e.origem = 'ia' then
      insert into public.crm_ia_eventos (atendimento_id, texto) values (e.atendimento_id,
        case when v_ja is null then coalesce(v_roleta, 'Roleta') || ': entregue para ' || v_nome else 'Já era de ' || v_nome || ' no CRM: ficou com ele' end);
    end if;
    v_total := v_total + 1;
  end loop;
  return v_total;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and (p.proname like 'crm\_ao\_vencer\_%' or p.proname in ('crm_lead_vencido','crm_roleta_distribuir')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- Agendador: de minuto em minuto, só SQL (não chama nenhuma função externa).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('crm-ao-vencer-minuto', '* * * * *', 'select public.crm_ao_vencer_rodar()');
  end if;
end $$;
