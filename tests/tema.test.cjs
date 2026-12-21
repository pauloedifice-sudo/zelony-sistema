const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

function carregarTema(preferencia) {
  const attrs = {};
  const store = preferencia ? { 'zelony-tema': preferencia } : {};
  const el = () => ({ setAttribute() {}, appendChild() {}, classList: { add() {}, toggle() {} }, addEventListener() {} });
  const document = {
    readyState: 'complete',
    documentElement: {
      getAttribute: k => (k in attrs ? attrs[k] : null),
      setAttribute: (k, v) => { attrs[k] = String(v); },
      removeAttribute: k => { delete attrs[k]; }
    },
    head: { appendChild() {} },
    body: null,
    styleSheets: [],
    createElement: el,
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => []
  };
  const ctx = {
    document,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    WeakMap, WeakSet, Promise
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(ler('js/tema.js'), ctx);
  return { ctx, attrs, store };
}

const luz = hex => {
  const c = hex.match(/[0-9a-f]{2}/gi).map(h => parseInt(h, 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('tema escuro continua sendo o padrão', () => {
  const { ctx, attrs } = carregarTema(null);
  assert.equal(attrs['data-theme'], undefined);
  assert.equal(ctx.zTemaAtual(), 'dark');
});

test('preferência salva liga o tema claro e a troca é gravada', () => {
  const { ctx, attrs, store } = carregarTema('light');
  assert.equal(attrs['data-theme'], 'light');
  ctx.zDefinirTema('dark');
  assert.equal(attrs['data-theme'], undefined);
  assert.equal(store['zelony-tema'], 'dark');
});

test('fundos escuros viram claros e textos claros viram escuros com contraste', () => {
  const { ctx } = carregarTema(null);
  const t = ctx.zTemaInterno;
  const conv = (fn, hex) => { const r = t[fn](t.parseCor(hex)); return r ? t.fmtCor(r[0], r[1]) : hex; };
  const fundoPagina = conv('mapFundo', '#0B0B0B');
  const fundoCard = conv('mapFundo', '#161616');
  assert.ok(luz(fundoPagina) > 0.85, fundoPagina);
  assert.equal(fundoCard, '#ffffff');
  for (const texto of ['#F8F3E7', '#B8B8B8', '#E8C46A', '#89D0AF', '#A9C2FF', '#4CC38A', '#E0705A']) {
    const novo = conv('mapTexto', texto);
    assert.ok(contraste(novo, fundoCard) >= 4.5, `${texto} -> ${novo}`);
  }
  // cor de destaque já escura não muda
  assert.equal(t.mapTexto(t.parseCor('#1A1A1A')), null);
  // véu de modal continua escuro
  assert.equal(t.mapFundo(t.parseCor('rgba(0,0,0,0.6)')), null);
});

test('regra gerada mantém !important, troca color-scheme e não mexe na paleta da raiz', () => {
  const { ctx } = carregarTema(null);
  const t = ctx.zTemaInterno;
  const r = t.converterDecls(t.lerDecls('color:#F8F3E7 !important;background:#161616;color-scheme:dark;padding:4px'), false);
  const d = Array.from(r.decls);
  assert.equal(d.length, 3);
  assert.match(d[0], /^color:#[0-9a-f]{6} !important$/);
  assert.ok(luz(d[0].slice(6, 13)) < 0.1, d[0]);
  assert.deepEqual(d.slice(1), ['background:#ffffff', 'color-scheme:light']);
  assert.equal(t.converterDecls(t.lerDecls('--bg:#161616'), true), null);
  assert.equal(t.prefixarSeletor(':root,html, .a .b'), 'html[data-theme="light"],html[data-theme="light"],html[data-theme="light"] .a .b');
});

test('texto claro em botão dourado continua claro', () => {
  const { ctx } = carregarTema(null);
  const t = ctx.zTemaInterno;
  const r = t.converterDecls(t.lerDecls('background:var(--gold);color:#fff'), false);
  assert.ok(Array.from(r.decls).includes('color:#fff'));
});

test('index carrega o tema logo depois do CSS e tem o botão no topo', () => {
  const index = ler('index.html');
  const css = index.indexOf('css/styles.css');
  const tema = index.indexOf('js/tema.js');
  assert.ok(tema > css && tema < index.indexOf('</head>'));
  assert.match(index, /<div class="tb-right">\s*<div data-z-tema-toggle><\/div>/);
  assert.match(ler('js/auth.js'), /zAplicarTemaDoUsuario\(\)/);
});

test('regras já escritas para o tema claro não são convertidas de novo', () => {
  const { ctx } = carregarTema();
  const regra = (sel, css) => ({ type: 1, selectorText: sel, style: { cssText: css } });
  const saida = [];
  ctx.zTemaInterno.converterRegras([
    regra('#mod-crm', '--c-card: #161616;'),
    regra('html[data-theme="light"] #mod-crm', '--c-card: #FFFFFF;')
  ], saida);
  assert.equal(saida.length, 1);
  assert.match(saida[0], /^html\[data-theme="light"\] #mod-crm\{--c-card:#ffffff\}$/i);
});
