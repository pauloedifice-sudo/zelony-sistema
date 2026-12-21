const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

function contexto({ perfil, resposta, falha }) {
  const chamadas = [];
  const menu = { style: { display: 'none' } };
  const ctx = {
    console: { warn() {}, log() {}, error() {} },
    usuarioLogado: { id: 1, perfil },
    getPerfil: p => p,
    appPodePersistirNoSupabase: () => true,
    document: { getElementById: id => (id === 'sb-crm' ? menu : null) },
    folhaPagamentoInvocarProtegido: async (action) => { chamadas.push(action); if (falha) throw new Error('x'); return resposta; }
  };
  vm.createContext(ctx);
  vm.runInContext(ler('js/crm.js'), ctx);
  return { ctx, chamadas, menu };
}

test('CRM começa fechado e com o menu escondido', () => {
  const { ctx } = contexto({ perfil: 'dir' });
  assert.equal(ctx.crmPodeAcessar(), false);
  assert.match(ler('index.html'), /id="sb-crm"[^>]*style="display:none;"/);
});

test('só libera quando o servidor responde permitido: true', async () => {
  const ok = contexto({ perfil: 'dir', resposta: { ok: true, permitido: true } });
  await ok.ctx.crmVerificarAcesso();
  assert.equal(ok.ctx.crmPodeAcessar(), true);
  assert.equal(ok.menu.style.display, 'flex');

  const nao = contexto({ perfil: 'dir', resposta: { ok: true, permitido: false } });
  await nao.ctx.crmVerificarAcesso();
  assert.equal(nao.ctx.crmPodeAcessar(), false);
  assert.equal(nao.menu.style.display, 'none');

  const estranho = contexto({ perfil: 'dono', resposta: { ok: true, permitido: 'sim' } });
  await estranho.ctx.crmVerificarAcesso();
  assert.equal(estranho.ctx.crmPodeAcessar(), false);
});

test('erro na verificação mantém fechado', async () => {
  const { ctx, menu } = contexto({ perfil: 'dir', falha: true });
  await ctx.crmVerificarAcesso();
  assert.equal(ctx.crmPodeAcessar(), false);
  assert.equal(menu.style.display, 'none');
});

test('outros perfis nem perguntam ao servidor', async () => {
  for (const perfil of ['ger', 'cap', 'cor', 'fin', 'rh']) {
    const { ctx, chamadas } = contexto({ perfil, resposta: { ok: true, permitido: true } });
    await ctx.crmVerificarAcesso();
    assert.equal(chamadas.length, 0);
    assert.equal(ctx.crmPodeAcessar(), false);
  }
});

test('setMod bloqueia o CRM sem permissão e a função confere o id em crm_acessos', () => {
  const auth = ler('js/auth.js');
  assert.match(auth, /if \(m === 'crm' && !\(typeof crmPodeAcessar === 'function' && crmPodeAcessar\(\)\)\)/);
  const fn = ler('supabase/functions/usuario-self-service/index.ts');
  assert.match(fn, /from\("crm_acessos"\)\.select\("usuario_id"\)\.eq\("usuario_id", usuarioId\)/);
  const sql = ler('supabase/migrations/20261218120000_crm_acessos.sql');
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.crm_acessos from anon, authenticated/);
  assert.doesNotMatch(sql, /create policy/i);
});

function puro() {
  const ctx = { console, document: undefined, Date };
  vm.createContext(ctx);
  vm.runInContext(ler('js/crm.js'), ctx);
  return ctx;
}

const H = 3600000;
const AGORA = Date.parse('2026-12-18T15:00:00-03:00');
const ETAPAS = [
  { id: 1, nome: 'Novo', tipo: 'andamento', ordem: 1, expira_regra: 'sem_atualizacao', expira_minutos: 30, ativa: true },
  { id: 2, nome: 'Em contato', tipo: 'andamento', ordem: 2, expira_regra: 'sem_atualizacao', expira_minutos: 2880, ativa: true },
  { id: 3, nome: 'Visita', tipo: 'andamento', ordem: 3, expira_regra: 'apos_acao', expira_minutos: 1440, ativa: true },
  { id: 5, nome: 'Venda', tipo: 'ganho', ordem: 5, expira_regra: 'nao_expira', expira_minutos: null, ativa: true },
  { id: 6, nome: 'Perdido', tipo: 'perdido', ordem: 6, expira_regra: 'nao_expira', expira_minutos: null, ativa: true }
];
const iso = ms => new Date(ms).toISOString();

