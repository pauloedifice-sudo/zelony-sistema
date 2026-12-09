-- Adiciona 2º proponente de compra e telefones de contato (1º e 2º
-- proponente) às vendas, e migra os lançamentos antigos que já guardavam
-- dois nomes no mesmo campo "cliente" separados por "/".
--
-- Contexto (pedido do diretor, dezembro/2026): no cadastro de venda só
-- existia um campo "Nome do cliente". Quando a venda tinha dois
-- compradores, os dois nomes eram digitados juntos nesse campo, separados
-- por "/" (ex.: "JOAO DA SILVA / MARIA OLIVEIRA"). A partir de agora o
-- sistema tem dois campos próprios — 1º Proponente (obrigatório) e 2º
-- Proponente (opcional) — além de telefone de cada um. O campo "cliente"
-- continua existindo e sendo preenchido automaticamente (1º + " / " + 2º)
-- para que telas, buscas e relatórios que já leem "cliente" continuem
-- funcionando sem alteração.
--
-- COMO USAR no Editor SQL do Supabase:
--  1) Rode a seção 1 (somente leitura) e confira a prévia da separação.
--  2) Rode a seção 2 (ALTER TABLE) — cria as colunas novas.
--  3) Rode a seção 3 (UPDATE) — preenche 1º/2º proponente das vendas já
--     lançadas, a partir do "/" já existente no campo cliente.
--     Telefones ficam em branco nas vendas antigas (não existe esse dado
--     para resgatar).
--  4) Rode a seção 4 para conferir o resultado.

-- ============================================================
-- 1) PRÉVIA — somente leitura, pode rodar quantas vezes quiser
-- ============================================================

-- 1a) Vendas que serão divididas em 1º/2º proponente (têm "/" no cliente):
select
  id,
  cliente,
  trim(regexp_replace(split_part(cliente, '/', 1), '\s+', ' ', 'g')) as proponente1_previsto,
  trim(regexp_replace(split_part(cliente, '/', 2), '\s+', ' ', 'g')) as proponente2_previsto
from public.vendas
where cliente like '%/%'
order by data;

-- 1b) Quantas vendas têm mais de um "/" (merecem conferência manual, pois
-- a divisão automática só considera o texto antes e depois do PRIMEIRO "/"):
select id, cliente
from public.vendas
where (length(cliente) - length(replace(cliente, '/', ''))) > 1;

-- ============================================================
-- 2) NOVAS COLUNAS
-- ============================================================

alter table public.vendas
  add column if not exists proponente1 text not null default '',
  add column if not exists proponente2 text not null default '',
  add column if not exists telefone1 text not null default '',
  add column if not exists telefone2 text not null default '';

-- ============================================================
-- 3) MIGRAÇÃO DOS LANÇAMENTOS JÁ EXISTENTES
-- ============================================================

-- 3a) Vendas com "/" no cliente: divide em 1º e 2º proponente.
update public.vendas
set
  proponente1 = trim(regexp_replace(split_part(cliente, '/', 1), '\s+', ' ', 'g')),
  proponente2 = trim(regexp_replace(split_part(cliente, '/', 2), '\s+', ' ', 'g'))
where cliente like '%/%'
  and coalesce(proponente1, '') = '';

-- 3b) Vendas sem "/" no cliente: o nome inteiro vira o 1º proponente.
update public.vendas
set
  proponente1 = trim(regexp_replace(cliente, '\s+', ' ', 'g'))
where cliente not like '%/%'
  and coalesce(proponente1, '') = ''
  and coalesce(cliente, '') <> '';

-- Telefones (telefone1/telefone2) ficam em branco para as vendas antigas —
-- não existe esse dado para resgatar nos lançamentos já feitos.

-- ============================================================
-- 4) CONFERÊNCIA FINAL
-- ============================================================

-- Esperado: 0 (toda venda com cliente preenchido deveria ter 1º proponente)
select count(*) as vendas_sem_proponente1
from public.vendas
where coalesce(cliente, '') <> '' and coalesce(proponente1, '') = '';

-- Conferência visual: cliente original x proponentes migrados
select id, cliente, proponente1, proponente2
from public.vendas
where cliente like '%/%'
order by data;
