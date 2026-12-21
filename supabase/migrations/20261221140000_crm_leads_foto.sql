-- Foto de perfil do WhatsApp do cliente (link que a Evolution devolve; expira, por isso é renovado a cada 24h).
alter table public.crm_leads add column if not exists wa_foto_url text;
alter table public.crm_leads add column if not exists wa_foto_em timestamptz;
