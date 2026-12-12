-- FINANÇAS PESSOAIS: Open Finance (Pluggy / MeuPluggy)
-- Saldo informado pelo banco nas contas conectadas. O saldo calculado pelo
-- sistema continua valendo para contas digitadas à mão.
alter table public.fp_contas add column if not exists saldo_banco numeric(14,2);
alter table public.fp_contas add column if not exists saldo_banco_em timestamptz;
