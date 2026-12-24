-- IA de atendimento: a pergunta de casa ou apartamento sai da conversa.
-- As colunas ficam: a preferência ainda é guardada quando a pessoa conta.
begin;

update public.crm_ia_config set
  objetivo = replace(objetivo, ' se prefere casa ou apartamento,', ''),
  roteiro = replace(roteiro, 'além das quatro perguntas: nem quartos,', 'além das três perguntas: nem casa ou apartamento, quartos,'),
  atualizado_em = now()
where id = 1;

commit;