test('lead fica vencido pela regra da etapa', () => {
  const ctx = puro();
  const novo = { id: 1, etapa_id: 1, ultima_interacao_em: iso(AGORA - 40 * 60000), proxima_acao: null };
  assert.equal(ctx.crmSituacao(novo, ETAPAS[0], AGORA).vencido, true);
  const recente = { id: 2, etapa_id: 1, ultima_interacao_em: iso(AGORA - 10 * 60000), proxima_acao: 'Ligar', proxima_acao_em: iso(AGORA + H) };
  const s = ctx.crmSituacao(recente, ETAPAS[0], AGORA);
  assert.equal(s.vencido, false); assert.equal(s.semAcao, false); assert.equal(s.atrasada, false);
  const visita = { id: 3, etapa_id: 3, ultima_interacao_em: iso(AGORA - 50 * H), proxima_acao: 'Visita', proxima_acao_em: iso(AGORA - 2 * H) };
  const sv = ctx.crmSituacao(visita, ETAPAS[2], AGORA);
  assert.equal(sv.atrasada, true); assert.equal(sv.vencido, false);
  assert.equal(ctx.crmSituacao(Object.assign({}, visita, { proxima_acao_em: iso(AGORA - 25 * H) }), ETAPAS[2], AGORA).vencido, true);
  const venda = { id: 4, etapa_id: 5, ultima_interacao_em: iso(AGORA - 900 * H) };
  assert.equal(ctx.crmSituacao(venda, ETAPAS[3], AGORA).vencido, false);
});

test('filtro esconde perdidos, respeita "meu funil" e ordena por urgência', () => {
  const ctx = puro();
  const leads = [
    { id: 1, nome: 'Ana', etapa_id: 2, corretor_id: 7, ultima_interacao_em: iso(AGORA - H), proxima_acao: 'Ligar', proxima_acao_em: iso(AGORA + 5 * H) },
    { id: 2, nome: 'Bruno', etapa_id: 2, corretor_id: 7, ultima_interacao_em: iso(AGORA - 72 * H), proxima_acao: null },
    { id: 3, nome: 'Carla', etapa_id: 6, corretor_id: 7, ultima_interacao_em: iso(AGORA) },
    { id: 4, nome: 'Davi', etapa_id: 1, corretor_id: 9, telefone: '41999887766', ultima_interacao_em: iso(AGORA - 5 * 60000), proxima_acao: null }
  ];
  const todos = ctx.crmFiltrar(leads, { etapas: ETAPAS, eu: 7, escopo: 'equipe', busca: '', filtro: '' }, AGORA);
  assert.deepEqual(Array.from(todos.map(i => i.lead.id)), [2, 4, 1]);
  const meus = ctx.crmFiltrar(leads, { etapas: ETAPAS, eu: 7, escopo: 'meu', busca: '', filtro: '' }, AGORA);
  assert.deepEqual(Array.from(meus.map(i => i.lead.id)), [2, 1]);
  assert.deepEqual(Array.from(ctx.crmFiltrar(leads, { etapas: ETAPAS, eu: 7, escopo: 'equipe', busca: '9988', filtro: '' }, AGORA).map(i => i.lead.id)), [4]);
  assert.deepEqual(Array.from(ctx.crmFiltrar(leads, { etapas: ETAPAS, eu: 7, escopo: 'equipe', busca: '', filtro: 'vencidos' }, AGORA).map(i => i.lead.id)), [2]);
});

test('Configurações só abre com CRM liberado e perfil de configuração', () => {
  const auth = ler('js/auth.js');
  assert.match(auth, /m === 'configuracoes' && !\(typeof crmPodeAcessar === 'function' && crmPodeAcessar\(\) && crmPodeConfigurar\)/);
  assert.match(ler('index.html'), /id="sb-configuracoes"[^>]*style="display:none;"/);
});

