const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = p => fs.readFileSync(path.join(root, p), 'utf8');

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.5 Safari/605.1.15',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36',
  instagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 390.0'
};

function carregar({ ua, instalado = false, versao = '' }) {
  const viewport = { content: '', setAttribute(_k, v) { this.content = v; } };
  const ouvintes = {}, botao = { hidden: true }, criados = [], buscas = [];
  const agora = { t: 1000 };
  const el = () => ({ setAttribute() {}, addEventListener() {}, querySelector: () => ({ addEventListener() {}, focus() {} }) });
  const ctx = {
    navigator: { userAgent: ua, maxTouchPoints: 5 },
    document: {
      currentScript: { src: 'https://x/js/app-instalavel.js?v=20260101.1' },
      visibilityState: 'visible',
      querySelectorAll: () => [botao],
      querySelector: () => viewport,
      getElementById: id => criados.find(c => c.id === id) || null,
      createElement: el,
      body: { appendChild: e => criados.push(e) },
      addEventListener: (n, f) => { ouvintes[n] = f; }
    },
    matchMedia: () => ({ matches: instalado }),
    addEventListener: (n, f) => { ouvintes[n] = f; },
    fetch: async u => { buscas.push(u); return { ok: true, json: async () => ({ version: versao }) }; },
    Date: { now: () => agora.t },
    console
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(ler('js/app-instalavel.js'), ctx);
  return { viewport, ctx, ouvintes, botao, criados, buscas, agora };
}

test('manifesto do app aponta para icones que existem no tamanho declarado', () => {
  const m = JSON.parse(ler('manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  assert.ok(m.icons.some(i => i.purpose === 'maskable'));
  for (const i of m.icons) {
    const png = fs.readFileSync(path.join(root, i.src));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, i.sizes);
  }
  assert.ok(fs.existsSync(path.join(root, 'assets/app/icone-apple-180.png')));
  assert.match(ler('index.html'), /rel="manifest" href="\/manifest\.webmanifest"/);
});

test('botao de instalar aparece so no celular e fora do app instalado', () => {
  assert.equal(carregar({ ua: UA.iphone }).botao.hidden, false);
  assert.equal(carregar({ ua: UA.android }).botao.hidden, false);
  assert.equal(carregar({ ua: UA.android, instalado: true }).botao.hidden, true);
  assert.equal(carregar({ ua: 'Mozilla/5.0 (Windows NT 10.0) Chrome/140' }).botao.hidden, true);
});

test('passos de instalacao seguem o aparelho', () => {
  const { ctx } = carregar({ ua: UA.iphone });
  assert.equal(ctx.zAppPlataforma(UA.ipad, 5), 'ios');
  assert.equal(ctx.zAppPlataforma(UA.ipad, 0), 'computador');
  assert.match(ctx.zAppPassos('ios', false).join(' '), /Adicionar à Tela de Início/);
  assert.match(ctx.zAppPassos('android', false).join(' '), /Instalar app/);
  assert.equal(ctx.zAppNavegadorEmbutido(UA.instagram), true);
  assert.equal(ctx.zAppNavegadorEmbutido(UA.iphone), false);
  assert.match(ctx.zAppPassos('ios', true).join(' '), /Abrir no Safari/);
});

test('app aberto ha tempo avisa versao nova, sem recarregar sozinho', async () => {
  const novo = carregar({ ua: UA.iphone, instalado: true, versao: '20260101.2' });
  await novo.ouvintes.visibilitychange();
  assert.equal(novo.buscas.length, 0, 'nao consulta logo depois de abrir');
  novo.agora.t += 11 * 60 * 1000;
  await novo.ouvintes.visibilitychange();
  assert.deepEqual(novo.criados.map(c => c.id), ['app-versao']);

  const igual = carregar({ ua: UA.iphone, instalado: true, versao: '20260101.1' });
  igual.agora.t += 11 * 60 * 1000;
  await igual.ouvintes.visibilitychange();
  assert.equal(igual.buscas.length, 1);
  assert.equal(igual.criados.length, 0);
});

test('service worker guarda apenas a pagina de sem conexao', () => {
  const sw = ler('sw.js');
  assert.match(sw, /mode !== 'navigate'\) return/);
  assert.doesNotMatch(sw, /cache\.put|addAll|\.put\(/);
});

test('convida a instalar uma vez por semana, sem atrapalhar convite nem troca de senha', () => {
  const { ctx } = carregar({ ua: UA.android });
  const dia = 24 * 60 * 60 * 1000, f = ctx.zAppDeveConvidar;
  assert.equal(f(false, 'android', 'https://x/', 0, 10 * dia), true);
  assert.equal(f(false, 'android', 'https://x/', 9 * dia, 10 * dia), false);
  assert.equal(f(false, 'ios', 'https://x/', 1 * dia, 10 * dia), true);
  assert.equal(f(true, 'ios', 'https://x/', 0, 10 * dia), false);
  assert.equal(f(false, 'computador', 'https://x/', 0, 10 * dia), false);
  assert.equal(f(false, 'ios', 'https://x/?c=abc', 0, 10 * dia), false);
  assert.equal(f(false, 'ios', 'https://x/#access_token=1&type=recovery', 0, 10 * dia), false);
});

test('zoom automatico e bloqueado so no iPhone', () => {
  assert.match(carregar({ ua: UA.iphone }).viewport.content, /maximum-scale=1/);
  assert.equal(carregar({ ua: UA.android }).viewport.content, '');
});
