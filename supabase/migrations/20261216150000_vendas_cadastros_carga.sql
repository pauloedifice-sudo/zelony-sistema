-- ============================================================================
-- Carga inicial do cadastro de Vendas (construtoras, empreendimentos e CCA)
-- e ligação das vendas antigas — 16/12/2026
--
-- Depende de 20261216140000_vendas_cadastros.sql.
--
-- Lista montada a partir dos nomes usados nas 316 vendas e revisada pelo
-- César em 16/12/2026:
--   * erros de digitação juntados (COLUNM -> COLUMN, PERSY -> PERSI,
--     KENTUCK -> KENTUCKY, LUOISVILLE -> LOUISVILLE, MENDONZA -> MENDOZA...);
--   * SOLAR DO VALE VENEZA e SOLAR DO VALE VENEZA 1 são o mesmo;
--   * TERRA COTA e TERRA COTA ARAUCÁRIA são diferentes;
--   * usados (USADO, PRONTO, INDIVIDUAL, USADO - PARCERIA, PARCERIA CASA UM
--     MAIS IMOVEIS) viram a construtora USADO, com o imóvel como empreendimento;
--   * todos os CCA internos são o mesmo (CCA INTERNO);
--   * opção SEM CCA para contrato de gaveta, direto MRV, bancário e em branco;
--   * AG CRED não é AGILIZA.
--
-- O nome antigo de cada venda fica guardado como apelido do cadastro.
-- Valores, etapas e comissões não mudam. Pode ser rodada mais de uma vez.
-- ============================================================================

begin;

-- ── 1. Construtoras ─────────────────────────────────────────────────────────
insert into public.vendas_construtoras (nome, apelidos, criado_por) values
  ('ALIANÇA',      '{"ALINÇA"}', 'carga inicial'),
  ('BLUE',         '{}', 'carga inicial'),
  ('CAPRI',        '{}', 'carga inicial'),
  ('CASAS RAMON',  '{}', 'carga inicial'),
  ('DINORTI',      '{}', 'carga inicial'),
  ('FIENG',        '{}', 'carga inicial'),
  ('G3',           '{}', 'carga inicial'),
  ('HERCASAS',     '{}', 'carga inicial'),
  ('IMBRA',        '{}', 'carga inicial'),
  ('LYX',          '{}', 'carga inicial'),
  ('MAKE IT',      '{}', 'carga inicial'),
  ('MRV',          '{}', 'carga inicial'),
  ('PRIDE',        '{}', 'carga inicial'),
  ('REAL MARKA',   '{}', 'carga inicial'),
  ('ROTTAS',       '{}', 'carga inicial'),
  ('SANCHES',      '{}', 'carga inicial'),
  ('SUIÇA FLATS',  '{}', 'carga inicial'),
  ('TENDA',        '{}', 'carga inicial'),
  ('TREELE',       '{}', 'carga inicial'),
  ('VALOR REAL',   '{}', 'carga inicial'),
  ('VKR',          '{}', 'carga inicial'),
  ('VYS',          '{}', 'carga inicial'),
  ('USADO',        '{"PRONTO","INDIVIDUAL","USADO - PARCERIA","PARCERIA CASA UM MAIS IMOVEIS"}', 'carga inicial')
on conflict do nothing;

-- ── 2. Empreendimentos (cada um ligado à sua construtora) ──────────────────
insert into public.vendas_empreendimentos (construtora_id, nome, apelidos, criado_por)
select c.id, x.nome, x.apelidos::text[], 'carga inicial'
  from (values
    ('ALIANÇA',     'RECANTO DOS PASSAROS',     '{}'),
    ('BLUE',        'PLUS PORTÃO',              '{}'),
    ('CAPRI',       'TOKIO',                    '{}'),
    ('CASAS RAMON', 'ROSA MIRANDA',             '{}'),
    ('DINORTI',     'CALIFORNIA',               '{}'),
    ('DINORTI',     'SOLAR DAS NAÇÕES',         '{"SOLAR DAS NACOES","SOLAR NACOES","SOLAR DO VALE NACOES"}'),
    ('DINORTI',     'SOLAR DO VALE VENEZA 1',   '{"SOLAR DO VALE VENEZA"}'),
    ('FIENG',       'VIVALE GARDEN',            '{}'),
    ('G3',          'ATHOS',                    '{}'),
    ('G3',          'PATMOS',                   '{}'),
    ('HERCASAS',    'RESIDENCIAL ROMA',         '{}'),
    ('IMBRA',       'CASA 07',                  '{}'),
    ('LYX',         'BROADWAY',                 '{}'),
    ('LYX',         'HIGH POINT',               '{}'),
    ('LYX',         'JERSEY CITY',              '{"JERSEY"}'),
    ('LYX',         'KENTUCKY',                 '{"KENTUCK"}'),
    ('LYX',         'LOUISVILLE',               '{"LUOISVILLE"}'),
    ('LYX',         'PALM COAST',               '{}'),
    ('LYX',         'PITTSBURG',                '{"PITTS BURG"}'),
    ('MAKE IT',     'ESSENCE',                  '{}'),
    ('MAKE IT',     'HORIZON',                  '{}'),
    ('MAKE IT',     'NOW',                      '{}'),
    ('MRV',         'RESIDENCIAL CORTESE',      '{"CORTESE"}'),
    ('MRV',         'VERMONT',                  '{}'),
    ('PRIDE',       'HAUER FOR YOU',            '{}'),
    ('PRIDE',       'MENDOZA',                  '{"MENDONZA"}'),
    ('REAL MARKA',  'LUMIERE',                  '{}'),
    ('ROTTAS',      'MEO NEOVILLE',             '{}'),
    ('SANCHES',     'LE COURBE',                '{}'),
    ('SUIÇA FLATS', 'CAMPO SALES',              '{}'),
    ('TENDA',       'ANDALUZ',                  '{}'),
    ('TREELE',      'MILOS',                    '{}'),
    ('TREELE',      'TREVISO',                  '{}'),
    ('TREELE',      'VIVERE UNO',               '{}'),
    ('VALOR REAL',  'FELINE',                   '{}'),
    ('VALOR REAL',  'FONTANA MAGGIORE',         '{}'),
    ('VALOR REAL',  'LUNA HOUSE',               '{}'),
    ('VALOR REAL',  'PIAZZA BELA VISTA',        '{}'),
    ('VALOR REAL',  'SANTA CHIARA',             '{}'),
    ('VKR',         'TERRA COTA',               '{}'),
    ('VKR',         'TERRA COTA ARAUCARIA',     '{}'),
    ('VYS',         'SEVILHA',                  '{}'),
    ('USADO',       'LAS VEGAS',                '{}'),
    ('USADO',       'MADISON',                  '{"MADSON","MADISON - USADO"}'),
    ('USADO',       'RESIDENCIAL MONTEVILLE 2', '{}'),
    ('USADO',       'RESIDENCIAL TIVOLI',       '{}'),
    ('USADO',       'IMÓVEL USADO',             '{"USADO","CASA","INDIVIDUAL","PRONTO","USADO VARESQUI"}')
  ) as x(construtora, nome, apelidos)
  join public.vendas_construtoras c on c.nome = x.construtora
