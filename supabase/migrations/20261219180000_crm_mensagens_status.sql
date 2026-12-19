-- CRM: situação da mensagem enviada pelo corretor, igual aos tiques do WhatsApp.
-- pendente (relógio), enviada (1 tique), entregue (2 tiques), lida (2 tiques coloridos), erro.
alter table public.crm_mensagens add column if not exists status text
  check (status in ('pendente','enviada','entregue','lida','erro'));
