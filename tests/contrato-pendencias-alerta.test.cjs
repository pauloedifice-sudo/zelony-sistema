const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const alertaSource = fs.readFileSync(path.join(root, 'supabase/functions/contrato-pendencias-alerta/index.ts'), 'utf8').replace(/\r\n/g, '\n');
const webhookSource = fs.readFileSync(path.join(root, 'supabase/functions/clicksign-webhook/index.ts'), 'utf8').replace(/\r\n/g, '\n');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261214120000_contrato_pendencia_alertas.sql'), 'utf8');

function sourceFunction(source, name) {
  const declarations = [...source.matchAll(new RegExp('^(?:async )?function ' + name + '\\(', 'gm'))];
  assert.ok(declarations.length, `Funcao nao encontrada: ${name}`);
  const start = declarations.at(-1).index;
  let depth = 0;
  let started = false;
  for (let index = start; index < source.length; index++) {
    if (source[index] === '{') { depth++; started = true; }
    if (source[index] === '}') depth--;
    if (started && depth === 0) return source.slice(start, index + 1);
  }
  throw new Error(`Fim da funcao nao encontrado: ${name}`);
}

const plain = (v) => JSON.parse(JSON.stringify(v));

function carregarAlerta() {
  const context = vm.createContext({ HORAS_ENTRE_ALERTAS: 24, HORA_INICIO_ENVIO: 8, HORA_FIM_ENVIO: 20 });
  for (const nome of ['normalizePhoneToZapi', 'cpaNormalizar', 'cpaPapelLider', 'cpaHoraBrasilia', 'cpaDentroDoHorario',
    'cpaAlertaDevido', 'cpaLideresDaEquipe', 'cpaDestinatarios', 'cpaPrimeiroNome', 'cpaDataBr', 'cpaDiasDesde', 'cpaMensagem']) {
    vm.runInContext(sourceFunction(alertaSource, nome), context);
  }
  return context;
}

const USUARIOS = [
  { id: 1, nome: 'ANA GERENTE', perfil: 'Gerente', equipe: 'KALI', unidade: 'Centro', status: 'Ativo', tel: '(41) 99999-0001' },
  { id: 2, nome: 'BRUNO CAPITAO', perfil: 'CapitÃ£o', equipe: 'Kali ', unidade: 'Ambas', status: 'Ativo', tel: '41999990002' },
  { id: 3, nome: 'CARLA', perfil: 'Capitão', equipe: 'KALI', unidade: 'Centro', status: 'Inativo', tel: '41999990003' },
  { id: 4, nome: 'DANI', perfil: 'Gerente', equipe: 'KALI', unidade: 'Cristo Rei', status: 'Ativo', tel: '41999990004' },
  { id: 5, nome: 'EDU', perfil: 'Corretor', equipe: 'KALI', unidade: 'Centro', status: 'Ativo', tel: '41999990005' },
  { id: 6, nome: 'FABI DIRETORA', perfil: 'Diretor', equipe: '', unidade: 'Centro', status: 'Ativo', tel: '41999990006' },
  { id: 7, nome: 'GABI', perfil: 'Gerente', equipe: 'ZELONY', unidade: 'Centro', status: 'Ativo', tel: '', recebe_whatsapp: true },
  { id: 8, nome: 'HUGO', perfil: 'Capitão', equipe: 'ZELONY', unidade: 'Centro', status: 'Ativo', tel: '41999990008', recebe_whatsapp: false },
];

test('avisa gerente e capitao ativos da equipe e unidade do corretor', () => {
  const ctx = carregarAlerta();
  const lista = ctx.cpaDestinatarios(USUARIOS, { equipe: 'KALI', unidade: 'Centro' });
  assert.deepEqual(plain(lista).map((d) => [d.usuarioId, d.papel, d.telefone]), [
    [1, 'gerente', '5541999990001'],
    [2, 'capitao', '5541999990002'],
  ]);
});

test('lider sem telefone ou com WhatsApp desligado fica registrado como pulado', () => {
  const ctx = carregarAlerta();
  const lista = ctx.cpaDestinatarios(USUARIOS, { equipe: 'ZELONY', unidade: 'Centro' });
  assert.deepEqual(plain(lista).map((d) => [d.usuarioId, d.pular]), [[7, 'sem_telefone'], [8, 'whatsapp_desligado']]);
});

test('equipe sem lider avisa quem enviou o convite', () => {
  const ctx = carregarAlerta();
  const lista = ctx.cpaDestinatarios(USUARIOS, { equipe: 'MASTER', unidade: 'Centro', criado_por_id: 6 });
  assert.deepEqual(plain(lista).map((d) => [d.usuarioId, d.papel]), [[6, 'quem_enviou']]);
});

test('primeiro aviso so depois de 24h e depois a cada 24h', () => {
  const ctx = carregarAlerta();
  const marco = '2026-12-14T12:00:00Z';
  assert.equal(ctx.cpaAlertaDevido(marco, null, '2026-12-15T10:00:00Z'), false);
  assert.equal(ctx.cpaAlertaDevido(marco, null, '2026-12-15T11:55:00Z'), true);
  assert.equal(ctx.cpaAlertaDevido(marco, '2026-12-15T12:00:00Z', '2026-12-16T09:00:00Z'), false);
  assert.equal(ctx.cpaAlertaDevido(marco, '2026-12-15T12:00:00Z', '2026-12-16T12:00:00Z'), true);
  assert.equal(ctx.cpaAlertaDevido(null, null, '2026-12-16T12:00:00Z'), false);
});

