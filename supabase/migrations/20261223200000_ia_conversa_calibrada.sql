-- IA de atendimento: nova conversa (região, casa ou apartamento, renda bruta,
-- nome limpo), textos mais acolhedores e o que ela sabe do Minha Casa Minha Vida.
-- Os textos de antes ficam em "Voltar à versão anterior", em IA > Ajustes.
begin;

alter table public.crm_ia_config
  add column if not exists pergunta_tipo text not null default 'Você tem preferência por casa ou apartamento?',
  add column if not exists retomada_tipo text not null default 'Para eu separar as melhores opções: você se imagina mais em casa ou em apartamento?';

alter table public.crm_ia_atendimentos
  add column if not exists tipo_imovel text check (tipo_imovel is null or tipo_imovel in ('casa','apartamento','tanto_faz'));

-- Vale para instalação nova e, no update abaixo, para os ajustes de hoje.
alter table public.crm_ia_config
  alter column personalidade set default 'Você cuida do primeiro atendimento da Zelony Imóveis, imobiliária de Curitiba e região especializada em Minha Casa Minha Vida. Você é simpática, calorosa e paciente, como quem gosta de ajudar alguém a conquistar a casa própria. Fala de um jeito simples e próximo, comemora com a pessoa, chama pelo nome de vez em quando e escreve mensagens curtas, sem emoji.',
  alter column objetivo set default 'Entender o que a pessoa procura, nesta ordem: se quer comprar em Curitiba ou na região metropolitana, se prefere casa ou apartamento, qual é a renda bruta da família e se o nome está limpo. Tirar as dúvidas dela sobre o Minha Casa Minha Vida no caminho. Depois disso, avisar que um corretor continua o atendimento.',
  alter column pergunta_regiao set default 'Você quer comprar em Curitiba ou na região metropolitana?',
  alter column pergunta_renda set default 'Para entender um pouquinho melhor o seu perfil, qual é a renda bruta da família, somando todo mundo que vai comprar junto?',
  alter column pergunta_nome set default 'E o seu nome, hoje, está limpo ou tem alguma restrição?',
  alter column retomada_regiao set default 'Oi, {nome}! Fiquei por aqui para te ajudar. Você pensa em comprar em Curitiba ou em alguma cidade da região metropolitana?',
  alter column retomada_renda set default 'Pode ser um valor aproximado, só para eu entender o seu perfil. Quanto dá, mais ou menos, a renda bruta da família?',
  alter column retomada_nome set default 'Falta só uma coisinha: o seu nome está limpo hoje? Se tiver restrição, pode falar sem problema, isso não impede o atendimento.',
  alter column primeira_mensagem set default 'Oi, {nome}! Aqui é da Zelony Imóveis. Que bom que você se interessou pelo nosso anúncio! Me conta: você quer comprar em Curitiba ou na região metropolitana?',
  alter column mensagem_retorno set default 'Oi, {nome}! Aqui é da Zelony Imóveis de novo. Ainda pensa em conquistar a casa própria? Me conta se prefere Curitiba ou a região metropolitana, que eu te ajudo por aqui.',
  alter column mensagem_qualificado set default 'Obrigada, {nome}! Adorei falar com você. {corretor} vai te chamar para mostrar as melhores opções para o seu perfil.',
  alter column mensagem_desqualificado set default 'Obrigada por responder, {nome}! No momento não temos uma opção que se encaixe no que você precisa, mas o seu contato fica guardado com a gente.',
  alter column pode_prometer set default 'Entrada a partir de R$ 500, parcelada. Imóveis em construção e prontos. Uso do FGTS dentro das regras da Caixa. Simulação com um corretor.',
  alter column nao_pode set default 'Não prometer aprovação de crédito nem valor de subsídio para a pessoa. Não passar valor de parcela nem taxa de juros. Não confirmar unidade disponível. Não dizer em qual faixa a pessoa está.',
  alter column conhecimento set default 'A Zelony trabalha com casas e apartamentos em Curitiba e região metropolitana, em construção e prontos, pelo Minha Casa Minha Vida. Construtoras: VKR Terracota, Tenda e MRV.

Minha Casa Minha Vida, regras de 2026 (Ministério das Cidades):
- Atende famílias com renda bruta de até R$ 13.000 por mês, em quatro faixas: até R$ 3.200, até R$ 5.000, até R$ 9.600 e até R$ 13.000.
- Valor máximo do imóvel: de R$ 210 mil a R$ 275 mil nas duas primeiras faixas, conforme a cidade; até R$ 400 mil na terceira; até R$ 600 mil na quarta.
- Subsídio é um desconto do governo que não precisa ser devolvido. Vale para renda de até R$ 5.000 e, no Sul, chega a R$ 55 mil. Quanto menor a renda, maior tende a ser. Acima de R$ 5.000 não tem subsídio, mas a pessoa continua no programa, com as condições da faixa dela.
- O financiamento vai até 35 anos. Os juros mudam conforme a renda.
- Vale para casa ou apartamento, novo ou usado, pronto ou em construção.
- Não pode ter outro imóvel nem outro financiamento habitacional ativo, e quem já recebeu subsídio parecido nos últimos 10 anos pode não receber de novo.
- Não tem fila nem inscrição: a pessoa escolhe o imóvel e o banco analisa o crédito.
- Não precisa ter FGTS. Quem tem pode usar o saldo para diminuir a entrada.

