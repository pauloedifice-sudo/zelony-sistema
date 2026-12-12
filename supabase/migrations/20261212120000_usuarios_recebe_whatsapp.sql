-- Usuários: chave "Recebe avisos de vendas no WhatsApp?" (12/12/2026)
-- Padrão true: ninguém deixa de receber até alguém desligar no cadastro.
alter table public.usuarios
  add column if not exists recebe_whatsapp boolean not null default true;

comment on column public.usuarios.recebe_whatsapp is
  'Quando false, a Edge Function zapi-venda-etapa não envia avisos de venda para este usuário (o telefone continua salvo).';
