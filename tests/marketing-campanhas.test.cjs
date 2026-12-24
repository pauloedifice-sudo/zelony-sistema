const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { stripTypeScriptTypes } = require('node:module');

const root = path.resolve(__dirname, '..');
const ler = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const FN = ler('supabase/functions/usuario-self-service/index.ts');
const semTipos = typeof stripTypeScriptTypes === 'function' ? false : 'Node sem stripTypeScriptTypes';

function tela() {
  const ctx = { console, document: undefined, Date };
  vm.createContext(ctx);
  vm.runInContext(['js/crm.js', 'js/marketing.js', 'js/marketing-campanhas.js'].map(ler).join('\n'), ctx);
  return ctx;
}

// Trecho da Meta na função, com a rede e o banco de mentira.
function servidor({ graph, token = 'segredo', cache = {}, leads = [] } = {}) {
  const src = FN.slice(FN.indexOf('const META_API'), FN.indexOf('// Tela Marketing > Entrada de leads'));
  const js = stripTypeScriptTypes(src);
  const pedidos = [];
  const fetchFalso = async (url, op) => {
    const u = new URL(url); pedidos.push({ url: u, auth: op.headers.Authorization });
    const r = graph(u.pathname.replace('/v27.0/', ''), u.searchParams);
    return { ok: !r.error, status: r.error ? 400 : 200, json: async () => r };
  };
  const consulta = dados => { const q = { then: (f, g) => Promise.resolve({ data: dados, error: null }).then(f, g) }; for (const m of ['select', 'eq', 'or', 'gte', 'lt', 'order', 'range']) q[m] = () => q; return q; };
  const supabase = { from: t => t === 'crm_meta_cache' ? {
    select: () => ({ eq: (_, k) => ({ maybeSingle: async () => ({ data: cache[k] || null, error: null }) }) }),
    upsert: async l => { cache[l.chave] = l; return { error: null }; }, delete: () => ({ lt: async () => ({}) })
  } : consulta(t === 'crm_etapas' ? [{ id: 9 }] : leads) };
  const corpo = `const crmEntradasAuth = async () => ({ supabase: sb, config: true }), jsonResponse = (b, o = {}) => ({ status: o.status || 200, ...b });\n${js}\nreturn { crmMetaPainel, crmMetaCampanha, metaPeriodo };`;
  const api = new Function('sb', 'fetch', 'Deno', 'console', corpo)(supabase, fetchFalso, { env: { get: () => token } }, { error() {} });
  return { ...api, pedidos, cache };
}
const linha = (c, extra) => ({ campaign_id: c, campaign_name: 'Camp ' + c, spend: '10.50', impressions: '1000', inline_link_clicks: '20', actions: [{ action_type: 'lead', value: '9' }, { action_type: 'onsite_conversion.lead_grouped', value: '4' }, { action_type: 'onsite_conversion.messaging_conversation_started_7d', value: '3' }], ...extra });
const conta = id => ({ account_id: id, name: 'Conta ' + id, account_status: 1, currency: 'BRL' });
const PER = { de: '2026-12-01', ate: '2026-12-02' };

test('painel lê todas as páginas, não soma o lead duas vezes e não vaza a chave', { skip: semTipos }, async () => {
  const s = servidor({
    leads: [{ campanha: 'Camp 1', meta_campanha_id: '1', nota: 3, etapa_id: 9 }],
    graph: (c, q) => {
      if (c === 'me/adaccounts') return { data: [conta('77')] };
      if (c.endsWith('/campaigns')) return { data: [{ id: '1', effective_status: 'ACTIVE' }] };
      if (q.get('breakdowns')) return { data: [linha('1', { age: '25-34', gender: 'male' })] };
      if (!q.get('time_increment')) return { data: [] };
      return q.get('after') ? { data: [linha('1', { date_start: '2026-12-02' })] } : { data: [linha('1', { date_start: '2026-12-01' })], paging: { cursors: { after: 'x' }, next: 'https://graph.facebook.com/?access_token=segredo' } };
    }
  });
  const r = await s.crmMetaPainel({}, PER);
  assert.equal(r.dias.length, 2);
  assert.deepEqual([r.dias[0].g, r.dias[0].f, r.dias[0].w], [10.5, 4, 3]);
  assert.equal(r.campanhas['1'].status, 'ACTIVE');
  assert.deepEqual(r.leads, [{ c: '1', nome: 'Camp 1', nota: 3, venda: true }]);
  assert.doesNotMatch(JSON.stringify([r, s.cache]), /segredo/);
  assert.ok(s.pedidos.every(p => p.auth === 'Bearer segredo' && !p.url.href.includes('segredo')));
  // O período anterior tem o mesmo tamanho.
  assert.ok(s.pedidos.some(p => p.url.searchParams.get('time_range') === '{"since":"2026-11-29","until":"2026-11-30"}'));
  // Pedir de novo em seguida não consulta a Meta outra vez.
  const n = s.pedidos.length;
  await s.crmMetaPainel({}, { ...PER, atualizar: true });
  assert.equal(s.pedidos.length, n);
});

