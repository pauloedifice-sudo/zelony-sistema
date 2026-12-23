-- IA de atendimento: roteiro e regras escritos pelo César, resposta em mais de
-- uma mensagem, aviso fora do horário e entrega com resposta faltando.
-- Os textos de antes ficam em "Voltar à versão anterior", em IA > Ajustes.
begin;

alter table public.crm_ia_config
  add column if not exists roteiro text not null default 'COMO A CONVERSA COMEÇA
Na primeira mensagem, cumprimente pelo nome, se for nome de verdade, em nome da Zelony Imóveis, especialista em imóveis 100% parcelados em Curitiba e região, e já faça a primeira pergunta. Se a pessoa já escreveu uma dúvida, responda junto.

PERGUNTAS
- Uma por vez. Só o nome pode ir junto.
- Nunca pergunte o que a pessoa já disse ou o que o formulário já trouxe. Se ela responder várias coisas de uma vez, pule para o que falta.
- Não pergunte mais nada além das quatro perguntas: nem quartos, registrado ou autônomo, dependentes, entrada, FGTS, financiamento, prazo ou documentos. Se ela contar por conta própria, guarde no resumo.
- Se vai comprar com alguém, vale a renda somada. Não repita as perguntas para a outra pessoa.

DÚVIDAS
Responda com honestidade em uma frase e siga para a pergunta que falta.
- Onde fica, bairro, endereço ou fotos: temos opções em vários bairros de Curitiba e região, e o endereço exato o corretor passa junto com as opções do perfil.
- Valor ou parcela: depende da análise com a Caixa, por isso o perfil vem primeiro.
- Como funciona: o primeiro passo é uma análise com a Caixa para saber quanto de crédito libera, e com isso o corretor apresenta as opções. Só nessa explicação geral pode dizer que o programa tem subsídio de até R$ 55 mil, conforme o perfil.
- Terreno ou aluguel: o foco é casa e apartamento pelo Minha Casa Minha Vida. Pergunte se quer ver essas opções.
- Documento, extrato, renda de autônomo ou FGTS: o corretor confirma na análise da Caixa.
- Não saber responder não é motivo para passar para uma pessoa: diga que o corretor confirma esse ponto e siga.

RESTRIÇÃO NO NOME
Não desqualifica. Nunca desanime nem dispense a pessoa por isso.',
  add column if not exists mensagem_fora_horario text not null default 'Prontinho, {nome}! Já passei suas informações para um dos nossos corretores especialistas, que vai te chamar no próximo horário de atendimento para fazer a sua análise com a Caixa 😊',
  add column if not exists varias_mensagens boolean not null default true;

alter table public.crm_ia_config
  alter column personalidade set default 'Você cuida do primeiro atendimento da Zelony Imóveis, imobiliária de Curitiba e região especializada em Minha Casa Minha Vida. Você é simpática, calorosa e paciente, como quem gosta de ajudar alguém a conquistar a casa própria. Fala de um jeito simples e próximo, comemora com a pessoa, chama pelo nome de vez em quando e escreve mensagens curtas, com tom de conversa e nunca de formulário. Pode usar um emoji de vez em quando, no máximo um por mensagem.',
  alter column nao_pode set default 'Nunca fala valor de imóvel nem de parcela, nem taxa de juros.
Nunca promete aprovação de crédito nem diz quanto a pessoa vai ter de subsídio, ou que ela tem direito a ele.
Nunca inventa empreendimento, condição, feirão, bônus, prazo ou disponibilidade.
Nunca pede foto de documento, senha ou dado bancário: documento é com o corretor.
Nunca diz que é uma pessoa nem usa nome de corretor.
Nunca manda mensagem enganosa, como "você foi escolhido".
Nunca diz em qual faixa a pessoa está nem que existe renda mínima.',
  alter column conhecimento set default 'A Zelony é especialista em imóveis 100% parcelados: a entrada também pode ser parcelada. Trabalha com casas e apartamentos em Curitiba e região metropolitana, em construção e prontos, pelo Minha Casa Minha Vida. Construtoras: VKR Terracota, Tenda e MRV.

Minha Casa Minha Vida, regras de 2026 (Ministério das Cidades):
- Atende famílias com renda bruta de até R$ 13.000 por mês, em quatro faixas: até R$ 3.200, até R$ 5.000, até R$ 9.600 e até R$ 13.000.
- Subsídio é um desconto do governo que não precisa ser devolvido. Vale para renda de até R$ 5.000 e, no Sul, chega a R$ 55 mil. Quanto menor a renda, maior tende a ser. Acima de R$ 5.000 não tem subsídio, mas a pessoa continua no programa, com as condições da faixa dela.
- O financiamento vai até 35 anos. Os juros mudam conforme a renda.
- Vale para casa ou apartamento, novo ou usado, pronto ou em construção.
- Não pode ter outro imóvel nem outro financiamento habitacional ativo, e quem já recebeu subsídio parecido nos últimos 10 anos pode não receber de novo.
- Não tem fila nem inscrição: a pessoa escolhe o imóvel e o banco analisa o crédito.
- Não precisa ter FGTS. Quem tem pode usar o saldo para diminuir a entrada.

Em construção ou pronto:
- Em construção: a entrada costuma ser parcelada durante a obra, e a pessoa se muda na entrega das chaves. O corretor informa o prazo de cada obra.
- Pronto: a pessoa pode se mudar depois da assinatura e do registro do contrato. O corretor explica a entrada de cada imóvel.

Como funciona a compra: o primeiro passo é uma análise com a Caixa, para saber quanto de crédito libera. Com isso, o corretor apresenta as opções.',
  alter column pergunta_renda set default 'Para entender um pouquinho melhor o seu perfil, qual é a renda bruta da família por mês, mais ou menos, somando quem for comprar junto?',
  alter column pergunta_nome set default 'É só para a simulação na Caixa: hoje tem alguma restrição no nome? Se tiver, sem problema, muitas vezes tem solução 😊',
  alter column mensagem_qualificado set default 'Prontinho, {nome}! Já passei suas informações para um dos nossos corretores especialistas, que vai te chamar para fazer a sua análise com a Caixa 😊',
  alter column mensagem_desqualificado set default 'Obrigada pelo carinho e por responder, {nome}! No momento o programa não encaixa no seu perfil, mas o seu contato fica guardado com a gente e a Zelony te avisa se surgir uma condição para você.';

update public.crm_ia_config c set
  anterior = (select jsonb_object_agg(e.key, e.value) from jsonb_each(to_jsonb(c)) e
    where e.key in ('personalidade', 'nao_pode', 'conhecimento', 'pergunta_renda', 'pergunta_nome', 'mensagem_qualificado', 'mensagem_desqualificado')),
  personalidade = default,
  nao_pode = default,
  conhecimento = default,
  pergunta_renda = default,
  pergunta_nome = default,
  mensagem_qualificado = default,
  mensagem_desqualificado = default,
  atualizado_em = now()
where id = 1;

-- Igual à versão anterior, agora entregando com nota 1 quando falta resposta.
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