test('so envia entre 8h e 20h de Brasilia', () => {
  const ctx = carregarAlerta();
  assert.equal(ctx.cpaDentroDoHorario('2026-12-14T10:59:00Z'), false); // 7h59
  assert.equal(ctx.cpaDentroDoHorario('2026-12-14T11:00:00Z'), true); // 8h
  assert.equal(ctx.cpaDentroDoHorario('2026-12-14T22:59:00Z'), true); // 19h59
  assert.equal(ctx.cpaDentroDoHorario('2026-12-14T23:00:00Z'), false); // 20h
});

test('mensagens citam o corretor, a equipe e o que fazer', () => {
  const ctx = carregarAlerta();
  const contrato = { nome: 'NYCOLLY PERES', equipe: 'KALI', criado_em: '2026-12-14T19:34:00Z', assinado_em: '2026-12-14T19:56:00Z' };
  const assinatura = ctx.cpaMensagem('assinatura', contrato, 'ANA GERENTE', '2026-12-16T13:00:00Z');
  assert.match(assinatura, /Contrato pendente de assinatura/);
  assert.match(assinatura, /Olá, Ana!/);
  assert.match(assinatura, /\*NYCOLLY PERES\* \(equipe KALI\)/);
  assert.match(assinatura, /em 14\/12\/2026/);
  assert.match(assinatura, /\(1 dia\)/);
  const cadastro = ctx.cpaMensagem('cadastro', contrato, 'BRUNO', '2026-12-17T13:00:00Z');
  assert.match(cadastro, /Cadastro pendente no sistema/);
  assert.match(cadastro, /assinou o contrato em 14\/12\/2026/);
  assert.match(cadastro, /\(2 dias\)/);
});

test('cadastro so e cobrado enquanto o usuario segue Pendente', () => {
  assert.match(alertaSource, /cpaNormalizar\(usuario\.status\) !== "pendente"/);
  assert.match(alertaSource, /\.eq\("status", "aguardando_assinatura"\)/);
});

test('migracao cria controle de alertas e log fechado ao publico', () => {
  assert.match(migration, /alerta_assinatura_ultimo_em timestamptz/);
  assert.match(migration, /alerta_cadastro_ultimo_em timestamptz/);
  assert.match(migration, /create table if not exists public\.contrato_pendencia_alertas/);
  assert.match(migration, /revoke all on table public\.contrato_pendencia_alertas from public, anon, authenticated/);
});

function carregarWebhook() {
  const context = vm.createContext({ EMAIL_RE: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi });
  vm.runInContext(sourceFunction(webhookSource, 'extractEmails').replace('(value: unknown): string[]', '(value)'), context);
  vm.runInContext(sourceFunction(webhookSource, 'corretorAssinouNoPayload'), context);
  return context;
}

const historico = (assinantes) => ({
  events: [
    { name: 'signature_started', data: { signer: { email: 'corretor@x.com' } } },
    ...assinantes.map((email) => ({ name: 'sign', data: { signer: { email } } })),
  ],
});

test('webhook: assinatura da Zelony nao conta como assinatura do corretor', () => {
  const ctx = carregarWebhook();
  const payload = { event: { name: 'sign', data: { signer: { email: 'contato@zelonyimoveis.com' } } }, document: historico([]) };
  assert.equal(ctx.corretorAssinouNoPayload(payload, 'sign', 'corretor@x.com'), false);
  const doCorretor = { event: { name: 'sign', data: { signer: { email: 'Corretor@X.com' } } }, document: historico([]) };
  assert.equal(ctx.corretorAssinouNoPayload(doCorretor, 'sign', 'corretor@x.com'), true);
});

test('webhook: fechamento so libera quando o historico tem a assinatura do corretor', () => {
  const ctx = carregarWebhook();
  const soZelony = { event: { name: 'auto_close', data: {} }, document: historico(['contato@zelonyimoveis.com']) };
  assert.equal(ctx.corretorAssinouNoPayload(soZelony, 'auto_close', 'corretor@x.com'), false);
  const ambos = { event: { name: 'document_closed', data: {} }, document: historico(['corretor@x.com', 'contato@zelonyimoveis.com']) };
  assert.equal(ctx.corretorAssinouNoPayload(ambos, 'document_closed', 'corretor@x.com'), true);
  const adicionado = { event: { name: 'add_signer', data: { signers: [{ email: 'corretor@x.com' }] } } };
  assert.equal(ctx.corretorAssinouNoPayload(adicionado, 'add_signer', 'corretor@x.com'), false);
});

test('webhook: cancelamento e prazo vencido sem assinatura encerram o contrato', () => {
  assert.match(webhookSource, /const eventoDeCancelamento = \/\^\(cancel\|canceled\)\$\/i/);
  assert.match(webhookSource, /if \(eventoDeCancelamento \|\| \(!corretorAssinou && \(eventoDeFechamento \|\| eventoDePrazo\)\)\)/);
  assert.match(webhookSource, /status: "cancelado"/);
});
