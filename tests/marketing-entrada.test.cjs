const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const SQL = ler('supabase/migrations/20261221200000_crm_entrada_leads.sql');
const PORTA = ler('supabase/functions/crm-entrada-leads/index.ts');

function tela() {
  const ctx = { console, document: undefined, Date };
  vm.createContext(ctx);
  vm.runInContext(ler('js/crm.js') + '\n' + ler('js/marketing.js'), ctx);
  return ctx;
}

// As funções de leitura da porta de entrada, sem os tipos do TypeScript.
function porta() {
  const ini = PORTA.indexOf('// Minúsculas, sem acento'), fim = PORTA.indexOf('export function lerLead');
  const js = PORTA.slice(ini, fim)
    .replace(/export /g, '')
    .replace(/\((\w+): unknown\)(: [^{]+)?\s*\{/g, '($1) {')
    .replace('(regiao: unknown, cidade: unknown, cidadesRm: string[]): string | null | undefined', '(regiao, cidade, cidadesRm)')
    .replace('(situacao: unknown, limpo: unknown): string | null | undefined', '(situacao, limpo)')
    .replace('let n: number;', 'let n;');
  return new Function(js + '\nreturn { lerRenda, lerRegiao, lerNome };')();
}

test('nota segue a regra do César', () => {
  const { crmCalcularNota } = tela();
  const regra = { renda_alta: 3600, renda_minima: 3000 };
  const casos = [
    [3600, 'curitiba', 'limpo', 3], [3600, 'rm', 'sujo', 2], [3599.99, 'rm', 'limpo', 2], [3000, 'curitiba', 'sujo', 1],
    [2999.99, 'rm', 'limpo', 0], [0, null, null, 0], [9000, 'fora', 'limpo', 0], [null, 'fora', null, 0],
    [9000, 'rm', null, null], [9000, null, 'limpo', null], [null, 'rm', 'limpo', null], [null, null, null, null]
  ];
  for (const [renda, regiao, nome, nota] of casos) assert.equal(crmCalcularNota(renda, regiao, nome, regra), nota, [renda, regiao, nome].join('/'));
  // A regra que grava é a do banco, com os mesmos limites iniciais.
  assert.match(SQL, /renda_alta numeric\(12,2\) not null default 3600/);
  assert.match(SQL, /renda_minima numeric\(12,2\) not null default 3000/);
});

test('renda digitada na tela', () => {
  const { crmLerRenda } = tela();
  assert.equal(crmLerRenda('R$ 4.200,00'), 4200);
  assert.equal(crmLerRenda('4200'), 4200);
  assert.equal(crmLerRenda('3.600'), 3600);
  assert.equal(crmLerRenda('3599,50'), 3599.5);
  assert.equal(crmLerRenda(''), null);
  assert.equal(crmLerRenda('uns 4 mil'), undefined);
});

test('entrada lê renda, região e nome, e não chuta quando há dúvida', () => {
  const { lerRenda, lerRegiao, lerNome } = porta();
  for (const [v, r] of [[4200, 4200], ['4.200,00', 4200], ['R$ 3.600', 3600], ['3,5 mil', 3500], ['5k', 5000], ['4,200.00', 4200], ['4200,5', 4200.5], ['0', 0], ['', null], [null, null]]) assert.equal(lerRenda(v), r, String(v));
  for (const v of ['3000 a 3500', 'uns 4 mil', 3.6, '4', -10, {}, 'não sei', '1.2.3']) assert.equal(lerRenda(v), undefined, String(v));
  const rm = ['São José dos Pinhais', 'Pinhais', 'Araucária'];
  assert.equal(lerRegiao('Curitiba - PR', null, rm), 'curitiba');
  assert.equal(lerRegiao(null, 'sao jose dos pinhais/PR', rm), 'rm');
  assert.equal(lerRegiao('RM', null, rm), 'rm');
  assert.equal(lerRegiao('fora', null, rm), 'fora');
  assert.equal(lerRegiao('', '', rm), null);
  // Bairro ou cidade desconhecida não desqualifica: fica para alguém conferir.
  assert.equal(lerRegiao('Portão', null, rm), undefined);
  assert.equal(lerNome(null, true), 'limpo');
  assert.equal(lerNome(null, false), 'sujo');
  assert.equal(lerNome(null, 'não'), 'sujo');
  assert.equal(lerNome('Sem restrição', null), 'limpo');
  assert.equal(lerNome(null, null), null);
  assert.equal(lerNome('não', null), undefined);
});

test('entrada fechada: chave conferida antes de ler o lead, tabelas e funções sem acesso público', () => {
  assert.ok(PORTA.indexOf('iguais(await sha256(chave)') < PORTA.indexOf('await req.text()'));
  assert.match(ler('supabase/config.toml'), /\[functions\.crm-entrada-leads\]\nverify_jwt = false/);
  for (const t of ['crm_regra_nota', 'crm_entradas', 'crm_entradas_log']) assert.match(SQL, new RegExp(`alter table public\\.${t} enable row level security`));
  assert.match(SQL, /revoke all on public\.crm_regra_nota, public\.crm_entradas, public\.crm_entradas_log from anon, authenticated/);
  assert.doesNotMatch(SQL, /create policy/i);
  for (const f of ['crm_calcular_nota', 'crm_telefone_variantes', 'crm_receber_lead', 'crm_qualificar_lead']) assert.match(SQL, new RegExp(`revoke all on function public\\.${f}\\([^)]*\\) from public, anon, authenticated`));
  // A tela nunca recebe o hash da chave.
  const fn = ler('supabase/functions/usuario-self-service/index.ts');
  assert.doesNotMatch(fn, /select\("[^"]*chave_hash/);
});

test('Marketing tem a mesma trava do CRM e começa escondido', () => {
  assert.match(ler('index.html'), /id="sb-marketing"[^>]*style="display:none;"/);
  assert.match(ler('js/auth.js'), /m === 'marketing' && !\(typeof mktPodeAcessar === 'function' && mktPodeAcessar\(\)\)/);
  const ctx = tela();
  assert.equal(ctx.mktPodeAcessar(), false);
});

test('filtro por nota no funil', () => {
  const { crmFiltrar } = tela();
  const etapas = [{ id: 1, nome: 'Novo', tipo: 'andamento', ordem: 1, expira_regra: 'nao_expira', ativa: true }];
  const leads = [{ id: 1, etapa_id: 1, nota: 3 }, { id: 2, etapa_id: 1, nota: 1 }, { id: 3, etapa_id: 1, nota: null }];
  const ids = notas => Array.from(crmFiltrar(leads, { etapas, notas: new Set(notas) }, Date.now()), i => i.lead.id).sort();
  assert.deepEqual(ids(['3', 'sem']), [1, 3]);
  assert.deepEqual(ids([]), [1, 2, 3]);
});
