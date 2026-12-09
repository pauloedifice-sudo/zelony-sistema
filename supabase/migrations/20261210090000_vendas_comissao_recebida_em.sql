-- Adiciona a data/hora em que a venda entrou em "Comissão recebida", para
-- permitir programar envios futuros com base nesse momento (ex.: mensagem
-- de "indique e ganhe" disparada 3 dias depois).
--
-- Contexto (pedido do diretor, dezembro/2026).

-- ============================================================
-- 1) NOVA COLUNA
-- ============================================================

alter table public.vendas
  add column if not exists comissao_recebida_em timestamptz null;

-- ============================================================
-- 2) BACKFILL — vendas que já estão em "Comissão recebida" (etapa 8)
-- recebem a data retirada do próprio histórico (último avanço real
-- para a etapa 8, ignorando edições/observações/reversões).
-- ============================================================

update public.vendas v
set comissao_recebida_em = sub.ts
from (
  select v2.id,
         (
           select max((elem->>'ts')::timestamptz)
           from jsonb_array_elements(v2.hist) elem
           where elem->>'tipo' is null
             and (elem->>'e')::int = 8
         ) as ts
  from public.vendas v2
  where v2.etapa = 8
) sub
where v.id = sub.id
  and sub.ts is not null
  and v.comissao_recebida_em is null;

-- ============================================================
-- 3) CONFERÊNCIA
-- ============================================================

-- Esperado: 0 (toda venda em "Comissão recebida" deveria ter a data preenchida)
select count(*) as vendas_sem_data_comissao
from public.vendas
where etapa = 8 and comissao_recebida_em is null;

select id, cliente, etapa, comissao_recebida_em
from public.vendas
where etapa = 8
order by comissao_recebida_em;

-- ============================================================
-- 4) BACKFILL COMPLEMENTAR — vendas antigas cujo histórico usa o
-- formato legado "d":"dd/mm" (sem "ts" ISO completo). Ano fixado em
-- 2026 (todas as vendas nesse formato são desse ano) e horário 12:00
-- como aproximação, já que o formato antigo não registrava a hora.
-- ============================================================

update public.vendas v
set comissao_recebida_em = sub.ts
from (
  select v2.id,
         (
           select max(to_timestamp(elem->>'d' || '/2026 12:00', 'DD/MM/YYYY HH24:MI'))
           from jsonb_array_elements(v2.hist) elem
           where (elem->>'e')::int = 8
             and elem->>'d' is not null
         ) as ts
  from public.vendas v2
  where v2.etapa = 8 and v2.comissao_recebida_em is null
) sub
where v.id = sub.id and sub.ts is not null;

-- Conferência final: esperado 0
select count(*) as vendas_sem_data_comissao
from public.vendas
where etapa = 8 and comissao_recebida_em is null;
