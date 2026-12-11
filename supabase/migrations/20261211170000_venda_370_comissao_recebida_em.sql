-- Corrige vendas que entraram em "Comissão recebida" sem gravar comissao_recebida_em
-- (bug corrigido no PR 10, 10/12/2026). Hoje só a venda 370 está nessa situação.
-- Sem essa data a venda nunca entra no disparo do Indique e Ganhe.
-- A data vem do próprio histórico da venda (último avanço real para a etapa 8).
-- Rodar à mão no Editor SQL do Supabase.

update public.vendas v
set comissao_recebida_em = sub.ts
from (
  select v2.id,
         (
           select max((elem->>'ts')::timestamptz)
           from jsonb_array_elements(v2.hist) elem
           where elem->>'tipo' is null
             and (elem->>'e')::int = 8
             and elem->>'ts' is not null
         ) as ts
  from public.vendas v2
  where v2.etapa = 8 and v2.comissao_recebida_em is null
) sub
where v.id = sub.id
  and sub.ts is not null
  and v.comissao_recebida_em is null;

-- Conferência: esperado 0
select count(*) as vendas_sem_data_comissao
from public.vendas
where etapa = 8 and comissao_recebida_em is null;
