-- ============================================================================
-- Etapa 3 (parte automática): liga as vendas antigas aos cadastros pelo número.
--
-- Só preenche o que está vazio (não sobrescreve nada já gravado) e só quando
-- o nome bate com UM cadastro exatamente. Os nomes das vendas não mudam.
--   * corretor: primeiro o número já guardado no histórico da venda
--     (corretorRefId); corretor "externo" fica sem vínculo;
--   * capitão, gerente, diretor e diretor 2: nome igual a um cadastro;
--   * equipe da venda: a equipe que o gerente lidera; senão a equipe do
--     gerente; senão a equipe do corretor. Venda em que o "gerente" é um
--     diretor (ex.: Rafael, César Jr.) e o corretor não tem equipe fica sem
--     equipe (diretoria).
-- As vendas com corretor gravado só pelo primeiro nome ficam para a revisão
-- do dono (parte 2). Pode ser rodado mais de uma vez.
-- ============================================================================

begin;

with u as (select id, lower(btrim(nome)) n from public.usuarios),
un as (select n, min(id) id, count(*) c from u group by n),
meta as (
  select v.id,
    (select h from jsonb_array_elements(case when jsonb_typeof(v.hist::jsonb) = 'array' then v.hist::jsonb else '[]'::jsonb end) with ordinality x(h, o)
      where h ? 'corretorOrigem' or h ? 'corretorRefId' order by o desc limit 1) h
  from public.vendas v),
p as (
  select v.id,
    case when coalesce(m.h->>'corretorOrigem', '') = 'externo' then null
         when (m.h->>'corretorRefId') ~ '^[0-9]+$'
              and exists (select 1 from public.usuarios x where x.id = (m.h->>'corretorRefId')::int)
           then (m.h->>'corretorRefId')::int
         else (select id from un where un.n = lower(btrim(v.corretor)) and c = 1) end as corretor_id,
    (select id from un where un.n = lower(btrim(v.capitao)) and c = 1) as capitao_id,
    (select id from un where un.n = lower(btrim(v.gerente)) and c = 1) as gerente_id,
    (select id from un where un.n = lower(btrim(v.diretor)) and c = 1) as diretor_id,
    (select id from un where un.n = lower(btrim(v.diretor2)) and c = 1) as diretor2_id
  from public.vendas v join meta m on m.id = v.id),
q as (
  select p.*,
    coalesce(
      (select e.id from public.equipes e where e.gerente_id = p.gerente_id order by e.ativa desc, e.id limit 1),
      (select equipe_id from public.usuarios where id = p.gerente_id),
      (select equipe_id from public.usuarios where id = p.corretor_id)) as equipe_id
  from p)
update public.vendas v
   set corretor_id = coalesce(v.corretor_id, q.corretor_id),
       capitao_id  = coalesce(v.capitao_id,  q.capitao_id),
       gerente_id  = coalesce(v.gerente_id,  q.gerente_id),
       diretor_id  = coalesce(v.diretor_id,  q.diretor_id),
       diretor2_id = coalesce(v.diretor2_id, q.diretor2_id),
       equipe_id   = coalesce(v.equipe_id,   q.equipe_id)
  from q
 where q.id = v.id
   and (v.corretor_id is null or v.capitao_id is null or v.gerente_id is null
        or v.diretor_id is null or v.diretor2_id is null or v.equipe_id is null);

commit;