Em construção ou pronto:
- Em construção: a entrada costuma ser parcelada durante a obra, e a pessoa se muda na entrega das chaves. O corretor informa o prazo de cada obra.
- Pronto: a pessoa pode se mudar depois da assinatura e do registro do contrato. O corretor explica a entrada de cada imóvel.',
  alter column duvidas set default '[{"p": "Preciso dar entrada?", "r": "Sim. A entrada começa em R$ 500 e pode ser parcelada. O corretor confirma as condições de cada imóvel."}, {"p": "Posso usar o FGTS?", "r": "Pode, se a pessoa se encaixa nas regras da Caixa. O saldo ajuda a diminuir a entrada, e o corretor confere."}, {"p": "O que é o subsídio?", "r": "É um desconto do governo no valor do imóvel, que não precisa devolver. Vale para famílias com renda de até R$ 5.000, e o valor sai na simulação com o corretor. Acima disso, dá para usar o programa sem o subsídio."}, {"p": "É melhor em construção ou pronto?", "r": "Depende da pressa. Em construção, a entrada costuma ser parcelada durante a obra; no pronto, a mudança é mais rápida. O corretor mostra os dois."}, {"p": "Já tenho um imóvel, posso participar?", "r": "Em geral, quem já tem imóvel ou um financiamento habitacional ativo não pode usar o programa. O corretor confere o seu caso."}, {"p": "Sou autônomo, consigo financiar?", "r": "Dá para analisar, sim. O corretor explica como comprovar a renda de quem trabalha por conta."}, {"p": "Tenho restrição no nome, dá para comprar?", "r": "Ter restrição não impede o atendimento. O corretor explica os caminhos possíveis."}, {"p": "Quais documentos eu preciso?", "r": "RG, CPF, comprovante de renda e de residência e certidão de estado civil."}]';

update public.crm_ia_config c set
  anterior = (select jsonb_object_agg(e.key, e.value) from jsonb_each(to_jsonb(c)) e
    where e.key in ('personalidade', 'objetivo', 'pergunta_regiao', 'pergunta_renda', 'pergunta_nome', 'retomada_regiao', 'retomada_renda', 'retomada_nome', 'primeira_mensagem', 'mensagem_retorno', 'mensagem_qualificado', 'mensagem_desqualificado', 'pode_prometer', 'nao_pode', 'conhecimento', 'duvidas')),
  personalidade = default,
  objetivo = default,
  pergunta_regiao = default,
  pergunta_renda = default,
  pergunta_nome = default,
  retomada_regiao = default,
  retomada_renda = default,
  retomada_nome = default,
  primeira_mensagem = default,
  mensagem_retorno = default,
  mensagem_qualificado = default,
  mensagem_desqualificado = default,
  pode_prometer = default,
  nao_pode = default,
  conhecimento = default,
  duvidas = default,
  atualizado_em = now()
where id = 1;

-- Igual à versão anterior, agora guardando casa ou apartamento (vira o
-- interesse do lead no CRM).
create or replace function public.crm_ia_responder(p_atend bigint, p jsonb)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare a public.crm_ia_atendimentos%rowtype; g public.crm_regra_nota%rowtype; v_nota smallint; r jsonb; v_roleta bigint; v_corretor bigint; v_nome text;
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
  if v_nota is null or (v_nota = 0 and a.etapa = 'desqualificado') then
    return jsonb_build_object('concluiu', false, 'nota', v_nota);
  end if;
  r := public.crm_receber_lead('ia', jsonb_strip_nulls(jsonb_build_object('interna', true, 'telefone', a.telefone, 'nome', a.nome,
    'renda', a.renda, 'regiao', a.regiao, 'nome_situacao', a.nome_situacao, 'resumo', a.resumo,
    'interesse', case a.tipo_imovel when 'casa' then 'Casa' when 'apartamento' then 'Apartamento' when 'tanto_faz' then 'Casa ou apartamento' end,
    'origem', case when a.origem = 'formulario' or a.anuncio_id is not null then 'Meta Ads' else 'WhatsApp' end,
    'campanha', a.campanha, 'conjunto', a.conjunto, 'anuncio', a.anuncio, 'campanha_id', a.campanha_id, 'conjunto_id', a.conjunto_id, 'anuncio_id', a.anuncio_id)), a.teste);
  -- Se a equipe já tinha preenchido as respostas no CRM, vale a nota de lá.
  v_nota := coalesce((r->>'nota')::smallint, v_nota);
  update public.crm_ia_atendimentos set nota = v_nota, lead_id = (r->>'lead_id')::bigint, concluido_em = coalesce(concluido_em, now()),
      etapa = case when v_nota = 0 then 'desqualificado' else 'roleta' end, etapa_desde = now()
    where id = p_atend;
  insert into public.crm_ia_eventos (atendimento_id, texto) values (p_atend, case when v_nota = 0 then
    'Desqualificado: ' || case when a.renda < g.renda_minima then 'renda abaixo do mínimo' else 'fora da região atendida' end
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
