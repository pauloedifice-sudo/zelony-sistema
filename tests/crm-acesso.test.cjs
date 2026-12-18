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