test('recusa da Meta: conta com erro não derruba as outras, limite mostra o último guardado', { skip: semTipos }, async () => {
  const graph = c => c === 'me/adaccounts' ? { data: [conta('1'), conta('2')] } : c.startsWith('act_2') ? { error: { code: 200, message: 'x' } } : { data: [] };
  const r = await servidor({ graph }).crmMetaPainel({}, PER);
  assert.match(r.contas[1].erro, /ads_read/);
  assert.equal(r.contas[0].erro, '');
  const limite = () => ({ error: { code: 17, message: 'x' } });
  assert.equal((await servidor({ graph: limite }).crmMetaPainel({}, PER)).status, 400);
  const velho = { dados: { contas: [] }, em: '2026-12-01T00:00:00Z' };
  assert.match((await servidor({ graph: limite, cache: { 'painel:2026-12-01:2026-12-02': velho } }).crmMetaPainel({}, PER)).aviso, /esperar/);
  assert.equal((await servidor({ token: '' }).crmMetaPainel({}, PER)).conectado, false);
});

test('período e campanha inválidos não chegam na Meta', { skip: semTipos }, async () => {
  const s = servidor();
  for (const p of [{}, { de: '2026-12-02', ate: '2026-12-01' }, { de: '2026-02-30', ate: '2026-03-01' }, { de: '2026-01-01', ate: '2026-12-01' }]) assert.equal(s.metaPeriodo(p), null);
  assert.equal((await s.crmMetaCampanha({}, { ...PER, id: '../me' })).status, 400);
  assert.equal(s.pedidos.length, 0);
});

test('tela: períodos, filtro por campanha e lead ligado pelo nome', () => {
  const { mkcDatas, mkcResumo, mkcTeto } = tela();
  const p = v => { const d = mkcDatas(v, '2026-03-05'); return d.de + ' ' + d.ate; };
  assert.deepEqual(['ontem', '7', 'mes', 'passado'].map(p), ['2026-03-04 2026-03-04', '2026-02-27 2026-03-05', '2026-03-01 2026-03-05', '2026-02-01 2026-02-28']);
  const n = { g: 10, i: 100, k: 5, f: 2, w: 1 };
  const d = { campanhas: { 1: { nome: 'A', conta: 'x' }, 2: { nome: 'B', conta: 'y' } }, dias: [{ c: '1', d: 'd1', ...n }, { c: '2', d: 'd1', ...n }], antes: [], publico: [], leads: [{ c: '', nome: ' a ', nota: 2, venda: false }, { c: '2', nome: '', nota: 0, venda: false }, { c: '', nome: 'outra', nota: 3, venda: true }] };
  const tudo = mkcResumo(d, {}), so = mkcResumo(d, { campanha: '1' });
  assert.deepEqual([tudo.total.g, tudo.total.qualif, tudo.total.vendas], [20, 2, 1]);
  assert.deepEqual([so.total.g, so.total.qualif, so.campanhas.length], [10, 1, 1]);
  for (const m of [0, 1, 3, 7, 73, 292, 45144]) assert.ok(mkcTeto(m) >= m && mkcTeto(m) <= Math.max(4, m * 2.6), String(m));
});

test('cache da Meta fechado ao público e módulo carregado na página', () => {
  const sql = ler('supabase/migrations/20261224120000_marketing_meta.sql');
  assert.match(sql, /crm_meta_cache enable row level security/);
  assert.match(sql, /revoke all on public\.crm_meta_cache from anon, authenticated/);
  assert.match(ler('index.html'), /marketing\.js[^\n]+\n<script src="js\/marketing-campanhas\.js/);
});
