-- IA de atendimento: mensagem própria para quem quer comprar fora da região, e
-- texto novo para a renda abaixo da mínima (só troca se ninguém mexeu nele).
begin;

alter table public.crm_ia_config
  add column if not exists mensagem_fora_regiao text not null default 'Obrigada por responder, {nome}! No momento a gente não atende nessa região, só em Curitiba e região metropolitana. Se um dia quiser comprar por aqui, é só me chamar 😊',
  alter column mensagem_desqualificado set default 'Obrigada por responder, {nome}! No momento não tenho uma opção para te oferecer, mas o seu contato fica guardado com a gente e a Zelony te avisa se surgir uma condição para você.';

update public.crm_ia_config set mensagem_desqualificado = default, atualizado_em = now()
where id = 1 and mensagem_desqualificado like 'Obrigada pelo carinho e por responder%';

commit;