test('todas as tabelas crm_* ficam fechadas e toda action crm_* passa pela trava', () => {
  const sql = ler('supabase/migrations/20261218150000_crm_base_leads.sql');
  for (const t of ['crm_etapas', 'crm_motivos_perda', 'crm_leads', 'crm_eventos']) assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
  assert.match(sql, /revoke all on public\.crm_etapas, public\.crm_motivos_perda, public\.crm_leads, public\.crm_eventos from anon, authenticated/);
  assert.doesNotMatch(sql, /create policy/i);
  const fn = ler('supabase/functions/usuario-self-service/index.ts');
  const nomes = [...fn.matchAll(/async function (crm[A-Z]\w*)\(req: Request/g)].map(m => m[1]).filter(n => n !== 'crmAcesso' && n !== 'crmAuth');
  assert.ok(nomes.length >= 9);
  for (const n of nomes) {
    const corpo = fn.slice(fn.indexOf(`async function ${n}(`)).split('\nasync function ')[0];
    // crmEntradasAuth é crmAuth + perfil de configuração (e ela mesma passa por esta checagem).
    assert.match(corpo, n === 'crmEntradasAuth' ? /await crmAuth\(req\)/ : /await crm(Entradas)?Auth\(req\)/, n + ' sem trava');
  }
});

test('WhatsApp do CRM: tabelas fechadas, webhook autenticado e só grava lead do corretor', () => {
  const sql = ler('supabase/migrations/20261219150000_crm_whatsapp.sql');
  for (const t of ['crm_wa_instancias', 'crm_mensagens']) assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
  assert.match(sql, /revoke all on public\.crm_wa_instancias, public\.crm_mensagens from anon, authenticated/);
  assert.doesNotMatch(sql, /create policy/i);
  const wh = ler('supabase/functions/crm-whatsapp-webhook/index.ts');
  assert.match(wh, /iguais\(String\(req\.headers\.get\("x-crm-token"\)/);
  assert.match(wh, /\.eq\("corretor_id", inst\.usuario_id\)\.in\("telefone", variantes\)/);
  assert.match(ler('supabase/config.toml'), /\[functions\.crm-whatsapp-webhook\]\nverify_jwt = false/);
  // As variações do número (com/sem 55 e com/sem 9) batem com o telefone do lead.
  const src = wh.slice(wh.indexOf('export function crmWaVariantes')).split('\n}\n')[0].replace('export ', '') + '\n}';
  const variantes = new Function(src.replace(/: string/g, '').replace(/new Set<string>\(\)/, 'new Set()') + '\nreturn crmWaVariantes;')();
  assert.ok(variantes('5541999998888').includes('41999998888'));
  assert.ok(variantes('554199998888').includes('41999998888'));
  assert.ok(variantes('41999998888').includes('5541999998888'));
  assert.deepEqual(variantes('123'), []);
});

test('conversa pelo CRM: só o corretor do lead envia e a caixa respeita quem vê o lead', () => {
  const fn = ler('supabase/functions/usuario-self-service/index.ts');
  const corpo = n => fn.slice(fn.indexOf(`async function ${n}(`)).split('\nasync function ')[0];
  assert.match(corpo('crmWaEnviar'), /crmLeadVisivel\(ctx/);
  assert.match(corpo('crmWaEnviar'), /Number\(lead\.corretor_id\) !== ctx\.eu\) return jsonResponse\(\{ error/);
  assert.match(corpo('crmWaImportar'), /Number\(lead\.corretor_id\) !== ctx\.eu\) return/);
  assert.match(corpo('crmWaMensagens'), /crmLeadVisivel\(ctx/);
  assert.match(corpo('crmWaConversas'), /if \(!ctx\.gestor\) q = q\.eq\("crm_leads\.corretor_id", ctx\.eu\)/);
  for (const a of ['crm_wa_mensagens', 'crm_wa_enviar', 'crm_wa_importar', 'crm_wa_conversas']) assert.match(fn, new RegExp(`action === "${a}"`));
});

test('tiques do WhatsApp: status só sobe e mapeia os eventos da Evolution', () => {
  const wh = ler('supabase/functions/crm-whatsapp-webhook/index.ts');
  const src = wh.slice(wh.indexOf('export function statusMsg')).split('\n}\n')[0].replace('export ', '').replace(': unknown', '') + '\n}';
  const statusMsg = new Function(src + '\nreturn statusMsg;')();
  assert.equal(statusMsg('SERVER_ACK'), 'enviada');
  assert.equal(statusMsg('DELIVERY_ACK'), 'entregue');
  assert.equal(statusMsg('READ'), 'lida');
  assert.equal(statusMsg('PLAYED'), 'lida');
  assert.equal(statusMsg('xyz'), null);
  assert.match(wh, /evento === "messages\.update"/);
  assert.match(ler('supabase/functions/usuario-self-service/index.ts'), /"MESSAGES_UPDATE"/);
  assert.match(ler('supabase/migrations/20261219180000_crm_mensagens_status.sql'), /add column if not exists status text/);
});