on conflict do nothing;

-- ── 3. CCA ──────────────────────────────────────────────────────────────────
insert into public.vendas_ccas (nome, apelidos, criado_por) values
  ('AG CRED',     '{}', 'carga inicial'),
  ('AGILIZA',     '{}', 'carga inicial'),
  ('CAROL',       '{"CAROL CCA","CCA CAROL"}', 'carga inicial'),
  ('CCA INTERNO', '{"CCA INTERNO PRIDE","INTERNO","CCA PROPRIO","INTERNO PARCEIRO","CCA PARCEIRO IMOB"}', 'carga inicial'),
  ('COLUMN',      '{"COLUNM"}', 'carga inicial'),
  ('DOMUNS',      '{}', 'carga inicial'),
  ('ENERGY',      '{}', 'carga inicial'),
  ('FGV',         '{}', 'carga inicial'),
  ('FRS',         '{}', 'carga inicial'),
  ('H2',          '{}', 'carga inicial'),
  ('LIEN',        '{}', 'carga inicial'),
  ('PERSI',       '{"PERSY"}', 'carga inicial'),
  ('PRICE',       '{}', 'carga inicial'),
  ('PRIORIZA',    '{}', 'carga inicial'),
  ('VARESQUI',    '{}', 'carga inicial'),
  ('VISÃO',       '{}', 'carga inicial'),
  ('SEM CCA',     '{"CONTRATO DE GAVETA","DIRETO MRV","BANCARIO"}', 'carga inicial')
on conflict do nothing;

-- ── 4. Correções pontuais ───────────────────────────────────────────────────
-- 2 vendas com construtora e empreendimento invertidos.
update public.vendas
   set construtora = 'TENDA', produto = 'ANDALUZ'
 where upper(btrim(construtora)) = 'ANDALUZ' and upper(btrim(produto)) = 'TENDA';

-- Venda sem CCA preenchido passa a "SEM CCA".
update public.vendas set cca = 'SEM CCA' where btrim(coalesce(cca, '')) = '';

-- ── 5. Liga as vendas ao cadastro (nome ou apelido) ────────────────────────
update public.vendas v
   set construtora_id = c.id, construtora = c.nome
  from public.vendas_construtoras c
 where v.construtora_id is null
   and (upper(regexp_replace(btrim(coalesce(v.construtora, '')), '\s+', ' ', 'g')) = c.nome
        or upper(regexp_replace(btrim(coalesce(v.construtora, '')), '\s+', ' ', 'g')) = any(c.apelidos));

update public.vendas v
   set empreendimento_id = e.id, produto = e.nome
  from public.vendas_empreendimentos e
 where v.empreendimento_id is null
   and e.construtora_id = v.construtora_id
   and (upper(regexp_replace(btrim(coalesce(v.produto, '')), '\s+', ' ', 'g')) = e.nome
        or upper(regexp_replace(btrim(coalesce(v.produto, '')), '\s+', ' ', 'g')) = any(e.apelidos));

update public.vendas v
   set cca_id = a.id, cca = a.nome
  from public.vendas_ccas a
 where v.cca_id is null
   and (upper(regexp_replace(btrim(coalesce(v.cca, '')), '\s+', ' ', 'g')) = a.nome
        or upper(regexp_replace(btrim(coalesce(v.cca, '')), '\s+', ' ', 'g')) = any(a.apelidos));

commit;

-- Conferência (deve dar 0 nas três colunas):
-- select count(*) filter (where construtora_id is null) sem_construtora,
--        count(*) filter (where empreendimento_id is null) sem_empreendimento,
--        count(*) filter (where cca_id is null) sem_cca
--   from public.vendas;
